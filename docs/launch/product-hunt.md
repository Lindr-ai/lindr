# Product Hunt Launch

## Tagline
Datadog for LLM personality. Monitor, evaluate, and ensure consistent AI behavior.

## Description (260 characters max)
Lindr monitors your LLM outputs for personality consistency across 10 dimensions. Catch personality drift before users complain. Self-hosted, open-source, with SDKs for TypeScript and Python.

## First Comment (Maker Comment)

Hey Product Hunt!

I'm excited to launch Lindr - a tool we built to solve a problem that kept hitting us in production: LLMs drift in personality over time.

You've probably experienced this yourself. Your helpful support bot becomes passive-aggressive. Your confident sales assistant turns wishy-washy. Users notice, CSAT drops, but nobody knows why.

**What Lindr Does:**
- Monitors LLM responses across 10 personality dimensions (Big Five + Assertiveness, Integrity, etc.)
- Alerts you when personality drifts from your target
- Works as a gateway proxy (drop-in replacement for OpenAI/Anthropic)
- Provides batch evaluation for comparing model versions

**Why Open Source:**
We believe LLM observability should be accessible to everyone, not locked behind enterprise pricing. Lindr is Apache 2.0 licensed and can be fully self-hosted.

**Who It's For:**
- Teams shipping LLM features to production
- ML engineers doing fine-tuning
- Anyone who cares about consistent AI behavior

Would love your feedback! What features would make this more useful for you?

---

## Screenshots Needed

1. **Dashboard Overview** - Show the main dashboard with monitors and metrics
2. **Personality Radar Chart** - The 10-dimension personality visualization
3. **Drift Alert** - An example of a drift alert being triggered
4. **Evaluation Results** - Batch eval comparing two model versions
5. **Playground** - The instant text analysis feature

## Topics/Tags
- Developer Tools
- Artificial Intelligence
- Open Source
- Analytics
- Monitoring

## Pricing
Free (Open Source)

## Platforms
- Web
- API
- CLI

---

## Response Templates

### For "How is this different from just using sentiment analysis?"
Great question! Sentiment is just one dimension (closest to Neuroticism in our model). Personality is much richer - two responses can have the same sentiment but very different personalities. For example, "I can't help with that" can be said assertively, apologetically, or dismissively - same sentiment, different personality!

### For "Why not use GPT-4 to evaluate personality?"
LLM-as-judge definitely works and we think it's valuable for periodic deep audits. But it's slow and expensive at scale - you can't run it on every production request. Lindr is ~100x faster and works offline, making it suitable for real-time monitoring. We see them as complementary!

### For "Is this secure for production use?"
Yes! The gateway proxy doesn't store your data or inject anything into your prompts. All analysis happens after the fact. For maximum security, you can self-host the entire system on your own infrastructure - no data ever leaves your network.

### For "What's the accuracy of the personality detection?"
We calibrated our model against human-annotated datasets and validated on established personality benchmarks. The 4-signal ensemble approach (embeddings + lexical + classifier + syntactic) provides robust detection even on short responses. That said, this is an evolving field and we're continuously improving!
