import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { pool } from './db/pool';
import { metricsEndpoint } from './lib/metrics';
import logger from './utils/logger';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { runReconciliation } from './services/reconcile';

const serviceName = 'reconciler';
const servicePort = Number(process.env.PORT) || 4315;

const app = express();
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
    const mismatches = await runReconciliation(client, portfolioId, inject);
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

app.listen(servicePort, () => logger.info(`${serviceName} listening on ${servicePort}`));

