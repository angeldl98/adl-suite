import { PoolClient } from 'pg';
import { RiskDecision, RiskRules } from '@adl/trading-contracts';
import { getLastPrice } from './pricing';
import { getDailyPnlForToday } from './rollup';

type RiskLimits = {
  max_position_pct_nav?: number;
  max_gross_exposure_pct_nav?: number;
  max_daily_loss?: number;
  max_open_orders?: number;
  allowlist?: string[];
  denylist?: string[];
  nav_start?: number;
};

type RiskCheckContext = {
  accountId: string;
  portfolioId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
};

async function loadRiskLimits(client: PoolClient, accountId: string): Promise<RiskLimits | null> {
  const res = await client.query('SELECT json_limits FROM trading.risk_limits WHERE account_id=$1', [accountId]);
  if (res.rowCount === 0) return null;
  return res.rows[0].json_limits as RiskLimits;
}

export async function evaluateRisk(client: PoolClient, ctx: RiskCheckContext): Promise<RiskDecision> {
  const limits = await loadRiskLimits(client, ctx.accountId);
  const breachedRules: string[] = [];

  const navSnapshot = await computeNav(client, ctx.portfolioId, ctx.symbol);
  const nav = navSnapshot.nav;
  const todayPnl = await getDailyPnlForToday(client, ctx.portfolioId);

  const orderNotional = ctx.quantity * ctx.price;
  const projectedPositionExposure = Math.abs(navSnapshot.positionExposure + (ctx.side === 'SELL' ? -orderNotional : orderNotional));
  const projectedGrossExposure = navSnapshot.grossExposure + Math.abs(orderNotional);

  if (limits?.denylist && limits.denylist.includes(ctx.symbol)) {
    breachedRules.push(RiskRules.DENYLIST);
  }
  if (limits?.allowlist && limits.allowlist.length > 0 && !limits.allowlist.includes(ctx.symbol)) {
    breachedRules.push(RiskRules.ALLOWLIST);
  }

  if (limits?.max_open_orders) {
    const openRes = await client.query(
      "SELECT count(*) FROM trading.orders WHERE account_id=$1 AND status NOT IN ('COMPLETED','CANCELLED','RISK_REJECTED')",
      [ctx.accountId]
    );
    const openOrders = Number(openRes.rows[0].count || 0);
    if (openOrders >= limits.max_open_orders) {
      breachedRules.push(RiskRules.MAX_OPEN_ORDERS);
    }
  }

  if (limits?.max_position_pct_nav && nav > 0) {
    const pct = (projectedPositionExposure / nav) * 100;
    if (pct > limits.max_position_pct_nav) {
      breachedRules.push(RiskRules.MAX_POSITION_PCT_NAV);
    }
  }

  if (limits?.max_gross_exposure_pct_nav && nav > 0) {
    const pct = (projectedGrossExposure / nav) * 100;
    if (pct > limits.max_gross_exposure_pct_nav) {
      breachedRules.push(RiskRules.MAX_GROSS_EXPOSURE_PCT_NAV);
    }
  }

  if (limits?.max_daily_loss !== undefined) {
    const navStart = limits.nav_start ?? nav;
    const drawdownFromStart = navStart - nav;
    const dailyLoss = todayPnl ? Math.max(0, -(todayPnl.realized + todayPnl.unrealized - todayPnl.fees)) : drawdownFromStart;
    if (dailyLoss > limits.max_daily_loss) {
      breachedRules.push(RiskRules.MAX_DAILY_LOSS);
    }
  }

  const allow = breachedRules.length === 0;
  const reason = allow ? undefined : `breach: ${breachedRules.join(',')}`;

  return {
    allow,
    reason,
    breachedRules,
    metrics: {
      nav,
      cash: navSnapshot.cash,
      grossExposure: navSnapshot.grossExposure,
      positionExposure: navSnapshot.positionExposure,
      projectedGrossExposure,
      projectedPositionExposure
    }
  };
}

async function computeNav(client: PoolClient, portfolioId: string, symbolForOrder: string) {
  const cashRes = await client.query(
    'SELECT COALESCE(SUM(amount),0) as cash FROM trading.cash_ledger WHERE portfolio_id=$1 AND origin=\'adl\'',
    [portfolioId]
  );
  const cash = Number(cashRes.rows[0].cash || 0);
  const positionsRes = await client.query(
    'SELECT symbol, quantity, avg_price FROM trading.positions WHERE portfolio_id=$1 AND origin=\'adl\'',
    [portfolioId]
  );

  let grossExposure = 0;
  let positionExposure = 0;
  let navFromPositions = 0;

  for (const row of positionsRes.rows) {
    const price = await getLastPrice(client, row.symbol);
    const refPrice = price ?? Number(row.avg_price) ?? 0;
    const notional = Number(row.quantity) * refPrice;
    navFromPositions += notional;
    grossExposure += Math.abs(notional);
    if (row.symbol === symbolForOrder) {
      positionExposure = notional;
    }
  }

  return { cash, grossExposure, positionExposure, nav: cash + navFromPositions };
}

