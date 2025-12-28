import { PoolClient } from 'pg';
import { getLastPrice } from './pricing';
import { upsertDailyPnl } from './rollup';

export async function computeAndStoreDailyPnl(client: PoolClient, portfolioId: string, genesisTs: string | null) {
  const params = genesisTs ? [portfolioId, genesisTs] : [portfolioId];
  const realizedRes = await client.query(
    genesisTs
      ? "SELECT COALESCE(SUM(amount),0) AS realized FROM trading.cash_ledger WHERE portfolio_id=$1 AND origin='adl' AND reason='fill' AND created_at >= $2 AND created_at::date = CURRENT_DATE"
      : "SELECT COALESCE(SUM(amount),0) AS realized FROM trading.cash_ledger WHERE portfolio_id=$1 AND origin='adl' AND reason='fill' AND created_at::date = CURRENT_DATE",
    params
  );
  const feesRes = await client.query(
    genesisTs
      ? "SELECT COALESCE(SUM(amount),0) AS fees FROM trading.cash_ledger WHERE portfolio_id=$1 AND origin='adl' AND reason='fee' AND created_at >= $2 AND created_at::date = CURRENT_DATE"
      : "SELECT COALESCE(SUM(amount),0) AS fees FROM trading.cash_ledger WHERE portfolio_id=$1 AND origin='adl' AND reason='fee' AND created_at::date = CURRENT_DATE",
    params
  );

  const positionsRes = await client.query('SELECT symbol, quantity, avg_price FROM trading.positions WHERE portfolio_id=$1 AND origin=\'adl\'', [
    portfolioId
  ]);
  let unrealized = 0;
  for (const row of positionsRes.rows) {
    const price = await getLastPrice(client, row.symbol);
    const marketPrice = price ?? Number(row.avg_price) ?? 0;
    const pnl = Number(row.quantity) * (marketPrice - Number(row.avg_price));
    unrealized += pnl;
  }

  const realized = Number(realizedRes.rows[0].realized || 0);
  const fees = Math.abs(Number(feesRes.rows[0].fees || 0));

  await upsertDailyPnl(client, { portfolioId, realized, unrealized, fees });
  return { realized, unrealized, fees };
}

