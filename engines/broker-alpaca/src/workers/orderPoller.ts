import { Pool } from 'pg';
import logger from '../utils/logger';
import { pollOpenOrders } from '../services/orders';

export function startOrderPoller(pool: Pool, intervalMs = 3000) {
  async function loop() {
    try {
      await pollOpenOrders(pool);
    } catch (err: any) {
      logger.warn('order_poll_loop_error', { error: err?.message });
    } finally {
      setTimeout(loop, intervalMs);
    }
  }
  loop();
}

