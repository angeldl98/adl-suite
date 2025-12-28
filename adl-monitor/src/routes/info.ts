import { Router } from 'express';
import os from 'os';
import { serviceName, serviceVersion, nodeEnv } from '../config';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    service: serviceName,
    version: serviceVersion,
    env: nodeEnv,
    uptime: process.uptime(),
    hostname: os.hostname(),
    timestamp: new Date().toISOString()
  });
});

export default router;
