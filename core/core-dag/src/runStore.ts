import fs from 'fs-extra';
import path from 'path';
import { DagRunRecord } from './types';

const RUN_DIR = '/opt/adl-suite/data/dag-runs';

async function ensureRunDir(dagId: string) {
  const dir = path.join(RUN_DIR, dagId);
  await fs.ensureDir(dir);
  return dir;
}

export async function saveRun(dagId: string, run: DagRunRecord) {
  const dir = await ensureRunDir(dagId);
  const file = path.join(dir, `${run.runId}.json`);
  await fs.writeFile(file, JSON.stringify(run, null, 2), 'utf8');
}

export async function listRuns(dagId: string): Promise<DagRunRecord[]> {
  const dir = path.join(RUN_DIR, dagId);
  if (!(await fs.pathExists(dir))) return [];
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.json')).sort().reverse();
  const runs: DagRunRecord[] = [];
  for (const f of files.slice(0, 20)) {
    const raw = await fs.readFile(path.join(dir, f), 'utf8');
    try {
      runs.push(JSON.parse(raw));
    } catch {}
  }
  return runs;
}

export async function getRun(dagId: string, runId: string): Promise<DagRunRecord | null> {
  const file = path.join(RUN_DIR, dagId, `${runId}.json`);
  if (!(await fs.pathExists(file))) return null;
  const raw = await fs.readFile(file, 'utf8');
  return JSON.parse(raw);
}
