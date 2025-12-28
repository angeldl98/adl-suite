import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import healthRouter from './routes/health';
import infoRouter from './routes/info';
import { Coordinator } from './orchestrator/coordinator';
import { listServices, registerService } from './services/registry';
import { createLogger } from '../libs/logging';
import { metricsEndpoint } from '../libs/metrics';
import { createSecretsClient } from '../libs/secrets-client';
import { createHttpClient } from '../libs/http-client';
import { serviceName, servicePort } from './config';
import { publishEvent, subscribeToTopics } from '../libs/eventbus-client';
import { v4 as uuid } from 'uuid';

const app = express();
const logger = createLogger(serviceName);
const policyClient = createHttpClient('http://core-policy:4210', 5000);
const knowledgeClient = createHttpClient('http://adl-knowledge:4004', 8000);
const adlScriptClient = createHttpClient('http://core-adlscript:4213', 8000);
const coordinator = new Coordinator({ logger, policyClient, eventPublisher: publishEvent, knowledgeClient });
const secrets = createSecretsClient();

subscribeToTopics('adl-brain', 'brain-consumers', ['engine.*', 'monitor.alerts', 'scheduler.events']).catch(err => {
  logger.warn('No se pudo suscribir al eventbus', { error: err?.message });
});

setInterval(() => {
  coordinator.triggerMemorySweep().catch(err => logger.warn('Memory sweep falló', { error: err?.message }));
}, 5 * 60 * 1000);

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

app.get('/metrics', metricsEndpoint());
app.use('/health', healthRouter);
app.use('/info', infoRouter);

app.get('/services', (_req, res) => res.json({ services: listServices() }));
app.post('/services', (req, res) => {
  const { name, url, health } = req.body || {};
  if (!name || !url) return res.status(400).json({ error: 'invalid_service' });
  const updated = registerService({ name, url, health: health || '/health' });
  res.json({ services: updated });
});

app.post('/tasks', async (req, res) => {
  const { type, payload } = req.body || {};
  if (!type) return res.status(400).json({ error: 'invalid_task' });
  try {
    const ctx = { pipeline: type, role: (req.headers['x-role'] as string) || 'service', service: 'adl-brain' };
    const decision = await policyClient.post('/policy/evaluate', { context: ctx });
    if (!decision.data?.allow) return res.status(403).json(decision.data);
  } catch (err: any) {
    logger.error('Policy check failed', { error: err?.message });
    return res.status(503).json({ error: 'policy_unavailable' });
  }
  const task = coordinator.enqueue(type, payload);
  res.status(202).json({ task });
});

app.get('/tasks/next', async (_req, res) => {
  try {
    const policyCtx = { service: 'adl-brain', action: 'brain.process', pipeline: 'brain-flow', role: 'service' };
    const decision = await policyClient.post('/policy/evaluate', { context: policyCtx });
    if (!decision.data?.allow) return res.status(403).json(decision.data);
  } catch (err: any) {
    logger.error('Policy check failed', { error: err?.message });
    return res.status(503).json({ error: 'policy_unavailable' });
  }
  const processed = await coordinator.processNext();
  if (!processed.task) return res.status(204).end();
  res.json(processed);
});

app.get('/tasks/queue', (_req, res) => {
  res.json({ queue: coordinator.snapshot() });
});

app.get('/agents/status', (_req, res) => {
  res.json({ agents: coordinator.getAgentsActivity() });
});

app.post('/brain/script/run', async (req, res) => {
  const { id, script, params } = req.body || {};
  if (!id && !script) return res.status(400).json({ error: 'script_required' });
  try {
    const ctx = { service: 'adl-brain', action: 'brain.script.run', targetScript: id || script?.name, role: (req.headers['x-role'] as string) || 'service' };
    const decision = await policyClient.post('/policy/evaluate', { context: ctx });
    if (!decision.data?.allow) return res.status(403).json(decision.data);
  } catch (err: any) {
    logger.error('Policy check failed', { error: err?.message });
    return res.status(503).json({ error: 'policy_unavailable' });
  }

  const correlationId = (req.headers['x-correlation-id'] as string) || uuid();
  const traceId = (req.headers['x-trace-id'] as string) || uuid();
  try {
    const run = await adlScriptClient.post(
      '/script/run',
      { id, script, params },
      { headers: { 'x-correlation-id': correlationId, 'x-trace-id': traceId } }
    );
    await publishEvent('brain.scripts.executed', 'SCRIPT_RUN', { id: id || script?.name, correlationId, traceId }, { correlationId, traceId }, 'adl-brain');
    res.json(run.data || run);
  } catch (err: any) {
    logger.error('Script run failed', { error: err?.message });
    await publishEvent('brain.scripts.errors', 'SCRIPT_RUN_FAILED', { id: id || script?.name, error: err?.message, correlationId, traceId }, { correlationId, traceId }, 'adl-brain');
    res.status(500).json({ error: 'script_run_failed', message: err?.message });
  }
});

app.post('/brain/deploy/service', async (req, res) => {
  const { service, action, dryRun, tag } = req.body || {};
  if (!service) return res.status(400).json({ error: 'service_required' });
  const { task, results } = await coordinator.processAdhoc('deploy', { service, action: action || 'deploy', dryRun, tag, deploy: true });
  res.json({ task, results });
});

app.post('/brain/deploy/rollback', async (req, res) => {
  const { service, tag, dryRun } = req.body || {};
  if (!service) return res.status(400).json({ error: 'service_required' });
  const { task, results } = await coordinator.processAdhoc('deploy', { service, action: 'rollback', dryRun, tag, deploy: true });
  res.json({ task, results });
});

app.get('/secrets/:key', async (req, res) => {
  try {
    const val = await secrets.get(req.params.key);
    if (!val) return res.status(404).json({ error: 'not_found' });
    res.json({ key: req.params.key, value: val });
  } catch (err: any) {
    logger.error('Secrets fetch failed', { error: err?.message });
    res.status(500).json({ error: 'secrets_unavailable' });
  }
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: serviceName }));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err?.message });
  res.status(500).json({ error: 'internal_error' });
});

app.listen(servicePort, () => {
  logger.info(serviceName + ' listening on port ' + servicePort);
});
