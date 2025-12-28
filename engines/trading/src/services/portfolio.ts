import { PoolClient } from 'pg';
import { getLastPrice } from './pricing';

export type PortfolioSnapshot = {
  portfolioId: string;
  cash: number;
  positions: { symbol: string; quantity: number; avgPrice: number; marketPrice: number; notional: number }[];
  nav: number;
  grossExposure: number;
};

export async function getPortfolioSnapshot(client: PoolClient, portfolioId: string, symbolForPrice?: string): Promise<PortfolioSnapshot> {
  const cashRes = await client.query('SELECT COALESCE(SUM(amount),0) as cash FROM trading.cash_ledger WHERE portfolio_id=$1', [portfolioId]);
  const cash = Number(cashRes.rows[0].cash || 0);
  const positionsRes = await client.query('SELECT symbol, quantity, avg_price FROM trading.positions WHERE portfolio_id=$1', [portfolioId]);

  const positions: PortfolioSnapshot['positions'] = [];
  let grossExposure = 0;
  let navFromPositions = 0;

  for (const row of positionsRes.rows) {
    const price = await getLastPrice(client, row.symbol);
    const marketPrice = price ?? Number(row.avg_price) ?? 0;
    const notional = Number(row.quantity) * marketPrice;
    navFromPositions += notional;
    grossExposure += Math.abs(notional);
    positions.push({
      symbol: row.symbol,
      quantity: Number(row.quantity),
      avgPrice: Number(row.avg_price),
      marketPrice,
      notional
    });
  }

  if (symbolForPrice && !positions.find(p => p.symbol === symbolForPrice)) {
    const price = await getLastPrice(client, symbolForPrice);
    if (price !== null) {
      positions.push({
        symbol: symbolForPrice,
        quantity: 0,
        avgPrice: 0,
        marketPrice: price,
        notional: 0
      });
    }
  }

  return { portfolioId, cash, positions, nav: cash + navFromPositions, grossExposure };
}

