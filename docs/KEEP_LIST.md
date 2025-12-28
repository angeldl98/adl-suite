# KEEP LIST (fuente de verdad)

## Servicios a mantener (producción)
- postgres (`adl-postgres`)
- redis (`adl-redis`)
- core-eventbus
- engine-trading
- broker-alpaca
- reconciler
- trading-daily-cron
- auto-trader (solo si se habilita explícitamente; `AUTO_TRADING_ENABLED=false` por defecto)

## Servicios a remover/quarantinar (no prod)
- broker-sim (solo para pruebas locales)
- adl-brain, adl-executor, adl-knowledge, adl-monitor
- adl-gateway, adl-web
- adl-data-analyst
- engine-scraper
- core-auth, core-policy
- cualquier otro servicio legado no listado arriba (mantener en `_graveyard/` con README “NOT USED / NOT IN PROD” si se desea conservar código)

## Política de compose
- `docker-compose.yml` y `docker-compose.prod.yml` contienen solo KEEP LIST + dependencias (red/volúmenes).
- El compose legacy fue movido a `_graveyard/docker-compose.legacy.yml` y no debe usarse en despliegues.
- `docker-compose.dev.yml` puede incluir extras para desarrollo, pero no debe alterar el camino de producción.
- No usar flags ambiguos ni rutas alternativas: un comando de arranque = un único camino de ejecución.

## Kill switches
- `AUTO_TRADING_ENABLED=false` por defecto para `auto-trader`.
- Mantener `BROKER_MODE=paper` y `RECON_BROKER=alpaca` salvo cambio explícito.

## Génesis / reconciliación
- `SYSTEM_GENESIS` se bootstrappea una sola vez en `trading.system_meta` al arrancar servicios KEEP LIST.
- Se captura un snapshot externo único (`trading.external_baseline_snapshots`, origin=`external_pre_adl`) con cash/positions de Alpaca para contextualizar estado previo.
- Reconciler clasifica diferencias atribuibles al baseline como `reconcile.note.external_baseline` (info); cualquier delta nuevo post-génesis sigue siendo mismatch real.

