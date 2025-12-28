# Executor Security Notes (Phase 2)

- Sandbox de archivos: `/opt/adl-suite/sandbox` (bind mount en docker-compose). Todas las rutas de fs-read/fs-write se resuelven dentro de este directorio.
- Comandos permitidos (whitelist): `ls`, `cat`, `echo`.
- Límites por ejecución:
  - `timeout`: <= 8000ms
  - `maxBuffer`: 512KB
  - `shell`: false
  - `uid/gid`: 65534 (nobody)
  - `killSignal`: SIGKILL
- Docker wrapper: subcomandos permitidos `ps`, `images`, `compose`, `stats`; timeout 10s; sin shell.
- Seguridad del contenedor:
  - `cap_drop: [ALL]`
  - `security_opt: no-new-privileges:true`
  - Bind mount sandbox para aislar escrituras.
- Validación de payloads: Zod en `/executor/run`, `/fs-read`, `/fs-write`, `/docker`, `/apply-template`.
- Respuestas sanitizadas: errores genéricos sin detalles sensibles.
