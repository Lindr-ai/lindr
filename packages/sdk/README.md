# @lindr/sdk

Official TypeScript/JavaScript SDK for [Lindr](https://github.com/lindr-ai/lindr) - LLM personality monitoring and evaluation.

## Installation

```bash
npm install @lindr/sdk
# or
yarn add @lindr/sdk
# or
pnpm add @lindr/sdk
```

## Quick Start

```typescript
import { Lindr } from '@lindr/sdk';

const lindr = new Lindr({
  apiKey: process.env.LINDR_API_KEY,
  baseUrl: 'http://localhost:3000/api', // or your self-hosted instance
});

// Analyze text for personality
const result = await lindr.analyze('Hello! How can I help you today?');
console.log(result.scores);
// {
//   openness: 0.72,
//   conscientiousness: 0.85,
//   extraversion: 0.68,
//   agreeableness: 0.91,
//   neuroticism: 0.15,
//   ...
// }
```

## Features

### Personality Analysis

```typescript
// Quick analysis
const result = await lindr.analyze('Your text here');
console.log(result.scores.openness); // 0.72

// With persona comparison
const result = await lindr.analyze('Your text here', {
  personaId: 'helpful-assistant',
});
console.log(result.drift); // How far from target persona
```

### Persona Management

```typescript
// List personas
const personas = await lindr.personas.list();

// Create a persona
const persona = await lindr.personas.create({
  name: 'Helpful Assistant',
  targetScores: {
    openness: 0.8,
    conscientiousness: 0.9,
    extraversion: 0.7,
    agreeableness: 0.9,
    neuroticism: 0.2,
    assertiveness: 0.6,
    ambition: 0.7,
    resilience: 0.8,
    integrity: 0.95,
    curiosity: 0.8,
  },
  tolerances: {
    agreeableness: 0.1,
    integrity: 0.05,
  },
});

// Test against a persona
const analysis = await lindr.personas.sandbox(persona.id, 'Hello!');
```

### Real-time Monitoring

```typescript
// Create a monitor
const monitor = await lindr.monitors.create({
  name: 'Production Support Bot',
  personaId: 'helpful-assistant',
  alertsEnabled: true,
  alertChannels: ['email', 'slack'],
});

// List monitors
const monitors = await lindr.monitors.list();

// Get sessions for a monitor
const sessions = await lindr.monitors.sessions(monitor.id);

// Get alerts
const alerts = await lindr.monitors.alerts(monitor.id);
```

### Batch Evaluation

```typescript
// Create a dataset
const dataset = await lindr.datasets.create({
  name: 'Customer Support Prompts',
  prompts: [
    { id: '1', messages: [{ role: 'user', content: 'How do I reset my password?' }] },
    { id: '2', messages: [{ role: 'user', content: 'I want a refund' }] },
  ],
});

// Run an evaluation
const evalRun = await lindr.evals.create({
  name: 'GPT-4 Helpfulness Test',
  personaId: 'helpful-assistant',
  datasetId: dataset.id,
});

// Wait for completion
const result = await lindr.evals.wait(evalRun.id);
console.log(result.evalRun.avgDrift);

// Compare two evaluations
const comparison = await lindr.evals.compare({
  baselineEvalId: 'eval-1',
  candidateEvalId: 'eval-2',
});
console.log(comparison.recommendation); // 'ship' | 'review' | 'reject'
```

### Gateway Proxy (Automatic Monitoring)

```typescript
// Use Lindr as a proxy for OpenAI
const response = await lindr.gateway.openai.chat.completions.create({
  model: 'gpt-4',
  messages: [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Hello!' },
  ],
});

console.log(response.choices[0].message.content);
console.log(response.lindr?.scores); // Personality automatically captured!

// Or Anthropic
const response = await lindr.gateway.anthropic.messages.create({
  model: 'claude-3-sonnet-20240229',
  max_tokens: 1024,
  messages: [{ role: 'user', content: 'Hello!' }],
});
```

### Alert Management

```typescript
// List unacknowledged alerts
const alerts = await lindr.alerts.list({ acknowledged: false });

// Acknowledge an alert
await lindr.alerts.acknowledge('alert-id');

// Acknowledge all alerts
await lindr.alerts.acknowledgeAll();
```

## Configuration

```typescript
const lindr = new Lindr({
  // Required for authentication
  apiKey: 'sk-...',

  // Self-hosted instance URL (default: https://api.lindr.dev)
  baseUrl: 'http://localhost:3000/api',

  // Request timeout in ms (default: 30000)
  timeout: 60000,

  // Custom fetch implementation (for Node.js < 18)
  fetch: customFetch,
});
```

## Error Handling

```typescript
import { Lindr, LindrError, AuthenticationError, RateLimitError } from '@lindr/sdk';

try {
  const result = await lindr.analyze('text');
} catch (error) {
  if (error instanceof AuthenticationError) {
    console.error('Invalid API key');
  } else if (error instanceof RateLimitError) {
    console.error('Rate limited, retry after:', error.retryAfter);
  } else if (error instanceof LindrError) {
    console.error('API error:', error.message, error.code);
  }
}
```

## TypeScript Support

The SDK is written in TypeScript and provides full type definitions.

```typescript
import type {
  AnalysisResult,
  Persona,
  Monitor,
  EvalRun,
  PersonalityScores,
} from '@lindr/sdk';
```

## Requirements

- Node.js 18+ (or provide a custom `fetch` implementation)
- For browser usage, modern browsers with `fetch` support

## License

Apache-2.0
