-- ============================================================
-- Aion Mind - Model decision persistence
-- Migration: 002_model_decisions
-- ============================================================

CREATE TABLE model_decisions (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id        UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  assistant_message_id   UUID        REFERENCES messages(id) ON DELETE SET NULL,
  requested_model        TEXT        NOT NULL,
  selected_model         TEXT        NOT NULL,
  selected_provider      TEXT        NOT NULL,
  task_type              TEXT        NOT NULL,
  reason                 TEXT        NOT NULL,
  candidate_models       JSONB       NOT NULL DEFAULT '[]'::jsonb,
  candidate_labels       JSONB       NOT NULL DEFAULT '[]'::jsonb,
  used_consensus         BOOLEAN     NOT NULL DEFAULT FALSE,
  used_fallback          BOOLEAN     NOT NULL DEFAULT FALSE,
  judge_model            TEXT,
  judge_selected_model   TEXT,
  judge_confidence       NUMERIC(4,3),
  judge_rationale        TEXT,
  routing_source         TEXT        NOT NULL DEFAULT 'orchestrator',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX model_decisions_user_created_idx
  ON model_decisions (user_id, created_at DESC);

CREATE INDEX model_decisions_conversation_created_idx
  ON model_decisions (conversation_id, created_at DESC);

ALTER TABLE model_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "model_decisions: select own" ON model_decisions FOR SELECT
  USING (user_id = auth.jwt() ->> 'sub');
