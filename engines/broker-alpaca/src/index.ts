import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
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

let connected = false;
let lastError: string | undefined;
let baseUrl = '';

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

  app.listen(servicePort, () => logger.info(`${serviceName} listening on port ${servicePort}`));

  startEventConsumer(pool);
  startOrderPoller(pool, 3000);
}

bootstrap().catch(err => {
  logger.error('bootstrap_failed', { error: err?.message });
  process.exit(1);
});

