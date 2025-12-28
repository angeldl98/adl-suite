# ADL Brain - Diseño (Agents 2.0)

## Rol
ADL Brain coordina tareas cognitivas, orquesta agentes especializados y conecta con Policy Engine, Event Bus, Scheduler, Pipeline y Engines.

## Componentes
- **Coordinator**: maneja cola in-memory, construye workflows, invoca agentes y publica eventos/diagnósticos.
- **Agents**: routing, planner, builder, verifier, critic, review, execution, deployment, memory. Builder puede proponer plantillas ADL-SCRIPT; Verifier valida ADL-SCRIPT vía core-adlscript; Critic revisa cobertura de policy/sandbox.
- **Event Bus**: publica `brain.tasks`, `brain.decisions`, `brain.errors`, `brain.deployments` y se suscribe a `engine.*`, `monitor.alerts`, `scheduler.events`.
- **Policy Engine**: chequeos previos a procesar tareas y acciones de deployment.
- **Knowledge**: opcional para ingest de resúmenes de memoria.
- **Observabilidad**: métricas Prometheus, logs JSON, `agents-status.json`, memorias en `/opt/adl-suite/data/brain-memory/`.
- **ADL-SCRIPT**: Brain expone `/brain/script/run` que delega en `core-adlscript`; agentes Builder/Verifier/Critic pueden proponer/validar/criticar scripts.

## Flujo base
1) `/tasks` crea tarea (policy check) y la encola.
2) Workflow por defecto: routing → planning → builder → verifier → critic → review → (deployment si deploy=true).
3) Cada paso registra métricas, logs y eventos. Fallos publican `brain.errors` y detienen el flujo.
4) `/tasks/next` procesa el siguiente item de la cola.
5) MemoryAgent corre periódicamente (cada 5 min) generando resúmenes internos.
6) Para scripts: Brain puede disparar `/brain/script/run` (policy check) → core-adlscript ejecuta DSL → eventos a Event Bus.

## Deployment paths
- `POST /brain/deploy/service`: build/deploy (dry-run por defecto) con policy check, comandos planeados y log en `/opt/adl-suite/logs/deployments/deployment.log`.
- `POST /brain/deploy/rollback`: rollback planeado.

## Datos y diagnósticos
- Cola in-memory (no persistente).
- Diagnóstico: `/opt/adl-suite/diagnostics/agents-status.json`.
- Memorias: `/opt/adl-suite/data/brain-memory/`.

## LLM Providers & Cost Logging
- Proveedores soportados: OpenAI (default), Anthropic, Gemini. Se elige el primero con key disponible (core-secrets > env).
- Keys esperadas en core-secrets: `openai.api_key`, `anthropic.api_key`, `gemini.api_key`. Fallback: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`.
- Logging por llamada: provider, modelo, tokens aprox in/out, duración, mock/error.
- Métricas Prometheus: `brain_llm_requests_total`, `brain_llm_tokens_total`, `brain_llm_duration_seconds`.
- Sin keys: el servicio arranca y responde con mock claro (sin llamadas externas).

## Extensibilidad / TODO
- Conectar LLM adapter real y RAG enriquecido.
- Persistir cola y runs de agentes para durabilidad.
- Expandir Verifier con suites de pruebas y escaneos de seguridad.
- Automatizar despliegues reales con aprobación y ventanas de mantenimiento.

