import { Pool } from 'pg';
import { v4 as uuid } from 'uuid';
import { publishEvent } from '../lib/eventbus';
import { EventTopics } from '@adl/trading-contracts';
import { findMapping, insertMapping, updateMapping, appendBrokerEvent, listTrackedOrders } from './store';
import logger from '../utils/logger';
import { createAlpacaClient } from '../lib/alpacaClient';

const client = createAlpacaClient();

export type SentEventPayload = {
  orderId: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price?: number | null;
  limitPrice?: number | null;
  type?: 'MARKET' | 'LIMIT';
};

export async function handleOrderSent(pool: Pool, payload: SentEventPayload) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const existing = await findMapping(db, payload.orderId);
    if (existing) {
      await db.query('COMMIT');
      return;
    }

    const alpacaBody: any = {
      symbol: payload.symbol,
      qty: payload.quantity,
      side: payload.side.toLowerCase(),
      type: (payload.type || (payload.limitPrice ? 'limit' : 'market')).toLowerCase(),
      time_in_force: 'gtc',
      client_order_id: payload.orderId
    };
    if (alpacaBody.type === 'limit') alpacaBody.limit_price = payload.limitPrice || payload.price;

    const resp = await client.rest.post('/orders', alpacaBody);
    const alpOrder = resp.data;

    await insertMapping(db, {
      orderId: payload.orderId,
      alpacaOrderId: alpOrder.id,
      clientOrderId: alpOrder.client_order_id,
      status: alpOrder.status,
      symbol: alpOrder.symbol,
      side: alpOrder.side,
      qty: Number(alpOrder.qty),
      filledQty: Number(alpOrder.filled_qty || 0),
      avgPrice: alpOrder.filled_avg_price ? Number(alpOrder.filled_avg_price) : null,
      raw: alpOrder
    });
    await appendBrokerEvent(db, { orderId: payload.orderId, eventType: 'placed', data: alpOrder });
    await db.query('COMMIT');

    await publishEvent(
      EventTopics.trading.orderAck,
      'ORDER_ACK',
      { orderId: payload.orderId, broker: 'alpaca', alpaca_order_id: alpOrder.id },
      { idempotencyKey: payload.orderId }
    );
  } catch (err: any) {
    await db.query('ROLLBACK');
    const msg = err?.response?.data?.message || err?.message || 'alpaca_order_failed';
    logger.error('alpaca_order_failed', { error: msg });
    await publishEvent(
      EventTopics.trading.orderRejected,
      'ORDER_REJECTED',
      { orderId: payload.orderId, reason: msg },
      { idempotencyKey: `rej-${payload.orderId}` }
    );
  } finally {
    db.release();
  }
}

export async function pollOpenOrders(pool: Pool) {
  const db = await pool.connect();
  try {
    const tracked = await listTrackedOrders(db);
    for (const row of tracked) {
      try {
        const resp = await client.rest.get(`/orders/${row.alpaca_order_id}`, { params: { status: 'all' } });
        const alp = resp.data;
        const filledQty = Number(alp.filled_qty || 0);
        const prevFilled = Number(row.filled_qty || 0);
        const delta = filledQty - prevFilled;
        await updateMapping(db, {
          orderId: row.order_id,
          status: alp.status,
          filledQty,
          avgPrice: alp.filled_avg_price ? Number(alp.filled_avg_price) : null,
          raw: alp
        });

        if (delta > 0) {
          await appendBrokerEvent(db, { orderId: row.order_id, eventType: 'fill', data: alp });
          await publishEvent(
            EventTopics.trading.orderFill,
            'ORDER_FILL',
            {
              orderId: row.order_id,
              broker: 'alpaca',
              quantity: delta,
              filled_qty: filledQty,
              avg_price: alp.filled_avg_price ? Number(alp.filled_avg_price) : null
            },
            { idempotencyKey: `${row.order_id}-fill-${filledQty}` }
          );
        }

        if (alp.status === 'canceled' || alp.status === 'rejected') {
          await appendBrokerEvent(db, { orderId: row.order_id, eventType: 'rejected', data: alp });
          await publishEvent(
            EventTopics.trading.orderRejected,
            'ORDER_REJECTED',
            { orderId: row.order_id, reason: alp.cancel_reason || 'rejected' },
            { idempotencyKey: `rej-${row.order_id}` }
          );
        }

        if (alp.status === 'filled') {
          await appendBrokerEvent(db, { orderId: row.order_id, eventType: 'filled', data: alp });
          await publishEvent(
            EventTopics.trading.orderAck,
            'ORDER_DONE',
            { orderId: row.order_id, broker: 'alpaca', status: 'filled' },
            { idempotencyKey: `done-${row.order_id}` }
          );
        }
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'poll_failed';
        logger.warn('alpaca_poll_failed', { order_id: row.order_id, error: msg });
      }
    }
  } finally {
    db.release();
  }
}

