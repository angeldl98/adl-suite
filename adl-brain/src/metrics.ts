import { client, registry } from '../libs/metrics';

export const totalTasksProcessed = new client.Counter({
  name: 'brain_tasks_processed_total',
  help: 'Total de tareas procesadas por adl-brain',
  labelNames: ['status']
});

export const tasksByAgent = new client.Counter({
  name: 'brain_tasks_by_agent_total',
  help: 'Tareas manejadas por agente y estado',
  labelNames: ['agent', 'status']
});

export const agentFailures = new client.Counter({
  name: 'brain_agent_failures_total',
  help: 'Fallos por agente',
  labelNames: ['agent']
});

export const agentDuration = new client.Histogram({
  name: 'brain_agent_duration_seconds',
  help: 'Duración por agente',
  labelNames: ['agent'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10]
});

export const tasksQueued = new client.Gauge({
  name: 'brain_tasks_in_queue',
  help: 'Tareas pendientes en cola'
});

registry.registerMetric(totalTasksProcessed);
registry.registerMetric(tasksByAgent);
registry.registerMetric(agentFailures);
registry.registerMetric(agentDuration);
registry.registerMetric(tasksQueued);

export function setQueueLength(length: number) {
  tasksQueued.set(length);
}

