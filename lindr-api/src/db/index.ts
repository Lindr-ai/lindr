import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString = process.env.DATABASE_URL!;

const client = postgres(connectionString, {
  prepare: false,            // Required for PgBouncer Transaction pool mode
  max: 20,                   // Up from default 10; serves ~200 queries/sec
  idle_timeout: 20,          // Close idle connections after 20s
  connect_timeout: 10,       // Fail fast if DB unreachable
  max_lifetime: 60 * 30,     // Recycle connections every 30min
  connection: {
    statement_timeout: '10000',  // Kill queries running >10s
    lock_timeout: '5000',        // Fail fast on row lock contention
  },
});

export const db = drizzle(client, { schema });
