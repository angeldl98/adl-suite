import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs-extra';
import path from 'path';

const execFileAsync = promisify(execFile);
const app = express();
const port = Number(process.env.PORT || 4312);
const STATUS_LOG = '/opt/adl-suite/logs/monitor/status.json';
const OBS_LOG = '/opt/adl-suite/logs/observability';
const agentReports: any[] = [];

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'core-observability' }));

app.get('/status', async (_req, res) => {
  try {
    const containers = await dockerPs();
    const health = containers.map(c => ({ name: c.Names, status: c.Status }));
    let monitorStatus: any = {};
    if (await fs.pathExists(STATUS_LOG)) monitorStatus = await fs.readJson(STATUS_LOG).catch(() => ({}));
    res.json({ containers: health, monitor: monitorStatus, agents: agentReports });
  } catch (err: any) {
    res.status(500).json({ error: err?.message });
  }
});

app.post('/log', async (req, res) => {
  const payload = req.body || {};
  await fs.ensureDir(OBS_LOG);
  const file = path.join(OBS_LOG, `obs-${Date.now()}.json`);
  await fs.writeJson(file, payload, { spaces: 2 }).catch(() => {});
  if (payload?.type?.toString().startsWith('agent')) { agentReports.push(payload); if (agentReports.length > 50) agentReports.shift(); }
  res.json({ ok: true });
});

async function dockerPs() {
  const { stdout } = await execFileAsync('docker', ['ps', '--format', '{{json .}}']);
  return stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
}

app.listen(port, () => {
  console.log(`core-observability listening on ${port}`);
});
