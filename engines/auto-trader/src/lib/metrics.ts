import client from 'prom-client';

const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const signalsDetected = new client.Counter({
  name: 'auto_trader_signals_detected_total',
  help: 'Signals detectadas'
});

export const signalsApproved = new client.Counter({
  name: 'auto_trader_signals_approved_total',
  help: 'Signals aprobadas'
});

export const ordersCreated = new client.Counter({
  name: 'auto_trader_orders_created_total',
  help: 'Órdenes enviadas por auto-trader'
});

export const pausesTriggered = new client.Counter({
  name: 'auto_trader_pauses_total',
  help: 'Pausas/circuit breakers activados'
});

registry.registerMetric(signalsDetected);
registry.registerMetric(signalsApproved);
registry.registerMetric(ordersCreated);
registry.registerMetric(pausesTriggered);

export function metricsEndpoint() {
  return async (_req: any, res: any) => {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  };
}

export { registry, client };

