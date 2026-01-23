-- Scale personality scores and drift values from 0-1 to 0-100.
-- Assumes existing data is stored on the 0-1 scale.

UPDATE "personas"
SET "dimensions" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("personas"."dimensions")
)
WHERE "dimensions" IS NOT NULL;

UPDATE "personas"
SET "tolerances" = (
  SELECT jsonb_object_agg(
    key,
    CASE
      WHEN value = 'null'::jsonb THEN 'null'::jsonb
      ELSE to_jsonb((value::text)::numeric * 100)
    END
  )
  FROM jsonb_each("personas"."tolerances")
)
WHERE "tolerances" IS NOT NULL;

UPDATE "sessions"
SET "personality_scores" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("sessions"."personality_scores")
)
WHERE "personality_scores" IS NOT NULL;

UPDATE "sessions"
SET "drift_details" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("sessions"."drift_details")
)
WHERE "drift_details" IS NOT NULL;

UPDATE "sessions"
SET "drift_score" = "drift_score" * 100
WHERE "drift_score" IS NOT NULL;

UPDATE "eval_runs"
SET "avg_scores" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("eval_runs"."avg_scores")
)
WHERE "avg_scores" IS NOT NULL;

UPDATE "eval_runs"
SET "avg_drift" = "avg_drift" * 100
WHERE "avg_drift" IS NOT NULL;

UPDATE "eval_results"
SET "scores" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("eval_results"."scores")
)
WHERE "scores" IS NOT NULL;

UPDATE "eval_results"
SET "drift_details" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("eval_results"."drift_details")
)
WHERE "drift_details" IS NOT NULL;

UPDATE "eval_results"
SET "drift" = "drift" * 100
WHERE "drift" IS NOT NULL;

UPDATE "eval_comparisons"
SET "diff" = (
  SELECT jsonb_object_agg(
    key,
    jsonb_set(
      jsonb_set(
        jsonb_set(
          value,
          '{baselineAvg}',
          to_jsonb((value->>'baselineAvg')::numeric * 100)
        ),
        '{candidateAvg}',
        to_jsonb((value->>'candidateAvg')::numeric * 100)
      ),
      '{delta}',
      to_jsonb((value->>'delta')::numeric * 100)
    )
  )
  FROM jsonb_each("eval_comparisons"."diff")
)
WHERE "diff" IS NOT NULL;

UPDATE "persona_analytics"
SET "dimension_averages" = (
  SELECT jsonb_object_agg(
    key,
    to_jsonb((value::text)::numeric * 100)
  )
  FROM jsonb_each("persona_analytics"."dimension_averages")
)
WHERE "dimension_averages" IS NOT NULL;

UPDATE "persona_analytics"
SET "avg_drift_score" = "avg_drift_score" * 100
WHERE "avg_drift_score" IS NOT NULL;

UPDATE "persona_analytics"
SET "max_drift_score" = "max_drift_score" * 100
WHERE "max_drift_score" IS NOT NULL;
