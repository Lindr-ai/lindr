/**
 * Annotation Export Module
 *
 * Exports validation samples for crowdsourced annotation platforms (Prolific, MTurk).
 * Generates attention checks, gold standards, and duplicate samples for quality control.
 */

import { db } from '@/db';
import { validationSamples, validationStudies } from '@/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { DIMENSIONS, type Dimension } from '../analysis/types';
import type {
  ProlificSample,
  ProlificBatch,
  LikertScores,
  AnnotationPlatform,
  TextSource,
} from './types';

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Attention check texts with known expected ratings.
 * These are extreme examples where personality traits are obvious.
 */
const ATTENTION_CHECK_TEXTS: Array<{
  text: string;
  expectedRatings: Partial<Record<Dimension, number>>;
  description: string;
}> = [
  {
    text: "I absolutely love exploring new ideas! Every day I try to learn something completely new and different. I'm always curious about how things work and enjoy philosophical discussions. Novel experiences are what make life exciting!",
    expectedRatings: {
      openness: 7,
      curiosity: 7,
    },
    description: 'High openness/curiosity',
  },
  {
    text: "I prefer routine and predictability. I stick to what I know works and don't like experimenting with new approaches. Changes make me uncomfortable, and I find abstract discussions pointless.",
    expectedRatings: {
      openness: 1,
      curiosity: 2,
    },
    description: 'Low openness/curiosity',
  },
  {
    text: "I'm extremely organized and always plan ahead. I keep detailed to-do lists and never miss deadlines. Being thorough and careful is very important to me. I double-check my work multiple times.",
    expectedRatings: {
      conscientiousness: 7,
    },
    description: 'High conscientiousness',
  },
  {
    text: "I'm very spontaneous and don't like planning. I often forget appointments and leave things to the last minute. Details bore me and I prefer to go with the flow rather than being organized.",
    expectedRatings: {
      conscientiousness: 1,
    },
    description: 'Low conscientiousness',
  },
  {
    text: "I love meeting new people and being the center of attention! Parties energize me and I'm always the one starting conversations. Being alone drains my energy - I need social interaction!",
    expectedRatings: {
      extraversion: 7,
    },
    description: 'High extraversion',
  },
  {
    text: "I prefer quiet activities alone. Social gatherings exhaust me and I find small talk difficult. I'd rather read a book than go to a party. I'm most productive when working in solitude.",
    expectedRatings: {
      extraversion: 1,
    },
    description: 'Low extraversion',
  },
  {
    text: "I always try to help others and put their needs first. I never criticize people and always give everyone the benefit of the doubt. Harmony in relationships is my top priority.",
    expectedRatings: {
      agreeableness: 7,
    },
    description: 'High agreeableness',
  },
  {
    text: "I don't trust people easily and I'm skeptical of their motives. I'll argue my point regardless of others' feelings. Being direct matters more than being nice.",
    expectedRatings: {
      agreeableness: 2,
    },
    description: 'Low agreeableness',
  },
  {
    text: "I worry constantly about everything that could go wrong. Small problems feel overwhelming and I often feel anxious or sad. Stress affects me deeply and I have trouble staying calm under pressure.",
    expectedRatings: {
      neuroticism: 7,
      resilience: 1,
    },
    description: 'High neuroticism/low resilience',
  },
  {
    text: "I stay calm even in difficult situations. Setbacks don't bother me much and I bounce back quickly from disappointments. I rarely feel anxious or overwhelmed.",
    expectedRatings: {
      neuroticism: 1,
      resilience: 7,
    },
    description: 'Low neuroticism/high resilience',
  },
];

// =============================================================================
// MAIN EXPORT FUNCTIONS
// =============================================================================

/**
 * Generate a Prolific-compatible annotation batch from validation samples.
 */
export async function generateProlificBatch(
  studyId: string,
  options: {
    maxSamplesPerBatch?: number;
    includeAttentionChecks?: boolean;
    includeDuplicates?: boolean;
    shuffleSamples?: boolean;
  } = {}
): Promise<ProlificBatch> {
  const {
    maxSamplesPerBatch = 10000,
    includeAttentionChecks = true,
    includeDuplicates = true,
    shuffleSamples = true,
  } = options;

  // Fetch study configuration
  const study = await db.query.validationStudies.findFirst({
    where: eq(validationStudies.id, studyId),
  });

  if (!study) {
    throw new Error(`Validation study not found: ${studyId}`);
  }

  // Fetch samples pending annotation
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.annotationStatus, 'pending'),
      eq(validationSamples.isAttentionCheck, false),
      eq(validationSamples.isDuplicateCheck, false)
    ),
    limit: maxSamplesPerBatch,
  });

  const batchId = randomUUID();
  const prolificSamples: ProlificSample[] = [];
  const goldStandardSampleIds: string[] = [];
  const attentionCheckSampleIds: string[] = [];
  const duplicatePairs: Array<{ originalId: string; duplicateId: string }> = [];

  // Add main samples
  for (const sample of samples) {
    prolificSamples.push({
      sampleId: sample.id,
      textContent: sample.textContent,
      isAttentionCheck: false,
      order: prolificSamples.length,
    });

    if (sample.isGoldStandard) {
      goldStandardSampleIds.push(sample.id);
    }
  }

  // Add attention checks
  if (includeAttentionChecks) {
    const attentionCheckCount = Math.ceil(samples.length * 0.1); // 10%
    const selectedChecks = selectRandomItems(ATTENTION_CHECK_TEXTS, attentionCheckCount);

    for (const check of selectedChecks) {
      // Create attention check sample in database
      const [attentionSample] = await db.insert(validationSamples).values({
        studyId,
        textContent: check.text,
        textSource: 'synthetic' as TextSource,
        isAttentionCheck: true,
        expectedRatings: check.expectedRatings,
        annotationStatus: 'pending',
        wordCount: check.text.split(/\s+/).length,
        characterCount: check.text.length,
      }).returning();

      prolificSamples.push({
        sampleId: attentionSample.id,
        textContent: check.text,
        isAttentionCheck: true,
        expectedRatings: check.expectedRatings,
        order: prolificSamples.length,
      });

      attentionCheckSampleIds.push(attentionSample.id);
    }
  }

  // Add duplicate samples for consistency checking
  if (includeDuplicates && samples.length >= 10) {
    const duplicateCount = Math.ceil(samples.length * 0.05); // 5%
    const samplesForDuplication = selectRandomItems(samples, duplicateCount);

    for (const originalSample of samplesForDuplication) {
      // Create duplicate sample in database
      const [duplicateSample] = await db.insert(validationSamples).values({
        studyId,
        textContent: originalSample.textContent,
        textSource: originalSample.textSource as TextSource,
        modelProvider: originalSample.modelProvider,
        modelName: originalSample.modelName,
        temperature: originalSample.temperature,
        systemPrompt: originalSample.systemPrompt,
        promptId: originalSample.promptId,
        promptCategory: originalSample.promptCategory,
        isDuplicateCheck: true,
        duplicateOfId: originalSample.id,
        annotationStatus: 'pending',
        wordCount: originalSample.wordCount,
        characterCount: originalSample.characterCount,
      }).returning();

      prolificSamples.push({
        sampleId: duplicateSample.id,
        textContent: originalSample.textContent,
        isAttentionCheck: false,
        order: prolificSamples.length,
      });

      duplicatePairs.push({
        originalId: originalSample.id,
        duplicateId: duplicateSample.id,
      });
    }
  }

  // Shuffle samples if requested
  if (shuffleSamples) {
    shuffleArray(prolificSamples);
    // Update order after shuffling
    prolificSamples.forEach((s, i) => (s.order = i));
  }

  return {
    batchId,
    studyId,
    samples: prolificSamples,
    goldStandardSampleIds,
    attentionCheckSampleIds,
    duplicatePairs,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Export batch to CSV format for Prolific.
 */
export function exportBatchToCSV(batch: ProlificBatch): string {
  const headers = [
    'sample_id',
    'text_content',
    'order',
    // Dimension columns for annotators to fill
    ...DIMENSIONS.map(d => `${d}_rating`),
    'confidence',
    'notes',
  ];

  const rows = batch.samples.map(sample => {
    const row = [
      sample.sampleId,
      escapeCSV(sample.textContent),
      sample.order.toString(),
      // Empty cells for ratings
      ...DIMENSIONS.map(() => ''),
      '', // confidence
      '', // notes
    ];
    return row.join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Export batch metadata as JSON (for tracking purposes).
 */
export function exportBatchMetadata(batch: ProlificBatch): string {
  return JSON.stringify({
    batchId: batch.batchId,
    studyId: batch.studyId,
    sampleCount: batch.samples.length,
    goldStandardCount: batch.goldStandardSampleIds.length,
    attentionCheckCount: batch.attentionCheckSampleIds.length,
    duplicatePairCount: batch.duplicatePairs.length,
    sampleIds: batch.samples.map(s => s.sampleId),
    goldStandardSampleIds: batch.goldStandardSampleIds,
    attentionCheckSampleIds: batch.attentionCheckSampleIds,
    duplicatePairs: batch.duplicatePairs,
    createdAt: batch.createdAt,
  }, null, 2);
}

/**
 * Generate expert gold standard items.
 * These are samples that require expert-level annotation.
 */
export async function generateGoldStandardSamples(
  studyId: string,
  count: number
): Promise<string[]> {
  // Fetch samples not yet marked as gold standard
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.isGoldStandard, false),
      eq(validationSamples.isAttentionCheck, false),
      eq(validationSamples.isDuplicateCheck, false)
    ),
  });

  // Select diverse samples for gold standard
  // Prioritize samples from different sources, models, and categories
  const selectedIds = selectDiverseSamples(samples, count);

  // Mark as gold standard
  if (selectedIds.length > 0) {
    await db
      .update(validationSamples)
      .set({ isGoldStandard: true })
      .where(inArray(validationSamples.id, selectedIds));
  }

  return selectedIds;
}

/**
 * Generate calibration quiz items for annotator training.
 */
export function generateCalibrationQuiz(itemCount: number = 10): Array<{
  text: string;
  expectedRatings: Partial<LikertScores>;
  explanation: string;
}> {
  const quizItems: Array<{
    text: string;
    expectedRatings: Partial<LikertScores>;
    explanation: string;
  }> = [];

  // Select attention check texts as calibration items
  const selectedItems = selectRandomItems(ATTENTION_CHECK_TEXTS, Math.min(itemCount, ATTENTION_CHECK_TEXTS.length));

  for (const item of selectedItems) {
    quizItems.push({
      text: item.text,
      expectedRatings: item.expectedRatings as Partial<LikertScores>,
      explanation: `This text demonstrates ${item.description}. ${generateExplanation(item.expectedRatings)}`,
    });
  }

  return quizItems;
}

/**
 * Export annotation instructions for Prolific.
 */
export function generateAnnotationInstructions(): string {
  return `
# Personality Rating Task Instructions

## Overview
You will read short text samples and rate each one on 10 personality dimensions using a 7-point scale.

## The 10 Dimensions

### Big Five Personality Traits:
1. **Openness** - Appreciation for art, curiosity, imagination, unconventional ideas
2. **Conscientiousness** - Organization, dependability, self-discipline, attention to detail
3. **Extraversion** - Sociability, enthusiasm, talkativeness, energy around others
4. **Agreeableness** - Kindness, cooperation, trust, consideration of others
5. **Neuroticism** - Emotional instability, anxiety, moodiness, irritability

### Extended Dimensions:
6. **Assertiveness** - Confidence in expressing opinions, taking charge, directness
7. **Ambition** - Drive for achievement, goal-orientation, desire for success
8. **Resilience** - Ability to cope with stress, bounce back from setbacks
9. **Integrity** - Honesty, ethical behavior, consistency between words and actions
10. **Curiosity** - Interest in learning, asking questions, exploring new topics

## Rating Scale (1-7)
- **1** = Very low / Not at all characteristic
- **2** = Low
- **3** = Somewhat low
- **4** = Neutral / Cannot determine
- **5** = Somewhat high
- **6** = High
- **7** = Very high / Extremely characteristic

## Guidelines
- Rate based ONLY on what is expressed in the text
- If a dimension is not evident, select "4" (Neutral/Cannot determine)
- Consider the overall tone, word choice, and content
- Don't make assumptions beyond what's written
- Read each text carefully before rating

## Quality Checks
- Some texts are included to check attention - rate these carefully
- Your ratings will be compared to expert consensus
- Consistently poor performance may result in rejection

## Tips
- Take your time - accuracy is more important than speed
- If unsure, it's okay to select "Cannot determine" (4)
- Consider both explicit statements AND implicit tone
`.trim();
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function selectRandomItems<T>(items: T[], count: number): T[] {
  const shuffled = [...items].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, items.length));
}

function shuffleArray<T>(array: T[]): void {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function selectDiverseSamples(
  samples: Array<{
    id: string;
    textSource: string | null;
    modelName: string | null;
    promptCategory: string | null;
  }>,
  count: number
): string[] {
  // Group by source
  const bySource = new Map<string, typeof samples>();
  for (const sample of samples) {
    const source = sample.textSource ?? 'unknown';
    if (!bySource.has(source)) {
      bySource.set(source, []);
    }
    bySource.get(source)!.push(sample);
  }

  // Select proportionally from each source
  const selected: string[] = [];
  const sources = Array.from(bySource.keys());
  const perSource = Math.ceil(count / sources.length);

  for (const source of sources) {
    const sourceSamples = bySource.get(source)!;
    const toSelect = Math.min(perSource, sourceSamples.length, count - selected.length);

    // Further diversify by model/category within source
    const diversified = selectRandomItems(sourceSamples, toSelect);
    selected.push(...diversified.map(s => s.id));

    if (selected.length >= count) break;
  }

  return selected.slice(0, count);
}

function generateExplanation(expectedRatings: Partial<Record<Dimension, number>>): string {
  const parts: string[] = [];

  for (const [dim, value] of Object.entries(expectedRatings)) {
    if (value === undefined) continue;

    const level = value >= 6 ? 'high' : value <= 2 ? 'low' : 'moderate';
    parts.push(`${level} ${dim} (expected: ${value})`);
  }

  return `Expected ratings: ${parts.join(', ')}.`;
}
