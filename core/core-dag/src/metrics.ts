import client from 'prom-client';

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const totalDagRuns = new client.Counter({
  name: 'dag_runs_total',
  help: 'Total DAG runs',
  registers: [registry]
});

export const dagRunDuration = new client.Histogram({
  name: 'dag_run_duration_seconds',
  help: 'DAG run duration in seconds',
  buckets: [0.5, 1, 2, 5, 10, 20, 60, 120, 300],
  registers: [registry]
});

export const dagNodeSuccess = new client.Counter({
  name: 'dag_node_success_total',
  help: 'Total successful node executions',
  registers: [registry]
});

export const dagNodeFailures = new client.Counter({
  name: 'dag_node_failures_total',
  help: 'Total failed node executions',
  registers: [registry]
});

export function metricsEndpoint() {
  return async (_req: any, res: any) => {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  };
}
