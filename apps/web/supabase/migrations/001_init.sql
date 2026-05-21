-- ============================================================
-- Aion Mind — Initial Schema
-- Migration: 001_init
-- ============================================================

-- ------------------------------------------------------------
-- Extensions
-- ------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- Table: users
-- Mirrors Clerk user IDs; holds Aion-level profile & billing.
-- ------------------------------------------------------------
CREATE TABLE users (
  id                TEXT        PRIMARY KEY,                          -- Clerk user_id (e.g. "user_2abc...")
  email             TEXT        UNIQUE NOT NULL,
  display_name      TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subscription_tier TEXT        NOT NULL DEFAULT 'free'
                    CHECK (subscription_tier IN ('free', 'pro', 'studio')),
  credits_balance   BIGINT      NOT NULL DEFAULT 0
);

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ------------------------------------------------------------
-- Table: conversations
-- ------------------------------------------------------------
CREATE TABLE conversations (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title                 TEXT,
  mode                  TEXT        NOT NULL DEFAULT 'auto',           -- 'auto' | 'reasoning' | 'creative' | etc.
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived              BOOLEAN     NOT NULL DEFAULT FALSE,
  memory_extracted_at   TIMESTAMPTZ                                    -- set by orchestrator after extraction
);

CREATE TRIGGER conversations_updated_at
  BEFORE UPDATE ON conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE INDEX conversations_user_created_idx  ON conversations (user_id, created_at  DESC);
CREATE INDEX conversations_user_updated_idx  ON conversations (user_id, updated_at  DESC);
CREATE INDEX conversations_title_trgm_idx    ON conversations USING GIN (title gin_trgm_ops);

-- ------------------------------------------------------------
-- Table: messages
-- Stores every turn in a conversation.
-- content is JSONB to support text + image + tool parts.
-- ------------------------------------------------------------
CREATE TABLE messages (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role             TEXT        NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content          JSONB       NOT NULL,
  provider         TEXT,                                               -- 'anthropic' | 'openai' | 'google' | 'groq'
  model            TEXT,                                               -- e.g. 'claude-sonnet-4-6'
  mode             TEXT,                                               -- mode active for this message
  input_tokens     INTEGER,
  output_tokens    INTEGER,
  cost_usd_micros  BIGINT,                                             -- integer micros to avoid float drift
  finish_reason    TEXT,
  is_error         BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX messages_conversation_created_idx ON messages (conversation_id, created_at ASC);

-- ------------------------------------------------------------
-- Table: credit_ledger
-- Immutable append-only log of all credit movements.
-- Two-phase: reserve (positive) → finalize (negative correction) or refund.
-- ------------------------------------------------------------
CREATE TABLE credit_ledger (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount           BIGINT      NOT NULL,                               -- positive = grant, negative = spend
  reason           TEXT        NOT NULL,                               -- 'subscription_grant' | 'message_reserve' | 'message_finalize' | 'refund'
  reference_id     UUID,                                               -- conversation_id or message_id
  balance_after    BIGINT      NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  idempotency_key  TEXT        UNIQUE NOT NULL                         -- prevents double-charging on retries
);

CREATE INDEX credit_ledger_user_created_idx ON credit_ledger (user_id, created_at DESC);

-- ------------------------------------------------------------
-- Table: memories  (Phase 4 — schema created now)
-- Vector memory store for cross-session user context.
-- ------------------------------------------------------------
CREATE TABLE memories (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content                 TEXT        NOT NULL,
  embedding               vector(1536),                                -- OpenAI text-embedding-3-small dimension
  importance              SMALLINT    NOT NULL DEFAULT 5
                          CHECK (importance BETWEEN 1 AND 10),
  category                TEXT        NOT NULL DEFAULT 'general',      -- 'identity' | 'preferences' | 'work' | 'projects' | 'goals' | 'skills'
  source_conversation_id  UUID        REFERENCES conversations(id) ON DELETE SET NULL,
  last_referenced_at      TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX memories_user_idx ON memories (user_id);

-- HNSW index for fast cosine similarity search
-- m=16: graph connectivity (higher = better recall, more memory)
-- ef_construction=64: build-time quality (higher = better index, slower build)
CREATE INDEX memories_embedding_hnsw_idx
  ON memories
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ------------------------------------------------------------
-- Table: uploaded_files  (Phase 2)
-- Tracks R2 objects so we can clean up orphaned uploads.
-- ------------------------------------------------------------
CREATE TABLE uploaded_files (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  r2_key           TEXT        UNIQUE NOT NULL,
  filename         TEXT        NOT NULL,
  mime_type        TEXT        NOT NULL,
  size_bytes       BIGINT      NOT NULL,
  conversation_id  UUID        REFERENCES conversations(id) ON DELETE SET NULL,
  message_id       UUID        REFERENCES messages(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX uploaded_files_user_idx ON uploaded_files (user_id);
CREATE INDEX uploaded_files_orphan_idx ON uploaded_files (conversation_id, created_at)
  WHERE conversation_id IS NULL;

-- ============================================================
-- Row-Level Security
-- Every table: a user can only access rows where user_id = their Clerk sub.
-- auth.jwt() ->> 'sub' returns the Clerk user_id from the JWT.
-- ============================================================

ALTER TABLE users           ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages        ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger   ENABLE ROW LEVEL SECURITY;
ALTER TABLE memories        ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_files  ENABLE ROW LEVEL SECURITY;

-- Users
CREATE POLICY "users: select own"  ON users FOR SELECT USING (id = auth.jwt() ->> 'sub');
CREATE POLICY "users: update own"  ON users FOR UPDATE USING (id = auth.jwt() ->> 'sub');

-- Conversations
CREATE POLICY "conversations: select own"  ON conversations FOR SELECT USING (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "conversations: insert own"  ON conversations FOR INSERT WITH CHECK (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "conversations: update own"  ON conversations FOR UPDATE USING (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "conversations: delete own"  ON conversations FOR DELETE USING (user_id = auth.jwt() ->> 'sub');

-- Messages (inherit ownership via conversation)
CREATE POLICY "messages: select own" ON messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND c.user_id = auth.jwt() ->> 'sub'
    )
  );

CREATE POLICY "messages: insert own" ON messages FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND c.user_id = auth.jwt() ->> 'sub'
    )
  );

-- Credit ledger (read-only for users; writes happen via service role in API routes)
CREATE POLICY "credit_ledger: select own" ON credit_ledger FOR SELECT
  USING (user_id = auth.jwt() ->> 'sub');

-- Memories
CREATE POLICY "memories: select own"  ON memories FOR SELECT  USING (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "memories: insert own"  ON memories FOR INSERT  WITH CHECK (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "memories: update own"  ON memories FOR UPDATE  USING (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "memories: delete own"  ON memories FOR DELETE  USING (user_id = auth.jwt() ->> 'sub');

-- Uploaded files
CREATE POLICY "uploaded_files: select own"  ON uploaded_files FOR SELECT  USING (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "uploaded_files: insert own"  ON uploaded_files FOR INSERT  WITH CHECK (user_id = auth.jwt() ->> 'sub');
CREATE POLICY "uploaded_files: delete own"  ON uploaded_files FOR DELETE  USING (user_id = auth.jwt() ->> 'sub');

-- ============================================================
-- RPC Functions (called from API routes via service role)
-- These run with SECURITY DEFINER to bypass RLS where needed.
-- ============================================================

-- Atomically reserve credits and write a ledger entry.
-- Returns the new ledger row id (used to finalize or refund).
CREATE OR REPLACE FUNCTION reserve_credits(
  p_user_id        TEXT,
  p_amount         BIGINT,        -- positive number = amount to reserve (will be stored negative)
  p_reference_id   UUID,
  p_idempotency_key TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_balance    BIGINT;
  v_ledger_id  UUID;
BEGIN
  -- Check for existing reservation (idempotent)
  SELECT id INTO v_ledger_id
  FROM credit_ledger
  WHERE idempotency_key = p_idempotency_key;

  IF v_ledger_id IS NOT NULL THEN
    RETURN v_ledger_id;
  END IF;

  -- Lock the user row and get current balance
  SELECT credits_balance INTO v_balance
  FROM users
  WHERE id = p_user_id
  FOR UPDATE;

  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'insufficient_credits' USING HINT = 'balance=' || v_balance::TEXT;
  END IF;

  -- Debit balance
  UPDATE users
  SET credits_balance = credits_balance - p_amount
  WHERE id = p_user_id;

  -- Write ledger entry
  INSERT INTO credit_ledger (user_id, amount, reason, reference_id, balance_after, idempotency_key)
  VALUES (p_user_id, -p_amount, 'message_reserve', p_reference_id, v_balance - p_amount, p_idempotency_key)
  RETURNING id INTO v_ledger_id;

  RETURN v_ledger_id;
END;
$$;

-- Finalize a reservation: adjust the reserved amount to actual cost.
-- actual_amount must be <= reserved_amount (we only reserved the max).
CREATE OR REPLACE FUNCTION finalize_credits(
  p_ledger_id     UUID,
  p_actual_amount BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_reserved   BIGINT;
  v_user_id    TEXT;
  v_refund     BIGINT;
BEGIN
  SELECT ABS(amount), user_id INTO v_reserved, v_user_id
  FROM credit_ledger
  WHERE id = p_ledger_id;

  v_refund := v_reserved - p_actual_amount;

  IF v_refund > 0 THEN
    -- Refund the difference
    UPDATE users
    SET credits_balance = credits_balance + v_refund
    WHERE id = v_user_id;

    INSERT INTO credit_ledger (user_id, amount, reason, reference_id, balance_after, idempotency_key)
    SELECT v_user_id,
           v_refund,
           'message_finalize_refund',
           p_ledger_id,
           (SELECT credits_balance FROM users WHERE id = v_user_id),
           'finalize_' || p_ledger_id::TEXT
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
END;
$$;

-- Fully refund a reservation (e.g. on stream error).
CREATE OR REPLACE FUNCTION refund_credits(p_ledger_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_reserved BIGINT;
  v_user_id  TEXT;
BEGIN
  SELECT ABS(amount), user_id INTO v_reserved, v_user_id
  FROM credit_ledger
  WHERE id = p_ledger_id;

  UPDATE users
  SET credits_balance = credits_balance + v_reserved
  WHERE id = v_user_id;

  INSERT INTO credit_ledger (user_id, amount, reason, reference_id, balance_after, idempotency_key)
  SELECT v_user_id,
         v_reserved,
         'refund',
         p_ledger_id,
         (SELECT credits_balance FROM users WHERE id = v_user_id),
         'refund_' || p_ledger_id::TEXT
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;
