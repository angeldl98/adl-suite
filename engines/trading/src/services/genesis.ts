import { Pool } from 'pg';
import logger from '../utils/logger';
import { fetchAlpacaSnapshot } from './alpaca';

type GenesisInfo = { ts: string };
type Baseline = { ts: string; broker: string; cash: number; positions: Record<string, number> };

export async function loadSystemGenesis(pool: Pool): Promise<GenesisInfo> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO trading.system_meta (key, value_json)
       VALUES ('SYSTEM_GENESIS', jsonb_build_object('ts', now(), 'source', 'bootstrap_once'))
       ON CONFLICT (key) DO NOTHING`
    );
    const res = await client.query(`SELECT value_json->>'ts' AS ts FROM trading.system_meta WHERE key='SYSTEM_GENESIS' LIMIT 1`);
    await client.query('COMMIT');
    const ts = res.rows[0]?.ts;
    if (!ts) {
      logger.error('service_error', { reason: 'invalid_env', missing: ['SYSTEM_GENESIS_TS'] });
      process.exit(1);
    }
    return { ts };
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('service_error', { reason: 'genesis_load_failed', error: (err as any)?.message });
    process.exit(1);
  } finally {
    client.release();
  }
}

export async function ensureBaselineSnapshot(pool: Pool, genesisTs: string): Promise<Baseline> {
  const client = await pool.connect();
  try {
    const existing = await client.query(
      `SELECT ts, broker, cash, positions FROM trading.external_baseline_snapshots WHERE genesis_ts=$1 LIMIT 1`,
      [genesisTs]
    );
    if (existing.rowCount > 0) {
      const row = existing.rows[0];
      return { ts: row.ts, broker: row.broker, cash: Number(row.cash), positions: row.positions || {} };
    }

    const snap = await fetchAlpacaSnapshot();
    const ts = new Date().toISOString();
    await client.query(
      `INSERT INTO trading.external_baseline_snapshots (ts, broker, cash, positions, genesis_ts)
       VALUES ($1,$2,$3,$4,$5)`,
      [ts, 'alpaca', snap.cash, JSON.stringify(snap.positions), genesisTs]
    );
    return { ts, broker: 'alpaca', cash: snap.cash, positions: snap.positions };
  } finally {
    client.release();
  }
}

