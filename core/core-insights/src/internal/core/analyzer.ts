import { AgentEvent, EngineSnapshot, EngineSummary, SummaryResult } from '../models/types';

function average(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function trendFromBacklog(backlogs: number[]): 'improving' | 'stable' | 'degrading' {
  if (backlogs.length < 2) return 'stable';
  const first = backlogs[0];
  const last = backlogs[backlogs.length - 1];
  if (last > first + 2) return 'degrading';
  if (last < first - 2) return 'improving';
  return 'stable';
}

export function buildSummary(snapshots: EngineSnapshot[], agents: AgentEvent[]): SummaryResult {
  const byEngine: Record<string, EngineSnapshot[]> = {};
  snapshots.forEach(s => {
    byEngine[s.name] = byEngine[s.name] || [];
    byEngine[s.name].push(s);
  });

  const summaries: EngineSummary[] = Object.entries(byEngine).map(([name, snaps]) => {
    const cpuAvg = average(snaps.map(s => s.cpu));
    const ramAvg = average(snaps.map(s => s.ram));
    const backlogAvg = average(snaps.map(s => s.backlog));
    const trend = trendFromBacklog(snaps.map(s => s.backlog));
    const health: EngineSummary['health'] =
      backlogAvg > 5 || cpuAvg > 85 ? 'degraded' : 'healthy';
    const recommendations: string[] = [];
    if (backlogAvg > 3) recommendations.push('Consider scale up: backlog rising');
    if (cpuAvg > 85) recommendations.push('High CPU: tune autoscaler thresholds or add capacity');
    if (health === 'healthy' && backlogAvg === 0 && cpuAvg < 30) recommendations.push('Possible over-provision: allow scale down');
    const recentAgentStatus = agents.find(a => a.engine === name && a.type === 'agent.health')?.payload?.status;
    return { name, health, cpuAvg, ramAvg, backlogAvg, trend, recommendations, recentAgentStatus };
  });

  return { engines: summaries, generatedAt: new Date().toISOString() };
}
