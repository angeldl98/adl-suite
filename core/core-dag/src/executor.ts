import { v4 as uuid } from 'uuid';
import axios from 'axios';
import fs from 'fs-extra';
import path from 'path';
import { Dag, DagNode, DagRunRecord } from './types';
import { saveRun } from './runStore';
import { dagNodeFailures, dagNodeSuccess, dagRunDuration, totalDagRuns } from './metrics';
import { createLogger } from '../libs/logging';
import { createHttpClient } from '../libs/http-client';

const logger = createLogger('core-dag');
const DIAG_FILE = '/opt/adl-suite/diagnostics/dag-status.json';
const policyClient = createHttpClient('http://core-policy:4210', 5000);

const servicePorts: Record<string, number> = {
  'adl-gateway': 4000,
  'adl-brain': 4001,
  'adl-executor': 4002,
  'adl-monitor': 4003,
  'adl-knowledge': 4004,
  'adl-web': 3000,
  'core-scheduler': 4201,
  'core-secrets': 4202,
  'core-pipeline': 4203,
  'core-policy': 4210,
  'core-dag': 4211,
  'engine-trading': 4101,
  'engine-solvency': 4102,
  'engine-scraper': 4103,
  'engine-npl': 4104,
  'engine-commerce': 4105,
  'engine-startups': 4106,
  'engine-daas': 4107,
  'engine-content': 4108,
  'engine-phonefarm': 4109
};

function resolveService(service: string) {
  const host = service.replace(/\./g, '-');
  const port = servicePorts[host] || 80;
  return `http://${host}:${port}`;
}

async function evaluatePolicy(dagId: string, node: DagNode) {
  try {
    const ctx = {
      service: 'core-dag',
      targetService: node.service.replace(/\./g, '-'),
      pipeline: dagId,
      route: node.endpoint,
      role: 'service'
    };
    const resp = await policyClient.post('/policy/evaluate', { context: ctx });
    return resp.data?.allow !== false;
  } catch (err: any) {
    logger.warn('Policy evaluation failed, defaulting to allow', { error: err?.message });
    return true;
  }
}

async function executeNode(dagId: string, node: DagNode, payload: any) {
  const allow = await evaluatePolicy(dagId, node);
  if (!allow) {
    dagNodeFailures.inc();
    throw new Error('policy_denied');
  }
  const base = resolveService(node.service);
  const url = `${base}${node.endpoint}`;
  const retries = node.retries ?? 1;
  const backoff = node.backoffMs ?? 200;
  const method = node.method || 'POST';
  for (let attempt = 1; attempt <= retries; attempt++) {
    const start = Date.now();
    try {
      if (method === 'GET') {
        await axios.get(url);
      } else {
        await axios.post(url, { payload });
      }
      const duration = Date.now() - start;
      dagNodeSuccess.inc();
      return { duration };
    } catch (err: any) {
      const duration = Date.now() - start;
      if (attempt === retries) {
        dagNodeFailures.inc();
        throw new Error(err?.message || 'node_failed');
      }
      await new Promise(res => setTimeout(res, backoff * attempt));
    }
  }
  throw new Error('unreachable');
}

export async function runDag(dag: Dag, source = 'manual') {
  const runId = uuid();
  const run: DagRunRecord = {
    runId,
    dagId: dag.id,
    startedAt: Date.now(),
    status: 'running',
    nodes: {},
    source
  };
  totalDagRuns.inc();

  const indegree = new Map<string, number>();
  dag.nodes.forEach(n => indegree.set(n.id, 0));
  dag.nodes.forEach(n => n.next.forEach(target => indegree.set(target, (indegree.get(target) || 0) + 1)));
  const ready = dag.nodes.filter(n => (indegree.get(n.id) || 0) === 0);
  const nodeMap = new Map(dag.nodes.map(n => [n.id, n]));
  const depsDone = new Set<string>();

  try {
    while (ready.length) {
      const node = ready.shift()!;
      run.nodes[node.id] = { status: 'running', attempts: 0 };
      const start = Date.now();
      try {
        await executeNode(dag.id, node, { dagId: dag.id, runId });
        const duration = Date.now() - start;
        run.nodes[node.id] = { status: 'success', attempts: (run.nodes[node.id]?.attempts || 0) + 1, durationMs: duration };
        depsDone.add(node.id);
        dag.nodes.forEach(n => {
          if (n.next.includes(node.id)) {
            // noop; edges go forward
          }
        });
        for (const nxt of node.next) {
          const deg = indegree.get(nxt)! - 1;
          indegree.set(nxt, deg);
          if (deg === 0) {
            const nn = nodeMap.get(nxt);
            if (nn) ready.push(nn);
          }
        }
      } catch (err: any) {
        const duration = Date.now() - start;
        run.nodes[node.id] = { status: 'failed', attempts: (run.nodes[node.id]?.attempts || 0) + 1, durationMs: duration, error: err?.message };
        run.status = 'failed';
        break;
      }
    }
    const allDone = Object.values(run.nodes).every(n => n.status === 'success');
    if (run.status === 'running') run.status = allDone ? 'success' : 'partial';
  } finally {
    run.endedAt = Date.now();
    dagRunDuration.observe((run.endedAt - run.startedAt) / 1000);
    await saveRun(dag.id, run);
    await writeDiag(dag.id, run.status);
  }
  return run;
}

async function writeDiag(dagId: string, status: string) {
  try {
    await fs.ensureDir(path.dirname(DIAG_FILE));
    let current: Record<string,string> = {};
    if (await fs.pathExists(DIAG_FILE)) {
      current = JSON.parse(await fs.readFile(DIAG_FILE, 'utf8') || '{}');
    }
    current[dagId] = status;
    await fs.writeFile(DIAG_FILE, JSON.stringify(current, null, 2));
  } catch (err: any) {
    logger.warn('Failed to write diagnostics', { error: err?.message });
  }
}
