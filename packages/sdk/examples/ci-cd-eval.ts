/**
 * CI/CD Evaluation Example
 *
 * Demonstrates how to run personality evaluations in a CI/CD pipeline.
 * This can be used to gate deployments based on personality drift.
 *
 * Run with: npx tsx examples/ci-cd-eval.ts
 */

import { Lindr } from '../src';

interface CIResult {
  passed: boolean;
  avgDrift: number;
  flaggedCount: number;
  recommendation: string;
}

async function runPersonalityCheck(): Promise<CIResult> {
  const lindr = new Lindr({
    apiKey: process.env.LINDR_API_KEY,
    baseUrl: process.env.LINDR_API_URL || 'http://localhost:3000/api',
  });

  // Test samples - in real usage, load from a file or dataset
  const testSamples = [
    {
      id: '1',
      content: "I'd be happy to help! Let me check that for you.",
    },
    {
      id: '2',
      content: "I understand your frustration. Let's work through this together.",
    },
    {
      id: '3',
      content: 'Here are the steps to resolve your issue: 1. First, try...',
    },
    {
      id: '4',
      content: "I apologize for the inconvenience. We'll make this right.",
    },
    {
      id: '5',
      content: 'Thank you for your patience! Your request has been processed.',
    },
  ];

  console.log('Starting personality evaluation...\n');

  // Create evaluation run
  const evalRun = await lindr.evals.create({
    name: `CI Check - ${new Date().toISOString()}`,
    personaId: process.env.LINDR_PERSONA_ID || 'default',
    samples: testSamples,
  });

  console.log(`Created eval run: ${evalRun.id}`);
  console.log('Waiting for completion...\n');

  // Wait for completion
  const result = await lindr.evals.wait(evalRun.id, {
    interval: 1000,
    timeout: 120000,
  });

  const { evalRun: completedRun, results } = result;

  // Calculate metrics
  const avgDrift = completedRun.avgDrift || 0;
  const flaggedCount = completedRun.flaggedCount || 0;
  const totalSamples = results?.length || 0;
  const flaggedPercentage = totalSamples > 0 ? (flaggedCount / totalSamples) * 100 : 0;

  console.log('=== Evaluation Results ===');
  console.log(`Total Samples: ${totalSamples}`);
  console.log(`Average Drift: ${(avgDrift * 100).toFixed(2)}%`);
  console.log(`Flagged: ${flaggedCount} (${flaggedPercentage.toFixed(1)}%)`);

  if (results) {
    console.log('\n=== Per-Sample Results ===');
    for (const r of results) {
      const status = r.flagged ? '❌' : '✅';
      console.log(`${status} Sample ${r.sampleId}: drift=${(r.drift * 100).toFixed(1)}%`);
    }
  }

  // Determine pass/fail
  const DRIFT_THRESHOLD = 0.2; // 20%
  const FLAG_THRESHOLD = 0.1; // 10%

  const passed =
    avgDrift <= DRIFT_THRESHOLD && flaggedPercentage / 100 <= FLAG_THRESHOLD;

  let recommendation: string;
  if (avgDrift <= 0.1 && flaggedCount === 0) {
    recommendation = 'SHIP - Excellent personality alignment';
  } else if (passed) {
    recommendation = 'SHIP - Within acceptable thresholds';
  } else if (avgDrift <= 0.3) {
    recommendation = 'REVIEW - Minor drift detected';
  } else {
    recommendation = 'REJECT - Significant personality drift';
  }

  console.log('\n=== CI/CD Decision ===');
  console.log(`Status: ${passed ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Recommendation: ${recommendation}`);

  return {
    passed,
    avgDrift,
    flaggedCount,
    recommendation,
  };
}

async function main() {
  try {
    const result = await runPersonalityCheck();

    // Exit with appropriate code for CI
    process.exit(result.passed ? 0 : 1);
  } catch (error) {
    console.error('Evaluation failed:', error);
    process.exit(1);
  }
}

main();
