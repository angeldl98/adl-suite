import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import client, { Registry, Gauge, Histogram, Counter } from 'prom-client';
import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const port = Number(process.env.PORT || 4310);
const registry = new Registry();
client.collectDefaultMetrics({ register: registry });

const serviceGauge = new Gauge({
  name: 'adl_service_health',
  help: 'Health status reported by services (1=ok,0=down)',
  labelNames: ['service']
});
const requestCounter = new Counter({
  name: 'adl_requests_total',
  help: 'Total requests reported',
  labelNames: ['service', 'status']
});
const latencyHist = new Histogram({
  name: 'adl_request_duration_ms',
  help: 'Request duration in ms',
  labelNames: ['service'],
  buckets: [10, 50, 100, 200, 500, 1000, 2000]
});
const backlogGauge = new Gauge({
  name: 'adl_queue_backlog',
  help: 'Backlog depth per service',
  labelNames: ['service']
});
registry.registerMetric(serviceGauge);
registry.registerMetric(requestCounter);
registry.registerMetric(latencyHist);
registry.registerMetric(backlogGauge);

const LOG_DIR = '/opt/adl-suite/logs/metrics';

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'core-metrics' }));

app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
});

app.post('/ingest', (req, res) => {
  const { service, status, duration_ms, backlog } = req.body || {};
  if (service && typeof status === 'string') {
    requestCounter.labels(service, status).inc();
    serviceGauge.labels(service).set(status === 'ok' ? 1 : 0);
  }
  if (service && typeof duration_ms === 'number') {
    latencyHist.labels(service).observe(duration_ms);
  }
  if (service && typeof backlog === 'number') {
    backlogGauge.labels(service).set(backlog);
  }
  res.json({ ok: true });
});

app.post('/push', async (req, res) => {
  const payload = req.body || {};
  const file = path.join(LOG_DIR, `push-${Date.now()}-${uuidv4()}.json`);
  await fs.ensureDir(LOG_DIR);
  await fs.writeJson(file, payload, { spaces: 2 }).catch(() => {});
  res.json({ ok: true });
});

app.listen(port, () => {
  console.log(`core-metrics listening on ${port}`);
});
