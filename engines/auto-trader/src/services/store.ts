import { PoolClient } from 'pg';
import { v4 as uuid } from 'uuid';

export async function insertBars(client: PoolClient, rows: Array<{ symbol: string; timeframe: string; ts: string; o: number; h: number; l: number; c: number; v: number; source: string }>) {
  for (const r of rows) {
    await client.query(
      `INSERT INTO trading.market_bars (symbol, timeframe, ts, open, high, low, close, volume, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT DO NOTHING`,
      [r.symbol, r.timeframe, r.ts, r.o, r.h, r.l, r.c, r.v, r.source]
    );
  }
}

export async function insertFeatures(
  client: PoolClient,
  symbol: string,
  timeframe: string,
  ts: string,
  version: string,
  features: Record<string, number>
) {
  for (const [name, val] of Object.entries(features)) {
    await client.query(
      `INSERT INTO trading.market_features (symbol, timeframe, ts, feature_name, feature_value, version)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT DO NOTHING`,
      [symbol, timeframe, ts, name, val, version]
    );
  }
}

export async function insertSignalRaw(client: PoolClient, payload: { signalId: string; symbol: string; horizon: string; side: string; confidence: number; reason: string; features: any }) {
  await client.query(
    `INSERT INTO trading.signals_raw (signal_id, symbol, horizon, side, detected_at, raw_confidence, reason, features_ref, source)
     VALUES ($1,$2,$3,$4,now(),$5,$6,$7,'auto-trader')
     ON CONFLICT DO NOTHING`,
    [payload.signalId, payload.symbol, payload.horizon, payload.side, payload.confidence, payload.reason, payload.features]
  );
}

export async function insertDecision(
  client: PoolClient,
  payload: { signalId: string; decision: 'APPROVED' | 'REJECTED'; reason: string; riskBudget?: number; orderId?: string }
) {
  await client.query(
    `INSERT INTO trading.signals_decisions (signal_id, decision, decision_reason, risk_budget, created_order_id)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (signal_id) DO UPDATE SET decision=$2, decision_reason=$3, risk_budget=$4, created_order_id=$5, decided_at=now()`,
    [payload.signalId, payload.decision, payload.reason, payload.riskBudget || null, payload.orderId || null]
  );
}

export async function insertTradeContext(
  client: PoolClient,
  payload: {
    orderId: string;
    signalId: string;
    symbol: string;
    ts: string;
    portfolioEquity: number;
    exposureBefore: number;
    exposureAfter: number;
    volatility: number;
    spread: number;
    session: string;
    features: any;
  }
) {
  await client.query(
    `INSERT INTO trading.trade_context (order_id, signal_id, symbol, ts, portfolio_equity, exposure_before, exposure_after, volatility, spread_estimate, market_session, features_ref)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (order_id) DO NOTHING`,
    [
      payload.orderId,
      payload.signalId,
      payload.symbol,
      payload.ts,
      payload.portfolioEquity,
      payload.exposureBefore,
      payload.exposureAfter,
      payload.volatility,
      payload.spread,
      payload.session,
      payload.features
    ]
  );
}

export async function updateState(client: PoolClient, key: string, value: any) {
  await client.query(
    `INSERT INTO trading.auto_trader_state (key, value_json) VALUES ($1,$2)
     ON CONFLICT (key) DO UPDATE SET value_json=$2, updated_at=now()`,
    [key, value]
  );
}

export async function getState(client: PoolClient, key: string) {
  const res = await client.query('SELECT value_json FROM trading.auto_trader_state WHERE key=$1', [key]);
  return res.rowCount ? res.rows[0].value_json : null;
}

