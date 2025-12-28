import { PoolClient } from 'pg';

export async function findMapping(client: PoolClient, orderId: string) {
  const res = await client.query('SELECT * FROM trading.broker_alpaca_orders WHERE order_id=$1 LIMIT 1', [orderId]);
  return res.rows[0] || null;
}

export async function insertMapping(
  client: PoolClient,
  payload: {
    orderId: string;
    alpacaOrderId: string;
    clientOrderId: string;
    status: string;
    symbol: string;
    side: string;
    qty: number;
    filledQty: number;
    avgPrice?: number | null;
    raw: any;
  }
) {
  await client.query(
    `INSERT INTO trading.broker_alpaca_orders (order_id, alpaca_order_id, client_order_id, status, symbol, side, qty, filled_qty, avg_price, raw_json)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (order_id) DO NOTHING`,
    [
      payload.orderId,
      payload.alpacaOrderId,
      payload.clientOrderId,
      payload.status,
      payload.symbol,
      payload.side,
      payload.qty,
      payload.filledQty,
      payload.avgPrice ?? null,
      payload.raw ? JSON.stringify(payload.raw) : null
    ]
  );
}

export async function updateMapping(
  client: PoolClient,
  payload: { orderId: string; status: string; filledQty: number; avgPrice?: number | null; raw?: any }
) {
  await client.query(
    `UPDATE trading.broker_alpaca_orders
     SET status=$2, filled_qty=$3, avg_price=$4, raw_json=$5, updated_at=now()
     WHERE order_id=$1`,
    [payload.orderId, payload.status, payload.filledQty, payload.avgPrice ?? null, payload.raw ? JSON.stringify(payload.raw) : null]
  );
}

export async function appendBrokerEvent(
  client: PoolClient,
  payload: { orderId: string; eventType: string; data: any }
) {
  await client.query(
    'INSERT INTO trading.broker_alpaca_events (order_id, event_type, payload_json) VALUES ($1,$2,$3)',
    [payload.orderId, payload.eventType, JSON.stringify(payload.data)]
  );
}

export async function listTrackedOrders(client: PoolClient) {
  const res = await client.query(
    "SELECT * FROM trading.broker_alpaca_orders WHERE status NOT IN ('filled','canceled','rejected')"
  );
  return res.rows;
}

