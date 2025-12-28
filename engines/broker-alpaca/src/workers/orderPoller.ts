import { Pool } from 'pg';
import logger from '../utils/logger';
import { pollOpenOrders } from '../services/orders';

export function startOrderPoller(pool: Pool, intervalMs = 3000) {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };

  async function loop() {
    if (stopped) return;
    try {
      await pollOpenOrders(pool);
    } catch (err: any) {
      logger.warn('order_poll_loop_error', { error: err?.message });
    } finally {
      if (!stopped) {
        timer = setTimeout(loop, intervalMs);
      }
    }
  }
  loop();
  return stop;
}

