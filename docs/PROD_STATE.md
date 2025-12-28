# Estado actual (snapshot VPS)

- Rama actual: `chore/clean-single-path`
- Commit HEAD: `ee51d422da9137aba25c144fd4cddf7f6adbd7e8`
- Remote git configurado: ninguno (repositorio local solamente)
- Compose efectivo guardado en `docs/_scan/compose_effective.txt` (fuente `docker-compose.yml` mínimo KEEP LIST)
- Compose legacy movido a `_graveyard/docker-compose.legacy.yml`

## Servicios en ejecución (docker compose ps)

- postgres (adl-postgres) – healthy – puerto host 5432
- redis (adl-redis) – healthy – puerto interno 6379
- core-eventbus – healthy – puerto interno 4212
- engine-trading – healthy – puerto interno 4101
- broker-alpaca – healthy – host 4316
- reconciler – healthy – host 4315
- auto-trader – healthy – host 4320
- trading-daily-cron – running (cron en contenedor alpine)

Puertos abiertos relevantes (ss -lntp): 5432, 4315, 4316, 4320, 4000 (gateway legacy aún expuesto), 80/443 (caddy/proxy), 2222/22 (ssh).

## Variables de entorno requeridas (solo nombres)

- Base común: `MODE`, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `BROKER_MODE`, `RECON_BROKER`, `EVENTBUS_URL`, `TRADING_DATABASE_URL`, `PORT`, `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `ALPACA_BASE_URL`.
- engine-trading: `MODE=http`, `PORT`, `TRADING_DATABASE_URL`, `EVENTBUS_URL`.
- broker-alpaca: `MODE=http`, `PORT`, `BROKER_MODE`, `TRADING_DATABASE_URL`, `EVENTBUS_URL`, `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `ALPACA_BASE_URL`.
- reconciler: `MODE=http`, `PORT`, `TRADING_DATABASE_URL`, `EVENTBUS_URL`, `RECON_BROKER`.
- core-eventbus: `MODE=http`, `PORT`, `REDIS_PASSWORD` (se inyecta vía `env_file`).
- auto-trader (opcional, debe venir deshabilitado): `MODE=worker`, `PORT`, `EVENTBUS_URL`, `TRADING_DATABASE_URL`, `AUTO_TRADING_ENABLED`, `AUTO_TRADING_INTERVAL_SECONDS`, `AUTO_TRADING_SYMBOLS`, `AUTO_MIN_CONFIDENCE`, `AUTO_SYMBOL_COOLDOWN_MINUTES`, `AUTO_MAX_RISK_PCT_NAV`, `AUTO_MAX_GROSS_EXPOSURE_PCT_NAV`, `AUTO_BROKER_ERROR_LIMIT`, `AUTO_BROKER_ERROR_WINDOW_MINUTES`.
- trading-daily-cron: sin variables adicionales, depende de endpoint `engine-trading`.
- Todos los servicios cargan secretos desde `data/secrets/runtime.env` (no versionado).

## Endpoints de salud

- engine-trading: `GET http://localhost:4101/health`
- broker-alpaca: `GET http://localhost:4316/health`
- reconciler: `GET http://localhost:4315/health`
- auto-trader: `GET http://localhost:4320/health` (debe permanecer deshabilitado por defecto)
- core-eventbus: `GET http://localhost:4212/health`
- postgres: `pg_isready -U adl -h localhost -p 5432`
- redis: `redis-cli -a $REDIS_PASSWORD ping` (puerto 6379 interno)
- trading-daily-cron: sin endpoint; cron diario hacia `engine-trading:/pnl/daily-rollup`

## Servicios definidos en docker-compose.yml (fuente actual)

- Solo KEEP LIST (postgres, redis, core-eventbus, engine-trading, broker-alpaca, reconciler, auto-trader deshabilitado por defecto, trading-daily-cron).
- Red `adl-net` externa: `adl-infra_adl-net`.
- Volúmenes declarados: `pgdata`, `secrets-data`, `logs-data`.

## Observaciones

- No hay remoto configurado; pendiente alinear con GitHub más adelante.
- Servicios legacy/quedarones se movieron a `_graveyard` o quedaron fuera de `docker-compose.yml` (ver `docs/KEEP_LIST.md`).
- El hash listado es el snapshot inicial antes de los commits de limpieza actuales; consultar `git log` para el HEAD vigente.

