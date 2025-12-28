import { Router } from 'express';
import pool, { initDb } from '../db/pool';
import logger from '../utils/logger';
import { z } from 'zod';

const router = Router();
const schema = z.object({ embedding: z.array(z.number()).length(3), limit: z.number().min(1).max(20).optional() });

router.post('/query', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_embedding', details: parsed.error.flatten() });
  const { embedding, limit = 5 } = parsed.data;
  try {
    await initDb();
    const { rows } = await pool.query('SELECT id, content, embedding <-> $1::vector AS distance FROM embeddings ORDER BY embedding <-> $1::vector ASC LIMIT $2', [embedding, limit]);
    res.json({ results: rows });
  } catch (err: any) {
    logger.error('query failed', { error: err?.message });
    res.status(500).json({ error: 'query_failed' });
  }
});

export default router;
