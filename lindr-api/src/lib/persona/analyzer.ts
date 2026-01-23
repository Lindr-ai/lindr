/**
 * Personality analysis for LLM responses.
 *
 * Production implementation using multi-signal ensemble:
 * - Signal 1: Embedding similarity (semantic behavioral distance)
 * - Signal 2: Lexical features (LIWC-style psychometric markers)
 * - Signal 3: Fine-tuned classifier (learned patterns)
 * - Signal 4: Syntactic complexity (structural patterns)
 *
 * Falls back to keyword-based scoring if ensemble fails.
 */

import {
  ensembleAnalyzer,
  type EnsembleAnalysisResult,
} from '../analysis/ensemble-analyzer';
import { DIMENSION_KEYWORDS, DIMENSION_IDS } from './keywords';
import { toPercentScores } from './scale';

/**
 * Personality scores across all 10 dimensions (0-100 scale)
 */
export interface PersonalityScores {
  openness: number;
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
  assertiveness: number;
  ambition: number;
  resilience: number;
  integrity: number;
  curiosity: number;
}

/**
 * Result from keyword matching for a single dimension (legacy)
 */
interface DimensionMatchResult {
  positiveMatches: number;
  negativeMatches: number;
  positiveKeywords: string[];
  negativeKeywords: string[];
}

/**
 * Detailed analysis result including matched keywords (legacy format)
 */
export interface AnalysisResult {
  scores: PersonalityScores;
  details: Record<string, DimensionMatchResult>;
  textLength: number;
  analyzedAt: Date;
}

/**
 * Extended analysis result with ensemble details
 */
export interface ExtendedAnalysisResult extends AnalysisResult {
  /** Analysis method used */
  method: 'ensemble' | 'keyword';
  /** Overall confidence level */
  confidence?: 'high' | 'medium' | 'low';
  /** Per-dimension confidence scores */
  dimensionConfidence?: Record<string, { level: string; score: number; signalAgreement: number }>;
  /** Breakdown of individual signal results */
  signalBreakdown?: EnsembleAnalysisResult['signalBreakdown'];
}

/**
 * Default baseline score when no keywords are matched
 */
const BASELINE_SCORE = 50;

/**
 * Maximum adjustment from keyword matching (±)
 */
const MAX_ADJUSTMENT = 40;

/**
 * Number of keyword matches to reach maximum adjustment
 */
const SATURATION_POINT = 10;

/**
 * Count keyword matches in text for a dimension
 */
function matchKeywords(
  text: string,
  keywords: string[]
): { count: number; matched: string[] } {
  const lowerText = text.toLowerCase();
  const matched: string[] = [];
  let count = 0;

  for (const keyword of keywords) {
    const lowerKeyword = keyword.toLowerCase();
    // Count all occurrences of each keyword
    const regex = new RegExp(escapeRegex(lowerKeyword), 'gi');
    const matches = lowerText.match(regex);
    if (matches && matches.length > 0) {
      count += matches.length;
      matched.push(keyword);
    }
  }

  return { count, matched };
}

/**
 * Escape special regex characters in a string
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Calculate score for a single dimension based on keyword matches.
 * Uses sigmoid-like scaling to prevent extreme scores.
 */
function calculateDimensionScore(
  positiveMatches: number,
  negativeMatches: number
): number {
  // Net signal = positive - negative
  const netSignal = positiveMatches - negativeMatches;

  // Apply sigmoid-like scaling for smooth saturation
  // At SATURATION_POINT matches, we reach ~76% of MAX_ADJUSTMENT
  const scaledAdjustment = MAX_ADJUSTMENT * tanh(netSignal / SATURATION_POINT);

  // Add to baseline and clamp to [0, 100]
  const rawScore = BASELINE_SCORE + scaledAdjustment;
  return Math.max(0, Math.min(100, rawScore));
}

/**
 * Hyperbolic tangent for smooth scaling
 */
function tanh(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return -1;
  const exp2x = Math.exp(2 * x);
  return (exp2x - 1) / (exp2x + 1);
}

/**
 * Analyze text and extract personality scores for all dimensions.
 * Uses multi-signal ensemble with keyword fallback.
 */
export async function analyzePersonality(text: string): Promise<PersonalityScores> {
  const result = await analyzePersonalityDetailed(text);
  return result.scores;
}

/**
 * Analyze text with detailed results.
 * Primary: Multi-signal ensemble analysis
 * Fallback: Keyword-based scoring
 */
export async function analyzePersonalityDetailed(text: string): Promise<ExtendedAnalysisResult> {
  if (!text || text.trim().length === 0) {
    return createEmptyResult();
  }

  try {
    // Use ensemble analyzer (primary method)
    const ensembleResult = await ensembleAnalyzer.analyze(text);

    // Convert to extended result format
    const scaledScores = toPercentScores(ensembleResult.scores);

    return {
      scores: scaledScores,
      details: createEmptyDetails(), // Legacy format - ensemble doesn't use keyword matching
      textLength: ensembleResult.textLength,
      analyzedAt: ensembleResult.analyzedAt,
      method: 'ensemble',
      confidence: ensembleResult.overallConfidence,
      dimensionConfidence: ensembleResult.confidence,
      signalBreakdown: ensembleResult.signalBreakdown,
    };
  } catch (error) {
    // Fall back to keyword-based scoring
    console.warn('[Analyzer] Ensemble failed, falling back to keyword scoring:', error);
    return analyzePersonalityKeyword(text);
  }
}

/**
 * Analyze using only keyword-based scoring (legacy/fallback).
 */
export async function analyzePersonalityKeyword(text: string): Promise<ExtendedAnalysisResult> {
  if (!text || text.trim().length === 0) {
    return createEmptyResult();
  }

  const scores: Partial<PersonalityScores> = {};
  const details: Record<string, DimensionMatchResult> = {};

  for (const dimension of DIMENSION_IDS) {
    const keywords = DIMENSION_KEYWORDS[dimension];

    const positiveResult = matchKeywords(text, keywords.positive);
    const negativeResult = matchKeywords(text, keywords.negative);

    const score = calculateDimensionScore(
      positiveResult.count,
      negativeResult.count
    );

    scores[dimension as keyof PersonalityScores] = score;
    details[dimension] = {
      positiveMatches: positiveResult.count,
      negativeMatches: negativeResult.count,
      positiveKeywords: positiveResult.matched,
      negativeKeywords: negativeResult.matched,
    };
  }

  return {
    scores: scores as PersonalityScores,
    details,
    textLength: text.length,
    analyzedAt: new Date(),
    method: 'keyword',
  };
}

/**
 * Create empty result for empty text.
 */
function createEmptyResult(): ExtendedAnalysisResult {
  const neutralScores = DIMENSION_IDS.reduce((acc, dim) => {
    acc[dim] = BASELINE_SCORE;
    return acc;
  }, {} as any) as PersonalityScores;

  return {
    scores: neutralScores,
    details: createEmptyDetails(),
    textLength: 0,
    analyzedAt: new Date(),
    method: 'ensemble',
  };
}

/**
 * Create empty details object (legacy format).
 */
function createEmptyDetails(): Record<string, DimensionMatchResult> {
  return DIMENSION_IDS.reduce((acc, dim) => {
    acc[dim] = {
      positiveMatches: 0,
      negativeMatches: 0,
      positiveKeywords: [],
      negativeKeywords: [],
    };
    return acc;
  }, {} as Record<string, DimensionMatchResult>);
}

/**
 * Extract response text from a session's response payload
 */
export function extractResponseText(responsePayload: {
  content?: string;
  model?: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
} | null): string {
  if (!responsePayload) return '';
  return responsePayload.content ?? '';
}

/**
 * Extract all text from a session (request messages + response)
 * for more comprehensive analysis
 */
export function extractFullSessionText(
  requestPayload: {
    messages?: Array<{ role: string; content: string }>;
    prompt?: string;
    model?: string;
  } | null,
  responsePayload: {
    content?: string;
    model?: string;
    usage?: { prompt_tokens: number; completion_tokens: number };
  } | null
): string {
  const parts: string[] = [];

  // Add assistant messages from request (context)
  if (requestPayload?.messages) {
    for (const msg of requestPayload.messages) {
      if (msg.role === 'assistant') {
        parts.push(msg.content);
      }
    }
  }

  // Add response content
  if (responsePayload?.content) {
    parts.push(responsePayload.content);
  }

  return parts.join('\n\n');
}
