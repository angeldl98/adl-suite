import { Router } from 'express';
import { policySchema, EvaluationContext } from '../policyTypes';
import { addPolicy, deletePolicy, listPolicies, updatePolicy } from '../policyStore';
import { evaluatePolicies } from '../policyEvaluator';
import { createLogger } from '../../libs/logging';
import { listPolicies as listCache } from '../policyStore';

const router = Router();
const logger = createLogger('core-policy');

router.get('/policy/list', (_req, res) => {
  res.json({ policies: listPolicies() });
});

router.post('/policy/add', async (req, res) => {
  const parsed = policySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_policy', details: parsed.error.flatten() });
  const p = parsed.data;
  await addPolicy(p);
  res.status(201).json({ policy: p });
});

router.post('/policy/update', async (req, res) => {
  const parsed = policySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_policy', details: parsed.error.flatten() });
  const p = parsed.data;
  await updatePolicy(p.id, p);
  res.json({ policy: p });
});

router.post('/policy/delete', async (req, res) => {
  const id = String(req.body?.id || '');
  if (!id) return res.status(400).json({ error: 'invalid_id' });
  await deletePolicy(id);
  res.json({ ok: true });
});

router.post('/policy/evaluate', (req, res) => {
  const ctx = (req.body?.context || {}) as EvaluationContext;
  const policies = listCache();
  const result = evaluatePolicies(policies, ctx);
  logger.info('policy_decision', { ctx, result });
  if (!result.allow) return res.status(403).json(result);
  res.json(result);
});

export default router;
