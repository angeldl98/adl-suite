import { Router } from 'express';

const router = Router();
router.get('/', (_req, res) =>
  res.json({ service: 'reconciler', description: 'Broker-agnostic reconciliation skeleton', events: ['reconcile.*'] })
);

export default router;

