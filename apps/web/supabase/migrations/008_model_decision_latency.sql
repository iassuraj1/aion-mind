-- ============================================================
-- Aion Mind - Model decision latency summary
-- Migration: 008_model_decision_latency
-- ============================================================

ALTER TABLE model_decisions
  ADD COLUMN IF NOT EXISTS routing_latency_ms INTEGER,
  ADD COLUMN IF NOT EXISTS memory_latency_ms INTEGER,
  ADD COLUMN IF NOT EXISTS model_latency_ms INTEGER,
  ADD COLUMN IF NOT EXISTS judge_latency_ms INTEGER,
  ADD COLUMN IF NOT EXISTS total_latency_ms INTEGER;
