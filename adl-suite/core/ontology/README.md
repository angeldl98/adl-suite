# Ontology (V3 Scaffold)

Define la ontología global de ADL Suite V3 (entidades, relaciones, validaciones).

Estado: scaffold-only, sin lógica de negocio. Se integrará con servicios existentes en futuras fases.

Componentes:
- `ontology.json`: ejemplo mínimo de entidades/relaciones.
- `src/models.ts`: tipos TypeScript que reflejan la ontología.
- `src/ontology-loader.ts`: loader y validaciones básicas (solo firmas).
- `api/openapi.yaml`: stub de endpoints de consulta/validación.
- `tests/`: placeholders de pruebas.

TODO:
- Implementar validaciones reales y versionado de ontología.
- Añadir sincronización con Knowledge Graph y Policy Engine.









