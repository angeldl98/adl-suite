CREATE TABLE IF NOT EXISTS trading.outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type TEXT NOT NULL,
  aggregate_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  publish_attempts INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_outbox_status_created ON trading.outbox_events(status, created_at);

ALTER TABLE trading.fills
  ADD COLUMN IF NOT EXISTS fee NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS slippage NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS venue TEXT;

CREATE TABLE IF NOT EXISTS trading.daily_pnl (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID NOT NULL REFERENCES trading.portfolios(id),
  date DATE NOT NULL,
  realized NUMERIC NOT NULL DEFAULT 0,
  unrealized NUMERIC NOT NULL DEFAULT 0,
  fees NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (portfolio_id, date)
);

CREATE TABLE IF NOT EXISTS trading.reconcile_mismatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

