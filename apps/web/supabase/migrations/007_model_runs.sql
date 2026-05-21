-- ============================================================
-- Aion Mind - Model run logging
-- Migration: 007_model_runs
-- ============================================================

CREATE TABLE IF NOT EXISTS model_runs (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id        UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  model_decision_id      UUID        REFERENCES model_decisions(id) ON DELETE SET NULL,
  assistant_message_id   UUID        REFERENCES messages(id) ON DELETE SET NULL,
  client_app             TEXT        NOT NULL DEFAULT 'web',
  role                   TEXT        NOT NULL,
  status                 TEXT        NOT NULL,
  provider               TEXT        NOT NULL,
  model                  TEXT        NOT NULL,
  selected               BOOLEAN     NOT NULL DEFAULT FALSE,
  output_text            TEXT,
  input_tokens           INTEGER,
  output_tokens          INTEGER,
  cost_usd_micros        BIGINT,
  latency_ms             INTEGER,
  finish_reason          TEXT,
  error_message          TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT model_runs_client_app_check CHECK (client_app IN ('web', 'desktop')),
  CONSTRAINT model_runs_role_check CHECK (role IN ('candidate', 'judge')),
  CONSTRAINT model_runs_status_check CHECK (status IN ('success', 'error', 'stopped'))
);

CREATE INDEX IF NOT EXISTS model_runs_decision_created_idx
  ON model_runs (model_decision_id, created_at ASC);

CREATE INDEX IF NOT EXISTS model_runs_user_created_idx
  ON model_runs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS model_runs_conversation_created_idx
  ON model_runs (conversation_id, created_at DESC);

ALTER TABLE model_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "model_runs: select own" ON model_runs FOR SELECT
  USING (user_id = auth.jwt() ->> 'sub');
