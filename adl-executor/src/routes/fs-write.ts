import { Router } from 'express';
import path from 'path';
import fs from 'fs-extra';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();
const SANDBOX = '/opt/adl-suite/sandbox';

const schema = z.object({
  file: z.string(),
  content: z.string().default('')
});

router.post('/fs-write', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { file, content } = parsed.data;
  const target = path.resolve(SANDBOX, file.replace(/^\//, ''));
  if (!target.startsWith(SANDBOX)) return res.status(400).json({ error: 'path_outside_sandbox' });
  try {
    await fs.ensureDir(path.dirname(target));
    await fs.writeFile(target, content, 'utf8');
    res.json({ path: target, bytes: Buffer.byteLength(content, 'utf8') });
  } catch (err: any) {
    logger.error('fs-write failed', { error: err?.message, target });
    res.status(500).json({ error: 'fs_write_failed', message: 'write_error' });
  }
});

export default router;
