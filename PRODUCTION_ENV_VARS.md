# PRODUCTION_ENV_VARS

Variables requeridas para operar ADL Suite en producción. No incluyas secretos reales en el repo; carga los valores finales vía core-secrets (`/set`) y/o variables de entorno en el host/compose.

## LLM y Embeddings
- `OPENAI_API_KEY` (req, secreto) — API key OpenAI para chat/embeddings. Ej: `sk-...`
- `OPENAI_EMBEDDINGS_MODEL` (opt, por defecto `text-embedding-3-small`) — Modelo de embeddings.
- `EMBEDDING_DIM` (opt, por defecto `1536`) — Dimensión usada en pgvector para embeddings.
- `ANTHROPIC_API_KEY` (opt, secreto) — API key Anthropic. Ej: `sk-ant-...`
- `GEMINI_API_KEY` (opt, secreto) — API key Google Gemini. Ej: `AIza...`

## Dominios (usados por Caddy)
- `ADL_PRIMARY_DOMAIN` (req) — Dominio público landing. Ej: `adl.example.com`
- `ADL_DASHBOARD_DOMAIN` (req) — Dominio dashboard. Ej: `dashboard.adl.example.com`
- `ADL_API_DOMAIN` (req) — Dominio API/gateway. Ej: `api.adl.example.com`

## Seguridad y llaves
- `JWT_SECRET` (req, secreto) — Secreto fuerte para JWT. Ej: 64+ chars aleatorios.
- `ADMIN_TOKEN` (req en bootstrap, secreto) — Token admin inicial; reemplazar/deshabilitar en prod real.
- `ENCRYPTION_MASTER_KEY` (req, secreto) — Llave maestra para cifrado interno.
- `SECRET_MASTER_KEY` (req, secreto) — Llave de 32 chars para core-secrets (AES-256-GCM).
- `NODE_ENV` (req) — `production`.

## Datos y servicios
- `POSTGRES_URL` (req) — Conn string Postgres principal. Ej: `postgres://user:pass@host:5432/adl_core`
- `KNOWLEDGE_DATABASE_URL` (req) — Conn string para RAG. Ej: `postgres://user:pass@host:5432/adl_knowledge`
- `REDIS_URL` (req) — URL Redis. Ej: `redis://redis:6379`

## Gateway / internos
- `GATEWAY_API_KEY` (req) — API key para gateway.
- `SECRETS_URL` (req) — URL interno del servicio core-secrets. Ej: `http://core-secrets:4202`
- Puertos internos: `GATEWAY_PORT`, `BRAIN_PORT`, `EXECUTOR_PORT`, `MONITOR_PORT`, `KNOWLEDGE_PORT`, `WEB_PORT`, `SCHEDULER_PORT`, `SECRETS_PORT`, `PIPELINE_PORT` (solo red interna).

## Dónde almacenar secretos
1) Preferido: core-secrets (`POST /set { key, value }`):
   - `openai.api_key`, `anthropic.api_key`, `gemini.api_key`
   - `jwt.secret`, `encryption.master_key`, `admin.token`
   - `postgres.password` / `postgres.url`, `redis.url`
2) Fallback: variables de entorno en el host/compose.

## Notas de despliegue
- No expongas puertos de servicios directamente a internet; usa Caddy.
- Asegura `JWT_SECRET`, `ENCRYPTION_MASTER_KEY` y `SECRET_MASTER_KEY` generados con alta entropía.
- Sustituye placeholders antes de levantar prod.***

