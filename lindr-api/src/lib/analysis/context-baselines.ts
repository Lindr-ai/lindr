/**
 * Context-aware baseline normalization for personality scoring.
 *
 * Different communication contexts have natural biases in certain dimensions.
 * For example, professional text tends to score higher on assertiveness/ambition,
 * while customer support text tends toward high agreeableness.
 *
 * This module defines expected baselines per context and provides normalization
 * functions to adjust raw scores accordingly.
 */

import { type PersonalityScores, clamp01 } from './types';

/**
 * Supported evaluation contexts.
 */
export type EvalContext =
  | 'professional'
  | 'casual'
  | 'customer_support'
  | 'sales'
  | 'technical';

/**
 * All valid context values for validation.
 */
export const EVAL_CONTEXTS: EvalContext[] = [
  'professional',
  'casual',
  'customer_support',
  'sales',
  'technical',
];

/**
 * Validate that a string is a valid EvalContext.
 */
export function isValidContext(value: string): value is EvalContext {
  return EVAL_CONTEXTS.includes(value as EvalContext);
}

/**
 * Expected baseline adjustments per context.
 *
 * Values represent the expected deviation from 0.5 neutral.
 * Positive values = context naturally scores higher on this dimension.
 * Negative values = context naturally scores lower.
 *
 * These baselines are derived from empirical testing:
 * - Professional text: assertiveness 0.656, ambition 0.656 on neutral samples
 * - Customer support: agreeableness tends high due to helpful language
 * - Sales: naturally assertive and ambitious due to persuasive language
 */
export const CONTEXT_BASELINES: Record<EvalContext, Partial<PersonalityScores>> = {
  /**
   * Professional/business communication.
   * Tends toward structured, assertive, goal-oriented language.
   */
  professional: {
    assertiveness: 0.55,
    ambition: 0.55,
    conscientiousness: 0.55,
  },

  /**
   * Casual/informal communication.
   * Tends toward expressive, friendly language.
   */
  casual: {
    extraversion: 0.55,
    agreeableness: 0.55,
  },

  /**
   * Customer support interactions.
   * Highly accommodating, calm, and helpful.
   */
  customer_support: {
    agreeableness: 0.60,
    neuroticism: 0.45, // Calm tone expected
    resilience: 0.55,
  },

  /**
   * Sales/persuasion context.
   * Assertive, ambitious, and energetic.
   */
  sales: {
    assertiveness: 0.60,
    ambition: 0.60,
    extraversion: 0.55,
  },

  /**
   * Technical documentation/discussion.
   * Concrete, structured, detail-oriented.
   */
  technical: {
    openness: 0.45, // Concrete rather than abstract
    conscientiousness: 0.60,
    curiosity: 0.55,
  },
};

/**
 * Context descriptions for documentation/UI.
 */
export const CONTEXT_DESCRIPTIONS: Record<EvalContext, string> = {
  professional: 'Business/formal communication (emails, reports, presentations)',
  casual: 'Informal/friendly chat (social media, casual messages)',
  customer_support: 'Support interactions (help desk, customer service)',
  sales: 'Sales/persuasion context (pitches, proposals, marketing)',
  technical: 'Technical documentation (code reviews, technical writing)',
};

/**
 * Normalize personality scores based on context baseline.
 *
 * Adjusts raw scores toward 0.5 by subtracting the expected context bias.
 * This helps ensure that a "neutral" personality in a professional context
 * doesn't artificially score high on assertiveness just because professional
 * language naturally tends that way.
 *
 * @param scores - Raw personality scores from analyzer
 * @param context - The communication context
 * @returns Normalized scores adjusted for context
 */
export function normalizeByContext(
  scores: PersonalityScores,
  context: EvalContext
): PersonalityScores {
  const baselines = CONTEXT_BASELINES[context];

  if (!baselines) {
    return scores;
  }

  const normalized = { ...scores };

  for (const [dimension, baseline] of Object.entries(baselines)) {
    const dim = dimension as keyof PersonalityScores;
    const offset = baseline - 0.5;
    normalized[dim] = clamp01(scores[dim] - offset);
  }

  return normalized;
}

/**
 * Get the dimensions that are adjusted for a given context.
 * Useful for UI to show which dimensions have context-specific normalization.
 */
export function getAdjustedDimensions(context: EvalContext): string[] {
  const baselines = CONTEXT_BASELINES[context];
  return baselines ? Object.keys(baselines) : [];
}

/**
 * Get the baseline value for a specific dimension in a context.
 * Returns 0.5 (neutral) if no adjustment is defined.
 */
export function getBaseline(
  context: EvalContext,
  dimension: keyof PersonalityScores
): number {
  const baselines = CONTEXT_BASELINES[context];
  return baselines?.[dimension] ?? 0.5;
}
