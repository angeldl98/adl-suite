import { Router } from 'express';
import { execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();
const execFileAsync = promisify(execFile);
const SANDBOX = '/opt/adl-suite/sandbox';
const ALLOWED_CMDS = ['ls', 'cat', 'echo'];
const RESOURCE_LIMITS = {
  timeout: 8000,
  maxBuffer: 512 * 1024,
  uid: 65534,
  gid: 65534
} as const;

const schema = z.object({
  cmd: z.string(),
  args: z.array(z.string()).optional(),
  timeoutMs: z.number().min(100).max(20000).optional()
});

router.post('/run', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { cmd, args = [], timeoutMs = 8000 } = parsed.data;
  if (!ALLOWED_CMDS.includes(cmd)) return res.status(400).json({ error: 'command_not_allowed', allowed: ALLOWED_CMDS });
  try {
    const safeCwd = SANDBOX;
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd: safeCwd,
      timeout: Math.min(timeoutMs, RESOURCE_LIMITS.timeout),
      maxBuffer: RESOURCE_LIMITS.maxBuffer,
      env: { PATH: '/usr/bin:/bin' },
      shell: false,
      uid: RESOURCE_LIMITS.uid,
      gid: RESOURCE_LIMITS.gid,
      killSignal: 'SIGKILL'
    });
    res.json({ stdout, stderr });
  } catch (err: any) {
    logger.error('Command failed', { error: err?.message, stderr: err?.stderr });
    res.status(500).json({ error: 'exec_failed', message: 'Execution error' });
  }
});

export default router;
