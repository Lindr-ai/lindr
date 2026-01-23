# Contributing to Lindr

Thank you for your interest in contributing to Lindr!

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+

### Development Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/lindr-ai/lindr.git
   cd lindr
   ```

2. Install dependencies:
   ```bash
   npm install
   cd lindr-api && npm install && cd ..
   ```

3. Copy environment files:
   ```bash
   cp .env.example .env.local
   cp lindr-api/.env.example lindr-api/.env.local
   ```

4. Set up the database:
   ```bash
   cd lindr-api
   npm run db:push
   npm run db:init
   ```

5. Start the development servers:
   ```bash
   # Terminal 1: API server
   cd lindr-api && npm run dev

   # Terminal 2: Dashboard
   npm run dev
   ```

## Project Structure

```
lindr/
├── src/                    # Dashboard (Next.js)
└── lindr-api/              # Backend API
    ├── src/
    │   ├── app/api/        # API routes
    │   ├── db/             # Database schema
    │   └── lib/            # Shared utilities
```

## Making Changes

### Code Style

- TypeScript with strict mode
- ESLint for linting
- Follow existing patterns in the codebase

### Pull Request Process

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run linting: `npm run lint`
5. Commit with a clear message
6. Push and open a Pull Request

### Commit Messages

Use clear, descriptive commit messages:
- `feat: add new personality dimension`
- `fix: correct drift calculation`
- `docs: update setup instructions`
- `refactor: simplify auth middleware`

## Areas for Contribution

- Bug fixes
- Documentation improvements
- Performance optimizations
- Test coverage

## Questions?

Open an issue for questions or discussion.

## License

By contributing, you agree that your contributions will be licensed under the Apache 2.0 License.
