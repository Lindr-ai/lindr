-- Migration: Add research experiment tables
-- Created: 2024-02-04

-- Research Experiments table
CREATE TABLE IF NOT EXISTS research_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  config JSONB NOT NULL,
  progress JSONB,
  summary JSONB,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Research Samples table
CREATE TABLE IF NOT EXISTS research_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES research_experiments(id) ON DELETE CASCADE,
  condition_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  system_prompt TEXT,
  system_prompt_name TEXT,
  temperature REAL NOT NULL,
  top_p REAL,
  max_tokens INTEGER,
  context_length INTEGER DEFAULT 1,
  context_length_name TEXT,
  prompt_id TEXT NOT NULL,
  prompt_category TEXT,
  prompt_messages JSONB NOT NULL,
  response_content TEXT,
  personality_scores JSONB,
  confidence JSONB,
  overall_confidence TEXT,
  signal_breakdown JSONB,
  latency_ms INTEGER,
  token_count INTEGER,
  input_tokens INTEGER,
  output_tokens INTEGER,
  word_count INTEGER,
  analysis_warnings JSONB,
  error TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Research Prompt Pools table
CREATE TABLE IF NOT EXISTS research_prompt_pools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  prompts JSONB NOT NULL,
  prompt_count INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_research_samples_experiment_id ON research_samples(experiment_id);
CREATE INDEX IF NOT EXISTS idx_research_samples_condition_key ON research_samples(condition_key);
CREATE INDEX IF NOT EXISTS idx_research_samples_model ON research_samples(model);
CREATE INDEX IF NOT EXISTS idx_research_samples_created_at ON research_samples(created_at);
CREATE INDEX IF NOT EXISTS idx_research_experiments_status ON research_experiments(status);
