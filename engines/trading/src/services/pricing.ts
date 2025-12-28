import { PoolClient } from 'pg';
import { PriceSnapshot } from '@adl/trading-contracts';
import { v4 as uuid } from 'uuid';

export async function getLastPrice(client: PoolClient, symbol: string): Promise<number | null> {
  const res = await client.query('SELECT price FROM trading.price_snapshot WHERE symbol=$1 ORDER BY as_of DESC LIMIT 1', [symbol]);
  if (res.rowCount === 0) return null;
  return Number(res.rows[0].price);
}

export async function insertPriceSnapshot(client: PoolClient, snapshot: PriceSnapshot) {
  await client.query(
    'INSERT INTO trading.price_snapshot (id, symbol, price, as_of, source) VALUES ($1, $2, $3, $4, $5)',
    [uuid(), snapshot.symbol, snapshot.price, snapshot.asOf, snapshot.source || null]
  );
}

