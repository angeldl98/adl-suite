import { Pool } from 'pg';
import { databaseUrl } from '../config';

export const pool = new Pool({ connectionString: databaseUrl });

export async function assertSchemaPresent() {
  const res = await pool.query(
    `
      SELECT COUNT(*) AS count
      FROM information_schema.tables
      WHERE table_schema = 'brain'
        AND table_name IN ('tasks', 'task_events')
    `
  );
  const count = Number(res.rows[0]?.count || 0);
  if (count < 2) {
    throw new Error('Brain schema is missing. Run migrations before starting the service.');
  }
}

