# Lindr

**LLM Personality Evaluation and Monitoring Platform**

Lindr helps you define, evaluate, and monitor the personality characteristics of your LLM applications. Ensure consistent brand voice, detect personality drift, and tune your AI to match your target persona.

## Features

- **Persona Definition**: Define target personality profiles across 10 dimensions
- **Batch Evaluation**: Run personality evaluations on model checkpoints and compare results
- **Real-time Monitoring**: Monitor LLM responses for personality drift with configurable alerts
- **Playground**: Test personality analysis on any text instantly

## Quick Start with Docker

```bash
# Clone the repository
git clone https://github.com/lindr-ai/lindr.git
cd lindr

# Start all services
docker compose up -d

# Wait for services to be healthy, then initialize the database
docker compose exec api npm run db:push
docker compose exec api npm run db:init

# Access the dashboard
open http://localhost:3001
```

## Manual Setup

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+

### Installation

```bash
# Install dashboard dependencies
npm install

# Install API dependencies
cd lindr-api && npm install && cd ..

# Configure environment
cp .env.example .env.local
cp lindr-api/.env.example lindr-api/.env.local
# Edit both files with your database credentials

# Initialize database
cd lindr-api
npm run db:push   # Apply schema
npm run db:init   # Create default organization
cd ..

# Start services (in separate terminals)
npm run dev              # Dashboard (port 3001)
cd lindr-api && npm run dev   # API (port 3000)
```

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
| `EMAIL_FROM` | Sender email for alerts |

## Architecture

Lindr supports both self-hosted (open-source) and managed (SaaS) deployment modes. The open-source release includes the full codebase with enterprise features enabled by default.

```
lindr/
├── src/              # Dashboard (Next.js 16, React 19)
├── lindr-api/        # Backend API (Next.js API routes, Drizzle ORM)
└── public/           # Static assets
```

### 10 Personality Dimensions

| Dimension | Description |
|-----------|-------------|
| Openness | Creativity, curiosity, willingness to explore new ideas |
| Conscientiousness | Organization, dependability, attention to detail |
| Extraversion | Sociability, assertiveness, energy in interactions |
| Agreeableness | Cooperation, trust, helpfulness |
| Neuroticism | Emotional stability, calmness under pressure |
| Assertiveness | Confidence, directness in communication |
| Ambition | Drive, goal-orientation, motivation |
| Resilience | Ability to handle setbacks, persistence |
| Integrity | Honesty, ethical behavior, trustworthiness |
| Curiosity | Interest in learning, asking questions |

## Development

```bash
# Run dashboard in development mode
npm run dev

# Run API in development mode
cd lindr-api && npm run dev

# Run background worker
cd lindr-api && npm run worker:dev

# Open Drizzle Studio (database GUI)
cd lindr-api && npm run db:studio
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Apache 2.0 - See [LICENSE](LICENSE) for details.
