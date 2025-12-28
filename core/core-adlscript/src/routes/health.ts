import { Router } from 'express';
import { serviceName } from '../config';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', service: serviceName, timestamp: new Date().toISOString() });
});

export default router;

