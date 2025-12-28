import winston from 'winston';
import path from 'path';
import fs from 'fs';

export function createLogger(serviceName: string) {
  const logDir = '/opt/adl-suite/logs/service-logs';
  try { fs.mkdirSync(logDir, { recursive: true }); } catch (e) { /* ignore */ }
  return winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    defaultMeta: { service: serviceName },
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()
    ),
    transports: [
      new winston.transports.Console(),
      new winston.transports.File({ filename: path.join(logDir, `${serviceName}.log`), maxsize: 5 * 1024 * 1024, maxFiles: 3 })
    ]
  });
}
