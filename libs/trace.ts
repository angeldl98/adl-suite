import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export function traceMiddleware(req: Request, _res: Response, next: NextFunction) {
  const incoming = (req.headers['x-trace-id'] as string) || uuidv4();
  req.headers['x-trace-id'] = incoming;
  (req as any).traceId = incoming;
  next();
}

export function withTraceHeaders(headers: Record<string, string | undefined>, traceId?: string) {
  const tid = traceId || headers['x-trace-id'] || uuidv4();
  return { ...headers, 'x-trace-id': tid };
}
