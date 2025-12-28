# RAG Pipeline - Producción

## Providers de embeddings
- Primario: OpenAI embeddings (modelo configurable vía `OPENAI_EMBEDDINGS_MODEL`, default `text-embedding-3-small`).
- API key: `openai.api_key` en core-secrets, fallback `OPENAI_API_KEY`.

## Comportamiento online vs offline
- Si hay API key → se generan embeddings reales y se persisten en pgvector.
- Si no hay API key → se usa embedding offline determinístico (mock) con la misma dimensión configurada.
- Errores de rate limit/timeouts retornan 429/503 sin crashear el servicio.

## Esquema de almacenamiento
- Tabla `embeddings` (pgvector) con dimensión `EMBEDDING_DIM` (default 1536).
- Upsert por `id`, guarda `content` y `embedding`.

## Métricas
- `knowledge_embeddings_total{provider,status}`
- `knowledge_embeddings_duration_seconds{provider}`
- `knowledge_embeddings_tokens_total{provider,direction}`

## Variables relevantes
- `OPENAI_API_KEY` (secreto) o `openai.api_key` en core-secrets.
- `OPENAI_EMBEDDINGS_MODEL` (opcional, default `text-embedding-3-small`).
- `EMBEDDING_DIM` (opcional, default `1536`).
- `KNOWLEDGE_DATABASE_URL` para Postgres/pgvector.

