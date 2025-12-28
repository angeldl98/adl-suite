import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import runRouter from './routes/run';
import fsReadRouter from './routes/fs-read';
import fsWriteRouter from './routes/fs-write';
import dockerRouter from './routes/docker';
import templateRouter from './routes/apply-template';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';

const app = express();
const logger = createLogger(serviceName);

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);
app.use('/executor', runRouter);
app.use('/executor', fsReadRouter);
app.use('/executor', fsWriteRouter);
app.use('/executor', dockerRouter);
app.use('/executor', templateRouter);

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
