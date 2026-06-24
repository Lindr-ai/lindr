/**
 * Gateway Proxy Example
 *
 * Demonstrates how to use Lindr as a proxy for LLM providers,
 * automatically capturing personality metrics on every request.
 *
 * Run with: npx tsx examples/gateway-proxy.ts
 */

import { Lindr } from '../src';

async function main() {
  // Initialize with gateway configuration
  const lindr = new Lindr({
    apiKey: process.env.LINDR_API_KEY,
    baseUrl: process.env.LINDR_API_URL || 'http://localhost:3000/api',
  }).withGateway({
    openaiApiKey: process.env.OPENAI_API_KEY,
    monitorId: process.env.LINDR_MONITOR_ID,
    personaId: process.env.LINDR_PERSONA_ID,
  });

  console.log('Sending request through Lindr gateway...\n');

  try {
    // Use OpenAI through the Lindr gateway
    const response = await lindr.gateway.openai.chat.completions.create({
      model: 'gpt-4',
      messages: [
        {
          role: 'system',
          content:
            'You are a helpful and friendly customer support assistant. Always be empathetic and solution-oriented.',
        },
        {
          role: 'user',
          content: 'My order arrived damaged. What should I do?',
        },
      ],
      temperature: 0.7,
      max_tokens: 500,
    });

    console.log('=== Response ===');
    console.log(response.choices[0].message.content);

    console.log('\n=== Lindr Metrics ===');
    if (response.lindr) {
      console.log(`Session ID: ${response.lindr.sessionId}`);
      console.log('Personality Scores:');
      for (const [dimension, score] of Object.entries(response.lindr.scores)) {
        console.log(`  - ${dimension}: ${(score as number * 100).toFixed(1)}%`);
      }
      if (response.lindr.drift !== undefined) {
        console.log(`Drift from target: ${(response.lindr.drift * 100).toFixed(1)}%`);
      }
      console.log(`Flagged: ${response.lindr.flagged ? 'Yes' : 'No'}`);
    } else {
      console.log('No Lindr metrics available (monitor may not be configured)');
    }

    console.log('\n=== Token Usage ===');
    console.log(`Prompt tokens: ${response.usage.prompt_tokens}`);
    console.log(`Completion tokens: ${response.usage.completion_tokens}`);
    console.log(`Total tokens: ${response.usage.total_tokens}`);
  } catch (error) {
    console.error('Error:', error);
  }
}

main().catch(console.error);
