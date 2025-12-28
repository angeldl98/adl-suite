import { Logger } from 'winston';

export type BrainTaskStatus = 'pending' | 'running' | 'completed' | 'failed';
export type AgentResultStatus = 'success' | 'fail' | 'warning';

export type BrainTask = {
  id: string;
  type: string;
  payload?: any;
  createdAt: number;
  status: BrainTaskStatus;
  attempts: number;
  correlationId: string;
  traceId: string;
  workflow: string[];
  currentStep?: number;
  history: AgentExecutionRecord[];
};

export type AgentContext = {
  correlationId: string;
  traceId: string;
  source?: string;
  metadata?: Record<string, any>;
};

export type AgentRequest = {
  task: BrainTask;
  context: AgentContext;
};

export type AgentResult = {
  agent: string;
  status: AgentResultStatus;
  output?: any;
  issues?: string[];
  suggestions?: string[];
  riskLevel?: 'low' | 'medium' | 'high';
  notes?: string;
};

export type AgentExecutionRecord = {
  agent: string;
  status: AgentResultStatus;
  startedAt: number;
  finishedAt: number;
  result: AgentResult;
};

export interface Agent {
  name: string;
  description: string;
  handleTask(req: AgentRequest): Promise<AgentResult>;
  preHook?(req: AgentRequest): Promise<void>;
  postHook?(req: AgentRequest, result: AgentResult): Promise<void>;
  run(req: AgentRequest): Promise<AgentResult>;
}

export abstract class BaseAgent implements Agent {
  name: string;
  description: string;
  protected logger: Logger;
  preHook?(req: AgentRequest): Promise<void>;
  postHook?(req: AgentRequest, result: AgentResult): Promise<void>;

  constructor(name: string, description: string, logger: Logger) {
    this.name = name;
    this.description = description;
    this.logger = logger;
  }

  async handleTask(_req: AgentRequest): Promise<AgentResult> {
    return { agent: this.name, status: 'success', output: {} };
  }

  async run(req: AgentRequest): Promise<AgentResult> {
    const startedAt = Date.now();
    const baseMeta = { agent: this.name, correlationId: req.context.correlationId, traceId: req.context.traceId };
    if (this.preHook) await this.preHook(req);
    try {
      const result = await this.handleTask(req);
      const merged: AgentResult = { ...result, agent: this.name, status: result.status || 'success' };
      if (this.postHook) await this.postHook(req, merged);
      this.logger.info('Agent completed', { ...baseMeta, status: merged.status, durationMs: Date.now() - startedAt });
      return merged;
    } catch (err: any) {
      const failure: AgentResult = {
        agent: this.name,
        status: 'fail',
        issues: [err?.message || 'agent_error'],
        output: null
      };
      this.logger.error('Agent failed', { ...baseMeta, error: err?.message, durationMs: Date.now() - startedAt });
      if (this.postHook) await this.postHook(req, failure);
      return failure;
    }
  }
}
