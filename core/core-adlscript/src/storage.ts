import fs from 'fs-extra';
import path from 'path';
import { Script } from './types';
import { dataDir, registryFile } from './config';

export type ScriptRegistryEntry = { id: string; name: string; version: string; updatedAt: string; description?: string };

export async function ensureStorage() {
  await fs.ensureDir(dataDir);
  if (!(await fs.pathExists(registryFile))) {
    await fs.writeJSON(registryFile, { scripts: [] }, { spaces: 2 });
  }
}

export async function saveScript(id: string, script: Script) {
  await ensureStorage();
  const file = path.join(dataDir, `${id}.adlscript`);
  await fs.writeFile(file, JSON.stringify(script, null, 2), 'utf8');
  const registry = await fs.readJSON(registryFile).catch(() => ({ scripts: [] }));
  const entry: ScriptRegistryEntry = {
    id,
    name: script.name,
    version: script.version || '1.0',
    updatedAt: new Date().toISOString(),
    description: script.description
  };
  const existingIdx = registry.scripts.findIndex((s: any) => s.id === id);
  if (existingIdx >= 0) registry.scripts[existingIdx] = entry;
  else registry.scripts.push(entry);
  await fs.writeJSON(registryFile, registry, { spaces: 2 });
  return entry;
}

export async function listScripts(): Promise<ScriptRegistryEntry[]> {
  await ensureStorage();
  const registry = await fs.readJSON(registryFile).catch(() => ({ scripts: [] }));
  return registry.scripts || [];
}

export async function loadScript(id: string): Promise<Script | null> {
  await ensureStorage();
  const file = path.join(dataDir, `${id}.adlscript`);
  if (!(await fs.pathExists(file))) return null;
  const content = await fs.readFile(file, 'utf8');
  return JSON.parse(content) as Script;
}

