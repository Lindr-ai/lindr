# How We Monitor LLM Personality at Scale

*Introducing Lindr, an open-source personality monitoring system for LLMs*

---

## The Silent Problem

Last month, our customer support team started getting complaints. "The bot sounds different," users said. "It used to be helpful, now it's dismissive."

We checked the logs. The model was working fine. Latency normal. No errors. But something had changed.

After days of investigation, we found it: a seemingly innocent system prompt tweak had shifted our bot's personality. Agreeableness dropped 18%. Assertiveness spiked 25%. The bot was technically correct but came across as cold and pushy.

This is **personality drift** - and it happens silently.

## What is LLM Personality?

Language models exhibit measurable personality traits. These aren't just vibes - they're quantifiable patterns in:

- **Word choice** - Emotional vs. analytical language
- **Sentence structure** - Complex vs. simple, hedging vs. certainty
- **Response patterns** - Engagement style, politeness markers

We measure personality across 10 dimensions:

| Dimension | Description |
|-----------|-------------|
| Openness | Creativity, curiosity, willingness to explore |
| Conscientiousness | Organization, attention to detail |
| Extraversion | Energy, assertiveness in communication |
| Agreeableness | Warmth, cooperation, helpfulness |
| Neuroticism | Emotional stability, calmness |
| Assertiveness | Confidence, directness |
| Ambition | Drive, goal-orientation |
| Resilience | Handling setbacks gracefully |
| Integrity | Honesty, ethical consistency |
| Curiosity | Interest in learning, asking questions |

These map to user experience directly. High agreeableness feels helpful. High assertiveness feels confident. The right balance depends on your use case.

## Why Existing Tools Miss This

Traditional LLM observability focuses on:
- Latency and throughput
- Token usage and costs
- Error rates
- (Maybe) semantic similarity

None of these capture personality. You can have perfect metrics while your bot's tone slowly deteriorates.

**Sentiment analysis** gets closer but only captures one dimension. Two responses can have the same sentiment with very different personalities:

- "I can't help with that." (neutral, dismissive)
- "I'm sorry, I'm not able to help with that. Let me suggest an alternative." (neutral, helpful)

Same sentiment. Very different agreeableness.

## Our Approach: 4-Signal Ensemble

We built Lindr using a multi-signal ensemble that combines complementary detection methods:

### 1. Embedding-Based Analysis
We compare response embeddings against reference texts with known personality profiles. This captures semantic patterns associated with traits.

### 2. Lexical Features
LIWC-style linguistic markers:
- Pronoun usage (I/we/they ratios)
- Emotional word frequencies
- Certainty vs. hedging markers
- Cognitive complexity indicators

### 3. Fine-Tuned Classifier
An ONNX model trained on personality-annotated text. Direct prediction of trait scores.

### 4. Syntactic Features
Sentence structure patterns:
- Average length and complexity
- Question frequency
- Exclamation usage
- Paragraph structure

The ensemble weights were tuned on held-out validation data. Each signal has strengths:
- Embeddings handle nuance but miss explicit markers
- Lexical features are fast and interpretable
- The classifier provides calibrated probabilities
- Syntax catches style patterns

Together, they provide robust detection even on short responses.

## How Lindr Works

### Gateway Proxy
The simplest integration is our gateway proxy. Point your LLM client at Lindr instead of OpenAI/Anthropic directly:

```typescript
const openai = new OpenAI({
  baseURL: 'https://lindr.yourcompany.com/v1/gateway/openai',
  // rest of config
});
```

Every response is transparently analyzed and logged. You get personality scores without changing your application code.

### Personas
Define target personality profiles for your use cases:

```typescript
const supportBot = await lindr.personas.create({
  name: 'Helpful Support Agent',
  targetScores: {
    agreeableness: 0.9,
    assertiveness: 0.5,
    neuroticism: 0.2,
    // ...
  },
  tolerances: {
    agreeableness: 0.1, // Alert if drops more than 10%
  }
});
```

### Drift Detection
When a response's personality deviates from the target persona beyond tolerance, Lindr triggers an alert:

```
🚨 Drift Alert: Production Support Bot

Agreeableness dropped from 0.88 to 0.71
Session ID: abc123
Response: "I already told you the answer..."

View in dashboard →
```

### Batch Evaluation
Before deploying model changes, run your test suite through Lindr:

```bash
lindr eval run \
  --persona support-bot \
  --dataset ./test-prompts.json \
  --threshold 0.15
```

Fails if drift exceeds threshold. Perfect for CI/CD.

## Real-World Impact

After deploying Lindr internally, we caught several issues:

1. **Fine-tune regression** - A LoRA adapter inadvertently reduced curiosity by 30%. Caught before production.

2. **Prompt injection effect** - An adversarial user prompt was causing our bot to adopt an arrogant personality for subsequent requests. We added guardrails.

3. **Temperature drift** - Higher temperatures were shifting personality distributions. We standardized across environments.

4. **Provider differences** - GPT-4 and Claude have different baseline personalities. We now calibrate per-provider.

## Getting Started

Lindr is fully open-source (Apache 2.0). Deploy in 3 commands:

```bash
git clone https://github.com/lindr-ai/lindr
cd lindr
docker compose up -d
```

Or use our SDKs:

```bash
npm install @lindr/sdk
# or
pip install lindr
```

## What's Next

We're actively developing:
- **LangChain/LlamaIndex integrations** - Native callback handlers
- **GitHub Action** - Personality CI for your repo
- **Fine-tuning recommendations** - Suggestions based on drift patterns
- **Multi-turn analysis** - Personality over conversations, not just turns

## Try It

- **GitHub**: https://github.com/lindr-ai/lindr
- **Demo**: https://demo.lindr.dev
- **Docs**: https://docs.lindr.dev

If you're shipping LLMs and care about consistent behavior, give Lindr a try. We'd love your feedback.

---

*Have questions about LLM personality monitoring? Reach out on [Twitter](https://twitter.com/lindr_ai) or [Discord](https://discord.gg/lindr).*
