import 'dotenv/config';

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) {
    throw new Error(`Missing required env ${name}`);
  }
  return val;
}

export const serviceName = 'adl-brain';
export const servicePort = Number(process.env.PORT || 4001);
export const serviceVersion = process.env.SERVICE_VERSION || '0.1.0';
export const nodeEnv = process.env.NODE_ENV || 'development';
export const mode = requireEnv('MODE').toLowerCase();
if (!['http', 'worker'].includes(mode)) {
  throw new Error('MODE must be either "http" or "worker"');
}

export const databaseUrl = requireEnv('DATABASE_URL');
export const executorUrl = process.env.EXECUTOR_URL || 'http://adl-executor:4002';
export const maxAttempts = Number(process.env.BRAIN_MAX_ATTEMPTS || 5);
export const baseBackoffMs = Number(process.env.BRAIN_BACKOFF_MS || 5000);
export const maxBackoffMs = Number(process.env.BRAIN_MAX_BACKOFF_MS || 300000);
