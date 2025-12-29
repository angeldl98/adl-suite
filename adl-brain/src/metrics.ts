import { client, registry } from '../libs/metrics';

export const tasksTotal = new client.Counter({
  name: 'tasks_total',
  help: 'Total de tareas procesadas',
  labelNames: ['status', 'type']
});

export const taskLatencySeconds = new client.Histogram({
  name: 'task_latency_seconds',
  help: 'Latencia por tipo de tarea',
  labelNames: ['type'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 60]
});

export const dlqSize = new client.Gauge({
  name: 'dlq_size',
  help: 'Cantidad de tareas en DLQ'
});

registry.registerMetric(tasksTotal);
registry.registerMetric(taskLatencySeconds);
registry.registerMetric(dlqSize);

export function recordDone(type: string, durationSeconds: number) {
  tasksTotal.inc({ status: 'done', type });
  taskLatencySeconds.observe({ type }, durationSeconds);
}

export function recordRetry(type: string) {
  tasksTotal.inc({ status: 'retry', type });
}

export function recordDlq(type: string) {
  tasksTotal.inc({ status: 'dlq', type });
}

export function setDlqGauge(count: number) {
  dlqSize.set(count);
}

