import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { createLogger } from '../../libs/logging';
import { createHttpClient } from '../../libs/http-client';
import { validateScript } from '../types';
import { runScriptRuntime } from '../runtime';
import { saveScript, listScripts, loadScript } from '../storage';

const router = Router();
const logger = createLogger('core-adlscript');
const policyClient = createHttpClient('http://core-policy:4210', 5000);

router.post('/script/validate', (req, res) => {
  const parsed = validateScript(req.body || {});
  if (!parsed.success) return res.status(400).json({ valid: false, details: parsed.error.flatten() });
  res.json({ valid: true, script: parsed.data });
});

router.post('/script/register', async (req, res) => {
  const parsed = validateScript(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_script', details: parsed.error.flatten() });
  const id = (req.body && req.body.id) || parsed.data.name || uuid();
  try {
    const entry = await saveScript(id, parsed.data);
    res.status(201).json({ id, entry });
  } catch (err: any) {
    logger.error('No se pudo registrar script', { error: err?.message });
    res.status(500).json({ error: 'register_failed', message: err?.message });
  }
});

router.get('/script/list', async (_req, res) => {
  const scripts = await listScripts();
  res.json({ scripts });
});

router.get('/script/detail/:id', async (req, res) => {
  const script = await loadScript(req.params.id);
  if (!script) return res.status(404).json({ error: 'not_found' });
  res.json({ script });
});

router.post('/script/run', async (req, res) => {
  const { id, script, params } = req.body || {};
  try {
    try {
      const policyCtx = {
        service: 'core-adlscript',
        action: 'script.run',
        scriptId: id || script?.name,
        role: (req.headers['x-role'] as string) || 'service'
      };
      const decision = await policyClient.post('/policy/evaluate', { context: policyCtx });
      if (!decision.data?.allow) return res.status(403).json(decision.data);
    } catch (err: any) {
      logger.error('Policy check failed', { error: err?.message });
      return res.status(503).json({ error: 'policy_unavailable' });
    }
    let scriptDef = script;
    if (!scriptDef && id) {
      scriptDef = await loadScript(id);
      if (!scriptDef) return res.status(404).json({ error: 'script_not_found' });
    }
    const parsed = validateScript(scriptDef);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_script', details: parsed.error.flatten() });
    const correlationId = (req.headers['x-correlation-id'] as string) || undefined;
    const traceId = (req.headers['x-trace-id'] as string) || undefined;
    const result = await runScriptRuntime(parsed.data, { scriptId: id, params, correlationId, traceId });
    res.json({ result });
  } catch (err: any) {
    logger.error('Ejecución falló', { error: err?.message });
    res.status(500).json({ error: 'run_failed', message: err?.message });
  }
});

export default router;

