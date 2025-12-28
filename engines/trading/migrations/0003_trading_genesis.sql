CREATE TABLE IF NOT EXISTS trading.system_meta (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.external_baseline_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts TIMESTAMPTZ NOT NULL,
  broker TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'external_pre_adl',
  cash JSONB NOT NULL,
  positions JSONB NOT NULL,
  genesis_ts TIMESTAMPTZ NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE trading.orders
  ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'adl';

ALTER TABLE trading.positions
  ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'adl';

ALTER TABLE trading.cash_ledger
  ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'adl';

-- Backfill existing rows to explicit 'adl'
UPDATE trading.orders SET origin='adl' WHERE origin IS NULL;
UPDATE trading.positions SET origin='adl' WHERE origin IS NULL;
UPDATE trading.cash_ledger SET origin='adl' WHERE origin IS NULL;

