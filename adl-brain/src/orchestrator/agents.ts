import fs from 'fs';
import path from 'path';
import { exec as execCb } from 'child_process';
import { promisify } from 'util';
import { z } from 'zod';
import { AxiosInstance } from 'axios';
import { BaseAgent, AgentRequest, AgentResult } from './agent';
import { LLMAdapter } from '../utils/llm-adapter';
import { withRetry } from '../../libs/retry';
import { createHttpClient } from '../../libs/http-client';

const exec = promisify(execCb);
const adlScriptClient = createHttpClient('http://core-adlscript:4213', 8000);

const dagNodeSchema = z.object({
  id: z.string(),
  type: z.string(),
  service: z.string().optional(),
  endpoint: z.string().optional(),
  next: z.array(z.string()).default([])
});

const dagSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  nodes: z.array(dagNodeSchema).nonempty(),
  triggers: z.record(z.any()).optional()
});

const configSchema = z.object({}).passthrough();

export class RoutingAgent extends BaseAgent {
  constructor(logger: any) {
    super('routing', 'Selecciona el flujo de agentes adecuado', logger);
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const target = req.task.payload?.targetService || 'adl-executor';
    const priority = req.task.payload?.priority || 'normal';
    return {
      agent: this.name,
      status: 'success',
      output: { target, priority },
      suggestions: ['Alinear prioridad con Scheduler', 'Propagar traceId al Event Bus']
    };
  }
}

export class PlanningAgent extends BaseAgent {
  private llm: LLMAdapter;
  constructor(logger: any, llm: LLMAdapter) {
    super('planner', 'Genera planes de ejecución', logger);
    this.llm = llm;
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const plan = await this.llm.buildPlan(req.task.payload || {});
    return {
      agent: this.name,
      status: 'success',
      output: plan,
      suggestions: plan.suggestions
    };
  }
}

export class BuilderAgent extends BaseAgent {
  private llm: LLMAdapter;
  constructor(logger: any, llm: LLMAdapter) {
    super('builder', 'Genera o modifica artefactos (placeholder sin LLM externo)', logger);
    this.llm = llm;
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const payload = req.task.payload || {};
    if (payload.template === 'adlscript' || payload.adlscriptSpec) {
      const id = payload.adlscriptSpec?.id || payload.name || `script-${Date.now()}`;
      const script = {
        version: '1.0',
        name: payload.adlscriptSpec?.name || id,
        description: payload.adlscriptSpec?.description || 'Script generado por BuilderAgent',
        steps: payload.adlscriptSpec?.steps || [
          { id: 'fetch', action: 'http.call', service: 'engines.scraper', endpoint: '/health', method: 'GET' },
          { id: 'notify', action: 'eventbus.publish', topic: 'brain.scripts.executed', inputFrom: 'fetch' }
        ]
      };
      return { agent: this.name, status: 'success', output: { id, script }, suggestions: ['Validar con VerifierAgent antes de registrar'] };
    }
    const proposal = await this.llm.proposeChanges(payload);
    return { agent: this.name, status: 'success', output: proposal, suggestions: proposal.suggestions };
  }
}

export class ExecutionAgent extends BaseAgent {
  constructor(logger: any) {
    super('executor', 'Ejecuta acciones concretas o coordina con Executor', logger);
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const action = req.task.payload?.action || 'simulate';
    const result = { action, performed: action === 'simulate' ? 'dry-run' : 'executed' };
    return { agent: this.name, status: 'success', output: result };
  }
}

export class ReviewAgent extends BaseAgent {
  constructor(logger: any) {
    super('review', 'Revisa resultados y produce resúmenes', logger);
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const summary = {
      notes: 'Revisión básica completada',
      highlights: ['Validar métricas de desempeño', 'Planificar siguiente iteración']
    };
    return { agent: this.name, status: 'success', output: summary };
  }
}

export class CriticAgent extends BaseAgent {
  constructor(logger: any) {
    super('critic', 'Detecta riesgos y brechas en planes/resultados', logger);
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const issues: string[] = [];
    const suggestions: string[] = [];
    const payload = req.task.payload || {};
    const script = payload.script || payload.artifact;
    if (script?.steps?.length === 0) issues.push('Script sin pasos');
    if (script && !script.name) suggestions.push('Agregar nombre al script');
    if (script?.steps) {
      const hasPolicy = script.steps.some((s: any) => s.action === 'enforce.policy');
      if (!hasPolicy) suggestions.push('Agregar enforce.policy en puntos críticos');
      const hasSandbox = script.steps.some((s: any) => s.action === 'exec.sandbox');
      if (hasSandbox) suggestions.push('Verificar límites de sandbox en Executor');
    }
    if (!payload.tests) issues.push('Faltan pruebas declaradas');
    if (!payload.observability) suggestions.push('Agregar métricas y logs estructurados');
    if (!payload.security) issues.push('Faltan controles de seguridad/políticas');
    const riskLevel: AgentResult['riskLevel'] = issues.length > 1 ? 'high' : issues.length === 1 ? 'medium' : 'low';
    return {
      agent: this.name,
      status: issues.length ? 'warning' : 'success',
      issues,
      suggestions,
      riskLevel,
      output: { inspected: Object.keys(payload) }
    };
  }
}

export class VerifierAgent extends BaseAgent {
  constructor(logger: any) {
    super('verifier', 'Valida artefactos (código, DAGs, configuraciones)', logger);
  }

  private async verifyCode(pathToCheck?: string) {
    if (!pathToCheck || !fs.existsSync(pathToCheck)) return { ok: false, message: 'Ruta no encontrada' };
    try {
      await exec(`cd ${pathToCheck} && npm run build --if-present -- --noEmit`, { timeout: 12000 });
      return { ok: true, message: 'build/noEmit OK' };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'fallo build' };
    }
  }

  private verifyDag(artifact: any) {
    try {
      const parsed = dagSchema.parse(artifact);
      const ids = new Set<string>();
      parsed.nodes.forEach(n => {
        if (ids.has(n.id)) throw new Error(`Nodo duplicado ${n.id}`);
        ids.add(n.id);
        n.next?.forEach(next => {
          if (!parsed.nodes.find(m => m.id === next)) throw new Error(`Referencia inválida ${next}`);
        });
      });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'DAG inválido' };
    }
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const payload = req.task.payload || {};
    const artifactType = payload.artifactType || 'config';
    const issues: string[] = [];
    const suggestions: string[] = [];
    let output: any = {};

    if (artifactType === 'code') {
      const codeCheck = await this.verifyCode(payload.path);
      if (!codeCheck.ok) issues.push(codeCheck.message);
      output = { codeCheck };
    } else if (artifactType === 'dag' || artifactType === 'pipeline') {
      const dagCheck = this.verifyDag(payload.artifact || payload.definition);
      if (!dagCheck.ok) issues.push(dagCheck.message || 'dag_invalid');
      output = { dagCheck };
      suggestions.push('Validar nuevamente con core-dag antes de ejecutar');
    } else if (artifactType === 'adlscript') {
      try {
        const body = payload.artifact || payload.script || {};
        const validation = await adlScriptClient.post('/script/validate', body);
        output = { validation: validation.data };
        if (!validation.data?.valid) issues.push('adlscript_invalid');
      } catch (err: any) {
        issues.push('adlscript_validation_failed');
        output = { error: err?.message };
      }
    } else {
      const configCheck = configSchema.safeParse(payload.artifact || payload.config);
      if (!configCheck.success) issues.push('config_invalid');
      output = { configCheck: configCheck.success };
    }

    const status: AgentResult['status'] = issues.length ? 'warning' : 'success';
    return { agent: this.name, status, issues, suggestions, output };
  }
}

type DeploymentAgentOptions = {
  policyClient?: AxiosInstance;
  deploymentLogDir?: string;
  executorClient?: AxiosInstance;
};

export class DeploymentAgent extends BaseAgent {
  private policyClient?: AxiosInstance;
  private deploymentLogDir: string;
  private executorClient: AxiosInstance;

  constructor(logger: any, opts: DeploymentAgentOptions = {}) {
    super('deployment', 'Gestiona build/deploy/rollback', logger);
    this.policyClient = opts.policyClient;
    this.deploymentLogDir = opts.deploymentLogDir || '/opt/adl-suite/logs/deployments';
    this.executorClient = opts.executorClient || createHttpClient('http://adl-executor:4002', 60000);
    fs.mkdirSync(this.deploymentLogDir, { recursive: true });
  }

  private logDeployment(entry: any) {
    const file = path.join(this.deploymentLogDir, 'deployment.log');
    try {
      fs.appendFileSync(file, JSON.stringify(entry) + '\n');
    } catch (err) {
      // ignoramos errores de log
    }
  }

  private async checkPolicy(service: string, action: string) {
    if (!this.policyClient) return true;
    const ctx = { service: 'adl-brain', targetService: service, action: `deploy:${action}` };
    try {
      const res = await this.policyClient.post('/policy/evaluate', { context: ctx });
      return Boolean(res.data?.allow);
    } catch (err) {
      this.logger.warn('Policy engine no disponible para despliegue', { service, action });
      return false;
    }
  }

  private planCommands(service: string, action: string, tag?: string) {
    if (action === 'rollback') {
      return [`cd /opt/adl-suite && echo "rollback ${service} to ${tag || 'previous'}"`];
    }
    const cmds = [`cd /opt/adl-suite && docker compose build ${service}`];
    cmds.push(`cd /opt/adl-suite && docker compose up -d ${service}`);
    return cmds;
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const payload = req.task.payload || {};
    const service = payload.service;
    const action = payload.action || 'deploy';
    const dryRun = payload.dryRun !== false;
    const tag = payload.tag;

    if (!service) return { agent: this.name, status: 'fail', issues: ['service_required'] };

    const allowed = await this.checkPolicy(service, action);
    if (!allowed) return { agent: this.name, status: 'fail', issues: ['policy_denied'] };

    const commands = this.planCommands(service, action, tag);
    const entry = {
      ts: new Date().toISOString(),
      service,
      action,
      dryRun,
      commands,
      correlationId: req.context.correlationId,
      traceId: req.context.traceId
    };
    this.logDeployment(entry);

    if (dryRun) {
      return { agent: this.name, status: 'success', output: { commands, dryRun: true }, suggestions: ['Ejecutar en modo no-dry cuando esté aprobado'] };
    }

    try {
      for (const cmd of commands) {
        await withRetry(async () => exec(cmd, { timeout: 60000 }), { retries: 1, delayMs: 500 });
      }
      return { agent: this.name, status: 'success', output: { commands, dryRun: false } };
    } catch (err: any) {
      this.logDeployment({ ...entry, error: err?.message });
      return { agent: this.name, status: 'fail', issues: ['deploy_failed'], output: { error: err?.message } };
    }
  }
}

type MemoryAgentOptions = {
  knowledgeClient?: AxiosInstance;
};

export class MemoryAgent extends BaseAgent {
  private llm: LLMAdapter;
  private knowledgeClient?: AxiosInstance;
  private memoryDir = '/opt/adl-suite/data/brain-memory';

  constructor(logger: any, llm: LLMAdapter, opts: MemoryAgentOptions = {}) {
    super('memory', 'Resume patrones y aprendizajes internos', logger);
    this.llm = llm;
    this.knowledgeClient = opts.knowledgeClient;
    fs.mkdirSync(this.memoryDir, { recursive: true });
  }

  private safeRead(file: string) {
    try {
      if (fs.existsSync(file)) return fs.readFileSync(file, 'utf-8');
    } catch (err) {
      this.logger.warn('No se pudo leer archivo para memoria', { file, error: (err as any)?.message });
    }
    return '';
  }

  private async maybeIngest(text: string) {
    if (!this.knowledgeClient) return;
    try {
      await this.knowledgeClient.post('/knowledge/ingest', { source: 'brain-memory', content: text });
    } catch (err) {
      this.logger.warn('Ingest falló (opcional)', { error: (err as any)?.message });
    }
  }

  async handleTask(req: AgentRequest): Promise<AgentResult> {
    const diagnostics = [
      this.safeRead('/opt/adl-suite/diagnostics/eventbus-status.json'),
      this.safeRead('/opt/adl-suite/diagnostics/dag-status.json')
    ].filter(Boolean);
    const logs = this.safeRead('/opt/adl-suite/logs/service-logs/adl-brain.log');
    const summary = await this.llm.summarize([...diagnostics, logs].filter(Boolean));

    const payload = {
      createdAt: new Date().toISOString(),
      correlationId: req.context.correlationId,
      traceId: req.context.traceId,
      summary,
      diagnosticsCount: diagnostics.length
    };
    const file = path.join(this.memoryDir, `memory-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(payload, null, 2));
    await this.maybeIngest(summary);

    return { agent: this.name, status: 'success', output: { file, summary } };
  }
}

