const { execFileSync } = require('child_process');
const { Pool } = require('pg');

const service = 'boe-runner';
let shuttingDown = false;

function log(event, extra = {}) {
  console.log(JSON.stringify({ level: 'info', service, message: event, ...extra, timestamp: new Date().toISOString() }));
}

function fail(reason, extra = {}) {
  console.error(JSON.stringify({ level: 'error', service, message: 'service_error', reason, ...extra, timestamp: new Date().toISOString() }));
  process.exit(1);
}

function requireEnv(names) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) fail('invalid_env', { missing });
}

requireEnv(['DATABASE_URL', 'BOE_RUN_INTERVAL_SECONDS']);

const intervalMs = Number(process.env.BOE_RUN_INTERVAL_SECONDS) * 1000;
if (!intervalMs || Number.isNaN(intervalMs) || intervalMs <= 0) {
  fail('invalid_env', { missing: ['BOE_RUN_INTERVAL_SECONDS'] });
}

log('service_start', { mode: 'worker', interval_seconds: intervalMs / 1000 });

function runStep(cmd, args, cwd) {
  log('step_start', { cmd: [cmd, ...args].join(' '), cwd });
  execFileSync(cmd, args, { stdio: 'inherit', cwd });
  log('step_done', { cmd: [cmd, ...args].join(' '), cwd });
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('service_stop', { signal });
  process.exit(0);
}

['SIGTERM', 'SIGINT'].forEach(sig => process.on(sig, () => shutdown(sig)));

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function ensureSchema() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS boe_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        started_at TIMESTAMPTZ NOT NULL,
        finished_at TIMESTAMPTZ,
        criteria JSONB NOT NULL,
        result_count INTEGER DEFAULT 0,
        raw_inserted INTEGER DEFAULT 0,
        status TEXT NOT NULL,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS boe_runner_state (
        key TEXT PRIMARY KEY,
        value_json JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    fail('schema_init_failed', { error: err?.message });
  } finally {
    client.release();
  }
}

const CRITERIA_ROTATION = [
  { name: 'all_active', params: {} },
  { name: 'all_active_alt', params: {} }
];

async function nextCriteria() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`SELECT value_json FROM boe_runner_state WHERE key='criteria_idx' LIMIT 1`);
    const current = res.rowCount ? Number(res.rows[0].value_json?.idx || 0) : 0;
    const next = (current + 1) % CRITERIA_ROTATION.length;
    await client.query(
      `INSERT INTO boe_runner_state (key, value_json) VALUES ('criteria_idx', jsonb_build_object('idx', $1::int))
       ON CONFLICT (key) DO UPDATE SET value_json=jsonb_build_object('idx', $1::int), updated_at=now()`,
      [next]
    );
    await client.query('COMMIT');
    return CRITERIA_ROTATION[current];
  } catch (err) {
    await client.query('ROLLBACK');
    fail('criteria_load_failed', { error: err?.message });
  } finally {
    client.release();
  }
}

async function getRawCount() {
  const client = await pool.connect();
  try {
    const res = await client.query('select count(*)::int as cnt from boe_subastas_raw');
    return res.rows[0]?.cnt || 0;
  } finally {
    client.release();
  }
}

async function loop() {
  try {
    await ensureSchema();
    const criteria = await nextCriteria();
    const started = new Date().toISOString();
    const before = await getRawCount();
    log('run_start', { criteria });
    log('step_start', { cmd: 'scrape', raw_before: before, criteria });
    runStep('node', ['/app/adl-boe-raw-scraper/dist/scripts/boe/cron_scrape.js'], '/app/adl-boe-raw-scraper');
    const after = await getRawCount();
    const delta = after - before;
    log('step_done', { cmd: 'scrape', raw_after: after, raw_delta: delta });

    if (delta <= 0) {
      log('step_skip', { cmd: 'normalize', reason: 'no_new_raw_rows' });
    } else {
      runStep('node', ['/app/adl-boe-normalizer/dist/main.js'], '/app/adl-boe-normalizer');
    }

    const finished = new Date().toISOString();
    const client = await pool.connect();
    try {
      await client.query(
        `INSERT INTO boe_runs (started_at, finished_at, criteria, result_count, raw_inserted, status)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [started, finished, JSON.stringify(criteria), delta, delta, 'OK']
      );
    } finally {
      client.release();
    }

    log('run_end', { status: 'OK', criteria, raw_delta: delta });
    log('service_ready', { ran_at: finished });
  } catch (err) {
    const client = await pool.connect();
    try {
      await client.query(
        `INSERT INTO boe_runs (started_at, finished_at, criteria, result_count, raw_inserted, status, error)
         VALUES (now(), now(), coalesce($1::jsonb, '{}'::jsonb), 0, 0, $2, $3)`,
        [null, 'ERROR_FATAL', err?.message || 'unknown']
      );
    } catch {
      // ignore
    } finally {
      client.release();
    }
    fail('boe_cycle_failed', { error: err?.message });
  }
  setTimeout(loop, intervalMs);
}

loop();

