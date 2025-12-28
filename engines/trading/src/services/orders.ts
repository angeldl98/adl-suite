import { PoolClient } from 'pg';
import { OrderStatus } from '@adl/trading-contracts';

type OrderInput = {
  portfolioId: string;
  accountId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  quantity: number;
  limitPrice?: number | null;
  idempotencyKey: string;
  signalId?: string;
};

export async function findOrderByIdempotency(client: PoolClient, key: string) {
  const res = await client.query('SELECT * FROM trading.orders WHERE idempotency_key=$1 LIMIT 1', [key]);
  return res.rows[0] || null;
}

export async function getOrder(client: PoolClient, id: string) {
  const orderRes = await client.query('SELECT * FROM trading.orders WHERE id=$1', [id]);
  if (orderRes.rowCount === 0) return null;
  const eventsRes = await client.query('SELECT * FROM trading.order_events WHERE order_id=$1 ORDER BY created_at ASC', [id]);
  const fillsRes = await client.query('SELECT * FROM trading.fills WHERE order_id=$1 ORDER BY created_at ASC', [id]);
  return { order: orderRes.rows[0], events: eventsRes.rows, fills: fillsRes.rows };
}

export async function createOrder(client: PoolClient, payload: OrderInput) {
  const res = await client.query(
    `INSERT INTO trading.orders (portfolio_id, account_id, symbol, side, type, quantity, limit_price, status, idempotency_key, signal_id, origin)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'adl')
     RETURNING *`,
    [
      payload.portfolioId,
      payload.accountId,
      payload.symbol,
      payload.side,
      payload.type,
      payload.quantity,
      payload.limitPrice ?? null,
      'NEW',
      payload.idempotencyKey,
      payload.signalId || null
    ]
  );
  return res.rows[0];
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

export async function insertSignal(client: PoolClient, payload: { portfolioId: string; symbol: string; side: 'BUY' | 'SELL'; strength?: number; source?: string; note?: string }) {
  const res = await client.query(
    'INSERT INTO trading.signals (portfolio_id, symbol, side, strength, source, note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [payload.portfolioId, payload.symbol, payload.side, payload.strength ?? null, payload.source || null, payload.note || null]
  );
  return res.rows[0];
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
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (order_id, broker_event_id) DO NOTHING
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
      'INSERT INTO trading.positions (portfolio_id, symbol, quantity, avg_price, origin) VALUES ($1,$2,$3,$4, $5)',
      [portfolioId, symbol, signedQty, price, 'adl']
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
    'INSERT INTO trading.cash_ledger (portfolio_id, amount, reason, ref_type, ref_id, origin) VALUES ($1,$2,$3,$4,$5,$6)',
    [portfolioId, cashImpact, 'fill', 'order', orderId, 'adl']
  );

  if (feeImpact !== 0) {
    await client.query(
      'INSERT INTO trading.cash_ledger (portfolio_id, amount, reason, ref_type, ref_id, origin) VALUES ($1,$2,$3,$4,$5,$6)',
      [portfolioId, feeImpact, 'fee', 'order', orderId, 'adl']
    );
  }
}

