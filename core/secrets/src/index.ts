import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import fs from 'fs-extra';
import path from 'path';
import { z } from 'zod';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';

const app = express();
const logger = createLogger(serviceName);
const DATA_DIR = '/opt/adl-suite/data/secrets';
const REQUIRED_KEYS = [
  'openai.api_key',
  'anthropic.api_key',
  'gemini.api_key',
  'deepseek.api_key',
];
const ENV_MAPPING: Record<string, string> = {
  'openai.api_key': 'OPENAI_API_KEY',
  'anthropic.api_key': 'ANTHROPIC_API_KEY',
  'gemini.api_key': 'GEMINI_API_KEY',
  'deepseek.api_key': 'DEEPSEEK_API_KEY',
};

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

const setSchema = z.object({ key: z.string(), value: z.string() });
let cache: Record<string,string> = {};
let validation: { missing: string[]; empty: string[] } = { missing: [], empty: [] };

async function ensureDefaultFiles() {
  await fs.ensureDir(DATA_DIR);
  for (const key of REQUIRED_KEYS) {
    const filePath = path.join(DATA_DIR, key);
    if (!(await fs.pathExists(filePath))) {
      await fs.writeFile(filePath, '', 'utf8');
    }
  }
}

async function hydrateCacheFromFiles() {
  cache = {};
  validation = { missing: [], empty: [] };
  const entries = await fs.readdir(DATA_DIR);
  for (const entry of entries) {
    const filePath = path.join(DATA_DIR, entry);
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) continue;
    const content = await fs.readFile(filePath, 'utf8');
    cache[entry] = content.trim();
  }
  for (const key of REQUIRED_KEYS) {
    const val = cache[key];
    if (val === undefined) validation.missing.push(key);
    else if (val.length === 0) validation.empty.push(key);
  }
}

function syncEnvFromCache() {
  Object.entries(ENV_MAPPING).forEach(([secretKey, envKey]) => {
    const val = cache[secretKey];
    if (typeof val === 'string' && val.length > 0) {
      process.env[envKey] = val;
    }
  });
}

async function loadStore() {
  await ensureDefaultFiles();
  await hydrateCacheFromFiles();
  syncEnvFromCache();
}

async function writeSecret(key: string, value: string) {
  await fs.ensureDir(DATA_DIR);
  const filePath = path.join(DATA_DIR, key);
  await fs.writeFile(filePath, value, 'utf8');
  cache[key] = value;
  if (!validation.missing.includes(key)) {
    validation.empty = validation.empty.filter(k => k !== key);
    if (!value.trim()) validation.empty.push(key);
  }
  syncEnvFromCache();
}

async function readSecret(key: string) {
  const filePath = path.join(DATA_DIR, key);
  if (!(await fs.pathExists(filePath))) return undefined;
  const value = (await fs.readFile(filePath, 'utf8')).trim();
  cache[key] = value;
  return value;
}

app.post('/set', async (req, res) => {
  const parsed = setSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { key, value } = parsed.data;
  await writeSecret(key, value);
  res.json({ ok: true });
});

app.post('/get', async (req, res) => {
  const key = String(req.body?.key || '');
  if (!key) return res.status(400).json({ error: 'invalid_key' });
  let val = cache[key];
  if (val === undefined) {
    val = await readSecret(key);
  }
  if (val === undefined) return res.status(404).json({ error: 'not_found' });
  res.json({ key, value: val });
});

app.get('/list', (_req, res) => {
  res.json({ keys: Object.keys(cache) });
});

app.post('/rotate', async (_req, res) => {
  // Placeholder for future key rotation logic
  res.json({ status: 'pending-implementation' });
});

app.get('/status', (_req, res) => {
  const status = validation.missing.length === 0 ? 'ok' : 'degraded';
  res.json({
    status,
    missing: validation.missing,
    empty: validation.empty,
    syncedEnv: Object.values(ENV_MAPPING).filter(key => !!process.env[key]),
  });
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

loadStore().then(() => logger.info('Secrets store loaded')).catch(err => logger.error('Secrets load failed', { error: err?.message }));

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
