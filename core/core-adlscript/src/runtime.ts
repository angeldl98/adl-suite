import fs from 'fs-extra';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { Script, ScriptStep, validateScript } from './types';
import { scriptFailuresTotal, scriptRuntimeSeconds, scriptsRunTotal, scriptStepDuration } from './metrics';
import { publishEvent } from '../libs/eventbus-client';
import { createLogger } from '../libs/logging';
import { createHttpClient } from '../libs/http-client';
import { withRetry } from '../libs/retry';
import { dataDir, diagnosticsFile, maxRetries } from './config';

const logger = createLogger('core-adlscript');

const serviceMap: Record<string, string> = {
  brain: 'http://adl-brain:4001',
  'adl-brain': 'http://adl-brain:4001',
  executor: 'http://adl-executor:4002',
  pipeline: 'http://core-pipeline:4203',
  'core-pipeline': 'http://core-pipeline:4203',
  dag: 'http://core-dag:4211',
  'core-dag': 'http://core-dag:4211',
  policy: 'http://core-policy:4210',
  'core-policy': 'http://core-policy:4210',
  scheduler: 'http://core-scheduler:4201',
  'core-scheduler': 'http://core-scheduler:4201',
  eventbus: 'http://core-eventbus:4212',
  'core-eventbus': 'http://core-eventbus:4212',
  knowledge: 'http://adl-knowledge:4004',
  'adl-knowledge': 'http://adl-knowledge:4004',
  'engines.trading': 'http://engine-trading:4101',
  'engines.solvency': 'http://engine-solvency:4102',
  'engines.scraper': 'http://engine-scraper:4103',
  'engines.npl': 'http://engine-npl:4104',
  'engines.commerce': 'http://engine-commerce:4105',
  'engines.startups': 'http://engine-startups:4106',
  'engines.daas': 'http://engine-daas:4107',
  'engines.content': 'http://engine-content:4108',
  'engines.phonefarm': 'http://engine-phonefarm:4109'
};

const policyClient = createHttpClient(serviceMap['policy'], 5000);
const dagClient = createHttpClient(serviceMap['dag'], 8000);
const pipelineClient = createHttpClient(serviceMap['pipeline'], 8000);
const schedulerClient = createHttpClient(serviceMap['scheduler'], 8000);
const brainClient = createHttpClient(serviceMap['brain'], 8000);
const executorClient = createHttpClient(serviceMap['executor'], 8000);

type StepResult = { step: string; status: 'success' | 'failed'; output?: any; error?: string; startedAt: string; finishedAt: string };
type RunResult = { runId: string; scriptName: string; startedAt: string; finishedAt: string; status: 'completed' | 'failed'; steps: StepResult[]; correlationId: string; traceId: string };

function resolveServiceUrl(name?: string, explicit?: string) {
  if (explicit) return explicit;
  if (!name) return null;
  if (serviceMap[name]) return serviceMap[name];
  const normalized = name.replace(/\./g, '-');
  if (serviceMap[normalized]) return serviceMap[normalized];
  return `http://${normalized}`;
}

async function emitEvent(topic: string, type: string, payload: any, meta?: any) {
  try {
    await publishEvent(topic, type, payload, meta, 'core-adlscript');
  } catch (err: any) {
    logger.warn('No se pudo publicar evento', { topic, error: err?.message });
  }
}

async function enforcePolicy(context: any) {
  try {
    const decision = await policyClient.post('/policy/evaluate', { context });
    if (!decision.data?.allow) throw new Error('policy_denied');
    return decision.data;
  } catch (err: any) {
    throw new Error(err?.message || 'policy_error');
  }
}

function pickInput(step: ScriptStep, outputs: Record<string, any>) {
  if (step.inputFrom && outputs[step.inputFrom] !== undefined) return outputs[step.inputFrom];
  if (step.payloadFrom && outputs[step.payloadFrom] !== undefined) return outputs[step.payloadFrom];
  return step.params;
}

async function handleHttpCall(step: ScriptStep, input: any, correlationId: string, traceId: string) {
  const base = resolveServiceUrl(step.service, step.serviceUrl);
  if (!base || !step.endpoint) throw new Error('http_call_missing_target');
  const client = createHttpClient(base, step.timeoutMs || 8000);
  const method = (step.method || 'post').toLowerCase();
  const reqCfg: any = { url: step.endpoint, method, data: input ?? step.params, params: method === 'get' ? (step.params || input) : undefined, headers: { 'x-correlation-id': correlationId, 'x-trace-id': traceId } };
  const res = await withRetry(() => client.request(reqCfg), { retries: maxRetries, delayMs: 200 });
  return res.data;
}

async function handleBrainAgent(step: ScriptStep, input: any) {
  const payload = { type: step.agent || 'adlscript', payload: input ?? step.params };
  const res = await brainClient.post('/tasks', payload);
  return res.data;
}

async function handlePipeline(step: ScriptStep, input: any) {
  if (step.action === 'pipeline.run') {
    const name = step.pipeline || step.target || step.id;
    const res = await pipelineClient.post(`/pipelines/${name}/run`, { input });
    return res.data;
  }
  if (step.action === 'pipeline.register') {
    const def = step.params || { name: step.pipeline || step.id, steps: [] };
    const res = await pipelineClient.post('/pipelines', def);
    return res.data;
  }
  if (step.action === 'pipeline.store') {
    const target = step.target || 'default';
    const dir = path.join(dataDir, 'pipeline-outputs');
    await fs.ensureDir(dir);
    const file = path.join(dir, `${target}.json`);
    await fs.writeJSON(file, input ?? step.params ?? {}, { spaces: 2 });
    return { stored: true, file };
  }
  throw new Error('pipeline_action_not_supported');
}

async function handleDagRun(step: ScriptStep, input: any, correlationId: string) {
  const dagId = step.dagId || step.target || step.id;
  const res = await dagClient.post(`/dag/run/${dagId}`, { source: 'adlscript', payload: input, correlationId });
  return res.data;
}

async function handleEventPublish(step: ScriptStep, input: any, correlationId: string, traceId: string) {
  const topic = step.topic || 'adlscript.events';
  await emitEvent(topic, 'SCRIPT_EVENT', { topic, payload: input ?? step.params, step: step.id }, { correlationId, traceId });
  return { published: true, topic };
}

async function handleSchedule(step: ScriptStep, scriptId: string) {
  const cron = step.cron || step.params?.cron;
  if (!cron) throw new Error('cron_required');
  const callbackUrl = 'http://core-adlscript:4213/script/run';
  const jobId = `adlscript-${scriptId}-${step.id}`;
  const res = await schedulerClient.post('/jobs', { id: jobId, cronExpr: cron, callbackUrl, payload: { id: scriptId } });
  return res.data;
}

function handleTransform(step: ScriptStep, input: any) {
  const op = step.action.replace('transform.', '');
  if (op === 'pass') return input;
  if (op === 'pick' && Array.isArray(step.params)) {
    const out: any = {};
    step.params.forEach((k: string) => {
      if (input && input[k] !== undefined) out[k] = input[k];
    });
    return out;
  }
  if (op === 'merge' && step.params) {
    return { ...(input || {}), ...(step.params || {}) };
  }
  return input;
}

async function handleExecSandbox(step: ScriptStep, input: any) {
  const content = step.code || JSON.stringify(input ?? step.params ?? {}, null, 2);
  const file = `scripts/${Date.now()}-${step.id}.txt`;
  await executorClient.post('/executor/fs-write', { file, content });
  const res = await executorClient.post('/executor/run', { cmd: 'cat', args: [file] });
  return { file: `/opt/adl-suite/sandbox/${file}`, output: res.data };
}

async function handleEnforcePolicy(step: ScriptStep, correlationId: string) {
  const ctx = step.context || { service: 'core-adlscript', action: 'script.step', step: step.id };
  ctx.correlationId = correlationId;
  return enforcePolicy(ctx);
}

async function executeStep(step: ScriptStep, outputs: Record<string, any>, correlationId: string, traceId: string, scriptId: string) {
  const input = pickInput(step, outputs);
  switch (step.action) {
    case 'http.call':
      return handleHttpCall(step, input, correlationId, traceId);
    case 'brain.agent':
      return handleBrainAgent(step, input);
    case 'pipeline.run':
    case 'pipeline.register':
    case 'pipeline.store':
      return handlePipeline(step, input);
    case 'dag.run':
      return handleDagRun(step, input, correlationId);
    case 'eventbus.publish':
      return handleEventPublish(step, input, correlationId, traceId);
    case 'schedule.register':
      return handleSchedule(step, scriptId);
    case 'transform.pass':
    case 'transform.pick':
    case 'transform.merge':
      return handleTransform(step, input);
    case 'exec.sandbox':
      return handleExecSandbox(step, input);
    case 'enforce.policy':
      return handleEnforcePolicy(step, correlationId);
    default:
      if (step.action.startsWith('transform.')) return handleTransform(step, input);
      throw new Error(`action_not_supported:${step.action}`);
  }
}

function readySteps(steps: ScriptStep[], completed: Set<string>) {
  return steps.filter(
    s =>
      !completed.has(s.id) &&
      (!s.inputFrom || completed.has(s.inputFrom)) &&
      (!s.payloadFrom || completed.has(s.payloadFrom))
  );
}

async function writeDiagnostics(payload: any) {
  try {
    await fs.ensureDir(path.dirname(diagnosticsFile));
    await fs.writeJSON(diagnosticsFile, payload, { spaces: 2 });
  } catch (err) {
    logger.warn('No se pudo escribir diagnostics', { error: (err as any)?.message });
  }
}

export async function runScriptRuntime(script: Script, options: { scriptId?: string; params?: any; correlationId?: string; traceId?: string } = {}): Promise<RunResult> {
  const validation = validateScript(script);
  if (!validation.success) {
    throw new Error('invalid_script_definition');
  }
  const runId = uuid();
  const correlationId = options.correlationId || uuid();
  const traceId = options.traceId || uuid();
  const startedAt = new Date().toISOString();
  const outputs: Record<string, any> = {};
  if (options.params !== undefined) outputs['params'] = options.params;
  const completed = new Set<string>();
  const stepsResult: StepResult[] = [];
  const pending = [...script.steps];

  await emitEvent('script.started', 'SCRIPT_STARTED', { script: script.name, runId }, { correlationId, traceId });

  const runtimeTimer = scriptRuntimeSeconds.startTimer();
  while (pending.length > 0) {
    const ready = readySteps(pending, completed);
    if (ready.length === 0) {
      throw new Error('circular_or_missing_dependencies');
    }
    const readyIds = new Set(ready.map(r => r.id));
    let failedResult: RunResult | null = null;

    await Promise.all(
      ready.map(async step => {
        const stepTimer = scriptStepDuration.startTimer({ step: step.id });
        const stepStart = new Date().toISOString();
        try {
          await emitEvent('script.step.started', 'SCRIPT_STEP_STARTED', { step: step.id, runId, script: script.name }, { correlationId, traceId });
          const output = await withRetry(() => executeStep(step, outputs, correlationId, traceId, options.scriptId || script.name), {
            retries: maxRetries,
            delayMs: 200,
            factor: 2
          });
          outputs[step.id] = output;
          completed.add(step.id);
          const stepFinish = new Date().toISOString();
          const result: StepResult = { step: step.id, status: 'success', output, startedAt: stepStart, finishedAt: stepFinish };
          stepsResult.push(result);
          stepTimer();
          await emitEvent('script.step.completed', 'SCRIPT_STEP_COMPLETED', { step: step.id, runId, script: script.name, output }, { correlationId, traceId });
        } catch (err: any) {
          const stepFinish = new Date().toISOString();
          const result: StepResult = {
            step: step.id,
            status: 'failed',
            error: err?.message || 'step_failed',
            startedAt: stepStart,
            finishedAt: stepFinish
          };
          stepsResult.push(result);
          scriptFailuresTotal.inc();
          stepTimer();
          await emitEvent('script.failed', 'SCRIPT_FAILED', { script: script.name, runId, step: step.id, error: err?.message }, {
            correlationId,
            traceId
          });
          runtimeTimer();
          failedResult = {
            runId,
            scriptName: script.name,
            startedAt,
            finishedAt: new Date().toISOString(),
            status: 'failed',
            steps: stepsResult,
            correlationId,
            traceId
          };
          await writeDiagnostics({ lastRun: failedResult });
        }
      })
    );

    // remove processed steps
    pending.splice(
      0,
      pending.length,
      ...pending.filter(s => !readyIds.has(s.id))
    );

    if (failedResult) return failedResult;
  }
  const finishedAt = new Date().toISOString();
  runtimeTimer();
  scriptsRunTotal.inc();
  await emitEvent('script.completed', 'SCRIPT_COMPLETED', { script: script.name, runId, outputs }, { correlationId, traceId });
  const result: RunResult = { runId, scriptName: script.name, startedAt, finishedAt, status: 'completed', steps: stepsResult, correlationId, traceId };
  await writeDiagnostics({ lastRun: result });
  return result;
}

