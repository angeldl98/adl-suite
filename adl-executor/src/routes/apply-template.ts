import { Router } from 'express';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();
const schema = z.object({
  template: z.string(),
  variables: z.record(z.any()).default({})
});

router.post('/apply-template', (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { template, variables } = parsed.data;
  try {
    const rendered = template.replace(/{{\s*([\w.-]+)\s*}}/g, (_match, key) => {
      const value = (variables as Record<string, any>)[key];
      return value !== undefined && value !== null ? String(value) : '';
    });
    res.json({ rendered });
  } catch (err: any) {
    logger.error('template render failed', { error: err?.message });
    res.status(500).json({ error: 'render_failed', message: err?.message });
  }
});

export default router;
