import client from 'prom-client';

const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export { registry, client };

export function metricsEndpoint() {
  return async (_req: any, res: any) => {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  };
}

