import { PoolClient } from 'pg';
import { OrderStatus } from '@adl/trading-contracts';

export async function getOrder(client: PoolClient, orderId: string) {
  const res = await client.query('SELECT * FROM trading.orders WHERE id=$1 FOR UPDATE', [orderId]);
  return res.rows[0] || null;
}

export async function appendOrderEvent(
  client: PoolClient,
  orderId: string,
  status: OrderStatus,
  reason?: string,
  metadata?: any,
  idempotencyKey?: string
) {
  await client.query(
    'INSERT INTO trading.order_events (order_id, status, reason, metadata, idempotency_key) VALUES ($1,$2,$3,$4,$5)',
    [orderId, status, reason || null, metadata ? JSON.stringify(metadata) : null, idempotencyKey || null]
  );
}

export async function updateOrderStatus(client: PoolClient, orderId: string, status: OrderStatus) {
  await client.query('UPDATE trading.orders SET status=$2, updated_at=now() WHERE id=$1', [orderId, status]);
}

export async function insertFill(
  client: PoolClient,
  payload: {
    orderId: string;
    symbol: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    fee?: number;
    slippage?: number;
    venue?: string;
    brokerEventId?: string;
  }
) {
  const value = payload.quantity * payload.price * (payload.side === 'SELL' ? -1 : 1);
  const res = await client.query(
    `INSERT INTO trading.fills (order_id, symbol, side, quantity, price, value, fee, slippage, venue, broker_event_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (order_id, broker_event_id) DO NOTHING
     RETURNING *`,
    [
      payload.orderId,
      payload.symbol,
      payload.side,
      payload.quantity,
      payload.price,
      value,
      payload.fee ?? 0,
      payload.slippage ?? 0,
      payload.venue || null,
      payload.brokerEventId || null
    ]
  );
  return res.rows[0] || null;
}

export async function updatePositionAndCash(
  client: PoolClient,
  payload: {
    portfolioId: string;
    symbol: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    price: number;
    orderId: string;
    fee?: number;
  }
) {
  const { portfolioId, symbol, quantity, price, side, orderId, fee } = payload;
  const posRes = await client.query('SELECT * FROM trading.positions WHERE portfolio_id=$1 AND symbol=$2 LIMIT 1', [portfolioId, symbol]);
  const signedQty = side === 'BUY' ? quantity : -quantity;
  const cashImpact = side === 'BUY' ? -quantity * price : quantity * price;
  const feeImpact = fee ? -Math.abs(fee) : 0;

  if (posRes.rowCount === 0) {
    await client.query(
      'INSERT INTO trading.positions (portfolio_id, symbol, quantity, avg_price) VALUES ($1,$2,$3,$4)',
      [portfolioId, symbol, signedQty, price]
    );
  } else {
    const current = posRes.rows[0];
    const newQty = Number(current.quantity) + signedQty;
    const newAvg =
      newQty === 0
        ? 0
        : side === 'BUY'
        ? (Number(current.avg_price) * Number(current.quantity) + quantity * price) / newQty
        : Number(current.avg_price);
    await client.query('UPDATE trading.positions SET quantity=$3, avg_price=$4, updated_at=now() WHERE id=$1', [
      current.id,
      current.portfolio_id,
      newQty,
      newAvg
    ]);
  }

  await client.query(
    'INSERT INTO trading.cash_ledger (portfolio_id, amount, reason, ref_type, ref_id) VALUES ($1,$2,$3,$4,$5)',
    [portfolioId, cashImpact, 'fill', 'order', orderId]
  );

  if (feeImpact !== 0) {
    await client.query(
      'INSERT INTO trading.cash_ledger (portfolio_id, amount, reason, ref_type, ref_id) VALUES ($1,$2,$3,$4,$5)',
      [portfolioId, feeImpact, 'fee', 'order', orderId]
    );
  }
}

export async function getLastPrice(client: PoolClient, symbol: string): Promise<number | null> {
  const res = await client.query('SELECT price FROM trading.price_snapshot WHERE symbol=$1 ORDER BY as_of DESC LIMIT 1', [symbol]);
  if (res.rowCount === 0) return null;
  return Number(res.rows[0].price);
}

export async function snapshotPortfolio(client: PoolClient, portfolioId: string) {
  const cashRes = await client.query('SELECT COALESCE(SUM(amount),0) as cash FROM trading.cash_ledger WHERE portfolio_id=$1', [portfolioId]);
  const cash = Number(cashRes.rows[0].cash || 0);
  const positionsRes = await client.query('SELECT symbol, quantity, avg_price FROM trading.positions WHERE portfolio_id=$1', [portfolioId]);
  const positions: any[] = [];
  let grossExposure = 0;
  let navFromPositions = 0;

  for (const row of positionsRes.rows) {
    const price = await getLastPrice(client, row.symbol);
    const refPrice = price ?? Number(row.avg_price) ?? 0;
    const notional = Number(row.quantity) * refPrice;
    navFromPositions += notional;
    grossExposure += Math.abs(notional);
    positions.push({ symbol: row.symbol, quantity: Number(row.quantity), avgPrice: Number(row.avg_price), marketPrice: refPrice, notional });
  }

  return { portfolioId, cash, positions, nav: cash + navFromPositions, grossExposure };
}

