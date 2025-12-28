import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { Server } from 'http';
import { pool } from './db/pool';
import { metricsEndpoint } from './lib/metrics';
import logger from './utils/logger';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { runReconciliation } from './services/reconcile';
import { loadSystemGenesis, ensureBaselineSnapshot } from './services/genesis';

const serviceName = 'reconciler';
const servicePort = Number(process.env.PORT) || 4315;
const mode = (process.env.MODE || 'http').toLowerCase();
const app = express();
let server: Server | null = null;
let shuttingDown = false;
let genesisTs: string | null = null;
let baseline: { ts: string; broker: string; cash: number; positions: Record<string, number> } | null = null;

function requireEnv(names: string[]) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) {
    logger.error('service_error', { reason: 'invalid_env', missing });
    process.exit(1);
  }
}

requireEnv(['PORT', 'MODE', 'TRADING_DATABASE_URL', 'EVENTBUS_URL', 'RECON_BROKER', 'ALPACA_KEY_ID', 'ALPACA_SECRET_KEY', 'ALPACA_BASE_URL']);

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);
app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.post('/reconcile/run', async (req, res) => {
  const portfolioId = req.body?.portfolio_id as string | undefined;
  const inject = Boolean(req.body?.inject_mismatch);
  if (!portfolioId) return res.status(400).json({ error: 'portfolio_id_required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const mismatches = await runReconciliation(client, portfolioId, inject, genesisTs, baseline);
    await client.query('COMMIT');
    res.json({ mismatches });
  } catch (err: any) {
    await client.query('ROLLBACK');
    logger.error('reconcile_failed', { error: err?.message });
    res.status(500).json({ error: 'reconcile_failed' });
  } finally {
    client.release();
  }
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('service_stop', { service: serviceName, signal });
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

async function bootstrap() {
  if (mode !== 'http') {
    logger.error('service_error', { reason: 'invalid_mode', mode });
    process.exit(1);
  }
  logger.info('service_start', { service: serviceName, mode, port: servicePort });
  const genesis = await loadSystemGenesis(pool);
  genesisTs = genesis.ts;
  baseline = await ensureBaselineSnapshot(pool, genesis.ts);
  logger.info('system_genesis_loaded', { ts: genesis.ts, baseline_ts: baseline.ts });
  server = app.listen(servicePort, () => logger.info('service_ready', { service: serviceName, mode, port: servicePort }));
}

['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig as NodeJS.Signals, () => shutdown(sig)));

bootstrap().catch(err => {
  logger.error('service_error', { error: err?.message });
  shutdown('error');
});

