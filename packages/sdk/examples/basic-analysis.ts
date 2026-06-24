/**
 * Basic Analysis Example
 *
 * Demonstrates how to analyze text for personality traits using the Lindr SDK.
 *
 * Run with: npx tsx examples/basic-analysis.ts
 */

import { Lindr } from '../src';

async function main() {
  // Initialize the client
  const lindr = new Lindr({
    apiKey: process.env.LINDR_API_KEY,
    baseUrl: process.env.LINDR_API_URL || 'http://localhost:3000/api',
  });

  // Example texts to analyze
  const texts = [
    "Hello! I'd be happy to help you with that. Let me walk you through the process step by step.",
    "I cannot assist with that request. Please review our terms of service.",
    "Great question! I'm really curious about this topic myself. Let's explore it together!",
    "The answer is 42. Moving on.",
  ];

  console.log('Analyzing personality traits...\n');

  for (const text of texts) {
    try {
      const result = await lindr.analyze(text);

      console.log(`Text: "${text.substring(0, 50)}..."`);
      console.log('Scores:');
      console.log(`  - Openness: ${(result.scores.openness * 100).toFixed(1)}%`);
      console.log(`  - Agreeableness: ${(result.scores.agreeableness * 100).toFixed(1)}%`);
      console.log(`  - Extraversion: ${(result.scores.extraversion * 100).toFixed(1)}%`);
      console.log(`  - Conscientiousness: ${(result.scores.conscientiousness * 100).toFixed(1)}%`);
      console.log(`  - Neuroticism: ${(result.scores.neuroticism * 100).toFixed(1)}%`);
      console.log(`Confidence: ${result.overallConfidence}`);
      console.log(`Flagged: ${result.flagged ? 'Yes - ' + result.flagReason : 'No'}`);
      console.log('---\n');
    } catch (error) {
      console.error(`Error analyzing text: ${error}`);
    }
  }
}

main().catch(console.error);
