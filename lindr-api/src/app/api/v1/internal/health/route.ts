/**
 * Health check endpoint for load balancers and monitoring.
 * Returns system health status including database, Redis, and circuit breakers.
 *
 * GET /api/v1/internal/health
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { getResilienceStatus } from '@/lib/resilience';
import Redis from 'ioredis';

interface ServiceCheck {
  status: 'up' | 'down';
  latencyMs?: number;
  error?: string;
}

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  uptime: number;
  environment: string;
  checks: {
    database: ServiceCheck;
    redis: ServiceCheck;
    circuitBreakers: {
      status: 'ok' | 'degraded';
      openCircuits: string[];
      totalCircuits: number;
    };
  };
  system: {
    memoryUsageMB: number;
    nodeVersion: string;
  };
}

const startupTime = Date.now();

// Lazy Redis client for health checks
let healthRedis: Redis | null = null;

function getHealthRedis(): Redis | null {
  if (!process.env.REDIS_URL) return null;
  if (!healthRedis) {
    healthRedis = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
    });
  }
  return healthRedis;
}

export async function GET(_request: NextRequest) {
  const checks: HealthStatus['checks'] = {
    database: { status: 'down' },
    redis: { status: 'down' },
    circuitBreakers: { status: 'ok', openCircuits: [], totalCircuits: 0 },
  };

  let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

  // Check database connectivity
  try {
    const dbStart = Date.now();
    await db.execute('SELECT 1');
    checks.database = {
      status: 'up',
      latencyMs: Date.now() - dbStart,
    };
  } catch (error) {
    checks.database = {
      status: 'down',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
    overallStatus = 'unhealthy';
  }

  // Check Redis connectivity
  const redis = getHealthRedis();
  if (redis) {
    try {
      const redisStart = Date.now();
      await redis.ping();
      checks.redis = {
        status: 'up',
        latencyMs: Date.now() - redisStart,
      };
    } catch (error) {
      checks.redis = {
        status: 'down',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
      // Redis down is degraded, not unhealthy (rate limiting won't work but API still functions)
      if (overallStatus === 'healthy') {
        overallStatus = 'degraded';
      }
    }
  } else {
    checks.redis = {
      status: 'down',
      error: 'REDIS_URL not configured',
    };
    // No Redis configured is degraded
    if (overallStatus === 'healthy') {
      overallStatus = 'degraded';
    }
  }

  // Check circuit breakers
  const circuitBreakerStatus = getResilienceStatus();
  const openCircuits: string[] = [];

  for (const [name, info] of Object.entries(circuitBreakerStatus)) {
    if (info.state === 'open') {
      openCircuits.push(name);
    }
  }

  checks.circuitBreakers = {
    status: openCircuits.length > 0 ? 'degraded' : 'ok',
    openCircuits,
    totalCircuits: Object.keys(circuitBreakerStatus).length,
  };

  if (openCircuits.length > 0 && overallStatus === 'healthy') {
    overallStatus = 'degraded';
  }

  const response: HealthStatus = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '0.2.0',
    uptime: Math.floor((Date.now() - startupTime) / 1000),
    environment: process.env.NODE_ENV || 'development',
    checks,
    system: {
      memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      nodeVersion: process.version,
    },
  };

  // Return appropriate status code
  const statusCode = overallStatus === 'unhealthy' ? 503 : 200;

  return NextResponse.json(response, { status: statusCode });
}
