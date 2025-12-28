import { Router } from 'express';
import os from 'os';
import { serviceName, servicePort } from '../config';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    service: serviceName,
    port: servicePort,
    hostname: os.hostname(),
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

export default router;

