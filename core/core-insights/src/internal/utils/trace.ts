import { v4 as uuidv4 } from 'uuid';

export function traceHeaders(existing: Record<string, string> = {}) {
  const tid = existing['x-trace-id'] || uuidv4();
  return { ...existing, 'x-trace-id': tid };
}
