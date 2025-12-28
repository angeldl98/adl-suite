import fs from 'fs-extra';
import path from 'path';
import { dagSchema, Dag } from './types';

const DAG_DIR = '/opt/adl-suite/data/dags';

export async function ensureDirs() {
  await fs.ensureDir(DAG_DIR);
}

export async function listDags(): Promise<Dag[]> {
  await ensureDirs();
  const files = await fs.readdir(DAG_DIR);
  const dags: Dag[] = [];
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const raw = await fs.readFile(path.join(DAG_DIR, f), 'utf8');
    try {
      const parsed = JSON.parse(raw);
      const val = dagSchema.parse(parsed);
      dags.push(val);
    } catch {}
  }
  return dags;
}

export async function saveDag(dag: Dag) {
  await ensureDirs();
  const file = path.join(DAG_DIR, `${dag.id}.json`);
  await fs.writeFile(file, JSON.stringify(dag, null, 2), 'utf8');
}

export async function loadDag(id: string): Promise<Dag | null> {
  await ensureDirs();
  const file = path.join(DAG_DIR, `${id}.json`);
  if (!(await fs.pathExists(file))) return null;
  const raw = await fs.readFile(file, 'utf8');
  const parsed = JSON.parse(raw);
  return dagSchema.parse(parsed);
}
