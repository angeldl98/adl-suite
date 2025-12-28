import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import cron from 'node-cron';
import fs from 'fs-extra';
import path from 'path';
import { monitorContainers } from './jobs/containerMonitor';
import { runServiceChecks, ServiceState } from './jobs/serviceHealth';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';

const app = express();
const logger = createLogger(serviceName);
const METRICS_LOG = '/opt/adl-suite/logs/metrics.log';
const MONITOR_LOG_DIR = '/opt/adl-suite/logs/monitor';
let lastReport: any[] = [];
let lastServiceStatus: ServiceState[] = [];

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.get('/report', (_req, res) => res.json({ report: lastReport }));
app.get('/monitor/status', (_req, res) => res.json({ services: lastServiceStatus, containers: lastReport }));

cron.schedule('*/1 * * * *', async () => {
  lastReport = await monitorContainers();
  const line = JSON.stringify({ ts: Date.now(), report: lastReport });
  await fs.ensureDir(path.dirname(METRICS_LOG));
  await fs.appendFile(METRICS_LOG, line + '\n');

  lastServiceStatus = await runServiceChecks();
  await fs.ensureDir(MONITOR_LOG_DIR);
  await fs.writeJson(path.join(MONITOR_LOG_DIR, 'status.json'), { ts: new Date().toISOString(), services: lastServiceStatus }, { spaces: 2 });
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
