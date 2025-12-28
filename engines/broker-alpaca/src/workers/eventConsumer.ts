import { Pool } from 'pg';
import logger from '../utils/logger';
import { pollEvents, subscribeToTopics, ackEvent } from '../lib/eventbus';
import { EventTopics } from '@adl/trading-contracts';
import { handleOrderSent } from '../services/orders';

const GROUP = 'broker-alpaca';
const SERVICE = 'broker-alpaca';

export function startEventConsumer(pool: Pool) {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };

  subscribeToTopics(SERVICE, GROUP, [EventTopics.trading.orderSent]).catch(err => {
    logger.error('eventbus_subscribe_failed', { error: err?.message });
    process.exit(1);
  });

  async function loop() {
    if (stopped) return;
    try {
      const events = await pollEvents(SERVICE, GROUP, [EventTopics.trading.orderSent], { count: 10, blockMs: 1000 });
      for (const evt of events) {
        try {
          const payload = evt?.event?.payload || {};
          await handleOrderSent(pool, {
            orderId: payload.orderId || payload.id,
            symbol: payload.symbol,
            side: payload.side,
            quantity: Number(payload.quantity),
            price: payload.price,
            limitPrice: payload.limitPrice,
            type: payload.type
          });
        } catch (err: any) {
          logger.error('order_sent_handle_failed', { error: err?.message });
        } finally {
          await ackEvent(evt.stream, GROUP, evt.id);
        }
      }
    } catch (err: any) {
      logger.warn('event_poll_failed', { error: err?.message });
    } finally {
      if (!stopped) {
        timer = setTimeout(loop, 500);
      }
    }
  }

  loop();
  return stop;
}

