import { PoolClient } from 'pg';

export async function getDailyPnlForToday(client: PoolClient, portfolioId: string) {
  const res = await client.query(
    'SELECT realized, unrealized, fees FROM trading.daily_pnl WHERE portfolio_id=$1 AND date = CURRENT_DATE LIMIT 1',
    [portfolioId]
  );
  if (res.rowCount === 0) return null;
  return {
    realized: Number(res.rows[0].realized || 0),
    unrealized: Number(res.rows[0].unrealized || 0),
    fees: Number(res.rows[0].fees || 0)
  };
}

export async function upsertDailyPnl(
  client: PoolClient,
  payload: { portfolioId: string; realized: number; unrealized: number; fees: number; date?: string }
) {
  const date = payload.date || new Date().toISOString().slice(0, 10);
  await client.query(
    `INSERT INTO trading.daily_pnl (portfolio_id, date, realized, unrealized, fees)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (portfolio_id, date)
     DO UPDATE SET realized=$3, unrealized=$4, fees=$5, created_at=now()`,
    [payload.portfolioId, date, payload.realized, payload.unrealized, payload.fees]
  );
}

