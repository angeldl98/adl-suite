CREATE SCHEMA IF NOT EXISTS trading;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS trading.broker_alpaca_orders (
  order_id UUID PRIMARY KEY,
  alpaca_order_id TEXT NOT NULL,
  client_order_id TEXT NOT NULL,
  status TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,
  qty NUMERIC NOT NULL,
  filled_qty NUMERIC NOT NULL DEFAULT 0,
  avg_price NUMERIC,
  raw_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.broker_alpaca_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_broker_alpaca_orders_status ON trading.broker_alpaca_orders(status);
CREATE INDEX IF NOT EXISTS idx_broker_alpaca_events_order_id ON trading.broker_alpaca_events(order_id);

