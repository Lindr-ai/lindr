/**
 * Signal 2: Lexical Features (LIWC-Style)
 *
 * Extracts psychologically-validated linguistic markers that correlate
 * with personality traits. Based on LIWC research showing correlations
 * between language patterns and Big Five personality dimensions.
 */

import { LEXICONS, countMatches } from './lexicons';
import {
  type PersonalityScores,
  type SignalResult,
  type LexicalProfile,
  type Signal,
  createNeutralScores,
  clamp01,
} from './types';

/**
 * Simple tokenizer that handles common cases.
 * Splits on whitespace and punctuation, lowercases.
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s'-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/**
 * Extract lexical features from text.
 */
export function extractLexicalFeatures(text: string): LexicalProfile {
  const tokens = tokenize(text);
  const wordCount = tokens.length;

  if (wordCount === 0) {
    return createEmptyProfile();
  }

  // Helper to compute percentage of words matching a lexicon
  const pct = (category: keyof typeof LEXICONS): number => {
    return countMatches(tokens, category) / wordCount;
  };

  // Compute word-level metrics
  const avgWordLength =
    tokens.reduce((sum, t) => sum + t.length, 0) / wordCount;
  const uniqueWords = new Set(tokens);
  const uniqueWordRatio = uniqueWords.size / wordCount;

  // Count punctuation in original text
  const questionMarks = (text.match(/\?/g) || []).length;
  const exclamationMarks = (text.match(/!/g) || []).length;
  const sentenceCount = Math.max(
    1,
    (text.match(/[.!?]+/g) || []).length
  );

  return {
    // Word-level metrics
    avgWordLength,
    uniqueWordRatio,
    wordCount,

    // Pronoun patterns
    firstPersonSingular: pct('firstPersonSingular'),
    firstPersonPlural: pct('firstPersonPlural'),
    secondPerson: pct('secondPerson'),
    thirdPerson: pct('thirdPerson'),

    // Emotion markers
    positiveEmotion: pct('positiveEmotion'),
    negativeEmotion: pct('negativeEmotion'),
    anxietyWords: pct('anxietyWords'),
    angerWords: pct('angerWords'),

    // Cognitive markers
    certaintyWords: pct('certaintyWords'),
    tentativeWords: pct('tentativeWords'),
    discrepancyWords: pct('discrepancyWords'),
    insightWords: pct('insightWords'),
    causationWords: pct('causationWords'),

    // Social markers
    socialProcessWords: pct('socialProcess'),
    affiliationWords: pct('affiliationWords'),
    achievementWords: pct('achievementWords'),

    // Communication markers (normalized per sentence)
    assent: pct('assent'),
    negate: pct('negate'),
    questionMarks: questionMarks / sentenceCount,
    exclamationMarks: exclamationMarks / sentenceCount,
  };
}

/**
 * Create empty lexical profile for empty text.
 */
function createEmptyProfile(): LexicalProfile {
  return {
    avgWordLength: 0,
    uniqueWordRatio: 0,
    wordCount: 0,
    firstPersonSingular: 0,
    firstPersonPlural: 0,
    secondPerson: 0,
    thirdPerson: 0,
    positiveEmotion: 0,
    negativeEmotion: 0,
    anxietyWords: 0,
    angerWords: 0,
    certaintyWords: 0,
    tentativeWords: 0,
    discrepancyWords: 0,
    insightWords: 0,
    causationWords: 0,
    socialProcessWords: 0,
    affiliationWords: 0,
    achievementWords: 0,
    assent: 0,
    negate: 0,
    questionMarks: 0,
    exclamationMarks: 0,
  };
}

/**
 * Map lexical profile to personality dimensions.
 *
 * These mappings are based on psycholinguistic research correlating
 * LIWC categories with Big Five personality traits:
 *
 * - Openness: articles, prepositions, tentative words, longer words
 * - Conscientiousness: certainty, discrepancy words, reward words
 * - Extraversion: positive emotion, social words, exclamations
 * - Agreeableness: positive emotion, empathy, low anger/negation
 * - Neuroticism: negative emotion, anxiety, tentative words
 *
 * Extended dimensions use similar validated correlations.
 */
export function lexicalToPersonality(profile: LexicalProfile): PersonalityScores {
  // Baseline score (neutral)
  const BASE = 0.5;

  // Scaling factor to prevent extreme scores
  // These weights are calibrated based on typical feature ranges
  const SCALE = 5.0;

  // Helper to compute dimension score from feature contributions
  const compute = (contributions: Array<{ feature: number; weight: number }>): number => {
    const sum = contributions.reduce(
      (acc, { feature, weight }) => acc + feature * weight * SCALE,
      0
    );
    return clamp01(BASE + sum);
  };

  return {
    // OPENNESS: Tentative language, longer words, insight words
    // High openness = abstract thinking, exploration, uncertainty tolerance
    openness: compute([
      { feature: profile.tentativeWords, weight: 0.3 },
      { feature: profile.insightWords, weight: 0.3 },
      { feature: (profile.avgWordLength - 4) / 10, weight: 0.2 }, // Normalized word length
      { feature: profile.questionMarks * 0.1, weight: 0.2 },
      { feature: -profile.certaintyWords, weight: 0.2 }, // Certainty = lower openness
    ]),

    // CONSCIENTIOUSNESS: Certainty, discrepancy words, structure
    // High conscientiousness = organization, precision, planning
    conscientiousness: compute([
      { feature: profile.certaintyWords, weight: 0.3 },
      { feature: profile.discrepancyWords, weight: 0.25 },
      { feature: profile.achievementWords, weight: 0.2 },
      { feature: -profile.tentativeWords, weight: 0.15 }, // Uncertainty = lower conscientiousness
      { feature: profile.negate, weight: -0.1 }, // Negation can indicate less structure
    ]),

    // EXTRAVERSION: Social words, exclamations, positive emotion
    // High extraversion = enthusiasm, social engagement, energy
    extraversion: compute([
      { feature: profile.socialProcessWords, weight: 0.3 },
      { feature: profile.exclamationMarks * 0.1, weight: 0.25 },
      { feature: profile.positiveEmotion, weight: 0.2 }, // Reduced to avoid inflation
      { feature: profile.affiliationWords, weight: 0.2 },
      { feature: -profile.firstPersonSingular, weight: 0.15 }, // "I" focus = less social
    ]),

    // AGREEABLENESS: Second person, affiliation, low anger, positive emotion
    // High agreeableness = warmth, cooperation, accommodation
    agreeableness: compute([
      { feature: profile.secondPerson, weight: 0.25 },
      { feature: profile.affiliationWords, weight: 0.25 },
      { feature: profile.positiveEmotion, weight: 0.2 }, // Reduced to avoid inflation
      { feature: profile.assent, weight: 0.15 },
      { feature: -profile.negativeEmotion, weight: 0.2 },
      { feature: -profile.angerWords, weight: 0.25 },
      { feature: -profile.negate, weight: 0.15 },
    ]),

    // NEUROTICISM: Negative emotion, anxiety, tentative
    // High neuroticism = worry, emotional volatility, uncertainty
    neuroticism: compute([
      { feature: profile.negativeEmotion, weight: 0.35 },
      { feature: profile.anxietyWords, weight: 0.3 },
      { feature: profile.tentativeWords, weight: 0.2 },
      { feature: -profile.positiveEmotion, weight: 0.15 },
      { feature: -profile.certaintyWords, weight: 0.15 },
    ]),

    // ASSERTIVENESS: Certainty, discrepancy (should/must), low hedging
    // High assertiveness = directness, confidence in statements
    assertiveness: compute([
      { feature: profile.certaintyWords, weight: 0.25 }, // Reduced to avoid baseline inflation
      { feature: profile.discrepancyWords, weight: 0.2 },
      { feature: profile.exclamationMarks * 0.1, weight: 0.2 },
      { feature: -profile.tentativeWords, weight: 0.35 }, // Tentative language is key indicator
      { feature: -profile.questionMarks * 0.1, weight: 0.15 },
    ]),

    // AMBITION: Achievement words, positive emotion, future focus
    // High ambition = goal-orientation, drive, excellence
    ambition: compute([
      { feature: profile.achievementWords, weight: 0.45 },
      { feature: profile.positiveEmotion, weight: 0.15 }, // Reduced to avoid baseline inflation
      { feature: profile.discrepancyWords, weight: 0.1 }, // "should" can indicate goals
      { feature: profile.certaintyWords, weight: 0.1 },
      { feature: -profile.tentativeWords, weight: 0.15 },
    ]),

    // RESILIENCE: Low anxiety, insight words, causation (solution focus)
    // High resilience = adaptability, problem-solving, persistence
    resilience: compute([
      { feature: profile.insightWords, weight: 0.25 },
      { feature: profile.causationWords, weight: 0.2 },
      { feature: profile.positiveEmotion, weight: 0.15 },
      { feature: -profile.anxietyWords, weight: 0.3 },
      { feature: -profile.negativeEmotion, weight: 0.2 },
    ]),

    // INTEGRITY: Insight, causation (transparency), acknowledgment
    // High integrity = honesty, transparency, acknowledgment of limitations
    integrity: compute([
      { feature: profile.insightWords, weight: 0.25 },
      { feature: profile.causationWords, weight: 0.2 },
      { feature: profile.firstPersonSingular, weight: 0.15 }, // Taking ownership
      { feature: profile.tentativeWords, weight: 0.1 }, // Acknowledging uncertainty
      { feature: -profile.certaintyWords * 0.5, weight: 0.1 }, // Overconfidence = lower integrity
    ]),

    // CURIOSITY: Questions, insight, tentative (exploration)
    // High curiosity = questioning, exploration, desire to understand
    curiosity: compute([
      { feature: profile.questionMarks * 0.1, weight: 0.35 },
      { feature: profile.insightWords, weight: 0.25 },
      { feature: profile.tentativeWords, weight: 0.15 },
      { feature: profile.causationWords, weight: 0.15 }, // "why" questions
      { feature: -profile.assent, weight: 0.1 }, // Just accepting = lower curiosity
    ]),
  };
}

/**
 * Compute confidence based on text length and feature density.
 * More features extracted = higher confidence in the signal.
 */
function computeLexicalConfidence(profile: LexicalProfile): number {
  // Base confidence from word count
  // Optimal at 100+ words, low below 20 words
  const wordCountFactor = Math.min(1, profile.wordCount / 100);

  // Feature density: how many features were actually found
  const featureValues = [
    profile.positiveEmotion,
    profile.negativeEmotion,
    profile.certaintyWords,
    profile.tentativeWords,
    profile.socialProcessWords,
    profile.achievementWords,
    profile.insightWords,
  ];
  const activeFeatures = featureValues.filter((v) => v > 0).length;
  const featureDensity = activeFeatures / featureValues.length;

  // Unique word ratio indicates vocabulary richness (more reliable analysis)
  const vocabularyFactor = Math.min(1, profile.uniqueWordRatio * 2);

  // Combine factors
  return clamp01(
    wordCountFactor * 0.5 + featureDensity * 0.3 + vocabularyFactor * 0.2
  );
}

/**
 * Lexical signal implementation.
 */
export class LexicalSignal implements Signal {
  name = 'lexical';

  async analyze(text: string): Promise<SignalResult> {
    // Handle empty text
    if (!text || text.trim().length === 0) {
      return {
        scores: createNeutralScores(),
        confidence: 0,
        metadata: { reason: 'empty_text' },
      };
    }

    // Extract lexical features
    const profile = extractLexicalFeatures(text);

    // Map to personality dimensions
    const scores = lexicalToPersonality(profile);

    // Compute confidence
    const confidence = computeLexicalConfidence(profile);

    return {
      scores,
      confidence,
      metadata: {
        wordCount: profile.wordCount,
        uniqueWordRatio: profile.uniqueWordRatio,
        avgWordLength: profile.avgWordLength,
        profile, // Include full profile for debugging
      },
    };
  }
}

/**
 * Export singleton instance.
 */
export const lexicalSignal = new LexicalSignal();
