import client from 'prom-client';

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const scriptsRunTotal = new client.Counter({
  name: 'scripts_run_total',
  help: 'Total de ejecuciones de scripts ADL',
  registers: [registry]
});

export const scriptFailuresTotal = new client.Counter({
  name: 'script_failures_total',
  help: 'Total de fallos en scripts ADL',
  registers: [registry]
});

export const scriptStepDuration = new client.Histogram({
  name: 'script_step_duration_seconds',
  help: 'Duración por paso',
  labelNames: ['step'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [registry]
});

export const scriptRuntimeSeconds = new client.Histogram({
  name: 'script_runtime_seconds',
  help: 'Duración total del script',
  buckets: [0.1, 0.5, 1, 2, 5, 10, 20, 60, 120, 300],
  registers: [registry]
});

export function metricsEndpoint() {
  return async (_req: any, res: any) => {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  };
}

