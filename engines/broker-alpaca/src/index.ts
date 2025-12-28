import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { Server } from 'http';
import logger from './utils/logger';
import { metricsEndpoint } from './lib/metrics';
import { createAlpacaClient } from './lib/alpacaClient';
import { buildHealthRouter } from './routes/health';
import { buildInfoRouter } from './routes/info';
import { runMigrations } from './db/migrations';
import { pool } from './db/pool';
import { startEventConsumer } from './workers/eventConsumer';
import { startOrderPoller } from './workers/orderPoller';

const serviceName = 'broker-alpaca';
const servicePort = Number(process.env.PORT) || 4316;
const mode = (process.env.MODE || 'http').toLowerCase();
let connected = false;
let lastError: string | undefined;
let baseUrl = '';
let server: Server | null = null;
let shuttingDown = false;
const cleanup: Array<() => void> = [];

function requireEnv(names: string[]) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) {
    logger.error('service_error', { reason: 'invalid_env', missing });
    process.exit(1);
  }
}

requireEnv(['PORT', 'MODE', 'BROKER_MODE', 'TRADING_DATABASE_URL', 'EVENTBUS_URL', 'ALPACA_KEY_ID', 'ALPACA_SECRET_KEY', 'ALPACA_BASE_URL']);

async function connectivityCheck() {
  const client = createAlpacaClient();
  baseUrl = client.baseUrl;
  try {
    const resp = await client.rest.get('/account');
    connected = true;
    lastError = undefined;
    logger.info('alpaca_connectivity_ok', { broker: 'alpaca', mode: 'paper', base_url: baseUrl, account_id: resp.data?.id });
  } catch (err: any) {
    connected = false;
    const msg = err?.response?.data?.message || err?.message || 'connectivity_failed';
    lastError = msg;
    logger.error('alpaca_connectivity_failed', { error: msg, status: err?.response?.status, base_url: baseUrl });
    process.exit(1);
  }
}

async function bootstrap() {
  if (mode !== 'http') {
    logger.error('service_error', { reason: 'invalid_mode', mode });
    process.exit(1);
  }
  logger.info('service_start', { service: serviceName, mode, port: servicePort });
  await runMigrations(pool);
  await connectivityCheck();

  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(bodyParser.json({ limit: '1mb' }));
  app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

  app.get('/metrics', metricsEndpoint());
  app.use('/health', buildHealthRouter(() => ({ connected, lastError })));
  app.use('/info', buildInfoRouter(() => ({ connected, baseUrl })));

  app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error', { error: err?.message });
    res.status(500).json({ error: 'internal_error' });
  });

  server = app.listen(servicePort, () => logger.info('service_ready', { service: serviceName, mode, port: servicePort }));

  cleanup.push(startEventConsumer(pool));
  cleanup.push(startOrderPoller(pool, 3000));
}

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('service_stop', { service: serviceName, signal });
  cleanup.forEach(fn => {
    try {
      fn();
    } catch {}
  });
  const finish = () =>
    pool
      .end()
      .catch(err => logger.warn('pool_end_failed', { error: err?.message }))
      .finally(() => process.exit(0));
  if (server) {
    server.close(finish);
  } else {
    finish();
  }
}

['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig as NodeJS.Signals, () => shutdown(sig)));

bootstrap().catch(err => {
  logger.error('service_error', { error: err?.message });
  shutdown('error');
});

