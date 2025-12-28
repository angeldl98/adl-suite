import fs from 'fs';
import path from 'path';

const diagnosticsDir = '/opt/adl-suite/diagnostics';
const diagnosticsFile = path.join(diagnosticsDir, 'agents-status.json');

export type AgentSnapshot = {
  name: string;
  lastRunAt?: string;
  lastStatus?: string;
  errors?: number;
};

export type AgentsStatusPayload = {
  updatedAt: string;
  queueLength: number;
  agents: AgentSnapshot[];
  lastTaskId?: string;
};

export function writeAgentsStatus(payload: AgentsStatusPayload) {
  try {
    fs.mkdirSync(diagnosticsDir, { recursive: true });
    fs.writeFileSync(diagnosticsFile, JSON.stringify(payload, null, 2));
  } catch (err) {
    // evitamos lanzar error; los diagnósticos no deben romper el servicio
    // eslint-disable-next-line no-console
    console.error('No se pudo escribir agents-status.json', err);
  }
}

