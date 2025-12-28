import { Router } from 'express';
import { serviceName } from '../config';

const router = Router();
router.get('/', (_req, res) =>
  res.json({
    service: serviceName,
    description: 'OMS + riesgo + portfolio (fund-grade mínimo)',
    endpoints: ['/signals', '/orders', '/orders/:id', '/portfolio', '/prices', '/accounts', '/portfolios', '/risk/limits']
  })
);
export default router;
