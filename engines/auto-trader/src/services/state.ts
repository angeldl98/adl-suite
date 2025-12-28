import { PoolClient } from 'pg';

export async function getLastTradeTs(client: PoolClient, symbol: string): Promise<Date | null> {
  const res = await client.query('SELECT last_trade_ts FROM trading.auto_trader_trades WHERE symbol=$1', [symbol]);
  if (res.rowCount === 0) return null;
  return new Date(res.rows[0].last_trade_ts);
}

export async function setLastTradeTs(client: PoolClient, symbol: string, ts: Date) {
  await client.query(
    `INSERT INTO trading.auto_trader_trades (symbol, last_trade_ts)
     VALUES ($1,$2)
     ON CONFLICT (symbol) DO UPDATE SET last_trade_ts=$2`,
    [symbol, ts.toISOString()]
  );
}

export async function addError(client: PoolClient, reason: string) {
  await client.query('INSERT INTO trading.auto_trader_errors (reason) VALUES ($1)', [reason]);
}

export async function recentErrors(client: PoolClient, minutes: number) {
  const res = await client.query(
    'SELECT count(*) FROM trading.auto_trader_errors WHERE ts > now() - ($1 || \' minutes\')::interval',
    [minutes]
  );
  return Number(res.rows[0].count || 0);
}

export async function setPause(client: PoolClient, minutes: number, reason: string) {
  await client.query(
    'INSERT INTO trading.auto_trader_pauses (paused_until, reason) VALUES ($1, $2)',
    [new Date(Date.now() + minutes * 60000), reason]
  );
}

export async function isPaused(client: PoolClient) {
  const res = await client.query('SELECT paused_until FROM trading.auto_trader_pauses ORDER BY paused_until DESC LIMIT 1');
  if (res.rowCount === 0) return false;
  const pausedUntil = new Date(res.rows[0].paused_until);
  return pausedUntil.getTime() > Date.now();
}

