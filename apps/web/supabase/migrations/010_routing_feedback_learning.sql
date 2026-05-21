-- ============================================================
-- Aion Mind - Routing feedback learning
-- Migration: 010_routing_feedback_learning
-- ============================================================

CREATE TABLE IF NOT EXISTS routing_model_feedback (
  user_id          TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_type        TEXT        NOT NULL,
  model            TEXT        NOT NULL,
  upvotes          INTEGER     NOT NULL DEFAULT 0 CHECK (upvotes >= 0),
  downvotes        INTEGER     NOT NULL DEFAULT 0 CHECK (downvotes >= 0),
  sample_count     INTEGER     NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
  score            NUMERIC(5,4) NOT NULL DEFAULT 0,
  last_feedback_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, task_type, model)
);

CREATE INDEX IF NOT EXISTS routing_model_feedback_user_task_score_idx
  ON routing_model_feedback (user_id, task_type, score DESC, sample_count DESC);

CREATE TRIGGER routing_model_feedback_updated_at
  BEFORE UPDATE ON routing_model_feedback
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE FUNCTION apply_routing_feedback(
  p_user_id TEXT,
  p_task_type TEXT,
  p_model TEXT,
  p_previous_rating TEXT,
  p_next_rating TEXT
) RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  previous_rating TEXT;
  delta_up INTEGER := 0;
  delta_down INTEGER := 0;
BEGIN
  IF p_next_rating NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'invalid routing feedback rating: %', p_next_rating;
  END IF;

  previous_rating := CASE
    WHEN p_previous_rating IN ('up', 'down') THEN p_previous_rating
    ELSE NULL
  END;

  IF previous_rating = p_next_rating THEN
    RETURN;
  END IF;

  delta_up := CASE WHEN p_next_rating = 'up' THEN 1 ELSE 0 END
    - CASE WHEN previous_rating = 'up' THEN 1 ELSE 0 END;
  delta_down := CASE WHEN p_next_rating = 'down' THEN 1 ELSE 0 END
    - CASE WHEN previous_rating = 'down' THEN 1 ELSE 0 END;

  INSERT INTO routing_model_feedback (
    user_id,
    task_type,
    model,
    upvotes,
    downvotes,
    sample_count,
    score,
    last_feedback_at
  ) VALUES (
    p_user_id,
    p_task_type,
    p_model,
    CASE WHEN p_next_rating = 'up' THEN 1 ELSE 0 END,
    CASE WHEN p_next_rating = 'down' THEN 1 ELSE 0 END,
    1,
    CASE WHEN p_next_rating = 'up' THEN 1 ELSE -1 END,
    NOW()
  )
  ON CONFLICT (user_id, task_type, model)
  DO UPDATE SET
    upvotes = GREATEST(0, routing_model_feedback.upvotes + delta_up),
    downvotes = GREATEST(0, routing_model_feedback.downvotes + delta_down),
    last_feedback_at = NOW();

  UPDATE routing_model_feedback
  SET
    sample_count = upvotes + downvotes,
    score = CASE
      WHEN upvotes + downvotes > 0
        THEN ROUND(((upvotes - downvotes)::NUMERIC / (upvotes + downvotes)::NUMERIC), 4)
      ELSE 0
    END
  WHERE user_id = p_user_id
    AND task_type = p_task_type
    AND model = p_model;
END;
$$;

ALTER TABLE routing_model_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "routing_model_feedback: select own"
  ON routing_model_feedback FOR SELECT
  USING (user_id = auth.jwt() ->> 'sub');
