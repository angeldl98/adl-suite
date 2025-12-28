import { pool } from '../db/pool';
import logger from '../utils/logger';
import { subscribeToTopics, pollEvents, ackEvent } from '../lib/eventbus';
import { EventTopics, OrderStatus } from '@adl/trading-contracts';
import {
  appendOrderEvent,
  getOrder,
  insertFill,
  updateOrderStatus,
  updatePositionAndCash
} from '../services/orders';

const SERVICE = 'engine-trading';
const GROUP = 'trading-consumers';

export async function startEventConsumer() {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };

  const topics = [EventTopics.trading.orderAck, EventTopics.trading.orderFill, EventTopics.trading.orderRejected];
  const ensureSubscribed = async () => {
    try {
      await subscribeToTopics(SERVICE, GROUP, topics);
    } catch (err: any) {
      logger.error('eventbus_subscribe_failed', { error: err?.message });
      throw err;
    }
  };
  await ensureSubscribed();
  async function loop() {
    if (stopped) return;
    const client = await pool.connect();
    try {
      for (const topic of topics) {
        try {
          const events = await pollEvents(SERVICE, GROUP, [topic], { count: 10, blockMs: 1000 });
          for (const evt of events) {
            const payload = evt?.event?.payload || {};
            const stream = evt.stream;
            const id = evt.id;
            try {
              if (!payload?.orderId) {
                await ackEvent(stream, GROUP, id);
                continue;
              }
              if (topic === EventTopics.trading.orderAck) {
                await handleAck(client, payload.orderId);
              } else if (topic === EventTopics.trading.orderFill) {
                const qty = Number(payload.quantity || payload.filled_qty || 0);
                const price = payload.avg_price ? Number(payload.avg_price) : payload.price ? Number(payload.price) : null;
                await handleFill(client, payload.orderId, qty, price, id);
              } else if (topic === EventTopics.trading.orderRejected) {
                await handleReject(client, payload.orderId, payload.reason || 'rejected');
              }
            } catch (err: any) {
              logger.error('event_handle_failed', { topic, error: err?.message });
            } finally {
              await ackEvent(stream, GROUP, id);
            }
          }
        } catch (err: any) {
          const msg = err?.response?.data?.message || err?.response?.data?.error || err?.message;
          logger.warn('event_poll_failed', { topic, error: msg });
          try { await ensureSubscribed(); } catch {}
        }
      }
    } finally {
      client.release();
      if (!stopped) {
        timer = setTimeout(loop, 500);
      }
    }
  }

  loop();
  return stop;
}

async function handleAck(client: any, orderId: string) {
  await client.query('BEGIN');
  try {
    await updateOrderStatus(client, orderId, 'ACK' as OrderStatus);
    await appendOrderEvent(client, orderId, 'ACK');
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function handleReject(client: any, orderId: string, reason: string) {
  await client.query('BEGIN');
  try {
    await updateOrderStatus(client, orderId, 'CANCELLED' as OrderStatus);
    await appendOrderEvent(client, orderId, 'CANCELLED', reason);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function handleFill(client: any, orderId: string, fillQty: number, price: number | null, brokerEventId: string) {
  if (!fillQty || !price) return;
  await client.query('BEGIN');
  try {
    const order = await getOrder(client, orderId);
    if (!order) {
      await client.query('ROLLBACK');
      return;
    }
    const inserted = await insertFill(client, {
      orderId,
      symbol: order.order.symbol,
      side: order.order.side,
      quantity: fillQty,
      price,
      brokerEventId
    });
    if (inserted) {
      await updatePositionAndCash(client, {
        portfolioId: order.order.portfolio_id,
        symbol: order.order.symbol,
        side: order.order.side,
        quantity: fillQty,
        price,
        orderId
      });
    }

    const totalFilled = (order.fills || []).reduce((acc: number, f: any) => acc + Number(f.quantity || 0), 0) + fillQty;
    const orderQty = Number(order.order.quantity || 0);
    if (totalFilled >= orderQty) {
      await updateOrderStatus(client, orderId, 'FILLED' as OrderStatus);
      await appendOrderEvent(client, orderId, 'FILLED');
      await updateOrderStatus(client, orderId, 'COMPLETED' as OrderStatus);
      await appendOrderEvent(client, orderId, 'COMPLETED');
    } else {
      await updateOrderStatus(client, orderId, 'PARTIAL' as OrderStatus);
      await appendOrderEvent(client, orderId, 'PARTIAL');
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

