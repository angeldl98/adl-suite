import { Router } from 'express';
import path from 'path';
import fs from 'fs-extra';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();
const SANDBOX = '/opt/adl-suite/sandbox';

const schema = z.object({
  file: z.string()
});

router.post('/fs-read', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { file } = parsed.data;
  const target = path.resolve(SANDBOX, file.replace(/^\//, ''));
  if (!target.startsWith(SANDBOX)) return res.status(400).json({ error: 'path_outside_sandbox' });
  try {
    const content = await fs.readFile(target, 'utf8');
    res.json({ path: target, content });
  } catch (err: any) {
    logger.error('fs-read failed', { error: err?.message, target });
    res.status(500).json({ error: 'fs_read_failed', message: 'read_error' });
  }
});

export default router;
