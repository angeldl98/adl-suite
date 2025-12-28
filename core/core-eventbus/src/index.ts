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

const app = express();
const logger = createLogger(serviceName);
const LOG_DIR = '/opt/adl-suite/logs/service-logs';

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

(async () => {
  await fs.ensureDir(LOG_DIR);
  app.listen(servicePort, () => {
    logger.info(`${serviceName} listening on port ${servicePort}`);
  });
})();
