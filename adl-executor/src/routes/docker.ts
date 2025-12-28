import { Router } from 'express';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();
const execFileAsync = promisify(execFile);
const ALLOWED_DOCKER_SUBCOMMANDS = ['ps', 'images', 'compose', 'stats'];
const schema = z.object({
  args: z.array(z.string())
});

router.post('/docker', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success || parsed.data.args.length === 0) {
    return res.status(400).json({ error: 'invalid_args', details: parsed.success ? undefined : parsed.error.flatten() });
  }
  const { args } = parsed.data;
  const sub = String(args[0]);
  if (!ALLOWED_DOCKER_SUBCOMMANDS.includes(sub)) {
    return res.status(400).json({ error: 'subcommand_not_allowed', allowed: ALLOWED_DOCKER_SUBCOMMANDS });
  }
  try {
    const { stdout, stderr } = await execFileAsync('docker', args, {
      timeout: 10000,
      maxBuffer: 512 * 1024,
      shell: false,
      killSignal: 'SIGKILL'
    });
    res.json({ stdout, stderr });
  } catch (err: any) {
    logger.error('docker wrapper failed', { error: err?.message, stderr: err?.stderr });
    res.status(500).json({ error: 'docker_failed', message: err?.message, stderr: err?.stderr });
  }
});

export default router;
