import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import logger from '../utils/logger';

export async function runMigrations(pool: Pool) {
  const dir = path.join(process.cwd(), 'migrations');
  if (!fs.existsSync(dir)) {
    logger.warn('migrations_dir_missing', { dir });
    return;
  }
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await pool.query(sql);
    logger.info('migration_applied', { file });
  }
}

