# ADL Brain (OpenAI) — Configuración y verificación rápida

## Variables necesarias
- `OPENAI_API_KEY` (obligatoria para usar OpenAI; si falta se usa stub).
- Opcional: `OPENAI_MODEL` (por defecto `gpt-4o`), `OPENAI_API_KEY_FILE` si usas `env_file`.
- Gateway: `GATEWAY_API_KEY`, `GATEWAY_POLICY_ENFORCE` (1), `GATEWAY_POLICY_ALLOW_ON_FAILURE` (1).

## Dónde definirlas
- Archivo seguro: `/opt/adl-suite/data/secrets/runtime.env` (usado como `env_file`).
- Alternativa: `/opt/adl-suite/.env` (también se carga en `engine-scraper`).
- Nunca exponer la clave en el frontend.

Ejemplo de `runtime.env`:
```
OPENAI_API_KEY=sk-...
GATEWAY_API_KEY=superclave
```

## Despliegue/recreación
```bash
docker compose up -d --force-recreate engine-scraper adl-gateway
```

## Verificación rápida
1) `docker exec engine-scraper printenv OPENAI_API_KEY` → debe estar presente (no mostrar valor en logs).
2) Disparar generación:
```bash
docker exec adl-web node -e "fetch('http://engine-scraper:4103/api/subastas/explanations/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({limit:1})}).then(r=>r.text()).then(console.log).catch(e=>{console.error(e);process.exit(1);});"
```
3) Comprobar caché en Postgres:
```bash
docker exec adl-postgres psql -U adl -d adl_core -c "select id_sub, summary_text, generated_at from subastas_boe_explanations limit 5;"
```
4) Ver en gateway/web (server-side con API key):
```bash
curl -H "x-api-key:$GATEWAY_API_KEY" http://adl-gateway:4000/api/subastas/SUB-JV-2025-255175
```
Luego abre `/subastas/SUB-JV-2025-255175` en la web.

## Logs esperados
- Con clave: `ADL Brain: using OpenAI chat completions`.
- Sin clave: `ADL Brain: no OpenAI/BRAIN key configured, returning stub text`.
- Se evitan secretos en logs; si aparece `brain_api_status_4xx/5xx`, revisar clave o red.

## Si falla
- Revisa que la clave esté en `runtime.env` o `.env` y recrea `engine-scraper`.
- Asegura que la red `adl-net` permite resolver `api.openai.com`.
- Si ves stub en los logs, falta `OPENAI_API_KEY` o no se está cargando el env_file.

