import { Router } from 'express';
import { buildSummary } from '../core/analyzer';
import { collectObservabilityStatus, collectAutoscalerState, readObservabilityLogs, toSnapshots } from '../data/collectors';
import { AgentEvent, SummaryResult } from '../models/types';
import { updateHistory, computeAnomalies, buildRecommendations, perEngineView } from '../core/insightEngine';
import { updateAlertsAndPredictions, getAlerts, getPredictions, getEnginePrediction } from '../core/alertManager';
import fetch from 'node-fetch';

const router = Router();

let cachedSummary: SummaryResult = { engines: [], generatedAt: new Date().toISOString() };
let history: Record<string, any> = {};
let cachedAnomalies: any[] = [];
let cachedRecommendations: { recommendations: any[]; global: string } = { recommendations: [], global: 'healthy' };
let cachedInsights: any = {};

router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'core-insights' }));

router.get('/summary', (_req, res) => {
  res.json(cachedSummary);
});

router.get('/insights', (req, res) => {
  res.json({ global: cachedRecommendations.global, anomalies: cachedAnomalies, insights: cachedInsights, generatedAt: cachedSummary.generatedAt });
  logInsight(req.headers['x-trace-id'] as string, { type: 'insight', scope: 'global', status: 'served', ts: new Date().toISOString() });
});

router.get('/engine/:name', (req, res) => {
  const name = req.params.name;
  const engine = cachedSummary.engines.find(e => e.name === name);
  const hist = history[name];
  if (!engine || !hist) return res.status(404).json({ error: 'not_found', message: `Engine ${name} not found` });
  const view = perEngineView(hist);
  res.json({ engine, trend: view.trend, anomalies: view.anomalies, decisions: view.decisions, summary: view.summary, snapshots: view.snapshots, agents: view.agents });
  logInsight(req.headers['x-trace-id'] as string, { type: 'insight', scope: 'engine', engine: name, status: 'served', ts: new Date().toISOString() });
});

router.get('/recommendations', (_req, res) => {
  res.json({ global: cachedRecommendations.global, recommendations: cachedRecommendations.recommendations });
  logInsight(_req.headers['x-trace-id'] as string, { type: 'insight', scope: 'recommendations', status: 'served', ts: new Date().toISOString() });
});

router.get('/alerts', (req, res) => {
  const items = getAlerts();
  res.json({ alerts: items });
  logInsight(req.headers['x-trace-id'] as string, { type: 'alert', scope: 'alerts', count: items.length, ts: new Date().toISOString() });
});

router.get('/predict', (req, res) => {
  const preds = getPredictions();
  res.json({ predictions: preds });
  logInsight(req.headers['x-trace-id'] as string, { type: 'prediction', scope: 'global', count: preds.length, ts: new Date().toISOString() });
});

router.get('/engine/:name/predict', (req, res) => {
  const pred = getEnginePrediction(req.params.name);
  if (!pred) return res.status(404).json({ error: 'not_found', message: `Prediction for ${req.params.name} not available` });
  res.json(pred);
  logInsight(req.headers['x-trace-id'] as string, { type: 'prediction', scope: 'engine', engine: req.params.name, ts: new Date().toISOString() });
});

export async function refreshSummary() {
  const obs = await collectObservabilityStatus();
  const auto = await collectAutoscalerState();
  const logs = await readObservabilityLogs(120);
  const agents = ([] as AgentEvent[]).concat(obs.agents || [], logs.filter((l: any) => (l.type || '').startsWith('agent')));
  const decisions = logs.filter((l: any) => ['scale_up', 'scale_down'].includes(l.action));

  const snapshots = toSnapshots(agents);

  Object.entries(auto as Record<string, any>).forEach(([name, st]) => {
    snapshots.push({
      name,
      cpu: st.cpu || 0,
      ram: st.ram || 0,
      backlog: st.backlog || 0,
      status: st.status || 'unknown',
      ts: Date.now(),
      source: 'autoscaler'
    });
  });

  cachedSummary = buildSummary(snapshots, agents);
  updateHistory(history, snapshots, agents, decisions);
  cachedAnomalies = computeAnomalies(agents);
  cachedRecommendations = buildRecommendations(cachedSummary);
  logInsight(undefined, { type: "insight", scope: "refresh", status: "ok", generatedAt: cachedSummary.generatedAt });
  cachedInsights = {
    engines: cachedSummary.engines.map(e => ({ name: e.name, trend: e.trend, health: e.health })),
    errorSignals: cachedAnomalies.length,
    generatedAt: cachedSummary.generatedAt
  };
  updateAlertsAndPredictions(cachedSummary, history, agents, decisions);

}
export default router;


async function logInsight(traceId: string | undefined, payload: any) {
  const headers: any = { "Content-Type": "application/json" };
  if (traceId) headers["x-trace-id"] = traceId;
  await fetch("http://core-observability:4312/log", {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  }).catch(() => {});
}