/**
 * Signal 3: Fine-Tuned Classifier
 *
 * Uses a trained classifier on embeddings to predict personality scores.
 * The classifier is trained on personality-labeled datasets like:
 * - Big5-Chat (850K Facebook posts with Big Five labels)
 * - PANDORA (Reddit comments with personality scores)
 *
 * When ENABLE_TRAINED_CLASSIFIER=true, loads and uses the trained ONNX model
 * from HuggingFace Hub. Otherwise, falls back to a placeholder heuristic.
 */

import * as ort from 'onnxruntime-node';
import { embed } from './embedding-signal';
import {
  type PersonalityScores,
  type SignalResult,
  type Signal,
  DIMENSIONS,
  createNeutralScores,
  clamp01,
  sigmoid,
} from './types';

// Model path - local file or HuggingFace URL
const DEFAULT_MODEL_PATH =
  process.env.PERSONALITY_CLASSIFIER_PATH ||
  './models/personality-classifier.onnx';

// Singleton ONNX session
let classifierSession: ort.InferenceSession | null = null;
let sessionLoading: Promise<ort.InferenceSession> | null = null;
let modelLoadFailed = false;

/**
 * Placeholder classifier weights.
 * These are initialized heuristically and should be replaced
 * with actual trained weights from a personality classifier.
 *
 * In production, this would be loaded from an ONNX model:
 * const session = await ort.InferenceSession.create('models/personality-classifier.onnx');
 */
interface ClassifierWeights {
  inputDim: number;
  hiddenDim: number;
  outputDim: number;
  // Simplified: just projection weights for now
  projectionWeights: number[][];
  projectionBias: number[];
}

/**
 * Initialize placeholder weights.
 * These create a simple linear projection from embedding space to personality scores.
 */
function initializeWeights(): ClassifierWeights {
  const inputDim = 384; // MiniLM embedding dimension
  const hiddenDim = 128;
  const outputDim = 10; // 10 personality dimensions

  // Create deterministic pseudo-random weights based on dimension indices
  // This ensures consistent results while providing reasonable variance
  const projectionWeights: number[][] = [];
  const projectionBias: number[] = [];

  for (let i = 0; i < outputDim; i++) {
    const weights: number[] = [];
    for (let j = 0; j < inputDim; j++) {
      // Use sin/cos to create pseudo-random but deterministic weights
      const angle = (i * inputDim + j) * 0.1;
      weights.push(Math.sin(angle) * 0.01);
    }
    projectionWeights.push(weights);

    // Bias initialized to 0 (will add 0.5 later for neutral baseline)
    projectionBias.push(0);
  }

  return {
    inputDim,
    hiddenDim,
    outputDim,
    projectionWeights,
    projectionBias,
  };
}

// Singleton weights
const weights = initializeWeights();

/**
 * Simple matrix-vector multiplication.
 */
function matmul(matrix: number[][], vector: number[]): number[] {
  return matrix.map((row) =>
    row.reduce((sum, val, i) => sum + val * (vector[i] || 0), 0)
  );
}

/**
 * Add two vectors element-wise.
 */
function vecAdd(a: number[], b: number[]): number[] {
  return a.map((val, i) => val + (b[i] || 0));
}

/**
 * Classify personality from embedding using placeholder model.
 *
 * In production, this would call:
 * const inputTensor = new ort.Tensor('float32', embedding, [1, embedding.length]);
 * const results = await classifierSession.run({ input: inputTensor });
 */
function classifyFromEmbedding(embedding: number[]): PersonalityScores {
  // Linear projection: output = W * input + b
  let logits = matmul(weights.projectionWeights, embedding);
  logits = vecAdd(logits, weights.projectionBias);

  // Apply sigmoid and shift to [0, 1] range centered at 0.5
  // Note: Removed Math.random() to ensure deterministic results
  const scores = logits.map((logit) => clamp01(sigmoid(logit * 10) * 0.4 + 0.35));

  // Map to PersonalityScores object
  return {
    openness: scores[0],
    conscientiousness: scores[1],
    extraversion: scores[2],
    agreeableness: scores[3],
    neuroticism: scores[4],
    assertiveness: scores[5],
    ambition: scores[6],
    resilience: scores[7],
    integrity: scores[8],
    curiosity: scores[9],
  };
}

/**
 * Compute confidence based on embedding properties.
 * Since this is a placeholder, confidence is lower than production model.
 */
function computeClassifierConfidence(embedding: number[]): number {
  // Compute embedding norm (well-formed embeddings have consistent norms)
  const norm = Math.sqrt(
    embedding.reduce((sum, val) => sum + val * val, 0)
  );

  // MiniLM normalized embeddings should have norm close to 1
  const normFactor = 1 - Math.abs(norm - 1);

  // Placeholder confidence is lower since model isn't trained
  // In production with a trained model, base confidence would be higher
  const baseConfidence = 0.4; // Placeholder penalty

  return clamp01(baseConfidence * normFactor);
}

/**
 * Check if the trained classifier is enabled.
 */
function isTrainedClassifierEnabled(): boolean {
  return process.env.ENABLE_TRAINED_CLASSIFIER === 'true';
}

/**
 * Get or initialize the ONNX classifier session.
 * Loads from local file path.
 */
async function getClassifierSession(): Promise<ort.InferenceSession | null> {
  // Return cached session if available
  if (classifierSession) {
    return classifierSession;
  }

  // Wait for existing load operation
  if (sessionLoading) {
    return sessionLoading;
  }

  // Don't retry if previous load failed
  if (modelLoadFailed) {
    return null;
  }

  // Start loading
  sessionLoading = (async () => {
    try {
      console.log(`[ClassifierSignal] Loading model from ${DEFAULT_MODEL_PATH}...`);
      const session = await ort.InferenceSession.create(DEFAULT_MODEL_PATH);
      console.log('[ClassifierSignal] Model loaded successfully');
      return session;
    } catch (error) {
      console.error('[ClassifierSignal] Failed to load model:', error);
      modelLoadFailed = true;
      throw error;
    }
  })();

  try {
    classifierSession = await sessionLoading;
    return classifierSession;
  } finally {
    sessionLoading = null;
  }
}

/**
 * Classify using the trained ONNX model.
 */
async function classifyWithOnnxModel(
  embedding: number[]
): Promise<PersonalityScores> {
  const session = await getClassifierSession();
  if (!session) {
    throw new Error('Classifier session not available');
  }

  // Create input tensor
  const inputTensor = new ort.Tensor(
    'float32',
    Float32Array.from(embedding),
    [1, embedding.length]
  );

  // Run inference
  const results = await session.run({ embedding: inputTensor });

  // Get output scores
  const outputData = results.personality_scores.data as Float32Array;

  return {
    openness: outputData[0],
    conscientiousness: outputData[1],
    extraversion: outputData[2],
    agreeableness: outputData[3],
    neuroticism: outputData[4],
    assertiveness: outputData[5],
    ambition: outputData[6],
    resilience: outputData[7],
    integrity: outputData[8],
    curiosity: outputData[9],
  };
}

/**
 * Classifier signal implementation.
 */
export class ClassifierSignal implements Signal {
  name = 'classifier';

  private useTrainedModel: boolean;
  private initialized = false;

  constructor() {
    this.useTrainedModel = isTrainedClassifierEnabled();

    if (!this.useTrainedModel) {
      console.warn(
        '[ClassifierSignal] Using placeholder classifier. ' +
        'Set ENABLE_TRAINED_CLASSIFIER=true to use trained model.'
      );
    }
  }

  async analyze(text: string): Promise<SignalResult> {
    // Handle empty text
    if (!text || text.trim().length === 0) {
      return {
        scores: createNeutralScores(),
        confidence: 0,
        metadata: {
          reason: 'empty_text',
          isPlaceholder: !this.useTrainedModel,
        },
      };
    }

    // Get embedding
    const embedding = await embed(text);

    let scores: PersonalityScores;
    let confidence: number;
    let usedTrainedModel = false;

    // Try to use trained model if enabled
    if (this.useTrainedModel) {
      try {
        scores = await classifyWithOnnxModel(embedding);
        // Higher confidence for trained model
        confidence = computeClassifierConfidence(embedding) * 1.5;
        usedTrainedModel = true;
      } catch (error) {
        // Fall back to placeholder if model fails
        console.warn('[ClassifierSignal] Falling back to placeholder:', error);
        scores = classifyFromEmbedding(embedding);
        confidence = computeClassifierConfidence(embedding);
      }
    } else {
      // Use placeholder
      scores = classifyFromEmbedding(embedding);
      confidence = computeClassifierConfidence(embedding);
    }

    return {
      scores,
      confidence: clamp01(confidence),
      metadata: {
        isPlaceholder: !usedTrainedModel,
        embeddingNorm: Math.sqrt(
          embedding.reduce((sum, val) => sum + val * val, 0)
        ),
        modelInfo: usedTrainedModel
          ? 'trained ONNX classifier'
          : 'placeholder (linear projection)',
      },
    };
  }
}

/**
 * Export singleton instance.
 */
export const classifierSignal = new ClassifierSignal();

/**
 * Training the personality classifier:
 *
 * 1. Install training dependencies:
 *    pip install lindr[training]
 *
 * 2. Export training data from Lindr:
 *    lindr-train export-data -o training_data.json
 *
 * 3. Train the classifier:
 *    lindr-train train -d training_data.json --external big5-chat -o model.onnx
 *
 * 4. Push to HuggingFace Hub:
 *    lindr-train push -m model.onnx -v v1.0.0
 *
 * 5. Enable in production:
 *    Set ENABLE_TRAINED_CLASSIFIER=true
 */
