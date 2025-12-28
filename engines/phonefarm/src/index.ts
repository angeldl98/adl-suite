import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';
import { registerAgent } from '../agent/agent';

const app = express();
const logger = createLogger(serviceName);
const agent = registerAgent({ engine: 'engine-phonefarm', autoscalerUrl: 'http://core-autoscaler:4313', observabilityUrl: 'http://core-observability:4312/log' });

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.post('/task', (req, res) => {
  const { payload } = req.body || {};
  res.json({ handledBy: serviceName, payload, status: 'accepted' });
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});


// Agent periodic health reporting
setInterval(async () => {
  try {
    const host = agent.snapshotHost();
    await agent.reportHealth({ ...host, backlog: 0, status: 'healthy' });
  } catch (err: any) {
    logger.warn('Agent health report failed', { error: err?.message });
  }
}, 15000);