import { Router } from 'express';
import { serviceName } from '../config';
const router = Router();
router.get('/', (_req, res) => res.json({ service: serviceName, description: 'Redis Streams event bus' }));
export default router;
