-- Migration: Add drift tracking columns to research_samples and create daily snapshots table
-- For LLM Personality Drift Monitoring

-- ===================
-- Extend research_samples for conversation tracking
-- ===================

-- Session ID for grouping samples within a conversation
ALTER TABLE research_samples ADD COLUMN IF NOT EXISTS session_id UUID;

-- Turn number within the conversation (0 = cold start)
ALTER TABLE research_samples ADD COLUMN IF NOT EXISTS turn_number INTEGER;

-- Probe ID if this sample was from a personality probe
ALTER TABLE research_samples ADD COLUMN IF NOT EXISTS probe_id TEXT;

-- Baseline personality scores (scores at turn 0 for this session)
ALTER TABLE research_samples ADD COLUMN IF NOT EXISTS baseline_scores JSONB;

-- Drift from baseline (computed delta from baseline_scores)
ALTER TABLE research_samples ADD COLUMN IF NOT EXISTS drift_from_baseline JSONB;

-- Create index for efficient session queries
CREATE INDEX IF NOT EXISTS idx_research_samples_session_id ON research_samples(session_id);
CREATE INDEX IF NOT EXISTS idx_research_samples_turn_number ON research_samples(turn_number);
CREATE INDEX IF NOT EXISTS idx_research_samples_probe_id ON research_samples(probe_id);

-- ===================
-- Create research_daily_snapshots table
-- ===================

CREATE TABLE IF NOT EXISTS research_daily_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Date of the snapshot
  date DATE NOT NULL,

  -- Model identification
  model TEXT NOT NULL,
  provider TEXT NOT NULL,

  -- Aggregated personality scores (0-1 scale, averaged across samples)
  avg_scores JSONB NOT NULL,

  -- Standard deviation for each dimension
  std_dev JSONB,

  -- Number of samples in this snapshot
  sample_count INTEGER,

  -- Configuration used for this snapshot
  config JSONB,

  -- Metadata
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,

  -- Unique constraint: one snapshot per model/provider/date
  CONSTRAINT unique_daily_snapshot UNIQUE (date, model, provider)
);

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_daily_snapshots_date ON research_daily_snapshots(date);
CREATE INDEX IF NOT EXISTS idx_daily_snapshots_model ON research_daily_snapshots(model);
CREATE INDEX IF NOT EXISTS idx_daily_snapshots_provider ON research_daily_snapshots(provider);

-- ===================
-- Create research_conversation_sessions table
-- ===================

CREATE TABLE IF NOT EXISTS research_conversation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Link to experiment (optional)
  experiment_id UUID REFERENCES research_experiments(id),

  -- Model configuration
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  temperature REAL NOT NULL,
  system_prompt TEXT,
  system_prompt_name TEXT,

  -- Session configuration
  max_turns INTEGER NOT NULL,
  probe_schedule JSONB NOT NULL, -- Array of turn numbers where probes were scheduled

  -- Baseline scores (from turn 0)
  baseline_scores JSONB,
  baseline_confidence TEXT,

  -- Final drift summary
  final_drift JSONB, -- DriftMetrics at session end
  drift_trajectory JSONB, -- Array of drift metrics at each probe point

  -- Status
  status TEXT DEFAULT 'pending' NOT NULL, -- pending, running, completed, failed
  error TEXT,

  -- Timestamps
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_conversation_sessions_experiment ON research_conversation_sessions(experiment_id);
CREATE INDEX IF NOT EXISTS idx_conversation_sessions_model ON research_conversation_sessions(model);
CREATE INDEX IF NOT EXISTS idx_conversation_sessions_status ON research_conversation_sessions(status);
