import { v4 as uuid } from 'uuid';

export type EventPayload = any;

export type EventMeta = {
  correlationId?: string;
  causationId?: string | null;
  traceId?: string;
  retryCount?: number;
};

export type Event = {
  id: string;
  topic: string;
  type: string;
  source: string;
  timestamp: string;
  payload: EventPayload;
  meta: EventMeta;
};

export function buildEvent(input: Partial<Event> & { topic: string; type: string; source: string; payload: any }): Event {
  return {
    id: input.id || uuid(),
    topic: input.topic,
    type: input.type,
    source: input.source,
    timestamp: new Date().toISOString(),
    payload: input.payload,
    meta: {
      correlationId: input.meta?.correlationId || uuid(),
      causationId: input.meta?.causationId || null,
      traceId: input.meta?.traceId || uuid(),
      retryCount: input.meta?.retryCount || 0
    }
  };
}
