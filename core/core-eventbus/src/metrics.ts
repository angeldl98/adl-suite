import client from 'prom-client';

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const publishedTotal = new client.Counter({
  name: 'eventbus_published_total',
  help: 'Total published events',
  registers: [registry]
});

export const consumedTotal = new client.Counter({
  name: 'eventbus_consumed_total',
  help: 'Total consumed events',
  registers: [registry]
});

export const dlqTotal = new client.Counter({
  name: 'eventbus_dlq_total',
  help: 'Total events moved to DLQ',
  registers: [registry]
});

export const publishDuration = new client.Histogram({
  name: 'eventbus_publish_duration_seconds',
  help: 'Publish duration seconds',
  buckets: [0.01, 0.05, 0.1, 0.2, 0.5, 1, 2],
  registers: [registry]
});

export function metricsEndpoint() {
  return async (_req: any, res: any) => {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  };
}
