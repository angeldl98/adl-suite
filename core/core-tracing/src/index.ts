import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const port = Number(process.env.PORT || 4311);
const TRACE_DIR = '/opt/adl-suite/logs/tracing';

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'core-tracing' }));

app.post('/span', async (req, res) => {
  const span = req.body || {};
  const traceId = span.traceId || uuidv4();
  const file = path.join(TRACE_DIR, `${traceId}.json`);
  await fs.ensureDir(TRACE_DIR);
  let existing: any[] = [];
  if (await fs.pathExists(file)) {
    existing = await fs.readJson(file).catch(() => []);
  }
  existing.push({ ...span, traceId, ts: span.ts || Date.now() });
  await fs.writeJson(file, existing, { spaces: 2 });
  res.json({ ok: true, traceId });
});

app.get('/view', async (req, res) => {
  const traceId = String(req.query.trace_id || req.query.traceId || '');
  if (!traceId) return res.status(400).json({ error: 'trace_id_required' });
  const file = path.join(TRACE_DIR, `${traceId}.json`);
  if (!(await fs.pathExists(file))) return res.status(404).json({ error: 'not_found' });
  const data = await fs.readJson(file).catch(() => []);
  res.json({ traceId, spans: data });
});

app.post('/new-trace', async (_req, res) => {
  const traceId = uuidv4();
  res.json({ traceId });
});

app.listen(port, () => {
  console.log(`core-tracing listening on ${port}`);
});
