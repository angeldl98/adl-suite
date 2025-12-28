import { Router } from 'express';

export function buildHealthRouter(getStatus: () => { connected: boolean; lastError?: string }) {
  const router = Router();
  router.get('/', (_req, res) => {
    const status = getStatus();
    if (!status.connected) return res.status(503).json({ status: 'unhealthy', reason: status.lastError || 'disconnected' });
    res.json({ status: 'ok' });
  });
  return router;
}

