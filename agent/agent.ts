import os from 'os';
import process from 'process';

type AgentEventType = 'health' | 'anomaly' | 'scale_up' | 'scale_down' | 'watchdog';

interface AgentOptions {
  engine: string;
  autoscalerUrl?: string;
  observabilityUrl?: string;
}

interface HealthPayload {
  cpu?: number;
  ram?: number;
  backlog?: number;
  latencyP95?: number;
  errorRate?: number;
  status?: 'healthy' | 'degraded' | 'unhealthy' | 'idle';
}

interface AnomalyPayload {
  type: string;
  details?: Record<string, any>;
}

const defaultAutoscaler = process.env.AUTOSCALER_URL || 'http://core-autoscaler:4313';
const defaultObservability = process.env.OBSERVABILITY_URL || 'http://core-observability:4312/log';

function nowIso() {
  return new Date().toISOString();
}

async function postJson(url: string, body: any) {
  const fetchFn: any = (global as any).fetch;
  if (!fetchFn) return;
  try {
    await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // silent
  }
}

export function registerAgent(opts: AgentOptions) {
  const autoscaler = opts.autoscalerUrl || defaultAutoscaler;
  const observability = opts.observabilityUrl || defaultObservability;

  async function emit(type: AgentEventType, payload: any) {
    const envelope = { engine: opts.engine, type: `agent.${type}`, payload, ts: nowIso() };
    await Promise.all([
      postJson(observability, envelope),
      postJson(`${autoscaler}/agent-event`, envelope),
    ]);
  }

  async function reportHealth(metrics: HealthPayload) {
    await emit('health', metrics);
  }

  async function reportAnomaly(anom: AnomalyPayload) {
    await emit('anomaly', anom);
  }

  async function requestScaleUp(reason: string, details: Record<string, any> = {}) {
    await emit('scale_up', { reason, ...details });
  }

  async function requestScaleDown(reason: string, details: Record<string, any> = {}) {
    await emit('scale_down', { reason, ...details });
  }

  function snapshotHost(): HealthPayload {
    const cpuLoad = os.loadavg()[0];
    const cores = os.cpus().length || 1;
    const cpu = Math.min(100, (cpuLoad / cores) * 100);
    const memUsed = process.memoryUsage().rss;
    const memTotal = os.totalmem();
    const ram = memTotal ? (memUsed / memTotal) * 100 : 0;
    return { cpu, ram };
  }

  return {
    reportHealth,
    reportAnomaly,
    requestScaleUp,
    requestScaleDown,
    snapshotHost,
  };
}
