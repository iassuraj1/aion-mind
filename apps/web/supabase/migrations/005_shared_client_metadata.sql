-- ============================================================
-- Aion Mind - Shared web/desktop client metadata
-- Migration: 005_shared_client_metadata
-- ============================================================
--
-- Web and desktop data intentionally live in the same user-owned tables.
-- client_app only records where a row originated so analytics/debugging can
-- distinguish web-created rows from Electron desktop-created rows.

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

ALTER TABLE model_decisions
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

ALTER TABLE message_feedback
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

ALTER TABLE memories
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

ALTER TABLE uploaded_files
  ADD COLUMN IF NOT EXISTS client_app TEXT NOT NULL DEFAULT 'web';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'conversations_client_app_check'
  ) THEN
    ALTER TABLE conversations
      ADD CONSTRAINT conversations_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'messages_client_app_check'
  ) THEN
    ALTER TABLE messages
      ADD CONSTRAINT messages_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'model_decisions_client_app_check'
  ) THEN
    ALTER TABLE model_decisions
      ADD CONSTRAINT model_decisions_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'message_feedback_client_app_check'
  ) THEN
    ALTER TABLE message_feedback
      ADD CONSTRAINT message_feedback_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'memories_client_app_check'
  ) THEN
    ALTER TABLE memories
      ADD CONSTRAINT memories_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uploaded_files_client_app_check'
  ) THEN
    ALTER TABLE uploaded_files
      ADD CONSTRAINT uploaded_files_client_app_check
      CHECK (client_app IN ('web', 'desktop'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS conversations_user_client_updated_idx
  ON conversations (user_id, client_app, updated_at DESC);

CREATE INDEX IF NOT EXISTS messages_conversation_client_app_idx
  ON messages (conversation_id, client_app, created_at ASC);

CREATE INDEX IF NOT EXISTS model_decisions_user_client_created_idx
  ON model_decisions (user_id, client_app, created_at DESC);
