# Hacker News Launch Post

## Title
Show HN: Lindr - Open-source personality monitoring for LLMs

## Post Body

Hey HN! We built Lindr to solve a problem we kept hitting: LLMs drift in personality over time, and there's no good way to catch it.

**The Problem**

If you've deployed LLMs to production, you've probably noticed this: your fine-tuned customer support bot was helpful and empathetic last week. Today it's passive-aggressive. Your sales assistant that was confident and persuasive is now wishy-washy.

We call this "personality drift" - and it happens silently. Users complain. CSAT drops. Nobody knows why.

**What Lindr Does**

Lindr monitors your LLM outputs for personality consistency across 10 psychometric dimensions (Big Five + extended traits like Assertiveness, Integrity, and Curiosity). Think Datadog, but for AI tone.

Key features:
- Real-time monitoring via gateway proxy (drop-in replacement for OpenAI/Anthropic)
- Batch evaluation for comparing model versions before deployment
- Drift detection with configurable alerts (Slack, email, webhooks)
- Fully open-source and self-hostable

**How It Works**

We use a 4-signal ensemble approach:
1. Embedding-based semantic analysis
2. Lexical feature extraction (LIWC-style)
3. Fine-tuned ONNX classifier
4. Syntactic complexity scoring

This gives robust personality detection even on short responses.

**Use Cases**

- **CI/CD for LLMs**: Gate deployments based on personality drift thresholds
- **Fine-tuning validation**: Verify your model maintains the target persona
- **Production monitoring**: Get alerted when tone shifts
- **Prompt engineering**: A/B test system prompts and measure personality impact

**What's Included**

- TypeScript SDK (`npm install @lindr/sdk`)
- Python SDK (`pip install lindr`)
- CLI tool (`npm install -g @lindr/cli`)
- Docker Compose one-liner for self-hosting

**Links**

- GitHub: https://github.com/lindr-ai/lindr
- Demo: https://demo.lindr.dev
- Docs: https://docs.lindr.dev

We've been using Lindr internally for 6 months to QA our customer support bot. It's caught several personality regressions before they hit production.

Would love feedback on the approach and what features you'd want to see. Happy to answer any questions about the implementation!

---

## Tips for Posting

1. **Timing**: Post on Tuesday, Wednesday, or Thursday around 9-10am PT
2. **Be active**: Respond to every comment for the first few hours
3. **Technical depth**: HN loves technical details - be ready to explain the ML approach
4. **Don't be defensive**: Accept criticism gracefully and show willingness to improve
5. **No marketing speak**: Be genuine and technical

## Common Questions to Prepare For

**Q: Why not just use embeddings and cosine similarity?**
A: Embeddings capture semantic meaning but miss tonal nuances. Our ensemble approach combines semantic understanding with lexical features that better capture personality expression patterns.

**Q: How do you validate the personality scores are accurate?**
A: We calibrated against human-annotated datasets and validated on known personality benchmarks. The ONNX model was fine-tuned on personality-labeled text.

**Q: Isn't this just sentiment analysis?**
A: Sentiment is one dimension (closest to Neuroticism), but personality is much richer. Two responses can have the same sentiment but very different personalities.

**Q: What about prompt injection through the gateway?**
A: The gateway proxies requests but doesn't inject into the conversation. We analyze the response after the fact, so there's no prompt injection vector.

**Q: How does this compare to using an LLM to evaluate personality?**
A: LLM-as-judge works but is slow and expensive at scale. Our approach is ~100x faster and works offline. We see this as complementary - use Lindr for real-time monitoring, LLM-as-judge for periodic deep audits.
