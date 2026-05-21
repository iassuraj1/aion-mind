-- ============================================================
-- Aion Mind - Router confidence persistence
-- Migration: 006_model_decision_confidence
-- ============================================================

ALTER TABLE model_decisions
  ADD COLUMN IF NOT EXISTS confidence NUMERIC(4,3);
