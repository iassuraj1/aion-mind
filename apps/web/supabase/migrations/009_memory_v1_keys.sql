-- ============================================================
-- Aion Mind - Memory V1 duplicate protection
-- Migration: 009_memory_v1_keys
-- ============================================================

ALTER TABLE memories
  ADD COLUMN IF NOT EXISTS memory_key TEXT;

WITH keyed_memories AS (
  SELECT
    id,
    lower(trim(both '-' from regexp_replace(category || ':' || content, '[^a-zA-Z0-9]+', '-', 'g'))) AS base_key,
    row_number() OVER (
      PARTITION BY lower(trim(both '-' from regexp_replace(category || ':' || content, '[^a-zA-Z0-9]+', '-', 'g')))
      ORDER BY created_at ASC, id ASC
    ) AS duplicate_index
  FROM memories
  WHERE memory_key IS NULL
)
UPDATE memories
SET memory_key = CASE
  WHEN keyed_memories.duplicate_index = 1 THEN keyed_memories.base_key
  ELSE keyed_memories.base_key || '-' || keyed_memories.duplicate_index::TEXT
END
FROM keyed_memories
WHERE memories.id = keyed_memories.id;

ALTER TABLE memories
  ALTER COLUMN memory_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS memories_user_memory_key_idx
  ON memories (user_id, memory_key);
