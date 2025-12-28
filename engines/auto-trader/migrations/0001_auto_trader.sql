CREATE SCHEMA IF NOT EXISTS trading;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS trading.auto_trader_state (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.auto_trader_trades (
  symbol TEXT PRIMARY KEY,
  last_trade_ts TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS trading.auto_trader_pauses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  paused_until TIMESTAMPTZ NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.auto_trader_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trading.market_bars (
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL,
  open NUMERIC NOT NULL,
  high NUMERIC NOT NULL,
  low NUMERIC NOT NULL,
  close NUMERIC NOT NULL,
  volume NUMERIC NOT NULL,
  source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(symbol, timeframe, ts, source)
);

CREATE TABLE IF NOT EXISTS trading.market_features (
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL,
  feature_name TEXT NOT NULL,
  feature_value NUMERIC NOT NULL,
  version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(symbol, timeframe, ts, feature_name, version)
);

CREATE TABLE IF NOT EXISTS trading.signals_raw (
  signal_id UUID PRIMARY KEY,
  symbol TEXT NOT NULL,
  horizon TEXT,
  side TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL,
  raw_confidence NUMERIC,
  reason TEXT,
  features_ref JSONB,
  source TEXT NOT NULL DEFAULT 'auto-trader'
);

CREATE TABLE IF NOT EXISTS trading.signals_decisions (
  signal_id UUID PRIMARY KEY,
  decision TEXT NOT NULL,
  decision_reason TEXT,
  risk_budget NUMERIC,
  created_order_id UUID,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.trade_context (
  order_id UUID PRIMARY KEY,
  signal_id UUID,
  symbol TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL,
  portfolio_equity NUMERIC,
  exposure_before NUMERIC,
  exposure_after NUMERIC,
  volatility NUMERIC,
  spread_estimate NUMERIC,
  market_session TEXT,
  features_ref JSONB
);

CREATE TABLE IF NOT EXISTS trading.performance_daily (
  date DATE PRIMARY KEY,
  win_rate NUMERIC,
  avg_win NUMERIC,
  avg_loss NUMERIC,
  expectancy NUMERIC,
  profit_factor NUMERIC,
  max_drawdown NUMERIC,
  trades INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trading.performance_by_feature (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_name TEXT NOT NULL,
  feature_value TEXT NOT NULL,
  expectancy NUMERIC,
  win_rate NUMERIC,
  trades INTEGER,
  bucket_date DATE NOT NULL,
  UNIQUE(feature_name, feature_value, bucket_date)
);

CREATE TABLE IF NOT EXISTS trading.performance_by_signal (
  signal_reason TEXT NOT NULL,
  expectancy NUMERIC,
  win_rate NUMERIC,
  trades INTEGER,
  bucket_date DATE NOT NULL,
  PRIMARY KEY(signal_reason, bucket_date)
);

