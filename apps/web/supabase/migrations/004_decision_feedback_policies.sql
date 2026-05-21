-- ============================================================
-- Aion Mind - Model decision and feedback policy hardening
-- Migration: 004_decision_feedback_policies
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'model_decisions'
      AND policyname = 'model_decisions: insert own'
  ) THEN
    CREATE POLICY "model_decisions: insert own" ON model_decisions FOR INSERT
      WITH CHECK (user_id = auth.jwt() ->> 'sub');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'model_decisions'
      AND policyname = 'model_decisions: update own'
  ) THEN
    CREATE POLICY "model_decisions: update own" ON model_decisions FOR UPDATE
      USING (user_id = auth.jwt() ->> 'sub')
      WITH CHECK (user_id = auth.jwt() ->> 'sub');
  END IF;
END $$;

ALTER POLICY "message_feedback: update own" ON message_feedback
  USING (user_id = auth.jwt() ->> 'sub')
  WITH CHECK (user_id = auth.jwt() ->> 'sub');
