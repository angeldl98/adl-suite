import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import eventRouter from './routes/event';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { serviceName, servicePort } from './config';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from './metrics';
import fs from 'fs-extra';
import { Server } from 'http';

const app = express();
const logger = createLogger(serviceName);
const LOG_DIR = '/opt/adl-suite/logs/service-logs';
const mode = (process.env.MODE || 'http').toLowerCase();
let server: Server | null = null;
let shuttingDown = false;

function requireEnv(names: string[]) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) {
    logger.error('service_error', { reason: 'invalid_env', missing });
    process.exit(1);
  }
}

requireEnv(['PORT', 'MODE', 'REDIS_PASSWORD']);

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '2mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);
app.use('/', eventRouter);

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('service_stop', { service: serviceName, signal });
  server?.close(() => process.exit(0));
}

async function bootstrap() {
  if (mode !== 'http') {
    logger.error('service_error', { reason: 'invalid_mode', mode });
    process.exit(1);
  }
  logger.info('service_start', { service: serviceName, mode, port: servicePort });
  await fs.ensureDir(LOG_DIR);
  server = app.listen(servicePort, () => {
    logger.info('service_ready', { service: serviceName, mode, port: servicePort });
  });
}

['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig as NodeJS.Signals, () => shutdown(sig)));

bootstrap().catch(err => {
  logger.error('service_error', { error: err?.message });
  shutdown('error');
});
