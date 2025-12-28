import { AxiosInstance } from 'axios';
import { v4 as uuid } from 'uuid';
import { Agent, AgentExecutionRecord, AgentRequest, BrainTask } from './agent';
import { InMemoryQueue } from '../../libs/queue';
import {
  BuilderAgent,
  CriticAgent,
  DeploymentAgent,
  ExecutionAgent,
  MemoryAgent,
  PlanningAgent,
  ReviewAgent,
  RoutingAgent,
  VerifierAgent
} from './agents';
import { LLMAdapter } from '../utils/llm-adapter';
import { agentDuration, agentFailures, setQueueLength, tasksByAgent, totalTasksProcessed } from '../metrics';
import { writeAgentsStatus, AgentSnapshot } from '../utils/diagnostics';
import { publishEvent as publishEventFn } from '../../libs/eventbus-client';
import { createHttpClient } from '../../libs/http-client';
import { Logger } from 'winston';

type CoordinatorDeps = {
  logger: Logger;
  policyClient: AxiosInstance;
  eventPublisher?: typeof publishEventFn;
  knowledgeClient?: AxiosInstance;
};

export class Coordinator {
  private agents: Record<string, Agent> = {};
  private queue = new InMemoryQueue<BrainTask>();
  private logger: Logger;
  private policyClient: AxiosInstance;
  private eventPublisher?: typeof publishEventFn;
  private knowledgeClient?: AxiosInstance;
  private agentActivity: Record<string, AgentSnapshot> = {};

  constructor(deps: CoordinatorDeps) {
    this.logger = deps.logger;
    this.policyClient = deps.policyClient;
    this.eventPublisher = deps.eventPublisher;
    this.knowledgeClient = deps.knowledgeClient;
    this.registerDefaultAgents();
    setQueueLength(0);
  }

  private registerDefaultAgents() {
    const llm = new LLMAdapter();
    this.addAgent(new RoutingAgent(this.logger));
    this.addAgent(new PlanningAgent(this.logger, llm));
    this.addAgent(new BuilderAgent(this.logger, llm));
    this.addAgent(new ExecutionAgent(this.logger));
    this.addAgent(new VerifierAgent(this.logger));
    this.addAgent(new CriticAgent(this.logger));
    this.addAgent(new ReviewAgent(this.logger));
    this.addAgent(new DeploymentAgent(this.logger, { policyClient: this.policyClient }));
    this.addAgent(new MemoryAgent(this.logger, llm, { knowledgeClient: this.knowledgeClient || createHttpClient('http://adl-knowledge:4004', 10000) }));
  }

  addAgent(agent: Agent) {
    this.agents[agent.name] = agent;
    this.agentActivity[agent.name] = { name: agent.name, errors: 0 };
  }

  private createTask(type: string, payload?: any): BrainTask {
    const workflow = this.buildWorkflow(type, payload);
    return {
      id: uuid(),
      type,
      payload,
      createdAt: Date.now(),
      status: 'pending',
      attempts: 0,
      correlationId: payload?.correlationId || uuid(),
      traceId: payload?.traceId || uuid(),
      workflow,
      currentStep: 0,
      history: []
    };
  }

  private buildWorkflow(type: string, payload?: any): string[] {
    if (payload?.workflow && Array.isArray(payload.workflow) && payload.workflow.length) {
      return payload.workflow;
    }
    const workflow = ['routing', 'planner', 'builder', 'verifier', 'critic', 'review'];
    if (payload?.execute === true) workflow.splice(3, 0, 'executor');
    if (payload?.deploy === true || type === 'deploy') workflow.push('deployment');
    return workflow;
  }

  enqueue(type: string, payload?: any) {
    const task = this.createTask(type, payload);
    this.queue.enqueue(task);
    setQueueLength(this.queue.snapshot().length);
    this.publishEventSafe('brain.tasks', 'TASK_ENQUEUED', { id: task.id, type: task.type, correlationId: task.correlationId, traceId: task.traceId });
    this.flushDiagnostics(task);
    return task;
  }

  snapshot() {
    return this.queue.snapshot();
  }

  private nextTask() {
    const task = this.queue.dequeue();
    setQueueLength(this.queue.snapshot().length);
    return task;
  }

  async processNext() {
    const task = this.nextTask();
    if (!task) return { task: undefined, results: [] as AgentExecutionRecord[] };
    const results = await this.runWorkflow(task);
    return { task, results };
  }

  private async runWorkflow(task: BrainTask) {
    const records: AgentExecutionRecord[] = [];
    const context = { correlationId: task.correlationId, traceId: task.traceId };
    task.status = 'running';
    for (let idx = 0; idx < task.workflow.length; idx++) {
      task.currentStep = idx;
      const agentName = task.workflow[idx];
      const agent = this.agents[agentName];
      if (!agent) {
        this.logger.warn('Agente no encontrado', { agentName });
        continue;
      }
      const startedAt = Date.now();
      const result = await agent.run({ task, context });
      const finishedAt = Date.now();
      const record: AgentExecutionRecord = { agent: agentName, status: result.status, startedAt, finishedAt, result };
      records.push(record);
      task.history.push(record);
      tasksByAgent.inc({ agent: agentName, status: result.status });
      agentDuration.observe({ agent: agentName }, (finishedAt - startedAt) / 1000);
      if (result.status === 'fail') agentFailures.inc({ agent: agentName });
      this.agentActivity[agentName] = {
        name: agentName,
        lastRunAt: new Date(finishedAt).toISOString(),
        lastStatus: result.status,
        errors: (this.agentActivity[agentName]?.errors || 0) + (result.status === 'fail' ? 1 : 0)
      };
      await this.publishEventSafe('brain.decisions', 'AGENT_RESULT', {
        taskId: task.id,
        agent: agentName,
        status: result.status,
        output: result.output,
        issues: result.issues,
        correlationId: task.correlationId,
        traceId: task.traceId
      });
      if (result.status === 'fail') {
        await this.publishEventSafe('brain.errors', 'AGENT_FAILED', {
          taskId: task.id,
          agent: agentName,
          issues: result.issues,
          correlationId: task.correlationId,
          traceId: task.traceId
        });
      }
      if (agentName === 'deployment') {
        await this.publishEventSafe('brain.deployments', `DEPLOY_${result.status.toUpperCase()}`, {
          taskId: task.id,
          output: result.output,
          correlationId: task.correlationId,
          traceId: task.traceId
        });
      }
      if (result.status === 'fail') {
        task.status = 'failed';
        break;
      }
    }
    if (task.status !== 'failed') task.status = 'completed';
    totalTasksProcessed.inc({ status: task.status === 'completed' ? 'success' : 'fail' });
    this.flushDiagnostics(task);
    return records;
  }

  private async publishEventSafe(topic: string, type: string, payload: any) {
    if (!this.eventPublisher) return;
    try {
      await this.eventPublisher(topic, type, payload, { correlationId: payload?.correlationId, traceId: payload?.traceId }, 'adl-brain');
    } catch (err: any) {
      this.logger.warn('No se pudo publicar en eventbus', { topic, error: err?.message });
    }
  }

  private flushDiagnostics(task: BrainTask) {
    const agents = Object.values(this.agentActivity);
    writeAgentsStatus({
      updatedAt: new Date().toISOString(),
      queueLength: this.queue.snapshot().length,
      agents,
      lastTaskId: task.id
    });
  }

  async triggerMemorySweep() {
    const agent = this.agents['memory'];
    if (!agent) return;
    const task: BrainTask = {
      id: uuid(),
      type: 'memory-sweep',
      payload: {},
      createdAt: Date.now(),
      status: 'running',
      attempts: 1,
      correlationId: uuid(),
      traceId: uuid(),
      workflow: ['memory'],
      currentStep: 0,
      history: []
    };
    const req: AgentRequest = { task, context: { correlationId: task.correlationId, traceId: task.traceId } };
    await agent.run(req);
    this.agentActivity['memory'] = { name: 'memory', lastRunAt: new Date().toISOString(), lastStatus: 'success', errors: 0 };
    this.flushDiagnostics(task);
  }

  getAgentsActivity() {
    return this.agentActivity;
  }

  async processTaskNow(task: BrainTask) {
    return this.runWorkflow(task);
  }

  async processAdhoc(type: string, payload?: any) {
    const task = this.createTask(type, payload);
    const results = await this.runWorkflow(task);
    return { task, results };
  }
}
