# Data Cloud (V3 Scaffold)

Objetivo: capa de datos unificada (warehouse, datalake, streams, feature-store, model-registry).
Estado: scaffold-only, sin conectores reales.

Componentes:
- Submódulos: `warehouse/`, `datalake/`, `streams/`, `feature-store/`, `model-registry/`.
- `src/data-cloud.ts`: interfaces de adaptadores.
- `api/openapi.yaml`: stub de endpoints de datos (pendiente por submódulo).
- `tests/`: placeholders.

TODO:
- Definir contratos de ingesta, catalogación y linaje.
- Añadir conectores reales a Postgres/object storage/event bus cuando se activen.









