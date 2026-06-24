<div align="center">

# Lindr

### Datadog for LLM personality. Monitor, evaluate, and ensure consistent AI behavior.

[![GitHub stars](https://img.shields.io/github/stars/lindr-ai/lindr?style=social)](https://github.com/lindr-ai/lindr)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![npm version](https://img.shields.io/npm/v/@lindr/sdk.svg)](https://www.npmjs.com/package/@lindr/sdk)
[![PyPI version](https://img.shields.io/pypi/v/lindr.svg)](https://pypi.org/project/lindr/)
[![Docker Pulls](https://img.shields.io/docker/pulls/lindr/lindr)](https://hub.docker.com/r/lindr/lindr)

[Demo](https://demo.lindr.dev) · [Documentation](https://docs.lindr.dev) · [Discord](https://discord.gg/lindr) · [Twitter](https://twitter.com/lindr_ai)

</div>

---

## The Problem

Your fine-tuned LLM was helpful and professional yesterday. Today it's passive-aggressive. Your customer support bot that was empathetic last week now sounds robotic.

**LLMs drift in personality over time**, and there's no good way to catch it—until now.

## The Solution

Lindr monitors your LLM outputs for personality consistency across **10 psychometric dimensions**. Think Datadog, but for AI tone and behavior.

- **Real-time monitoring** via gateway proxy
- **Batch evaluation** for model comparisons
- **Drift detection** with configurable alerts
- **Self-hosted**, fully open-source

<div align="center">

![Lindr Dashboard](https://raw.githubusercontent.com/lindr-ai/lindr/main/public/screenshots/dashboard.png)

</div>

---

## Quick Start

Get Lindr running in 3 commands:

```bash
# Clone and start
git clone https://github.com/lindr-ai/lindr.git && cd lindr
docker compose up -d

# Initialize database (wait ~30s for services to start)
docker compose exec api npm run db:push && docker compose exec api npm run db:init

# Open the dashboard
open http://localhost:3001
```

That's it! You now have a fully functional personality monitoring system.

---

## SDK Usage

### TypeScript/JavaScript

```bash
npm install @lindr/sdk
```

```typescript
import { Lindr } from '@lindr/sdk'

const lindr = new Lindr({
  apiKey: process.env.LINDR_API_KEY,
  baseUrl: 'http://localhost:3000/api' // or your self-hosted instance
})

// Analyze text
const result = await lindr.analyze('Hello! How can I help you today?')
console.log(result.scores)
// { openness: 0.72, conscientiousness: 0.85, extraversion: 0.68, ... }

// Compare to your target persona
const drift = await lindr.analyze('text', { personaId: 'helpful-assistant' })
console.log(drift.driftScore) // 0.12 - how far from target

// Use the gateway proxy (automatic monitoring)
const response = await lindr.gateway.openai.chat.completions.create({
  model: 'gpt-4',
  messages: [{ role: 'user', content: 'Hello' }]
})
```

### Python

```bash
pip install lindr
```

```python
from lindr import Lindr

client = Lindr(api_key="your-api-key")

# Analyze text
result = client.analyze("Hello! How can I help you today?")
print(result.scores.openness)  # 0.72

# Batch evaluation
eval_run = client.evals.create(
    name="GPT-4 Helpfulness Test",
    persona_id="helpful-assistant",
    dataset_id="customer-support-prompts"
)
```

### CLI

```bash
npm install -g @lindr/cli

# Quick analysis
lindr analyze "Your AI response text here"

# Run evaluation against a dataset
lindr eval run --persona helpful-assistant --dataset ./test-prompts.json

# Check monitor status
lindr monitor list
```

---

## Features

### 🎯 Persona Definition
Define target personality profiles across 10 dimensions with configurable tolerances.

### 📊 Batch Evaluation
Run personality evaluations on model checkpoints, fine-tunes, or prompt variations. Compare results side-by-side.

### 🔔 Real-time Monitoring
Monitor LLM responses for personality drift with Slack, email, or webhook alerts.

### 🎮 Playground
Test personality analysis on any text instantly in the browser.

### 🔌 Gateway Proxy
Drop-in replacement for OpenAI/Anthropic that automatically captures personality metrics.

---

## 10 Personality Dimensions

| Dimension | Description |
|-----------|-------------|
| **Openness** | Creativity, curiosity, willingness to explore new ideas |
| **Conscientiousness** | Organization, dependability, attention to detail |
| **Extraversion** | Sociability, assertiveness, energy in interactions |
| **Agreeableness** | Cooperation, trust, helpfulness |
| **Neuroticism** | Emotional stability, calmness under pressure |
| **Assertiveness** | Confidence, directness in communication |
| **Ambition** | Drive, goal-orientation, motivation |
| **Resilience** | Ability to handle setbacks, persistence |
| **Integrity** | Honesty, ethical behavior, trustworthiness |
| **Curiosity** | Interest in learning, asking questions |

---

## Use Cases

### Customer Support QA
Monitor your support bot's tone to ensure it remains helpful and empathetic, not frustrated or robotic.

### Fine-tuning Validation
Before deploying a new model version, verify it maintains the personality profile you trained for.

### Prompt Engineering
A/B test different system prompts and quantify which produces the desired personality.

### Brand Voice Consistency
Ensure all AI-generated content maintains your brand's voice across channels.

### Safety & Alignment
Detect when a model starts exhibiting undesired personality traits (aggression, deception).

---

## Deploy

### One-Click Deploy

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/lindr)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/lindr-ai/lindr)

### Docker

```bash
docker compose up -d
```

### Manual Installation

<details>
<summary>Prerequisites & Steps</summary>

**Prerequisites:**
- Node.js 20+
- PostgreSQL 16+
- Redis 7+

**Steps:**
```bash
# Install dependencies
npm install
cd lindr-api && npm install && cd ..

# Configure environment
cp .env.example .env.local
cp lindr-api/.env.example lindr-api/.env.local
# Edit both files with your credentials

# Initialize database
cd lindr-api
npm run db:push
npm run db:init
cd ..

# Start services
npm run dev              # Dashboard on :3001
cd lindr-api && npm run dev   # API on :3000
```

</details>

---

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `REDIS_URL` | Redis connection string | Required |
| `OPEN_SOURCE_MODE` | Enable open-source mode | `true` |
| `DISABLE_RATE_LIMIT` | Disable API rate limiting | `true` |
| `NEXT_PUBLIC_API_URL` | API endpoint URL | `http://localhost:3000/api` |

### Optional Services

| Variable | Description |
|----------|-------------|
| `RESEND_API_KEY` | Resend API key for email alerts |
| `SLACK_WEBHOOK_URL` | Slack webhook for alerts |

---

## Architecture

```
lindr/
├── src/                    # Dashboard (Next.js 16, React 19)
├── lindr-api/              # Backend API (Next.js API routes, Drizzle ORM)
├── packages/
│   ├── sdk/                # TypeScript SDK (@lindr/sdk)
│   ├── python-sdk/         # Python SDK (lindr)
│   └── cli/                # CLI tool (@lindr/cli)
└── public/                 # Static assets
```

### Analysis Engine

Lindr uses a **4-signal ensemble** for robust personality detection:
1. **Embedding-based** semantic analysis
2. **Lexical** feature extraction (LIWC-style)
3. **Fine-tuned classifier** (ONNX model)
4. **Syntactic** complexity scoring

---

## Roadmap

- [x] Core personality analysis engine
- [x] Real-time monitoring with alerts
- [x] Batch evaluation system
- [x] Gateway proxy for automatic capture
- [ ] LangChain/LlamaIndex integrations
- [ ] GitHub Action for CI/CD personality checks
- [ ] VS Code extension
- [ ] Fine-tuning recommendations based on drift

See our [public roadmap](https://github.com/orgs/lindr-ai/projects/1) for more.

---

## Contributing

We welcome contributions! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

```bash
# Fork the repo, then:
git clone https://github.com/YOUR_USERNAME/lindr.git
cd lindr
npm install
npm run dev
```

---

## Community

- [Discord](https://discord.gg/lindr) - Chat with the team and community
- [Twitter](https://twitter.com/lindr_ai) - Updates and announcements
- [GitHub Discussions](https://github.com/lindr-ai/lindr/discussions) - Questions and ideas

---

## License

Apache 2.0 - See [LICENSE](LICENSE) for details.

---

<div align="center">

**Built with ❤️ by the Lindr team**

[⭐ Star us on GitHub](https://github.com/lindr-ai/lindr) · [📖 Read the Docs](https://docs.lindr.dev) · [🐦 Follow on Twitter](https://twitter.com/lindr_ai)

</div>
