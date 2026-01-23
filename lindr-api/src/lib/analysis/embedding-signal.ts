/**
 * Signal 1: Embedding Similarity
 *
 * Measures how semantically similar a response is to reference examples
 * of high/low trait personality expressions. Uses local embeddings via
 * @xenova/transformers (ONNX runtime, no API calls).
 */

import { pipeline, type FeatureExtractionPipeline } from '@xenova/transformers';
import {
  type PersonalityScores,
  type SignalResult,
  type PersonaReferenceEmbeddings,
  type Signal,
  DIMENSIONS,
  createNeutralScores,
  clamp01,
} from './types';
import { DEFAULT_REFERENCE_EXEMPLARS } from './reference-embeddings';

/**
 * Compute cosine similarity between two vectors.
 */
function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let mA = 0;
  let mB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    mA += a[i] * a[i];
    mB += b[i] * b[i];
  }
  mA = Math.sqrt(mA);
  mB = Math.sqrt(mB);
  if (mA === 0 || mB === 0) return 0;
  return dotProduct / (mA * mB);
}

/**
 * Singleton embedding pipeline.
 * Loads model once and reuses for all embeddings.
 */
let embeddingPipeline: FeatureExtractionPipeline | null = null;
let pipelineLoading: Promise<FeatureExtractionPipeline> | null = null;

const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';

/**
 * Get or initialize the embedding pipeline.
 * Thread-safe initialization with singleton pattern.
 */
async function getEmbeddingPipeline(): Promise<FeatureExtractionPipeline> {
  if (embeddingPipeline) {
    return embeddingPipeline;
  }

  if (pipelineLoading) {
    return pipelineLoading;
  }

  pipelineLoading = pipeline('feature-extraction', MODEL_NAME, {
    quantized: true, // Use quantized model for faster inference
  });

  embeddingPipeline = await pipelineLoading;
  pipelineLoading = null;

  return embeddingPipeline;
}

/**
 * Generate embedding for a single text.
 */
export async function embed(text: string): Promise<number[]> {
  const pipe = await getEmbeddingPipeline();

  // Generate embedding
  const output = await pipe(text, {
    pooling: 'mean',
    normalize: true,
  });

  // Convert to array
  return Array.from(output.data as Float32Array);
}

/**
 * Generate embeddings for multiple texts.
 */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const pipe = await getEmbeddingPipeline();

  const embeddings: number[][] = [];
  for (const text of texts) {
    const output = await pipe(text, {
      pooling: 'mean',
      normalize: true,
    });
    embeddings.push(Array.from(output.data as Float32Array));
  }

  return embeddings;
}

/**
 * Compute average cosine similarity between a vector and a set of reference vectors.
 */
function avgCosineSimilarity(vector: number[], references: number[][]): number {
  if (references.length === 0) return 0;

  const similarities = references.map((ref) => cosineSimilarity(vector, ref));
  return similarities.reduce((a, b) => a + b, 0) / similarities.length;
}

/**
 * Cache for precomputed reference embeddings.
 */
let referenceEmbeddingsCache: PersonaReferenceEmbeddings | null = null;

/**
 * Get or compute reference embeddings from exemplar texts.
 */
async function getReferenceEmbeddings(): Promise<PersonaReferenceEmbeddings> {
  if (referenceEmbeddingsCache) {
    return referenceEmbeddingsCache;
  }

  const references: PersonaReferenceEmbeddings = {};

  for (const dimension of DIMENSIONS) {
    const exemplars = DEFAULT_REFERENCE_EXEMPLARS[dimension];

    const [highEmbeddings, lowEmbeddings] = await Promise.all([
      embedBatch(exemplars.high),
      embedBatch(exemplars.low),
    ]);

    references[dimension] = {
      high: highEmbeddings,
      low: lowEmbeddings,
    };
  }

  referenceEmbeddingsCache = references;
  return references;
}

/**
 * Score text by comparing its embedding to reference persona embeddings.
 * Returns scores where:
 * - Score > 0.5 means more similar to high-trait examples
 * - Score < 0.5 means more similar to low-trait examples
 * - Score = 0.5 means equally similar to both
 */
export async function scoreByEmbedding(text: string): Promise<PersonalityScores> {
  const textEmbedding = await embed(text);
  const references = await getReferenceEmbeddings();

  const scores: Partial<PersonalityScores> = {};

  for (const dimension of DIMENSIONS) {
    const dimRefs = references[dimension];

    const simToHigh = avgCosineSimilarity(textEmbedding, dimRefs.high);
    const simToLow = avgCosineSimilarity(textEmbedding, dimRefs.low);

    // Normalize: map [-1, 1] difference to [0, 1] score
    // If more similar to high, score > 0.5
    // If more similar to low, score < 0.5
    const rawScore = (simToHigh - simToLow + 1) / 2;

    scores[dimension as keyof PersonalityScores] = clamp01(rawScore);
  }

  return scores as PersonalityScores;
}

/**
 * Compute confidence based on the distinctiveness of the embedding.
 * Higher confidence when there's a clear difference between
 * similarity to high vs low references.
 */
function computeEmbeddingConfidence(
  textEmbedding: number[],
  references: PersonaReferenceEmbeddings
): number {
  let totalDistinctiveness = 0;

  for (const dimension of DIMENSIONS) {
    const dimRefs = references[dimension];
    const simToHigh = avgCosineSimilarity(textEmbedding, dimRefs.high);
    const simToLow = avgCosineSimilarity(textEmbedding, dimRefs.low);

    // Distinctiveness = absolute difference between high and low similarity
    const distinctiveness = Math.abs(simToHigh - simToLow);
    totalDistinctiveness += distinctiveness;
  }

  // Average distinctiveness across all dimensions
  // Scale to 0-1 range (max theoretical distinctiveness is 2.0)
  const avgDistinctiveness = totalDistinctiveness / DIMENSIONS.length;
  return clamp01(avgDistinctiveness * 2);
}

/**
 * Embedding signal implementation.
 */
export class EmbeddingSignal implements Signal {
  name = 'embedding';

  async analyze(text: string): Promise<SignalResult> {
    // Handle empty text
    if (!text || text.trim().length === 0) {
      return {
        scores: createNeutralScores(),
        confidence: 0,
        metadata: { reason: 'empty_text' },
      };
    }

    // Handle very short text (less reliable)
    const wordCount = text.split(/\s+/).length;
    const minConfidenceMultiplier = wordCount < 10 ? 0.5 : wordCount < 50 ? 0.75 : 1.0;

    const textEmbedding = await embed(text);
    const references = await getReferenceEmbeddings();

    const scores: Partial<PersonalityScores> = {};

    for (const dimension of DIMENSIONS) {
      const dimRefs = references[dimension];
      const simToHigh = avgCosineSimilarity(textEmbedding, dimRefs.high);
      const simToLow = avgCosineSimilarity(textEmbedding, dimRefs.low);
      const rawScore = (simToHigh - simToLow + 1) / 2;
      scores[dimension as keyof PersonalityScores] = clamp01(rawScore);
    }

    const confidence = computeEmbeddingConfidence(textEmbedding, references) * minConfidenceMultiplier;

    return {
      scores: scores as PersonalityScores,
      confidence: clamp01(confidence),
      metadata: {
        wordCount,
        embeddingDim: textEmbedding.length,
        model: MODEL_NAME,
      },
    };
  }
}

/**
 * Export singleton instance.
 */
export const embeddingSignal = new EmbeddingSignal();
