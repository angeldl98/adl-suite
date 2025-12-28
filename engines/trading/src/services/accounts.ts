import { PoolClient } from 'pg';

export async function createAccount(client: PoolClient, name: string, baseCurrency = 'USD') {
  const res = await client.query(
    'INSERT INTO trading.accounts (name, base_currency) VALUES ($1,$2) RETURNING *',
    [name, baseCurrency]
  );
  return res.rows[0];
}

export async function createPortfolio(client: PoolClient, accountId: string, name: string) {
  const res = await client.query(
    'INSERT INTO trading.portfolios (account_id, name) VALUES ($1,$2) RETURNING *',
    [accountId, name]
  );
  return res.rows[0];
}

export async function setRiskLimits(client: PoolClient, accountId: string, jsonLimits: any) {
  const res = await client.query(
    `INSERT INTO trading.risk_limits (account_id, json_limits)
     VALUES ($1,$2)
     ON CONFLICT (account_id) DO UPDATE SET json_limits=$2, updated_at=now()
     RETURNING *`,
    [accountId, jsonLimits]
  );
  return res.rows[0];
}

export async function seedCash(client: PoolClient, portfolioId: string, amount: number, reason = 'seed') {
  await client.query('INSERT INTO trading.cash_ledger (portfolio_id, amount, reason, origin) VALUES ($1,$2,$3,$4)', [
    portfolioId,
    amount,
    reason,
    'adl'
  ]);
}

