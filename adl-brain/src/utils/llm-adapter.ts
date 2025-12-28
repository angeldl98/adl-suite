import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { client, registry } from '../../libs/metrics';
import { createSecretsClient } from '../../libs/secrets-client';
import logger from './logger';

type LLMProvider = 'openai' | 'anthropic' | 'gemini';

interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LLMResult {
  provider: LLMProvider | 'none';
  model: string;
  content: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  durationMs: number;
  mock: boolean;
  error?: string;
}

const llmRequests = new client.Counter({
  name: 'brain_llm_requests_total',
  help: 'Solicitudes a LLM por proveedor/modelo/estado',
  labelNames: ['provider', 'model', 'status']
});

const llmTokens = new client.Counter({
  name: 'brain_llm_tokens_total',
  help: 'Tokens aproximados por proveedor y dirección',
  labelNames: ['provider', 'direction']
});

const llmDuration = new client.Histogram({
  name: 'brain_llm_duration_seconds',
  help: 'Latencia de llamadas LLM',
  labelNames: ['provider', 'model'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20]
});

registry.registerMetric(llmRequests);
registry.registerMetric(llmTokens);
registry.registerMetric(llmDuration);

const secrets = createSecretsClient();
const keyCache: Record<string, string | undefined> = {};

function estimateTokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4));
}

async function fetchKey(secretKey: string, envVar: string) {
  if (keyCache[secretKey]) return keyCache[secretKey];
  try {
    const val = await secrets.get(secretKey);
    if (val) {
      keyCache[secretKey] = val;
      return val;
    }
  } catch (err: any) {
    logger.warn('No se pudo leer secreto, usando fallback env', { secretKey, error: err?.message });
  }
  const envVal = process.env[envVar];
  if (envVal) keyCache[secretKey] = envVal;
  return envVal;
}

function logResult(result: LLMResult) {
  if (result.mock || result.provider === 'none') {
    logger.info('LLM mock response', { provider: result.provider, model: result.model, durationMs: result.durationMs });
    return;
  }
  llmRequests.inc({ provider: result.provider, model: result.model, status: result.error ? 'error' : 'ok' });
  llmTokens.inc({ provider: result.provider, direction: 'prompt' }, result.usage.promptTokens);
  llmTokens.inc({ provider: result.provider, direction: 'completion' }, result.usage.completionTokens);
  llmDuration.observe({ provider: result.provider, model: result.model }, result.durationMs / 1000);
  logger.info('LLM call', {
    provider: result.provider,
    model: result.model,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    durationMs: result.durationMs,
    mock: result.mock,
    error: result.error
  });
}

export class LLMAdapter {
  private async selectProvider(): Promise<{ provider: LLMProvider; key: string } | null> {
    const openaiKey = await fetchKey('openai.api_key', 'OPENAI_API_KEY');
    if (openaiKey) return { provider: 'openai', key: openaiKey };
    const anthropicKey = await fetchKey('anthropic.api_key', 'ANTHROPIC_API_KEY');
    if (anthropicKey) return { provider: 'anthropic', key: anthropicKey };
    const geminiKey = await fetchKey('gemini.api_key', 'GEMINI_API_KEY');
    if (geminiKey) return { provider: 'gemini', key: geminiKey };
    return null;
  }

  private buildFallback(message: string): LLMResult {
    return {
      provider: 'none',
      model: 'offline-mock',
      content: message,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      durationMs: 0,
      mock: true
    };
  }

  private async callOpenAI(key: string, messages: LLMMessage[], model = 'gpt-4o-mini', temperature = 0.3): Promise<LLMResult> {
    const started = Date.now();
    const clientOpenAI = new OpenAI({ apiKey: key });
    const response = await clientOpenAI.chat.completions.create({ model, messages, temperature });
    const content = response.choices?.[0]?.message?.content || '';
    const usage = response.usage || { prompt_tokens: estimateTokens(JSON.stringify(messages)), completion_tokens: estimateTokens(content) };
    const durationMs = Date.now() - started;
    return {
      provider: 'openai',
      model,
      content,
      usage: {
        promptTokens: usage.prompt_tokens || 0,
        completionTokens: usage.completion_tokens || 0,
        totalTokens: (usage as any).total_tokens || (usage.prompt_tokens || 0) + (usage.completion_tokens || 0)
      },
      durationMs,
      mock: false
    };
  }

  private async callAnthropic(key: string, messages: LLMMessage[], model = 'claude-3-5-haiku-20241022', temperature = 0.3): Promise<LLMResult> {
    const started = Date.now();
    const clientAnthropic = new Anthropic({ apiKey: key });
    const anthropicMessages = messages.map(m => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content
    }));
    const response = await clientAnthropic.messages.create({
      model,
      max_tokens: 1024,
      temperature,
      messages: anthropicMessages
    });
    const content = (response.content || []).map((c: any) => c?.text || '').join(' ').trim();
    const usage = response.usage || { input_tokens: estimateTokens(JSON.stringify(messages)), output_tokens: estimateTokens(content) };
    const durationMs = Date.now() - started;
    return {
      provider: 'anthropic',
      model,
      content,
      usage: {
        promptTokens: (usage as any).input_tokens || 0,
        completionTokens: (usage as any).output_tokens || 0,
        totalTokens: ((usage as any).input_tokens || 0) + ((usage as any).output_tokens || 0)
      },
      durationMs,
      mock: false
    };
  }

  private async callGemini(key: string, messages: LLMMessage[], model = 'gemini-1.5-flash', temperature = 0.3): Promise<LLMResult> {
    const started = Date.now();
    const genAI = new GoogleGenerativeAI(key);
    const prompt = messages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n');
    const gModel = genAI.getGenerativeModel({ model });
    const result = await gModel.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature }
    });
    const text = result.response?.text() || '';
    const usage = (result.response as any)?.usageMetadata || {};
    const durationMs = Date.now() - started;
    return {
      provider: 'gemini',
      model,
      content: text,
      usage: {
        promptTokens: usage.promptTokenCount || estimateTokens(prompt),
        completionTokens: usage.candidatesTokenCount || estimateTokens(text),
        totalTokens: usage.totalTokenCount || (usage.promptTokenCount || 0) + (usage.candidatesTokenCount || 0)
      },
      durationMs,
      mock: false
    };
  }

  private async generate(messages: LLMMessage[], opts?: { model?: string; temperature?: number; purpose?: string }): Promise<LLMResult> {
    const providerChoice = await this.selectProvider();
    if (!providerChoice) {
      const mock = this.buildFallback('LLM no configurado; usando respuesta mock.');
      logResult(mock);
      return mock;
    }

    try {
      let result: LLMResult;
      if (providerChoice.provider === 'openai') {
        result = await this.callOpenAI(providerChoice.key, messages, opts?.model || 'gpt-4o-mini', opts?.temperature ?? 0.3);
      } else if (providerChoice.provider === 'anthropic') {
        result = await this.callAnthropic(providerChoice.key, messages, opts?.model || 'claude-3-5-haiku-20241022', opts?.temperature ?? 0.3);
      } else {
        result = await this.callGemini(providerChoice.key, messages, opts?.model || 'gemini-1.5-flash', opts?.temperature ?? 0.3);
      }
      logResult(result);
      return result;
    } catch (err: any) {
      const fallback = this.buildFallback(`LLM error (${providerChoice.provider}): ${err?.message || 'unknown'}`);
      fallback.error = err?.message;
      logResult(fallback);
      return fallback;
    }
  }

  async proposeChanges(spec: any) {
    const messages: LLMMessage[] = [
      { role: 'system', content: 'Eres un asistente técnico que propone cambios seguros para despliegue en producción.' },
      { role: 'user', content: `Contexto: ${JSON.stringify(spec || {})}` }
    ];
    const result = await this.generate(messages, { purpose: 'propose_changes' });
    return {
      summary: result.content || 'Propuesta generada (mock)',
      files: spec?.files || [],
      services: spec?.services || [],
      pipelines: spec?.pipelines || [],
      suggestions: [
        'Revisar dependencias críticas antes de aplicar cambios',
        'Agregar pruebas unitarias y contract tests',
        'Validar configuraciones con el VerifierAgent'
      ],
      provider: result.provider,
      model: result.model,
      mock: result.mock
    };
  }

  async buildPlan(spec: any) {
    const messages: LLMMessage[] = [
      { role: 'system', content: 'Genera un plan de entrega breve y orientado a riesgos.' },
      { role: 'user', content: `Objetivo: ${spec?.goal || 'plan_generico'}` }
    ];
    const result = await this.generate(messages, { purpose: 'build_plan' });
    const steps = result.mock
      ? ['Analizar requerimientos', 'Enumerar riesgos', 'Generar plan de entrega', 'Validar con Verifier y Critic']
      : (result.content || '').split('\n').filter(Boolean).slice(0, 8);
    return {
      goal: spec?.goal || 'plan_generico',
      steps: steps.length ? steps : ['Analizar requerimientos', 'Enumerar riesgos', 'Generar plan de entrega', 'Validar con Verifier y Critic'],
      risks: ['Faltan validaciones de seguridad', 'Revisar límites de rendimiento'],
      suggestions: ['Sincronizar con Scheduler y Event Bus', 'Configurar alertas en Monitor'],
      provider: result.provider,
      model: result.model,
      mock: result.mock
    };
  }

  async summarize(texts: string[]) {
    const joined = (texts || []).slice(0, 10).join('\n');
    const messages: LLMMessage[] = [
      { role: 'system', content: 'Resume los puntos clave en español y de forma concisa.' },
      { role: 'user', content: joined }
    ];
    const result = await this.generate(messages, { purpose: 'summarize' });
    if (result.mock) return `Resumen interno (mock): ${joined.split('\n').slice(0, 2).join(' | ')}`;
    return result.content || 'Resumen no disponible';
  }
}

