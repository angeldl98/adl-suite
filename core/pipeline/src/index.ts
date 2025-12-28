import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { serviceName, servicePort } from './config';

const app = express();
const logger = createLogger(serviceName);

const stepSchema = z.object({ id: z.string(), action: z.string(), config: z.record(z.any()).optional() });
const pipelineSchema = z.object({ name: z.string(), steps: z.array(stepSchema) });

 type Pipeline = z.infer<typeof pipelineSchema>;
 type RunRecord = { id: string; pipeline: string; status: 'running' | 'error' | 'done'; logs: any[] };

const pipelines = new Map<string, Pipeline>();
const runs = new Map<string, RunRecord>();

// default placeholders
pipelines.set('ingestion', { name: 'ingestion', steps: [{ id: 'fetch', action: 'http-fetch' }, { id: 'store', action: 'store-raw' }] });
pipelines.set('etl', { name: 'etl', steps: [{ id: 'extract', action: 'extract' }, { id: 'transform', action: 'transform' }, { id: 'load', action: 'load' }] });
pipelines.set('embeddings', { name: 'embeddings', steps: [{ id: 'chunk', action: 'chunk' }, { id: 'embed', action: 'embed' }, { id: 'index', action: 'index' }] });

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.post('/pipelines', (req, res) => {
  const parsed = pipelineSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_pipeline', details: parsed.error.flatten() });
  const p = parsed.data;
  pipelines.set(p.name, p);
  res.status(201).json({ pipeline: p });
});

async function runPipeline(pipeline: Pipeline) {
  const runId = uuid();
  const record: RunRecord = { id: runId, pipeline: pipeline.name, status: 'running', logs: [] };
  runs.set(runId, record);
  for (const step of pipeline.steps) {
    const start = Date.now();
    try {
      // Placeholder step execution
      await new Promise(res => setTimeout(res, 50));
      record.logs.push({ step: step.id, action: step.action, status: 'ok', durationMs: Date.now() - start });
    } catch (err: any) {
      record.status = 'error';
      record.logs.push({ step: step.id, action: step.action, status: 'error', error: err?.message });
      return record;
    }
  }
  record.status = 'done';
  return record;
}

app.post('/pipelines/:name/run', async (req, res) => {
  const pipeline = pipelines.get(req.params.name);
  if (!pipeline) return res.status(404).json({ error: 'not_found' });
  const result = await runPipeline(pipeline);
  res.json({ run: result });
});

app.get('/runs', (_req, res) => res.json({ runs: Array.from(runs.values()) }));
app.get('/pipelines', (_req, res) => res.json({ pipelines: Array.from(pipelines.values()) }));

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
