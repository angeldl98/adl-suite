import { Router } from 'express';

export function buildInfoRouter(getStatus: () => { connected: boolean; baseUrl: string }) {
  const router = Router();
  router.get('/', (_req, res) => {
    const status = getStatus();
    res.json({ broker: 'alpaca', mode: 'paper', connected: status.connected, base_url: status.baseUrl });
  });
  return router;
}

