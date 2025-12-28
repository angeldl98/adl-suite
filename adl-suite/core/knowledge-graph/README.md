# Knowledge Graph (V3 Scaffold)

Grafo de conocimiento para entidades y relaciones ADL V3.
Estado: scaffold-only, sin almacenamiento real.

Componentes:
- `src/schema.ts`: definiciones de nodos/aristas.
- `src/graph-api.ts`: operaciones CRUD (stub).
- `src/storage-adapter.ts`: interfaces para backends SQL/Neo4j-like.
- `api/openapi.yaml`: endpoints de consulta/ingesta (stub).
- `tests/`: placeholders.

TODO:
- Conectar a storage real (SQL/Neo4j) y cache.
- Añadir validaciones contra Ontology.
