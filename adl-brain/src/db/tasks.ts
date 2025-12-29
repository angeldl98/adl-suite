import { v4 as uuid } from 'uuid';
import { PoolClient } from 'pg';
import { pool } from './pool';

export type TaskStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED' | 'RETRY' | 'DLQ';

export type TaskRow = {
  id: string;
  type: string;
  status: TaskStatus;
  idempotency_key: string;
  payload_json: any;
  result_json: any;
  error_json: any;
  attempts: number;
  next_run_at: Date | null;
  locked_at: Date | null;
  locked_by: string | null;
  created_at: Date;
  updated_at: Date;
};

type EventName = 'CREATED' | 'EXISTING' | 'RUNNING' | 'DONE' | 'RETRY' | 'DLQ';

const TASK_FIELDS = `
  id, type, status, idempotency_key, payload_json, result_json, error_json,
  attempts, next_run_at, locked_at, locked_by, created_at, updated_at
`;

async function appendEventTx(client: PoolClient, taskId: string, event: EventName, meta: any) {
  await client.query(
    `INSERT INTO brain.task_events (task_id, event, meta_json) VALUES ($1, $2, $3)`,
    [taskId, event, meta || {}]
  );
}

export async function createTask(type: string, payload: any, idempotencyKey: string): Promise<TaskRow> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `
        INSERT INTO brain.tasks (id, type, status, idempotency_key, payload_json, attempts)
        VALUES ($1, $2, 'PENDING', $3, $4, 0)
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING ${TASK_FIELDS}
      `,
      [uuid(), type, idempotencyKey, payload ?? {}]
    );

    let task: TaskRow;
    if (inserted.rowCount) {
      task = inserted.rows[0];
      await appendEventTx(client, task.id, 'CREATED', { idempotencyKey });
    } else {
      const existing = await client.query(
        `SELECT ${TASK_FIELDS} FROM brain.tasks WHERE idempotency_key = $1`,
        [idempotencyKey]
      );
      task = existing.rows[0];
      if (task.type !== type) {
        throw new Error('idempotency_type_mismatch');
      }
      await appendEventTx(client, task.id, 'EXISTING', { idempotencyKey });
    }

    await client.query('COMMIT');
    return task;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getTask(id: string): Promise<TaskRow | null> {
  const res = await pool.query(`SELECT ${TASK_FIELDS} FROM brain.tasks WHERE id = $1`, [id]);
  return res.rowCount ? (res.rows[0] as TaskRow) : null;
}

export async function leaseNextTask(workerId: string): Promise<TaskRow | null> {
  const client = await pool.connect();
  const now = new Date();
  try {
    await client.query('BEGIN');
    const res = await client.query(
      `
        SELECT ${TASK_FIELDS}
        FROM brain.tasks
        WHERE status IN ('PENDING', 'RETRY')
          AND (next_run_at IS NULL OR next_run_at <= $1)
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `,
      [now]
    );

    if (!res.rowCount) {
      await client.query('COMMIT');
      return null;
    }

    const task = res.rows[0] as TaskRow;
    const attempts = task.attempts + 1;
    const updated = await client.query(
      `
        UPDATE brain.tasks
        SET status = 'RUNNING',
            attempts = $1,
            locked_at = $2,
            locked_by = $3,
            updated_at = $2
        WHERE id = $4
        RETURNING ${TASK_FIELDS}
      `,
      [attempts, now, workerId, task.id]
    );

    const leased = updated.rows[0] as TaskRow;
    await appendEventTx(client, leased.id, 'RUNNING', { workerId });
    await client.query('COMMIT');
    return leased;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function completeTask(taskId: string, result: any) {
  const client = await pool.connect();
  const now = new Date();
  try {
    await client.query('BEGIN');
    await client.query(
      `
        UPDATE brain.tasks
        SET status = 'DONE',
            result_json = $1,
            error_json = NULL,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = $2
        WHERE id = $3
      `,
      [result ?? {}, now, taskId]
    );
    await appendEventTx(client, taskId, 'DONE', { result });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function retryTask(task: TaskRow, error: any, nextRunAt: Date) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `
        UPDATE brain.tasks
        SET status = 'RETRY',
            error_json = $1,
            next_run_at = $2,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = $2
        WHERE id = $3
      `,
      [error ?? {}, nextRunAt, task.id]
    );
    await appendEventTx(client, task.id, 'RETRY', { error, nextRunAt });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function dlqTask(task: TaskRow, error: any) {
  const client = await pool.connect();
  const now = new Date();
  try {
    await client.query('BEGIN');
    await client.query(
      `
        UPDATE brain.tasks
        SET status = 'DLQ',
            error_json = $1,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = $2
        WHERE id = $3
      `,
      [error ?? {}, now, task.id]
    );
    await appendEventTx(client, task.id, 'DLQ', { error });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function countDlq(): Promise<number> {
  const res = await pool.query(`SELECT COUNT(*) AS count FROM brain.tasks WHERE status = 'DLQ'`);
  return Number(res.rows[0]?.count || 0);
}

export async function listDlqTasks(limit = 50): Promise<TaskRow[]> {
  const res = await pool.query(
    `SELECT ${TASK_FIELDS} FROM brain.tasks WHERE status = 'DLQ' ORDER BY updated_at DESC LIMIT $1`,
    [limit]
  );
  return res.rows as TaskRow[];
}

