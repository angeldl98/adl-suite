# Evolution Engine (V3 Scaffold)

Escanea el mundo, compara estados y ejecuta pruebas en sandbox para evolución continua.
Estado: scaffold-only, sin lógica de negocio.

Componentes:
- `src/world-scanner.ts`: define interfaz de escaneo externo.
- `src/comparator.ts`: compara estados y métricas.
- `src/sandbox.ts`: orquesta entornos de prueba.
- `src/auto-deploy.ts`: stub de despliegue automático (deshabilitado).
- `api/openapi.yaml`: endpoints de consulta (stub).
- `tests/`: placeholders.

TODO:
- Integrar señales de riesgo y límites de seguridad.
- Añadir conectores reales a orquestador/CI cuando se habilite.
