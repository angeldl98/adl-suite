import { Router } from 'express';
import { z } from 'zod';
import { createTask, getTask, listDlqTasks } from '../db/tasks';
import { getContract } from '../contracts';

const router = Router();

const createSchema = z.object({
  type: z.string().min(1),
  payload: z.any().optional(),
  idempotency_key: z.string().min(1)
});

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  }
  const { type, payload, idempotency_key } = parsed.data;
  const contract = getContract(type);
  if (!contract) return res.status(400).json({ error: 'unknown_task_type' });

  try {
    contract.payloadSchema.parse(payload || {});
  } catch (err: any) {
    return res.status(400).json({ error: 'invalid_task_payload', message: err?.message });
  }

  try {
    const task = await createTask(type, payload || {}, idempotency_key);
    res.status(202).json({ task });
  } catch (err: any) {
    if (err?.message === 'idempotency_type_mismatch') {
      return res.status(409).json({ error: 'idempotency_type_mismatch' });
    }
    res.status(500).json({ error: 'task_create_failed', message: err?.message });
  }
});

router.get('/dlq/list', async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const tasks = await listDlqTasks(limit);
  res.json({ tasks });
});

router.get('/:id', async (req, res) => {
  const task = await getTask(req.params.id);
  if (!task) return res.status(404).json({ error: 'not_found' });
  res.json({ task });
});

export default router;

