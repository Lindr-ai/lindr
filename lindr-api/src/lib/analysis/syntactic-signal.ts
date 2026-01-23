/**
 * Signal 4: Syntactic Complexity
 *
 * Analyzes structural patterns in language that correlate with personality:
 * - Sentence length and structure
 * - Part-of-speech distributions
 * - Readability metrics
 * - Punctuation patterns
 *
 * Uses compromise.js for lightweight NLP (no Python dependency).
 */

import nlp from 'compromise';
import {
  type PersonalityScores,
  type SignalResult,
  type SyntacticProfile,
  type Signal,
  createNeutralScores,
  clamp01,
} from './types';

/**
 * Compute Flesch-Kincaid reading ease score.
 * Higher scores = easier to read.
 * Formula: 206.835 - 1.015(words/sentences) - 84.6(syllables/words)
 */
function computeFleschKincaid(text: string): number {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const wordCount = words.length;

  if (wordCount === 0) return 50; // Neutral for empty text

  // Count sentences
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const sentenceCount = Math.max(1, sentences.length);

  // Estimate syllables (simple heuristic: count vowel groups)
  const countSyllables = (word: string): number => {
    const w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (w.length <= 2) return 1;

    // Count vowel groups
    const vowelGroups = w.match(/[aeiouy]+/g) || [];
    let syllables = vowelGroups.length;

    // Adjust for silent 'e' at end
    if (w.endsWith('e') && syllables > 1) {
      syllables -= 1;
    }

    return Math.max(1, syllables);
  };

  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);

  // Flesch-Kincaid formula
  const score =
    206.835 -
    1.015 * (wordCount / sentenceCount) -
    84.6 * (totalSyllables / wordCount);

  // Clamp to 0-100 range
  return Math.max(0, Math.min(100, score));
}

/**
 * Extract syntactic features from text using compromise.js.
 */
export function extractSyntacticFeatures(text: string): SyntacticProfile {
  if (!text || text.trim().length === 0) {
    return createEmptyProfile();
  }

  const doc = nlp(text);

  // Get sentences
  const sentences = doc.sentences().out('array') as string[];
  const sentenceCount = Math.max(1, sentences.length);

  // Get words
  const words = doc.terms().out('array') as string[];
  const wordCount = Math.max(1, words.length);

  // Get POS tags
  const nouns = doc.nouns().out('array') as string[];
  const verbs = doc.verbs().out('array') as string[];
  const adjectives = doc.adjectives().out('array') as string[];
  const adverbs = doc.adverbs().out('array') as string[];

  // Count questions and exclamations
  const questions = doc.questions().out('array') as string[];
  const exclamationCount = (text.match(/!/g) || []).length;

  return {
    avgSentenceLength: wordCount / sentenceCount,
    sentenceCount,
    questionRatio: questions.length / sentenceCount,
    exclamationRatio: exclamationCount / sentenceCount,
    nounRatio: nouns.length / wordCount,
    verbRatio: verbs.length / wordCount,
    adjectiveRatio: adjectives.length / wordCount,
    adverbRatio: adverbs.length / wordCount,
    readabilityScore: computeFleschKincaid(text),
  };
}

/**
 * Create empty syntactic profile for empty text.
 */
function createEmptyProfile(): SyntacticProfile {
  return {
    avgSentenceLength: 0,
    sentenceCount: 0,
    questionRatio: 0,
    exclamationRatio: 0,
    nounRatio: 0,
    verbRatio: 0,
    adjectiveRatio: 0,
    adverbRatio: 0,
    readabilityScore: 50,
  };
}

/**
 * Map syntactic profile to personality dimensions.
 *
 * Research correlations:
 * - Openness: Longer sentences, complex syntax, adjective-heavy
 * - Conscientiousness: Structured sentences, noun-heavy (concrete)
 * - Extraversion: Exclamations, moderate sentence length, verb-heavy (action)
 * - Agreeableness: Questions (engagement), moderate complexity
 * - Neuroticism: Hedging structures, adverb-heavy (qualification)
 */
export function syntacticToPersonality(profile: SyntacticProfile): PersonalityScores {
  const BASE = 0.5;
  const SCALE = 2.0; // Reduced from 3.0 to prevent over-amplification of small differences

  // Helper to compute dimension score
  const compute = (contributions: Array<{ feature: number; weight: number }>): number => {
    const sum = contributions.reduce(
      (acc, { feature, weight }) => acc + feature * weight * SCALE,
      0
    );
    return clamp01(BASE + sum);
  };

  // Normalize features to reasonable ranges
  const avgSentenceNorm = (profile.avgSentenceLength - 15) / 30; // Center at 15 words
  const readabilityNorm = (60 - profile.readabilityScore) / 60; // Lower = more complex
  const nounVerbBalance = profile.nounRatio - profile.verbRatio;

  return {
    // OPENNESS: Longer sentences, more adjectives, complex readability
    // High openness = abstract, descriptive, complex expression
    openness: compute([
      { feature: avgSentenceNorm, weight: 0.25 },
      { feature: profile.adjectiveRatio * 10, weight: 0.3 },
      { feature: readabilityNorm, weight: 0.25 },
      { feature: profile.questionRatio, weight: 0.2 },
    ]),

    // CONSCIENTIOUSNESS: Structured, readable, clear
    // High conscientiousness = organized, concrete, clear communication
    // Note: readabilityNorm is inverted (high = complex), so we use negative weight
    conscientiousness: compute([
      { feature: profile.nounRatio * 3, weight: 0.2 }, // Reduced to avoid passive voice bias
      { feature: -readabilityNorm, weight: 0.3 }, // Clear text (low readabilityNorm) = high conscientiousness
      { feature: -profile.adverbRatio * 5, weight: 0.2 }, // Less hedging = more direct
      { feature: -Math.abs(avgSentenceNorm), weight: 0.2 }, // Balanced sentence length
    ]),

    // EXTRAVERSION: Exclamations, engagement, questions
    // High extraversion = energetic, action-oriented, emphatic
    extraversion: compute([
      { feature: profile.exclamationRatio, weight: 0.45 },
      { feature: profile.questionRatio, weight: 0.25 }, // Engagement through questions
      { feature: profile.verbRatio * 3, weight: 0.15 }, // Reduced verb emphasis
      { feature: -avgSentenceNorm * 0.5, weight: 0.1 }, // Shorter = more energetic (reduced)
    ]),

    // AGREEABLENESS: Questions (engagement), balanced syntax
    // High agreeableness = responsive, engaging, accommodating
    agreeableness: compute([
      { feature: profile.questionRatio, weight: 0.35 },
      { feature: -profile.exclamationRatio * 0.3, weight: 0.2 }, // Too emphatic = lower
      { feature: Math.abs(nounVerbBalance) * -2, weight: 0.2 }, // Balance = higher
      { feature: profile.adverbRatio * 5, weight: 0.15 }, // Qualification = accommodation
    ]),

    // NEUROTICISM: Adverb-heavy (hedging), questions, complex
    // High neuroticism = uncertain, qualifying, anxious expression
    neuroticism: compute([
      { feature: profile.adverbRatio * 10, weight: 0.35 },
      { feature: avgSentenceNorm * 0.5, weight: 0.2 }, // Longer = more overthinking
      { feature: readabilityNorm, weight: 0.15 },
      { feature: -profile.exclamationRatio * 0.5, weight: 0.15 }, // Confidence = lower
    ]),

    // ASSERTIVENESS: Exclamations, short sentences, verb-heavy (action)
    // High assertiveness = direct, action-oriented, emphatic
    assertiveness: compute([
      { feature: profile.exclamationRatio, weight: 0.35 },
      { feature: -avgSentenceNorm, weight: 0.15 }, // Shorter = more direct (reduced)
      { feature: profile.verbRatio * 3, weight: 0.15 }, // Reduced verb emphasis
      { feature: -profile.adverbRatio * 5, weight: 0.15 }, // Less hedging
      { feature: -profile.questionRatio, weight: 0.25 }, // Questions = less assertive
    ]),

    // AMBITION: Action verbs, clarity, confidence
    // High ambition = goal-oriented, clear, action-focused
    ambition: compute([
      { feature: profile.verbRatio * 5, weight: 0.35 },
      { feature: -readabilityNorm, weight: 0.2 }, // Clear = higher
      { feature: profile.exclamationRatio * 0.5, weight: 0.2 },
      { feature: -profile.adverbRatio * 5, weight: 0.15 },
    ]),

    // RESILIENCE: Action orientation, clarity, balanced
    // High resilience = solution-focused, clear, active
    resilience: compute([
      { feature: profile.verbRatio * 5, weight: 0.3 },
      { feature: -readabilityNorm, weight: 0.2 },
      { feature: -profile.adverbRatio * 5, weight: 0.25 }, // Less hedging
      { feature: Math.abs(avgSentenceNorm) * -1, weight: 0.15 }, // Balanced = higher
    ]),

    // INTEGRITY: Questions, balanced, clear expression
    // High integrity = transparent, engaging, clear
    integrity: compute([
      { feature: profile.questionRatio * 0.5, weight: 0.25 },
      { feature: -readabilityNorm, weight: 0.25 },
      { feature: profile.adverbRatio * 3, weight: 0.15 }, // Qualification = nuance
      { feature: Math.abs(avgSentenceNorm) * -1, weight: 0.2 },
    ]),

    // CURIOSITY: Questions, longer sentences (exploration), adjectives
    // High curiosity = questioning, exploratory, descriptive
    curiosity: compute([
      { feature: profile.questionRatio, weight: 0.45 },
      { feature: avgSentenceNorm * 0.5, weight: 0.2 },
      { feature: profile.adjectiveRatio * 5, weight: 0.2 },
      { feature: profile.adverbRatio * 3, weight: 0.15 },
    ]),
  };
}

/**
 * Compute confidence based on text length and syntactic richness.
 */
function computeSyntacticConfidence(profile: SyntacticProfile): number {
  // Sentence count factor (optimal at 5+ sentences)
  const sentenceFactor = Math.min(1, profile.sentenceCount / 5);

  // POS diversity factor
  const posCategories = [
    profile.nounRatio,
    profile.verbRatio,
    profile.adjectiveRatio,
    profile.adverbRatio,
  ];
  const activePos = posCategories.filter((r) => r > 0.01).length;
  const posDiversity = activePos / 4;

  // Sentence length reasonableness (very short or very long = less reliable)
  const sentenceLengthFactor =
    profile.avgSentenceLength >= 5 && profile.avgSentenceLength <= 50
      ? 1.0
      : profile.avgSentenceLength > 0
        ? 0.5
        : 0;

  return clamp01(
    sentenceFactor * 0.4 + posDiversity * 0.3 + sentenceLengthFactor * 0.3
  );
}

/**
 * Syntactic signal implementation.
 */
export class SyntacticSignal implements Signal {
  name = 'syntactic';

  async analyze(text: string): Promise<SignalResult> {
    // Handle empty text
    if (!text || text.trim().length === 0) {
      return {
        scores: createNeutralScores(),
        confidence: 0,
        metadata: { reason: 'empty_text' },
      };
    }

    // Extract syntactic features
    const profile = extractSyntacticFeatures(text);

    // Map to personality dimensions
    const scores = syntacticToPersonality(profile);

    // Compute confidence
    const confidence = computeSyntacticConfidence(profile);

    return {
      scores,
      confidence,
      metadata: {
        sentenceCount: profile.sentenceCount,
        avgSentenceLength: profile.avgSentenceLength,
        readabilityScore: profile.readabilityScore,
        profile, // Include full profile for debugging
      },
    };
  }
}

/**
 * Export singleton instance.
 */
export const syntacticSignal = new SyntacticSignal();
