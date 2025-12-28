import { Pool } from 'pg';
import logger from '../utils/logger';

type Perf = {
  expectancy: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  maxDrawdown: number;
  trades: number;
};

function computePnL(rows: Array<{ value: number }>) {
  const pnl = rows.map(r => Number(r.value || 0));
  const wins = pnl.filter(p => p > 0);
  const losses = pnl.filter(p => p < 0);
  const avgWin = wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : 0;
  const avgLoss = losses.length ? losses.reduce((a, b) => a + b, 0) / losses.length : 0;
  const winRate = pnl.length ? wins.length / pnl.length : 0;
  const profitFactor = losses.length ? Math.abs(wins.reduce((a, b) => a + b, 0) / losses.reduce((a, b) => a + b, 0)) : 0;
  const expectancy = pnl.length ? (winRate * avgWin + (1 - winRate) * avgLoss) : 0;
  let equity = 0;
  let peak = 0;
  let maxDD = 0;
  for (const p of pnl) {
    equity += p;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDD) maxDD = dd;
  }
  return { expectancy, winRate, avgWin, avgLoss, profitFactor, maxDrawdown: maxDD, trades: pnl.length };
}

export async function computeDaily(pool: Pool, date: string) {
  const client = await pool.connect();
  try {
    const genesisRes = await client.query(`SELECT value_json->>'ts' AS ts FROM trading.system_meta WHERE key='SYSTEM_GENESIS' LIMIT 1`);
    const genesisTs = genesisRes.rows[0]?.ts;
    if (!genesisTs) {
      logger.error('service_error', { reason: 'invalid_env', missing: ['SYSTEM_GENESIS_TS'] });
      throw new Error('missing genesis');
    }
    const res = await client.query(
      `SELECT value FROM trading.fills f
         JOIN trading.orders o ON o.id = f.order_id
       WHERE f.created_at::date = $1
         AND f.created_at >= $2
         AND o.origin = 'adl'`,
      [date, genesisTs]
    );
    const perf = computePnL(res.rows);
    await client.query(
      `INSERT INTO trading.performance_daily (date, win_rate, avg_win, avg_loss, expectancy, profit_factor, max_drawdown, trades)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (date) DO UPDATE SET win_rate=$2, avg_win=$3, avg_loss=$4, expectancy=$5, profit_factor=$6, max_drawdown=$7, trades=$8, updated_at=now()`,
      [date, perf.winRate, perf.avgWin, perf.avgLoss, perf.expectancy, perf.profitFactor, perf.maxDrawdown, perf.trades]
    );
    return perf;
  } finally {
    client.release();
  }
}

