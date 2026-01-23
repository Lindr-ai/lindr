import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { personas, monitors } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { proxyToProvider, parseNonStreamedResponse, type ProviderType } from '@/lib/gateway/proxy';
import { analyzePersonalityDetailed } from '@/lib/persona/analyzer';
import { calculateDrift } from '@/lib/persona/drift';

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * POST /api/v1/personas/[id]/sandbox
 * Chat with a persona via a specific monitor and get live analysis.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id: personaId } = await context.params;

    const persona = await db.query.personas.findFirst({
      where: and(eq(personas.id, personaId), eq(personas.orgId, orgId)),
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    const body = await request.json();
    const { message, monitorId, messages = [] } = body;

    if (!message && messages.length === 0) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    // Find monitor
    const monitor = await db.query.monitors.findFirst({
      where: and(eq(monitors.id, monitorId), eq(monitors.orgId, orgId)),
    });

    if (!monitor) {
      return NextResponse.json({ error: 'Monitor not found' }, { status: 404 });
    }

    // Build history
    const history = messages.length > 0 ? messages : [{ role: 'user', content: message }];

    // Prepare proxy call
    // Note: In a real sandbox, we might want to inject a system prompt based on the persona description
    const llmBody = {
      model: monitor.model || 'gpt-4',
      messages: history,
      stream: false,
    };

    const { response: providerResponse } = await proxyToProvider({
      provider: monitor.providerType as ProviderType,
      path: '/v1/chat/completions',
      body: llmBody,
      headers: new Headers(),
      monitor,
    });

    if (!providerResponse.ok) {
      const errorText = await providerResponse.text();
      return NextResponse.json({ error: 'LLM Provider error', details: errorText }, { status: providerResponse.status });
    }

    const responseData = await providerResponse.json();
    const parsed = parseNonStreamedResponse(responseData);

    // Analyze personality of the response
    const analysis = await analyzePersonalityDetailed(parsed.content);
    const drift = calculateDrift(analysis.scores, persona.dimensions as any);

    const response = NextResponse.json({
      content: parsed.content,
      analysis: analysis.scores,
      analysisDetails: analysis.details,
      drift: drift.overall,
      driftDetails: drift.perDimension,
      usage: parsed.usage,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Sandbox error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
