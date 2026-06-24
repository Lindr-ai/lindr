-- Migration: Add Validation Study Tables
-- Purpose: Support psychometric validation of the Lindr personality measurement system
-- Version: 0002

-- ===================
-- Validation Studies
-- ===================
CREATE TABLE IF NOT EXISTS validation_studies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name TEXT NOT NULL,
  description TEXT,

  -- Study status
  status TEXT NOT NULL DEFAULT 'draft', -- draft, sampling, annotating, analyzing, completed, failed

  -- Study configuration (JSON)
  config JSONB NOT NULL,

  -- Progress tracking (JSON)
  progress JSONB,

  -- Results summary (JSON, populated after analysis)
  results JSONB,

  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ===================
-- Validation Samples
-- ===================
CREATE TABLE IF NOT EXISTS validation_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  study_id UUID NOT NULL REFERENCES validation_studies(id) ON DELETE CASCADE,

  -- Text content
  text_content TEXT NOT NULL,

  -- Source information
  text_source TEXT NOT NULL, -- 'llm', 'human', 'synthetic', 'edge_case'

  -- LLM metadata (if source is 'llm')
  model_provider TEXT,
  model_name TEXT,
  temperature REAL,
  system_prompt TEXT,
  prompt_id TEXT,
  prompt_category TEXT,

  -- Lindr analysis results (JSON)
  lindr_scores JSONB,
  signal_breakdown JSONB,
  lindr_confidence JSONB,

  -- Aggregated human ratings (JSON, computed from annotation_ratings)
  human_ratings JSONB,

  -- Quality flags
  is_gold_standard BOOLEAN DEFAULT FALSE,
  is_attention_check BOOLEAN DEFAULT FALSE,
  is_duplicate_check BOOLEAN DEFAULT FALSE,
  duplicate_of_id UUID,
  expected_ratings JSONB, -- For attention checks

  -- Annotation status
  annotation_status TEXT DEFAULT 'pending', -- pending, in_progress, completed, flagged
  annotation_count INTEGER DEFAULT 0,
  needs_additional_rater BOOLEAN DEFAULT FALSE,

  -- Analysis warnings (JSON array)
  analysis_warnings JSONB,

  -- Metadata
  word_count INTEGER,
  character_count INTEGER,

  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for validation_samples
CREATE INDEX IF NOT EXISTS idx_validation_samples_study_id ON validation_samples(study_id);
CREATE INDEX IF NOT EXISTS idx_validation_samples_text_source ON validation_samples(text_source);
CREATE INDEX IF NOT EXISTS idx_validation_samples_annotation_status ON validation_samples(annotation_status);
CREATE INDEX IF NOT EXISTS idx_validation_samples_model_name ON validation_samples(model_name);
CREATE INDEX IF NOT EXISTS idx_validation_samples_is_gold_standard ON validation_samples(is_gold_standard) WHERE is_gold_standard = TRUE;
CREATE INDEX IF NOT EXISTS idx_validation_samples_is_attention_check ON validation_samples(is_attention_check) WHERE is_attention_check = TRUE;
CREATE INDEX IF NOT EXISTS idx_validation_samples_duplicate_of_id ON validation_samples(duplicate_of_id) WHERE duplicate_of_id IS NOT NULL;

-- ===================
-- Annotation Ratings
-- ===================
CREATE TABLE IF NOT EXISTS annotation_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id UUID NOT NULL REFERENCES validation_samples(id) ON DELETE CASCADE,

  -- Annotator information
  annotator_id TEXT NOT NULL,
  platform TEXT NOT NULL, -- 'prolific', 'mturk', 'expert', 'internal'

  -- Ratings for all 10 dimensions (JSON, 1-7 Likert scale, null = "cannot determine")
  scores JSONB NOT NULL,

  -- Annotator's self-reported confidence (1-5 scale)
  confidence INTEGER,

  -- Task metadata
  duration_ms INTEGER,
  task_batch_id TEXT,

  -- Quality flags
  is_valid BOOLEAN DEFAULT TRUE,
  invalid_reason TEXT,

  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for annotation_ratings
CREATE INDEX IF NOT EXISTS idx_annotation_ratings_sample_id ON annotation_ratings(sample_id);
CREATE INDEX IF NOT EXISTS idx_annotation_ratings_annotator_id ON annotation_ratings(annotator_id);
CREATE INDEX IF NOT EXISTS idx_annotation_ratings_platform ON annotation_ratings(platform);
CREATE INDEX IF NOT EXISTS idx_annotation_ratings_is_valid ON annotation_ratings(is_valid) WHERE is_valid = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_annotation_ratings_sample_annotator ON annotation_ratings(sample_id, annotator_id);

-- ===================
-- Annotator Quality Metrics
-- ===================
CREATE TABLE IF NOT EXISTS annotator_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  annotator_id TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,

  -- Annotation statistics
  total_annotations INTEGER DEFAULT 0,
  valid_annotations INTEGER DEFAULT 0,

  -- Quality metrics
  attention_check_accuracy REAL,
  gold_standard_correlation REAL,
  avg_agreement_with_consensus REAL,
  avg_rating_spread REAL,

  -- Timing metrics
  avg_duration_ms INTEGER,
  median_duration_ms INTEGER,

  -- Status
  is_flagged BOOLEAN DEFAULT FALSE,
  flag_reason TEXT,
  is_blocked BOOLEAN DEFAULT FALSE,

  -- Calibration status
  passed_calibration BOOLEAN,
  calibration_score REAL,

  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for annotator_metrics
CREATE INDEX IF NOT EXISTS idx_annotator_metrics_platform ON annotator_metrics(platform);
CREATE INDEX IF NOT EXISTS idx_annotator_metrics_is_flagged ON annotator_metrics(is_flagged) WHERE is_flagged = TRUE;
CREATE INDEX IF NOT EXISTS idx_annotator_metrics_is_blocked ON annotator_metrics(is_blocked) WHERE is_blocked = TRUE;

-- ===================
-- Validation Pairwise Rankings (Bradley-Terry validation)
-- ===================
CREATE TABLE IF NOT EXISTS validation_pairwise_rankings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  study_id UUID NOT NULL REFERENCES validation_studies(id) ON DELETE CASCADE,

  -- The two samples being compared
  sample_a_id UUID NOT NULL REFERENCES validation_samples(id) ON DELETE CASCADE,
  sample_b_id UUID NOT NULL REFERENCES validation_samples(id) ON DELETE CASCADE,

  -- The dimension being compared
  dimension TEXT NOT NULL,

  -- Annotator information
  annotator_id TEXT NOT NULL,
  platform TEXT NOT NULL,

  -- Result: 'a', 'b', or 'equal'
  winner TEXT NOT NULL,
  confidence INTEGER, -- 1-5 scale

  duration_ms INTEGER,

  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for validation_pairwise_rankings
CREATE INDEX IF NOT EXISTS idx_validation_pairwise_rankings_study_id ON validation_pairwise_rankings(study_id);
CREATE INDEX IF NOT EXISTS idx_validation_pairwise_rankings_sample_a_id ON validation_pairwise_rankings(sample_a_id);
CREATE INDEX IF NOT EXISTS idx_validation_pairwise_rankings_sample_b_id ON validation_pairwise_rankings(sample_b_id);
CREATE INDEX IF NOT EXISTS idx_validation_pairwise_rankings_dimension ON validation_pairwise_rankings(dimension);
CREATE INDEX IF NOT EXISTS idx_validation_pairwise_rankings_annotator_id ON validation_pairwise_rankings(annotator_id);

-- ===================
-- Helper Comments
-- ===================
COMMENT ON TABLE validation_studies IS 'Configuration and results for psychometric validation studies';
COMMENT ON TABLE validation_samples IS 'Text samples for validation with both Lindr and human ratings';
COMMENT ON TABLE annotation_ratings IS 'Individual human annotator ratings for validation samples';
COMMENT ON TABLE annotator_metrics IS 'Quality metrics tracking for crowdsourced annotators';
COMMENT ON TABLE validation_pairwise_rankings IS 'Bradley-Terry pairwise comparison data for validation';

COMMENT ON COLUMN validation_samples.text_source IS 'Source type: llm (generated), human (written by humans), synthetic (extreme examples), edge_case (special test cases)';
COMMENT ON COLUMN validation_samples.is_gold_standard IS 'Whether this sample has expert-verified ratings for annotator calibration';
COMMENT ON COLUMN validation_samples.is_attention_check IS 'Whether this sample is an attention check with known expected ratings';
COMMENT ON COLUMN annotation_ratings.scores IS 'JSON object with 10 dimension scores (1-7 Likert), null values indicate "cannot determine"';
COMMENT ON COLUMN annotator_metrics.attention_check_accuracy IS 'Percentage of attention checks passed (0-1)';
COMMENT ON COLUMN annotator_metrics.gold_standard_correlation IS 'Correlation with expert gold standard ratings (-1 to 1)';
