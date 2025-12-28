import fs from 'fs-extra';
import path from 'path';
import { Policy, policySchema } from './policyTypes';

const DATA_DIR = '/opt/adl-suite/data/policy-engine';
const STORE_FILE = path.join(DATA_DIR, 'policies.json');

let cache: Policy[] = [];

export async function loadPolicies() {
  await fs.ensureDir(DATA_DIR);
  if (!(await fs.pathExists(STORE_FILE))) {
    cache = [];
    await savePolicies();
    return cache;
  }
  const raw = await fs.readFile(STORE_FILE, 'utf8');
  const parsed = JSON.parse(raw || '[]');
  cache = parsed.filter((p: any) => policySchema.safeParse(p).success);
  return cache;
}

export async function savePolicies() {
  await fs.ensureDir(DATA_DIR);
  await fs.writeFile(STORE_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

export function listPolicies() {
  return cache;
}

export async function addPolicy(policy: Policy) {
  cache = cache.filter(p => p.id !== policy.id);
  cache.push(policy);
  await savePolicies();
  return policy;
}

export async function updatePolicy(id: string, policy: Policy) {
  cache = cache.map(p => (p.id === id ? policy : p));
  await savePolicies();
  return policy;
}

export async function deletePolicy(id: string) {
  cache = cache.filter(p => p.id !== id);
  await savePolicies();
}

export function findPolicy(id: string) {
  return cache.find(p => p.id === id);
}
