import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import tasksRouter from './routes/tasks';
import { assertSchemaPresent } from './db/pool';
import { mode, serviceName, servicePort, serviceVersion, nodeEnv } from './config';
import { runWorkerLoop } from './worker';
import './metrics';

const logger = createLogger(serviceName);

async function startHttp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: serviceName }));
  app.get('/info', (_req, res) =>
    res.json({
      service: serviceName,
      version: serviceVersion,
      env: nodeEnv,
      mode,
      timestamp: new Date().toISOString()
    })
  );
  app.get('/metrics', metricsEndpoint());
  app.use('/tasks', tasksRouter);
  app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName, mode }));

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error', { error: err?.message });
    res.status(500).json({ error: 'internal_error' });
  });

  app.listen(servicePort, () => {
    logger.info(serviceName + ' listening on port ' + servicePort, { mode });
  });
}

async function bootstrap() {
  await assertSchemaPresent();
  if (mode === 'http') {
    await startHttp();
  } else if (mode === 'worker') {
    await runWorkerLoop();
  } else {
    throw new Error('Invalid MODE');
  }
}

bootstrap().catch(err => {
  logger.error('brain_start_failed', { error: err?.message });
  process.exit(1);
});
