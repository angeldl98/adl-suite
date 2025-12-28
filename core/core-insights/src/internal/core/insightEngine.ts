import { AgentEvent, EngineSnapshot, EngineSummary, SummaryResult } from '../models/types';

const MAX_HISTORY = 60;

export interface EngineHistory {
  name: string;
  snapshots: EngineSnapshot[];
  agentEvents: AgentEvent[];
  decisions: any[];
}

export function updateHistory(history: Record<string, EngineHistory>, snapshots: EngineSnapshot[], agents: AgentEvent[], decisions: any[]) {
  snapshots.forEach(s => {
    const h = history[s.name] || { name: s.name, snapshots: [], agentEvents: [], decisions: [] };
    h.snapshots.push(s);
    if (h.snapshots.length > MAX_HISTORY) h.snapshots.shift();
    history[s.name] = h;
  });
  agents.forEach(a => {
    const h = history[a.engine] || { name: a.engine, snapshots: [], agentEvents: [], decisions: [] };
    h.agentEvents.push(a);
    if (h.agentEvents.length > MAX_HISTORY) h.agentEvents.shift();
    history[a.engine] = h;
  });
  decisions.forEach(d => {
    const eng = d.engine || d.service || d.name;
    if (!eng) return;
    const h = history[eng] || { name: eng, snapshots: [], agentEvents: [], decisions: [] };
    h.decisions.push(d);
    if (h.decisions.length > MAX_HISTORY) h.decisions.shift();
    history[eng] = h;
  });
}

export function computeAnomalies(agents: AgentEvent[]): { engine: string; type: string; ts: string }[] {
  return agents
    .filter(a => a.type === 'agent.anomaly' || a.payload?.status === 'degraded')
    .map(a => ({ engine: a.engine, type: a.type, ts: a.ts }));
}

export function computeTrends(history: EngineHistory): 'improving' | 'stable' | 'degrading' {
  const backs = history.snapshots.map(s => s.backlog);
  if (backs.length < 2) return 'stable';
  const first = backs[0];
  const last = backs[backs.length - 1];
  if (last > first + 2) return 'degrading';
  if (last < first - 2) return 'improving';
  return 'stable';
}

export function perEngineView(history: EngineHistory) {
  const trend = computeTrends(history);
  const anomalies = history.agentEvents.filter(a => a.type === 'agent.anomaly' || a.payload?.status === 'degraded');
  const decisions = history.decisions;
  const summary = `Trend: ${trend}. Backlog recent: ${history.snapshots.slice(-3).map(s=>s.backlog).join(',') || 'n/a'}. Decisions: ${decisions.slice(-3).map(d=>d.action||d.type||'scale').join(',') || 'none'}.`;
  return { trend, anomalies, decisions, summary, snapshots: history.snapshots.slice(-20), agents: history.agentEvents.slice(-20) };
}

export function buildRecommendations(summary: SummaryResult): { recommendations: any[]; global: string } {
  const recs: any[] = [];
  let pressure = 0;
  summary.engines.forEach(e => {
    if (e.backlogAvg > 3 || e.cpuAvg > 85) {
      recs.push({ engine: e.name, action: 'scale_up', reason: 'backlog/cpu high', suggestion: 'raise max replicas or lower thresholds' });
      pressure++;
    } else if (e.cpuAvg < 25 && e.backlogAvg === 0) {
      recs.push({ engine: e.name, action: 'scale_down', reason: 'low utilization', suggestion: 'consider lowering min replicas' });
    } else {
      recs.push({ engine: e.name, action: 'keep', reason: 'within nominal range' });
    }
  });
  const global = pressure === 0 ? 'healthy' : (pressure > 2 ? 'under pressure' : 'slightly loaded');
  return { recommendations: recs, global };
}
