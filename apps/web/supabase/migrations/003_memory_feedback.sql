-- ============================================================
-- Aion Mind - Memory retrieval helpers and message feedback
-- Migration: 003_memory_feedback
-- ============================================================

ALTER TABLE messages
  ADD COLUMN client_message_id TEXT;

CREATE INDEX messages_conversation_client_idx
  ON messages (conversation_id, client_message_id)
  WHERE client_message_id IS NOT NULL;

CREATE TABLE message_feedback (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id    UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  message_id         UUID        REFERENCES messages(id) ON DELETE SET NULL,
  message_client_id  TEXT        NOT NULL,
  rating             TEXT        NOT NULL CHECK (rating IN ('up', 'down')),
  note               TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, conversation_id, message_client_id)
);

CREATE TRIGGER message_feedback_updated_at
  BEFORE UPDATE ON message_feedback
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE INDEX message_feedback_user_created_idx
  ON message_feedback (user_id, created_at DESC);

CREATE INDEX message_feedback_conversation_idx
  ON message_feedback (conversation_id, created_at DESC);

ALTER TABLE message_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "message_feedback: select own" ON message_feedback FOR SELECT
  USING (user_id = auth.jwt() ->> 'sub');

CREATE POLICY "message_feedback: insert own" ON message_feedback FOR INSERT
  WITH CHECK (user_id = auth.jwt() ->> 'sub');

CREATE POLICY "message_feedback: update own" ON message_feedback FOR UPDATE
  USING (user_id = auth.jwt() ->> 'sub');
