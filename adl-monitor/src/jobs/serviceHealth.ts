import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs-extra';

const execFileAsync = promisify(execFile);
const LOG_DIR = '/opt/adl-suite/logs/monitor';
const retryCounter: Record<string, number> = {};
const DOCKER_API_VERSION = '1.44';

export type ServiceState = {
  name: string;
  status: 'up' | 'down';
  detail?: string;
  lastChecked: string;
};

const services: { name: string; type: 'http' | 'cmd'; target: string | string[] }[] = [
  { name: 'core-secrets', type: 'http', target: 'http://core-secrets:4202/health' },
  { name: 'adl-brain', type: 'http', target: 'http://adl-brain:4001/health' },
  { name: 'adl-gateway', type: 'http', target: 'http://adl-gateway:4000/health' },
  { name: 'engine-trading', type: 'http', target: 'http://engine-trading:4101/health' },
  { name: 'engine-solvency', type: 'http', target: 'http://engine-solvency:4102/health' },
  { name: 'engine-scraper', type: 'http', target: 'http://engine-scraper:4103/health' },
  { name: 'engine-npl', type: 'http', target: 'http://engine-npl:4104/health' },
  { name: 'engine-commerce', type: 'http', target: 'http://engine-commerce:4105/health' },
  { name: 'engine-startups', type: 'http', target: 'http://engine-startups:4106/health' },
  { name: 'engine-daas', type: 'http', target: 'http://engine-daas:4107/health' },
  { name: 'engine-content', type: 'http', target: 'http://engine-content:4108/health' },
  { name: 'engine-phonefarm', type: 'http', target: 'http://engine-phonefarm:4109/health' },
  { name: 'core-auth', type: 'http', target: 'http://core-auth:4205/health' },
  { name: 'postgres', type: 'cmd', target: ['docker', 'exec', '-e', 'PGPASSWORD=adlpass', 'adl-postgres', 'pg_isready', '-U', 'adl'] },
  { name: 'redis', type: 'cmd', target: ['docker', 'exec', 'adl-redis', 'redis-cli', '-a', 'adlredispass', 'ping'] },
];

async function logEvent(entry: Record<string, any>) {
  await fs.ensureDir(LOG_DIR);
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry });
  await fs.appendFile(`${LOG_DIR}/service-events.log`, line + '\n');
}

async function restartContainer(name: string) {
  try {
    await execFileAsync('docker', ['restart', name], { env: { ...process.env, DOCKER_API_VERSION } });
    await logEvent({ service: name, action: 'restart', reason: 'healthcheck_failed' });
  } catch (err: any) {
    await logEvent({ service: name, action: 'restart_failed', error: err?.message });
  }
}

async function checkHttp(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`http_${res.status}`);
}

async function checkCmd(cmd: string[]) {
  await execFileAsync(cmd[0], cmd.slice(1), { env: { ...process.env, DOCKER_API_VERSION } });
}

export async function runServiceChecks(): Promise<ServiceState[]> {
  const now = new Date().toISOString();
  const results: ServiceState[] = [];
  for (const svc of services) {
    try {
      if (svc.type === 'http') await checkHttp(svc.target as string);
      else await checkCmd(svc.target as string[]);
      retryCounter[svc.name] = 0;
      results.push({ name: svc.name, status: 'up', lastChecked: now });
    } catch (err: any) {
      const prev = retryCounter[svc.name] || 0;
      retryCounter[svc.name] = prev + 1;
      const status: ServiceState = { name: svc.name, status: 'down', detail: err?.message, lastChecked: now };
      results.push(status);
      await logEvent({ service: svc.name, status: 'down', detail: err?.message, retries: retryCounter[svc.name] });
      if (retryCounter[svc.name] >= 3) {
        await restartContainer(svc.name);
        retryCounter[svc.name] = 0;
      }
    }
  }
  return results;
}
