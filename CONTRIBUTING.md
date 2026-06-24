# Contributing to Lindr

Thank you for your interest in contributing to Lindr! We welcome contributions of all kinds: bug fixes, feature additions, documentation improvements, and more.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Making Changes](#making-changes)
- [Pull Request Process](#pull-request-process)
- [Style Guidelines](#style-guidelines)
- [Testing](#testing)
- [Areas for Contribution](#areas-for-contribution)

## Code of Conduct

Please be respectful and constructive in all interactions. We're building a welcoming community.

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- npm 10+

### Development Setup

1. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/YOUR_USERNAME/lindr.git
   cd lindr
   ```

2. **Install dependencies:**
   ```bash
   # Dashboard dependencies
   npm install

   # API dependencies
   cd lindr-api && npm install && cd ..
   ```

3. **Set up environment files:**
   ```bash
   cp .env.example .env.local
   cp lindr-api/.env.example lindr-api/.env.local
   ```

4. **Start the database (Docker recommended):**
   ```bash
   # Using Docker
   docker compose up -d postgres redis

   # Or use local PostgreSQL/Redis
   ```

5. **Initialize the database:**
   ```bash
   cd lindr-api
   npm run db:push    # Apply schema
   npm run db:init    # Create default data
   cd ..
   ```

6. **Start development servers:**
   ```bash
   # Terminal 1: Dashboard (port 3001)
   npm run dev

   # Terminal 2: API (port 3000)
   cd lindr-api && npm run dev

   # Terminal 3 (optional): Background worker
   cd lindr-api && npm run worker:dev
   ```

7. **Open the dashboard:**
   - Dashboard: http://localhost:3001
   - API: http://localhost:3000
   - Drizzle Studio: `cd lindr-api && npm run db:studio`

## Project Structure

```
lindr/
├── src/                      # Dashboard (Next.js 16)
│   ├── app/                  # App router pages
│   ├── components/           # React components
│   ├── lib/                  # Utilities
│   └── types/                # TypeScript types
├── lindr-api/                # Backend API
│   ├── src/
│   │   ├── app/api/v1/       # API routes
│   │   ├── db/               # Database schema (Drizzle ORM)
│   │   └── lib/              # Business logic
│   │       ├── analysis/     # Personality analysis engine
│   │       ├── auth/         # Authentication
│   │       └── gateway/      # LLM proxy
│   ├── drizzle/              # Database migrations
│   └── models/               # ONNX ML models
├── packages/                 # SDKs and CLI
│   ├── sdk/                  # TypeScript SDK
│   ├── python-sdk/           # Python SDK
│   └── cli/                  # CLI tool
└── public/                   # Static assets
```

## Making Changes

### Branching Strategy

1. Create a feature branch from `main`:
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

2. Make your changes with clear, atomic commits.

3. Push and open a PR against `main`.

### Commit Messages

Use conventional commit format:

```
type(scope): description

[optional body]
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Code style (formatting, semicolons, etc.)
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `perf`: Performance improvement
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

**Examples:**
```
feat(analysis): add syntactic complexity signal
fix(gateway): correct OpenAI streaming response handling
docs(readme): add deployment instructions for Railway
refactor(api): simplify authentication middleware
```

## Pull Request Process

1. **Ensure your code passes linting:**
   ```bash
   npm run lint
   cd lindr-api && npm run lint
   ```

2. **Test your changes locally** with both Docker and manual setup if possible.

3. **Update documentation** if you're changing user-facing behavior.

4. **Fill out the PR template** completely.

5. **Request review** from maintainers.

6. **Address feedback** promptly and constructively.

## Style Guidelines

### TypeScript

- Use TypeScript strict mode
- Prefer explicit types over `any`
- Use `interface` for object types, `type` for unions/aliases
- Follow existing patterns in the codebase

### React

- Use functional components with hooks
- Colocate related components
- Use the existing UI component library (Radix + Tailwind)

### API Routes

- Follow REST conventions
- Return consistent response shapes
- Handle errors gracefully with appropriate status codes

### Database

- Use Drizzle ORM for all database operations
- Create migrations for schema changes: `npm run db:generate`
- Never commit database credentials

## Testing

```bash
# Run linting
npm run lint
cd lindr-api && npm run lint

# Run type checking
npx tsc --noEmit
cd lindr-api && npx tsc --noEmit

# Open Drizzle Studio for database inspection
cd lindr-api && npm run db:studio
```

## Areas for Contribution

### Good First Issues

Look for issues labeled [`good first issue`](https://github.com/lindr-ai/lindr/labels/good%20first%20issue).

### Current Priorities

- **Documentation**: Improve API documentation, add more examples
- **Testing**: Add unit and integration tests
- **Performance**: Optimize analysis pipeline
- **Integrations**: LangChain, LlamaIndex, Vercel AI SDK
- **UI/UX**: Dashboard improvements, accessibility

### Feature Ideas

Before starting on a large feature, please open an issue to discuss the approach.

## Questions?

- Open a [GitHub Discussion](https://github.com/lindr-ai/lindr/discussions)
- Join our [Discord](https://discord.gg/lindr)
- Check existing [issues](https://github.com/lindr-ai/lindr/issues)

## License

By contributing, you agree that your contributions will be licensed under the Apache 2.0 License.

---

Thank you for contributing to Lindr! Your help makes this project better for everyone.
