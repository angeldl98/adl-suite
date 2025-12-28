import { Pool } from 'pg';
import logger from '../utils/logger';
import { publishEvent } from '../lib/eventbus';

const BATCH_SIZE = 20;
const LOOP_MS = 1000;

export function startOutboxPublisher(pool: Pool) {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };

  async function loop() {
    if (stopped) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `SELECT * FROM trading.outbox_events WHERE status='pending' ORDER BY created_at ASC LIMIT $1 FOR UPDATE SKIP LOCKED`,
        [BATCH_SIZE]
      );

      for (const row of res.rows) {
        try {
          await publishEvent(row.event_type, row.event_type, row.payload_json, { idempotencyKey: row.id });
          await client.query(
            `UPDATE trading.outbox_events SET status='published', published_at=now(), publish_attempts=publish_attempts+1 WHERE id=$1`,
            [row.id]
          );
        } catch (err: any) {
          const attempts = Number(row.publish_attempts || 0) + 1;
          await client.query(
            `UPDATE trading.outbox_events SET publish_attempts=$2 WHERE id=$1`,
            [row.id, attempts]
          );
          logger.warn('outbox_publish_failed', { id: row.id, error: err?.message, attempts });
        }
      }

      await client.query('COMMIT');
    } catch (err: any) {
      await client.query('ROLLBACK');
      logger.error('outbox_loop_error', { error: err?.message });
    } finally {
      client.release();
      if (!stopped) {
        timer = setTimeout(loop, LOOP_MS);
      }
    }
  }

  loop();
  return stop;
}

