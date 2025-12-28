import fetch from 'node-fetch';
import { AgentEvent, EngineSnapshot, SummaryResult } from '../models/types';

type Severity = 'info' | 'warn' | 'critical';

interface Alert {
  engine: string;
  severity: Severity;
  type: string;
  message: string;
  ts: string;
}

interface Prediction {
  engine: string;
  backlogForecast: number;
  cpuTrend: 'up' | 'down' | 'flat';
  risk: 'low' | 'medium' | 'high';
  ts: string;
}

const alerts: Alert[] = [];
let predictions: Prediction[] = [];
const MAX_ALERTS = 100;

function sendLog(payload: any, traceId?: string) {
  const headers: any = { 'Content-Type': 'application/json' };
  if (traceId) headers['x-trace-id'] = traceId;
  fetch('http://core-observability:4312/log', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  }).catch(() => {});
}

function lastAgentTs(history: { agentEvents: AgentEvent[] }) {
  const ev = history.agentEvents?.slice(-1)[0];
  return ev ? Date.parse(ev.ts) : 0;
}

function slope(values: number[], times: number[]) {
  if (values.length < 2 || times.length < 2) return 0;
  const n = values.length;
  const x1 = times[n - 2], x2 = times[n - 1];
  const y1 = values[n - 2], y2 = values[n - 1];
  const dt = (x2 - x1) / 1000; // seconds
  if (dt <= 0) return 0;
  return (y2 - y1) / dt;
}

export function updateAlertsAndPredictions(
  summary: SummaryResult,
  history: Record<string, any>,
  agents: AgentEvent[],
  decisions: any[],
  traceId?: string
) {
  const now = Date.now();
  const newAlerts: Alert[] = [];

  summary.engines.forEach(e => {
    const hist = history[e.name];
    const lastSnap = hist?.snapshots?.slice(-1)[0] as EngineSnapshot | undefined;
    const lastTs = lastAgentTs(hist || { agentEvents: [] });
    if (lastSnap) {
      if (e.cpuAvg > 90) newAlerts.push(makeAlert(e.name, 'critical', 'cpu_high', 'CPU sustained >90%', now));
      else if (e.cpuAvg > 80) newAlerts.push(makeAlert(e.name, 'warn', 'cpu_warn', 'CPU >80%', now));
      if (e.backlogAvg > 5) newAlerts.push(makeAlert(e.name, 'warn', 'backlog_high', 'Backlog rising', now));
      if (e.health === 'degraded') newAlerts.push(makeAlert(e.name, 'warn', 'health_degraded', 'Engine health degraded', now));
    }
    if (lastTs && now - lastTs > 45_000) {
      newAlerts.push(makeAlert(e.name, 'warn', 'heartbeat_missing', 'Agent heartbeat missing >45s', now));
    }

    const engDecisions = decisions.filter(d => d.engine === e.name);
    if (engDecisions.length >= 4) {
      const last4 = engDecisions.slice(-4).map(d => d.action || d.type);
      const flaps = ['scale_up', 'scale_down'];
      const countFlap = last4.filter((v, i, arr) => i > 0 && v !== arr[i - 1] && flaps.includes(v)).length;
      if (countFlap >= 2) newAlerts.push(makeAlert(e.name, 'info', 'autoscaler_flap', 'Autoscaler flapping', now));
    }
  });

  newAlerts.forEach(a => {
    alerts.push(a);
    if (alerts.length > MAX_ALERTS) alerts.shift();
    sendLog({ type: 'alert', ...a }, traceId);
  });

  predictions = buildPredictions(summary, history);
  predictions.forEach(p => sendLog({ type: 'prediction', ...p }, traceId));
}

function makeAlert(engine: string, severity: Severity, type: string, message: string, now: number): Alert {
  return { engine, severity, type, message, ts: new Date(now).toISOString() };
}

function buildPredictions(summary: SummaryResult, history: Record<string, any>): Prediction[] {
  const preds: Prediction[] = [];
  summary.engines.forEach(e => {
    const hist = history[e.name];
    const snaps: EngineSnapshot[] = hist?.snapshots || [];
    const times = snaps.map(s => s.ts);
    const backlogs = snaps.map(s => s.backlog);
    const cpus = snaps.map(s => s.cpu);
    const backlogSlope = slope(backlogs, times);
    const cpuSlope = slope(cpus, times);
    const forecast = backlogs.length ? backlogs[backlogs.length - 1] + backlogSlope * 300 : 0;
    const cpuTrend: Prediction['cpuTrend'] = cpuSlope > 0.2 ? 'up' : (cpuSlope < -0.2 ? 'down' : 'flat');
    const risk: Prediction['risk'] = forecast > 5 || e.cpuAvg > 85 ? 'high' : (forecast > 2 || e.cpuAvg > 70 ? 'medium' : 'low');
    preds.push({ engine: e.name, backlogForecast: Number(forecast.toFixed(2)), cpuTrend, risk, ts: new Date().toISOString() });
  });
  return preds;
}

export function getAlerts() {
  return alerts.slice(-50);
}

export function getPredictions() {
  return predictions;
}

export function getEnginePrediction(name: string) {
  return predictions.find(p => p.engine === name);
}
