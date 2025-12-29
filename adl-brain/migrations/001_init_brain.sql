BEGIN;

CREATE SCHEMA IF NOT EXISTS brain;

CREATE TABLE IF NOT EXISTS brain.tasks (
  id UUID PRIMARY KEY,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  payload_json JSONB,
  result_json JSONB,
  error_json JSONB,
  attempts INT NOT NULL DEFAULT 0,
  next_run_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brain.task_events (
  id BIGSERIAL PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES brain.tasks(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brain_tasks_status_next_run
  ON brain.tasks (status, next_run_at);

CREATE INDEX IF NOT EXISTS idx_brain_tasks_idempotency
  ON brain.tasks (idempotency_key);

CREATE INDEX IF NOT EXISTS idx_brain_events_task
  ON brain.task_events (task_id);

COMMIT;

