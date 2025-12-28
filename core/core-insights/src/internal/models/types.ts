export interface EngineSnapshot {
  name: string;
  cpu: number;
  ram: number;
  backlog: number;
  status?: string;
  ts: number;
  source: string;
}

export interface AgentEvent {
  engine: string;
  type: string;
  payload: any;
  ts: string;
}

export interface SummaryResult {
  engines: EngineSummary[];
  generatedAt: string;
}

export interface EngineSummary {
  name: string;
  health: 'healthy' | 'degraded' | 'unhealthy';
  cpuAvg: number;
  ramAvg: number;
  backlogAvg: number;
  trend: 'improving' | 'stable' | 'degrading';
  recommendations: string[];
  recentAgentStatus?: string;
}
