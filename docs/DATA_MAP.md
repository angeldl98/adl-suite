# ADL Suite – Data Map

Fuente: Postgres `adl_core` (compose adl-infra) y evidencia de repos/servicios. Sin cambios aplicados.

## Bases de datos
- `adl_core` (principal; owner adl)
- `postgres`, `template0/1` (default)

## Esquemas y tablas clave

- **public**
  - `users` (core-auth): columnas `email`, `password_hash`, `role` (DEFAULT `user`), `plan`, timestamps.  
    - Productor: core-auth (migraciones 0001/0002/0003).  
    - Consumidor: adl-gateway (auth/policy headers), adl-web (auth flows).
  - `user_subscriptions` (adl-web migrations).  
  - `boe_subastas_raw`, `boe_subastas_docs`, `boe_subastas_pdfs`, `boe_subastas_public`, `boe_subastas` (boe pipelines).  
  - `subastas_boe`, `boe_normalization_runs` (normalizer tracking).

- **boe_prod**
  - `subastas_min`, `subastas_pro`, `subastas_risk`, `subastas_summary`, `subastas_docs`.  
    - Productor: adl-data-analyst (materialización), normalizer, scraper.  
    - Consumidor: adl-web (PRO views), adl-gateway `/api/boe`/`/api/subastas`.

- **boe_meta**
  - `analyst_runs`, `anomalies`, `job_locks`.  
    - Productor: adl-data-analyst / adl-brain (coord).

- **pharma_raw**
  - `documents`.  
    - Productor: adl-df-pharma-raw.

- **pharma_norm**
  - `desabastecimientos`, `medicamentos`.  
    - Productor: adl-df-pharma-normalizer.

- **pharma_prod**
  - `search_index`.  
    - Productor: adl-data-analyst (pharma materialización).  
    - Consumidor: adl-gateway `/api/pharma`.

- **pharma_meta**
  - `analyst_runs`, `anomalies`, `ingest_runs`, `job_locks`.  
    - Productor: analyst/ingest pipelines.

## Flujos de datos (productor → consumidor)
- Scraper BOE (`adl-boe-raw-scraper`) → public.boe_subastas_raw / docs/pdfs.
- Normalizer BOE (`adl-boe-normalizer`) → public.boe_subastas / boe_subastas_public.
- Analyst BOE (`adl-data-analyst`) → boe_prod.* (pro datasets), boe_meta.* (tracking).
- Gateway → lee boe_prod.* y pharma_* para exponer APIs; escribe poco (lecturas principalmente).
- Web → solo lectura vía gateway/API; inserta en user_subscriptions según migraciones.
- Auth → escribe/lee public.users; migrations aseguran defaults.
- Policy → puede leer configs locales; sin tablas propias vistas en DB.
- Brain/Executor/Knowledge/Monitor → principalmente orquestación/health; no se ven tablas propias en DB actual.

## Dependencias externas
- Redis: usado para caches/cola (gateway/policy/otros). No hay tablas; no expuesto.
- Secrets service (core-secrets): referenciado por brain; actualmente no resoluble (fallback a env/mocks).

## Observaciones
- Role default seguro (`user`) ya aplicado en DB.  
- Muchas tablas internas de Postgres omitidas.  
- Revisar permisos: UFW deniega 5432 externo; acceso solo interno.


