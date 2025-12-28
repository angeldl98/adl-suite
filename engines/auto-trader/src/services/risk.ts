import { PoolClient } from 'pg';

export async function computeNav(client: PoolClient, portfolioId: string) {
  const cashRes = await client.query('SELECT COALESCE(SUM(amount),0) as cash FROM trading.cash_ledger WHERE portfolio_id=$1', [portfolioId]);
  const cash = Number(cashRes.rows[0].cash || 0);
  const posRes = await client.query('SELECT symbol, quantity, avg_price FROM trading.positions WHERE portfolio_id=$1', [portfolioId]);
  let exposure = 0;
  for (const row of posRes.rows) {
    const priceRes = await client.query(
      'SELECT price FROM trading.price_snapshot WHERE symbol=$1 ORDER BY as_of DESC LIMIT 1',
      [row.symbol]
    );
    const price = priceRes.rowCount ? Number(priceRes.rows[0].price) : Number(row.avg_price) || 0;
    exposure += Math.abs(Number(row.quantity) * price);
  }
  return { cash, exposure, nav: cash + exposure };
}

