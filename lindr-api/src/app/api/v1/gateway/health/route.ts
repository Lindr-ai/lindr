import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// GET /api/v1/gateway/health - Health check endpoint
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'lindr-gateway',
  });
}
