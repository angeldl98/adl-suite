import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import fetch from 'node-fetch';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs-extra';

const execFileAsync = promisify(execFile);
const app = express();
const port = Number(process.env.PORT || 4313);
const OBS_LOG = '/opt/adl-suite/logs/observability';
const AUTON_LOG = '/opt/adl-suite/logs/autonomous/phase3.log';
const NETWORK = process.env.DOCKER_NETWORK || 'adl-suite_adl-net';
const COOLDOWN_MS = 30_000;

const engines = [
  { name: 'engine-trading', port: 4101 },
  { name: 'engine-solvency', port: 4102 },
  { name: 'engine-scraper', port: 4103 },
  { name: 'engine-npl', port: 4104 },
  { name: 'engine-commerce', port: 4105 },
  { name: 'engine-startups', port: 4106 },
  { name: 'engine-daas', port: 4107 },
  { name: 'engine-content', port: 4108 },
  { name: 'engine-phonefarm', port: 4109 },
];

const state: Record<string, {
  instances: string[];
  cpu: number;
  ram: number;
  rps: number;
  backlog: number;
  status: string;
  lastScale: number;
}> = {};

const upstreams: Record<string, string[]> = {};
const agentSignals: Record<string, { ts: number; highLatency?: boolean; congestion?: boolean; degraded?: boolean; idle?: boolean; status?: string; payload?: any }> = {};

function logDecision(entry: Record<string, any>) {
  const lineObj = { ts: new Date().toISOString(), ...entry };
  const line = JSON.stringify(lineObj);
  fs.ensureDir(OBS_LOG).then(() => fs.appendFile(`${OBS_LOG}/autoscaler.log`, line + "\n"))
    .catch(() => {});
  fs.appendFile(AUTON_LOG, `[${new Date().toISOString()}] autoscaler ${line}\n`).catch(() => {});
  fetch("http://core-observability:4312/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lineObj) })
    .catch(() => {});
}

async function dockerStats() {
  const { stdout } = await execFileAsync('docker', ['stats', '--no-stream', '--format', '{{json .}}']);
  return stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
}

async function dockerInspect(name: string) {
  const { stdout } = await execFileAsync('docker', ['inspect', name]);
  return JSON.parse(stdout)[0];
}

async function fetchMetrics() {
  const res = await fetch('http://core-metrics:4310/metrics');
  const txt = await res.text();
  const backlog: Record<string, number> = {};
  const rpsCount: Record<string, number> = {};
  txt.split('\n').forEach(line => {
    if (line.startsWith('adl_queue_backlog')) {
      const m = line.match(/service="([^"]+)".* (.*)$/);
      if (m) backlog[m[1]] = Number(m[2]);
    }
    if (line.startsWith('adl_requests_total')) {
      const m = line.match(/service="([^"]+)".* (.*)$/);
      if (m) rpsCount[m[1]] = Number(m[2]);
    }
  });
  return { backlog, rpsCount };
}

const rpsPrev: Record<string, { ts: number; count: number }> = {};

function computeRps(name: string, count: number): number {
  const now = Date.now();
  const prev = rpsPrev[name];
  rpsPrev[name] = { ts: now, count };
  if (!prev) return 0;
  const deltaC = count - prev.count;
  const deltaT = (now - prev.ts) / 1000;
  if (deltaT <= 0) return 0;
  return deltaC / deltaT;
}

async function scan() {
  const stats = await dockerStats();
  const metrics = await fetchMetrics().catch(() => ({ backlog: {}, rpsCount: {} }));
  for (const eng of engines) {
    const instances = stats.filter(s => s.Name.startsWith(eng.name));
    if (!instances.length) continue;
    const cpu = average(instances.map(i => parseFloat(i.CPUPerc.replace('%','')) || 0));
    const ram = average(instances.map(i => parseMemory(i.MemPerc)));
    const base = state[eng.name] || { instances: [], cpu:0, ram:0, rps:0, backlog:0, status:'unknown', lastScale:0 };
    const rpsNow = computeRps(eng.name, metrics.rpsCount[eng.name] || 0);
    const backlog = metrics.backlog[eng.name] || 0;
    const names = instances.map(i => i.Name);
    state[eng.name] = { instances: names, cpu, ram, rps: rpsNow, backlog, status: 'healthy', lastScale: base.lastScale };
    upstreams[eng.name] = names.map(n => `http://${n}:${eng.port}`);
  }
}

function average(arr: number[]) { return arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : 0; }
function parseMemory(memStr: string) { const n = parseFloat(memStr.replace('%','')); return isNaN(n)?0:n; }

async function healthCheckInstance(name: string, port: number) {
  try {
    const res = await fetch(`http://${name}:${port}/health`, { timeout: 4000 } as any);
    return res.ok;
  } catch { return false; }
}

async function scaleUp(eng: {name:string, port:number}) {
  const now = Date.now();
  const st = state[eng.name];
  if (st && now - st.lastScale < COOLDOWN_MS) return;
  const baseName = st?.instances[0];
  if (!baseName) return;
  const insp = await dockerInspect(baseName).catch(() => null);
  if (!insp) return;
  const image = insp.Config.Image;
  const newName = `${eng.name}-sc-${Date.now()}`;
  await execFileAsync('docker', ['run','-d','--network', NETWORK,'--name', newName,'--hostname', newName,'--network-alias', eng.name,'-e', `PORT=${eng.port}`, image]).catch(()=>{});
  await new Promise(r=>setTimeout(r,5000));
  const ok = await healthCheckInstance(newName, eng.port);
  if (!ok) {
    await execFileAsync('docker',['rm','-f',newName]).catch(()=>{});
    return;
  }
  st.lastScale = Date.now();
  logDecision({ action:'scale_up', engine: eng.name, newInstance:newName, image, reason:'policy_trigger' });
}

async function scaleDown(eng:{name:string, port:number}) {
  const st = state[eng.name];
  if (!st || st.instances.length <= 1) return; // keep minimum 1
  const now = Date.now();
  if (now - st.lastScale < COOLDOWN_MS) return;
  const cand = st.instances.find(n => n.includes('-sc-')) || st.instances[st.instances.length-1];
  if (!cand || cand === eng.name) return;
  await execFileAsync('docker',['rm','-f',cand]).catch(()=>{});
  st.lastScale = Date.now();
  logDecision({ action:'scale_down', engine: eng.name, removed:cand, reason:'policy_trigger' });
}

function shouldScaleUp(st:{cpu:number,ram:number,rps:number,backlog:number}, prevBacklog:number, agent?: any) {
  if (agent) {
    if (agent.congestion || agent.highLatency || agent.degraded) return true;
    if (agent.status === 'degraded') return true;
  }
  return st.cpu > 75 || st.ram > 75 || st.rps > 20 || (st.backlog > prevBacklog && prevBacklog > 0);
}
function shouldScaleDown(st:{cpu:number,ram:number,rps:number,backlog:number}, agent?: any) {
  if (agent?.idle) return st.cpu < 60;
  return st.cpu < 40 && st.rps < 5 && st.backlog <= 0;
}

const backlogPrev: Record<string, number> = {};

async function decide() {
  for (const eng of engines) {
    const st = state[eng.name];
    if (!st) continue;
    const agent = agentSignals[eng.name];
    const prevB = backlogPrev[eng.name] ?? st.backlog;
    backlogPrev[eng.name] = st.backlog;
    if (shouldScaleUp(st, prevB, agent)) {
      await scaleUp(eng);
    } else if (shouldScaleDown(st, agent)) {
      await scaleDown(eng);
    }
  }
}

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.get('/health', (_req,res)=>res.json({status:'ok', service:'core-autoscaler'}));
app.get('/state', (_req,res)=>res.json(state));
app.post('/agent-event', express.json({ limit: '256kb' }), (req, res) => {
  const { engine, type, payload } = req.body || {};
  if (!engine || !type) return res.status(400).json({ error: 'engine_and_type_required' });
  const signal: any = { ts: Date.now(), payload };
  if (type === 'agent.health') {
    signal.status = payload?.status;
    if (payload?.highLatency) signal.highLatency = true;
    if (payload?.congestion) signal.congestion = true;
  }
  if (type === 'agent.anomaly') signal.degraded = true;
  if (type === 'agent.scale_up') signal.congestion = true;
  if (type === 'agent.scale_down') signal.idle = true;
  agentSignals[engine] = signal;
  logDecision({ action:'agent_event', engine, type, payload });
  res.json({ ok: true });
});

app.get('/upstreams', (_req,res)=>res.json({ services: upstreams }));

// main loop
setInterval(async () => {
  try {
    await scan();
    await decide();
  } catch (err: any) {
    logDecision({ action:'error', error: err?.message });
  }
}, 10_000);

app.listen(port, () => {
  console.log(`core-autoscaler listening on ${port}`);
});
