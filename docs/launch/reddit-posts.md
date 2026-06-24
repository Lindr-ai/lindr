# Reddit Launch Posts

## r/LocalLLaMA

### Title
Open-source tool to measure personality changes in your fine-tunes

### Body
Hey everyone!

Just released an open-source tool called Lindr that measures LLM personality across 10 dimensions. Useful for tracking how fine-tuning affects personality traits.

**What it does:**
- Analyzes text for Big Five traits (Openness, Conscientiousness, Extraversion, Agreeableness, Neuroticism) plus Assertiveness, Ambition, Resilience, Integrity, Curiosity
- Compares against a target "persona" to measure drift
- Can batch evaluate datasets to compare before/after fine-tuning

**Technical approach:**
- 4-signal ensemble (embeddings + lexical features + ONNX classifier + syntactic)
- Runs locally, no API calls needed
- Works on short responses (~50 tokens)

**Example use case:**
You're fine-tuning Llama for customer support. Before deploying, run your test prompts through Lindr to verify the personality profile matches your target. Catch issues like unintended aggression or reduced helpfulness.

Link: https://github.com/lindr-ai/lindr

Happy to answer questions about the approach or implementation!

---

## r/MachineLearning

### Title
[P] Lindr: Psychometric evaluation for LLMs using ensemble ML

### Body
Sharing a project we've been working on - **Lindr** is an open-source system for evaluating LLM personality using a multi-signal ensemble approach.

**Motivation:**
LLMs exhibit measurable personality traits that affect user experience but aren't captured by traditional metrics (perplexity, accuracy, etc.). We wanted a way to quantify and monitor these traits at scale.

**Technical Approach:**

We use a 4-signal ensemble:

1. **Embedding similarity** - Compare response embeddings against personality-annotated reference texts
2. **Lexical features** - Extract LIWC-style linguistic markers (pronoun usage, emotional words, certainty markers, etc.)
3. **ONNX classifier** - Fine-tuned on personality-labeled datasets for direct trait prediction
4. **Syntactic features** - Complexity, sentence structure patterns

Final scores are a weighted combination tuned on held-out validation data.

**Dimensions measured:**
- Big Five personality traits
- Extended traits: Assertiveness, Ambition, Resilience, Integrity, Curiosity

**Validation:**
- Calibrated against human-annotated personality datasets
- Tested on known personality benchmarks
- Inter-rater reliability metrics available in the repo

**Applications:**
- Monitoring production LLMs for behavioral drift
- Validating fine-tuning doesn't inadvertently alter personality
- A/B testing prompt engineering changes
- CI/CD gating based on personality thresholds

The system is designed for production use - we run it as a gateway proxy that intercepts all LLM traffic and logs personality scores.

Code: https://github.com/lindr-ai/lindr

Would love feedback from this community on the approach, especially around:
- Alternative ensemble strategies
- Better validation approaches
- Additional personality dimensions worth measuring

---

## r/SideProject

### Title
We built an LLM personality monitor (and open-sourced it)

### Body
Hey r/SideProject!

After dealing with "my chatbot sounds different" complaints for months, we built Lindr - a tool to monitor LLM personality drift.

**The Problem:**
LLMs change personality over time. Your helpful assistant becomes passive-aggressive. Your confident sales bot turns wishy-washy. Users notice, but it's hard to debug.

**What We Built:**
- Dashboard showing personality trends across 10 dimensions
- Alerts when personality drifts from target
- Gateway proxy that automatically captures all LLM traffic
- CLI and SDKs for integration

**Tech Stack:**
- Next.js 16 + React 19 (dashboard)
- PostgreSQL + Redis (storage)
- BullMQ (job queue)
- ONNX Runtime (ML inference)

**Business Model:**
Open-source core (Apache 2.0), considering managed hosting later. Right now focused on getting feedback and users.

**Challenges:**
- Getting the ensemble model to work on short text was tricky
- Scaling real-time analysis without adding latency
- Making the UI intuitive for non-ML people

Link: https://github.com/lindr-ai/lindr

Would love feedback! What would make this more useful for you?
