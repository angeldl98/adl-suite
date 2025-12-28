import { Router } from 'express';

const router = Router();
router.get('/', (_req, res) => res.json({ service: 'broker-sim', description: 'Deterministic paper broker simulator' }));

export default router;

