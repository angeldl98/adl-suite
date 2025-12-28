import { Router } from 'express';
import { dagSchema } from '../types';
import { loadDag, listDags, saveDag } from '../storage';
import { validateDagGraph } from '../validator';
import { listRuns, getRun, saveRun } from '../runStore';
import { runDag } from '../executor';
import { createLogger } from '../../libs/logging';
import { v4 as uuid } from 'uuid';

const router = Router();
const logger = createLogger('core-dag');

router.post('/dag/register', async (req, res) => {
  const parsed = dagSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_dag', details: parsed.error.flatten() });
  const dag = parsed.data;
  try {
    validateDagGraph(dag);
    await saveDag(dag);
    res.status(201).json({ dag });
  } catch (err: any) {
    return res.status(400).json({ error: 'invalid_dag', message: err?.message });
  }
});

router.get('/dag/list', async (_req, res) => {
  const dags = await listDags();
  res.json({ dags });
});

router.get('/dag/detail/:id', async (req, res) => {
  const dag = await loadDag(req.params.id);
  if (!dag) return res.status(404).json({ error: 'not_found' });
  res.json({ dag });
});

router.post('/dag/run/:id', async (req, res) => {
  const dag = await loadDag(req.params.id);
  if (!dag) return res.status(404).json({ error: 'not_found' });
  try {
    const run = await runDag(dag, req.body?.source || 'manual');
    res.json({ run });
  } catch (err: any) {
    logger.error('dag_run_failed', { dagId: dag.id, error: err?.message });
    res.status(500).json({ error: 'run_failed', message: err?.message });
  }
});

router.get('/dag/runs/:id', async (req, res) => {
  const runs = await listRuns(req.params.id);
  res.json({ runs });
});

router.get('/dag/run-status/:runId', async (req, res) => {
  const runId = req.params.runId;
  const dags = await listDags();
  for (const dag of dags) {
    const r = await getRun(dag.id, runId);
    if (r) return res.json({ run: r });
  }
  res.status(404).json({ error: 'not_found' });
});

// simple helper to create stub DAG quickly
router.post('/dag/register-quick', async (req, res) => {
  const id = req.body?.id || `quick-${uuid()}`;
  const dag = {
    id,
    name: req.body?.name || id,
    description: 'quick registered DAG',
    nodes: [
      { id: 'node1', type: 'extractor', service: 'core.pipeline', endpoint: '/health', next: [] }
    ]
  } as any;
  const parsed = dagSchema.safeParse(dag);
  if (!parsed.success) return res.status(400).json({ error: 'invalid_dag', details: parsed.error.flatten() });
  try {
    validateDagGraph(parsed.data);
    await saveDag(parsed.data);
    res.status(201).json({ dag: parsed.data });
  } catch (err: any) {
    res.status(400).json({ error: 'invalid_dag', message: err?.message });
  }
});

export default router;
