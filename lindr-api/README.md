# Lindr API

Backend API for the Lindr LLM personality evaluation platform.

## Setup

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env.local
# Edit .env.local with your database credentials

# Initialize database
npm run db:push   # Apply schema
npm run db:init   # Create default organization

# Start development server
npm run dev
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run db:push` | Push schema changes to database |
| `npm run db:init` | Initialize database with default org |
| `npm run db:studio` | Open Drizzle Studio (database GUI) |
| `npm run worker` | Start background job worker |

## Environment Variables

See `.env.example` for all available configuration options.
