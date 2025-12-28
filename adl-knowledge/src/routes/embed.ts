import { Router } from 'express';
import OpenAI from 'openai';
import { z } from 'zod';
import pool, { EMBEDDING_DIM, initDb } from '../db/pool';
import logger from '../utils/logger';
import { client, registry } from '../../libs/metrics';
import { createSecretsClient } from '../../libs/secrets-client';

const router = Router();
const schema = z.object({ id: z.string(), content: z.string().min(1) });
const secrets = createSecretsClient();

const embeddingsCounter = new client.Counter({
  name: 'knowledge_embeddings_total',
  help: 'Embeddings generadas por provider y estado',
  labelNames: ['provider', 'status']
});

const embeddingsDuration = new client.Histogram({
  name: 'knowledge_embeddings_duration_seconds',
  help: 'Latencia de generación de embeddings',
  labelNames: ['provider'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10]
});

const embeddingsTokens = new client.Counter({
  name: 'knowledge_embeddings_tokens_total',
  help: 'Tokens aproximados usados para embeddings',
  labelNames: ['provider', 'direction']
});

registry.registerMetric(embeddingsCounter);
registry.registerMetric(embeddingsDuration);
registry.registerMetric(embeddingsTokens);

function estimateTokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4));
}

async function getOpenAIKey() {
  try {
    const secret = await secrets.get('openai.api_key');
    if (secret) return secret;
  } catch (err: any) {
    logger.warn('No se pudo obtener key de core-secrets, usando env', { error: err?.message });
  }
  return process.env.OPENAI_API_KEY;
}

function buildOfflineEmbedding(content: string, dim: number) {
  const base = [...content].reduce((acc, c) => (acc + c.charCodeAt(0)) % 100000, 0);
  const arr: number[] = new Array(dim).fill(0).map((_, i) => ((base + i * 31) % 1000) / 1000);
  return arr;
}

router.post('/embed', async (req, res) => {
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'invalid_payload', details: parsed.error.flatten() });
  const { id, content } = parsed.data;

  await initDb();

  const model = process.env.OPENAI_EMBEDDINGS_MODEL || 'text-embedding-3-small';
  const providerKey = await getOpenAIKey();
  const provider = providerKey ? 'openai' : 'offline';
  const started = Date.now();

  try {
    let embedding: number[];
    let promptTokens = estimateTokens(content);
    if (provider === 'openai') {
      const openai = new OpenAI({ apiKey: providerKey });
      const response = await openai.embeddings.create({ model, input: content });
      embedding = response.data?.[0]?.embedding || [];
      const usage = response.usage;
      promptTokens = usage?.prompt_tokens || promptTokens;
      embeddingsTokens.inc({ provider, direction: 'prompt' }, promptTokens);
    } else {
      embedding = buildOfflineEmbedding(content, EMBEDDING_DIM);
      embeddingsTokens.inc({ provider, direction: 'prompt' }, promptTokens);
    }

    if (!embedding.length) {
      throw new Error('embedding_empty');
    }

    await pool.query(
      'INSERT INTO embeddings (id, content, embedding) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, embedding = EXCLUDED.embedding',
      [id, content, embedding]
    );

    const durationMs = Date.now() - started;
    embeddingsCounter.inc({ provider, status: 'ok' });
    embeddingsDuration.observe({ provider }, durationMs / 1000);

    res.json({ id, provider, model, dimension: embedding.length, mock: provider === 'offline' });
  } catch (err: any) {
    embeddingsCounter.inc({ provider, status: 'error' });
    logger.error('embed failed', { error: err?.message, provider });
    const status = err?.status === 429 ? 429 : 503;
    const code = err?.status === 429 ? 'rate_limited' : 'embed_failed';
    res.status(status).json({ error: code, provider, message: err?.message });
  }
});

export default router;
