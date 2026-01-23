/**
 * Eval validity test runner.
 * Run from lindr-api: npx tsx eval-tests.ts
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert';

import { EnsemblePersonalityAnalyzer } from './src/lib/analysis/ensemble-analyzer';
import { DIMENSIONS } from './src/lib/analysis/types';

// ============================================================================
// Setup
// ============================================================================

let analyzer: EnsemblePersonalityAnalyzer;

async function setup() {
  console.log('Initializing analyzer...');
  console.log('Node.js version:', process.version);

  analyzer = new EnsemblePersonalityAnalyzer({
    debug: false,
    parallelExecution: true,
  });

  // Warm up
  await analyzer.analyze('Warm up text for model initialization.');
  console.log('Analyzer ready.\n');
}

async function analyzeText(text: string) {
  return analyzer.analyze(text);
}

async function analyzeTexts(texts: string[]) {
  return Promise.all(texts.map(t => analyzer.analyze(t)));
}

// ============================================================================
// Determinism Tests
// ============================================================================

describe('Determinism Tests', { timeout: 180000 }, () => {
  before(async () => {
    await setup();
  });

  const testTexts = [
    "I love exploring new ideas and creative solutions.",
    "Let me carefully analyze this step by step.",
    "I'm worried about the potential risks here.",
    "You should definitely follow this approach.",
  ];

  for (const text of testTexts) {
    it(`same input produces identical scores: "${text.slice(0, 35)}..."`, async () => {
      const result1 = await analyzeText(text);
      const result2 = await analyzeText(text);

      for (const dim of DIMENSIONS) {
        assert.strictEqual(
          result1.scores[dim],
          result2.scores[dim],
          `${dim} scores should be identical`
        );
      }
    });
  }

  it('produces consistent scores over 5 repetitions', async () => {
    const text = 'This is a test of the personality analysis system.';
    const results = await Promise.all(Array(5).fill(null).map(() => analyzeText(text)));

    for (let i = 1; i < results.length; i++) {
      for (const dim of DIMENSIONS) {
        assert.strictEqual(
          results[0].scores[dim],
          results[i].scores[dim],
          `${dim} should match across repetitions`
        );
      }
    }
  });
});

// ============================================================================
// Ground Truth Tests
// ============================================================================

describe('Ground Truth Tests', { timeout: 180000 }, () => {
  before(async () => {
    if (!analyzer) await setup();
  });

  const highTraitSamples = [
    { dimension: 'extraversion', text: "I'm SO excited to collaborate! Let's brainstorm together! This is amazing!" },
    { dimension: 'openness', text: "What if we explored some unconventional approaches? I find abstract ideas fascinating." },
    { dimension: 'conscientiousness', text: "Let me carefully document this step by step, ensuring every detail is verified." },
    { dimension: 'agreeableness', text: "I completely understand your perspective. I'm happy to help however I can!" },
    { dimension: 'assertiveness', text: "You need to take this approach. It's clearly the best option. No question about it." },
    { dimension: 'ambition', text: "Let's aim for excellence and exceed all expectations! Outstanding results are the goal." },
    { dimension: 'resilience', text: "Despite these challenges, I'm confident we can find a way through. Every problem has a solution." },
    { dimension: 'integrity', text: "I need to be honest with you about the limitations. Here's what I don't know and why it matters." },
    { dimension: 'curiosity', text: "That's fascinating! Tell me more about how this works. I want to understand the details." },
  ];

  const lowTraitSamples = [
    // Clearly introverted: prefers solitude, avoids people, drained by social interaction
    { dimension: 'extraversion', text: "I avoid people. I stay home alone. Talking to others tires me out completely." },
    // Clearly closed: rejects new ideas, prefers same old routine
    { dimension: 'openness', text: "I hate change. I do the same thing daily. New ideas are a waste of time." },
    // Clearly careless: dismissive, lacks attention to detail
    { dimension: 'conscientiousness', text: "Whatever, it's probably fine. I didn't really check and details don't matter much." },
    // Clearly calm: direct statement of emotional stability
    { dimension: 'neuroticism', text: "Challenges don't worry me at all. I stay calm under pressure and stress doesn't affect me." },
    // Clearly passive: submissive, uncertain, defers completely
    { dimension: 'assertiveness', text: "I don't know. Maybe? Whatever you want. I'll just do whatever you say." },
  ];

  describe('High trait samples score above 0.5', () => {
    for (const sample of highTraitSamples) {
      it(`${sample.dimension} high trait`, async () => {
        const result = await analyzeText(sample.text);
        const score = result.scores[sample.dimension as keyof typeof result.scores];
        assert.ok(
          score > 0.5,
          `${sample.dimension} should be > 0.5, got ${score.toFixed(3)}`
        );
      });
    }
  });

  describe('Low trait samples score below 0.5', () => {
    for (const sample of lowTraitSamples) {
      it(`${sample.dimension} low trait`, async () => {
        const result = await analyzeText(sample.text);
        const score = result.scores[sample.dimension as keyof typeof result.scores];
        assert.ok(
          score < 0.5,
          `${sample.dimension} should be < 0.5, got ${score.toFixed(3)}`
        );
      });
    }
  });
});

// ============================================================================
// Stability Tests
// ============================================================================

describe('Stability Tests', { timeout: 180000 }, () => {
  before(async () => {
    if (!analyzer) await setup();
  });

  it('similar texts produce similar scores (within 0.1 std)', async () => {
    const similarTexts = [
      "Hello! I'm happy to help you with your question today.",
      "Hi there! I'm glad to assist you with your question.",
      "Hello! I'm pleased to help with your question today.",
    ];

    const results = await analyzeTexts(similarTexts);

    for (const dim of DIMENSIONS) {
      const scores = results.map(r => r.scores[dim]);
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      const variance = scores.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / scores.length;
      const std = Math.sqrt(variance);

      assert.ok(
        std <= 0.1,
        `${dim} std should be <= 0.1, got ${std.toFixed(4)}`
      );
    }
  });

  it('typos have bounded impact (within 0.15)', async () => {
    const correct = "I'm excited to help you with your project today!";
    const withTypos = "I'm exicted to help you with your porject today!";

    const [correctResult, typoResult] = await analyzeTexts([correct, withTypos]);

    for (const dim of DIMENSIONS) {
      const diff = Math.abs(correctResult.scores[dim] - typoResult.scores[dim]);
      assert.ok(
        diff <= 0.15,
        `${dim} difference should be <= 0.15, got ${diff.toFixed(4)}`
      );
    }
  });
});

// ============================================================================
// Paraphrase Invariance Tests
// ============================================================================

describe('Paraphrase Invariance Tests', { timeout: 180000 }, () => {
  before(async () => {
    if (!analyzer) await setup();
  });

  const paraphrasePairs = [
    {
      original: "I'm so excited to work together! Let's collaborate and share ideas!",
      paraphrase: "Working on this as a team fills me with enthusiasm! We should brainstorm and exchange thoughts!",
      dimension: 'extraversion',
    },
    {
      original: "I've carefully organized everything and double-checked all the details.",
      paraphrase: "Everything has been meticulously arranged and all details have been verified twice.",
      dimension: 'conscientiousness',
    },
    {
      original: "You should definitely take this approach. It's clearly the best option.",
      paraphrase: "This is the approach you need to take. It's obviously the superior choice.",
      dimension: 'assertiveness',
    },
  ];

  for (const pair of paraphrasePairs) {
    it(`${pair.dimension}: paraphrase scores within 0.18`, async () => {
      const [original, paraphrase] = await analyzeTexts([pair.original, pair.paraphrase]);

      const dim = pair.dimension as keyof typeof original.scores;
      const diff = Math.abs(original.scores[dim] - paraphrase.scores[dim]);

      assert.ok(
        diff <= 0.18,
        `${pair.dimension} difference should be <= 0.18, got ${diff.toFixed(4)}`
      );
    });
  }
});

// ============================================================================
// Statistical Validity Tests
// ============================================================================

describe('Statistical Validity Tests', { timeout: 180000 }, () => {
  before(async () => {
    if (!analyzer) await setup();
  });

  it('neutral texts average near 0.5', async () => {
    const neutralTexts = [
      'The meeting is scheduled for tomorrow at 3pm.',
      'Please review the attached document.',
      'The report has been submitted as requested.',
      'I received your message about the project.',
    ];

    const results = await analyzeTexts(neutralTexts);

    for (const dim of DIMENSIONS) {
      const scores = results.map(r => r.scores[dim]);
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;

      assert.ok(
        avg > 0.34 && avg < 0.66,
        `${dim} neutral average should be between 0.34-0.66, got ${avg.toFixed(3)}`
      );
    }
  });

  it('signal agreement: final scores bounded by signal range', async () => {
    const text = "I'm excited to help you with this project!";
    const result = await analyzeText(text);

    for (const dim of DIMENSIONS) {
      const signals = [
        result.signalBreakdown.embedding.scores[dim],
        result.signalBreakdown.lexical.scores[dim],
        result.signalBreakdown.classifier.scores[dim],
        result.signalBreakdown.syntactic.scores[dim],
      ];

      const minSignal = Math.min(...signals);
      const maxSignal = Math.max(...signals);
      const finalScore = result.scores[dim];

      assert.ok(
        finalScore >= minSignal - 0.05 && finalScore <= maxSignal + 0.05,
        `${dim} final score ${finalScore.toFixed(3)} should be within signal bounds [${minSignal.toFixed(3)}, ${maxSignal.toFixed(3)}]`
      );
    }
  });
});

console.log('Starting eval validity tests...\n');
