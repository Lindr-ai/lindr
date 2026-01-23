import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { monitors, personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { proxyToProvider, parseNonStreamedResponse, type ProviderType } from '@/lib/gateway/proxy';
import { analyzePersonalityDetailed, type PersonalityScores } from '@/lib/persona/analyzer';
import { calculateDrift } from '@/lib/persona/drift';

/**
 * POST /api/v1/playground
 * Chat with a monitor and get live personality analysis.
 * Optionally compare against a persona for drift calculation.
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const { monitorId, personaId, message, messages = [] } = body;

    if (!monitorId) {
      return NextResponse.json({ error: 'Monitor ID is required' }, { status: 400 });
    }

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

    if (!monitor.isActive) {
      return NextResponse.json({ error: 'Monitor is not active' }, { status: 400 });
    }

    // Build history
    const history = messages.length > 0 ? messages : [{ role: 'user', content: message }];

    // Prepare proxy call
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
      return NextResponse.json(
        { error: 'LLM Provider error', details: errorText },
        { status: providerResponse.status }
      );
    }

    const responseData = await providerResponse.json();
    const parsed = parseNonStreamedResponse(responseData);

    // Analyze personality of the response
    const analysis = await analyzePersonalityDetailed(parsed.content);

    // Calculate drift if a persona is specified
    let drift: number | null = null;
    let driftDetails: Record<string, number> | null = null;
    let personaName: string | null = null;
    let targetDimensions: Record<string, number> | null = null;

    const targetPersonaId = personaId || monitor.personaId;

    if (targetPersonaId) {
      const persona = await db.query.personas.findFirst({
        where: and(eq(personas.id, targetPersonaId), eq(personas.orgId, orgId)),
      });

      if (persona && persona.dimensions) {
        const driftResult = calculateDrift(
          analysis.scores,
          persona.dimensions as PersonalityScores
        );
        drift = driftResult.overall;
        driftDetails = driftResult.perDimension;
        personaName = persona.name;
        targetDimensions = persona.dimensions as Record<string, number>;
      }
    }

    const response = NextResponse.json({
      content: parsed.content,
      analysis: analysis.scores,
      analysisDetails: analysis.details,
      confidence: analysis.confidence,
      drift,
      driftDetails,
      personaName,
      targetDimensions,
      usage: parsed.usage,
      model: monitor.model,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Playground error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
