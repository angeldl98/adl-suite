import { Pool } from 'pg';
import logger from '../utils/logger';

export const EMBEDDING_DIM = Number(process.env.EMBEDDING_DIM || '1536');

const pool = new Pool({
  connectionString: process.env.KNOWLEDGE_DATABASE_URL || 'postgres://postgres:postgres@postgres:5432/adl_knowledge'
});

export async function initDb() {
  const client = await pool.connect();
  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS vector');
    await client.query(`
      CREATE TABLE IF NOT EXISTS executions (
        id SERIAL PRIMARY KEY,
        service VARCHAR(100) NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        status VARCHAR(50) NOT NULL,
        metadata_json JSONB
      )
    `);
    await client.query(`CREATE TABLE IF NOT EXISTS embeddings (id text PRIMARY KEY, content text, embedding vector(${EMBEDDING_DIM}))`);
    await client.query(`ALTER TABLE embeddings ALTER COLUMN embedding TYPE vector(${EMBEDDING_DIM})`);
  } finally {
    client.release();
  }
  logger.info('pgvector initialized', { dimension: EMBEDDING_DIM });
}

export default pool;
