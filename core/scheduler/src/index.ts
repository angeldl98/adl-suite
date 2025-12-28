import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import cron from 'node-cron';
import axios from 'axios';
import { z } from 'zod';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';

const app = express();
const logger = createLogger(serviceName);

const jobSchema = z.object({
  id: z.string(),
  cronExpr: z.string(),
  callbackUrl: z.string().url().optional(),
  dagId: z.string().optional(),
  payload: z.any().optional()
});

type Job = z.infer<typeof jobSchema>;
const jobs = new Map<string, Job>();

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.post('/jobs', (req, res) => {
  const parsed = jobSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_job', details: parsed.error.flatten() });
  const job = parsed.data;
  if (jobs.has(job.id)) return res.status(409).json({ error: 'exists' });
  jobs.set(job.id, job);
  cron.schedule(job.cronExpr, async () => {
    try {
      if (job.dagId) {
        await axios.post('http://core-dag:4211/dag/run/' + job.dagId, { source: 'scheduler', payload: job.payload, jobId: job.id });
      } else if (job.callbackUrl) {
        await axios.post(job.callbackUrl, { payload: job.payload, jobId: job.id });
      } else {
        throw new Error('No callback or dagId');
      }
      logger.info('Job executed', { jobId: job.id });
    } catch (err: any) {
      logger.error('Job callback failed', { jobId: job.id, error: err?.message });
      // Integration hook for monitor could be placed here
    }
  });
  res.status(201).json({ job });
});

app.get('/jobs', (_req, res) => res.json({ jobs: Array.from(jobs.values()) }));

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
