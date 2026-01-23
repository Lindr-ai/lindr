import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { monitors, organizations } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { validateApiKey, hasScope } from '@/lib/gateway/auth';
import {
  proxyToProvider,
  createStreamingResponse,
  parseStreamedResponse,
  parseNonStreamedResponse,
  isStreamingRequest,
  type ProviderType,
} from '@/lib/gateway/proxy';
import {
  captureSession,
  shouldCapture,
  queueForAnalysis,
  type CaptureRequest,
  type CaptureResponse,
} from '@/lib/gateway/capture';

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

// POST /api/v1/gateway/[...path] - Proxy to LLM provider
export async function POST(request: NextRequest, context: RouteContext) {
  const startTime = Date.now();

  try {
    const { path } = await context.params;
    const pathString = '/' + path.join('/');

    // Extract Lindr headers
    const lindrApiKey = request.headers.get('x-lindr-api-key');
    const monitorId = request.headers.get('x-lindr-monitor-id');

    // Validate API key
    if (!lindrApiKey) {
      return NextResponse.json(
        { error: 'Missing X-Lindr-API-Key header' },
        { status: 401 }
      );
    }

    const apiKeyResult = await validateApiKey(lindrApiKey);
    if (!apiKeyResult) {
      return NextResponse.json(
        { error: 'Invalid or expired API key' },
        { status: 401 }
      );
    }

    // Check for gateway scope
    if (!hasScope(apiKeyResult.scopes, 'gateway')) {
      return NextResponse.json(
        { error: 'API key does not have gateway access' },
        { status: 403 }
      );
    }

    // Validate monitor ID
    if (!monitorId) {
      return NextResponse.json(
        { error: 'Missing X-Lindr-Monitor-Id header' },
        { status: 400 }
      );
    }

    // Get monitor and verify it belongs to the org
    const monitor = await db.query.monitors.findFirst({
      where: and(
        eq(monitors.id, monitorId),
        eq(monitors.orgId, apiKeyResult.orgId)
      ),
    });

    if (!monitor) {
      return NextResponse.json(
        { error: 'Monitor not found' },
        { status: 404 }
      );
    }

    if (!monitor.isActive) {
      return NextResponse.json(
        { error: 'Monitor is not active' },
        { status: 400 }
      );
    }

    // Parse request body
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      );
    }

    const provider = monitor.providerType as ProviderType;
    const isStreaming = isStreamingRequest(body);
    const shouldCaptureRequest = shouldCapture(monitor.samplingRate ?? 1.0);

    // Proxy the request to the provider
    const { response: providerResponse } = await proxyToProvider({
      provider,
      path: pathString,
      body,
      headers: request.headers,
      monitor,
    });

    // If provider returned an error, pass it through transparently
    if (!providerResponse.ok) {
      const errorBody = await providerResponse.text();
      return new Response(errorBody, {
        status: providerResponse.status,
        statusText: providerResponse.statusText,
        headers: {
          'content-type': providerResponse.headers.get('content-type') || 'application/json',
        },
      });
    }

    // Handle streaming response
    if (isStreaming) {
      return handleStreamingResponse(
        providerResponse,
        monitor,
        body as CaptureRequest,
        startTime,
        shouldCaptureRequest
      );
    }

    // Handle non-streaming response
    return await handleNonStreamingResponse(
      providerResponse,
      monitor,
      body as CaptureRequest,
      startTime,
      shouldCaptureRequest
    );
  } catch (error) {
    console.error('Gateway error:', error);
    return NextResponse.json(
      { error: 'Gateway error' },
      { status: 502 }
    );
  }
}

/**
 * Handle streaming responses from the provider
 */
function handleStreamingResponse(
  providerResponse: Response,
  monitor: typeof monitors.$inferSelect,
  requestBody: CaptureRequest,
  startTime: number,
  shouldCaptureRequest: boolean
): Response {
  if (!shouldCaptureRequest) {
    // Just forward the stream without capturing
    return new Response(providerResponse.body, {
      status: providerResponse.status,
      statusText: providerResponse.statusText,
      headers: providerResponse.headers,
    });
  }

  // Create a streaming response that captures data
  return createStreamingResponse(
    providerResponse,
    undefined, // onChunk - not needed for now
    async (fullResponse) => {
      // Parse the streamed response
      const parsed = parseStreamedResponse(fullResponse);
      const latencyMs = Date.now() - startTime;

      // Capture the session asynchronously
      try {
        const capturedResponse: CaptureResponse = {
          content: parsed.content,
          model: parsed.model,
          usage: parsed.usage,
        };

        const sessionId = await captureSession({
          monitorId: monitor.id,
          personaId: monitor.personaId || undefined,
          request: requestBody,
          response: capturedResponse,
          latencyMs,
        });

        // Queue for personality analysis
        await queueForAnalysis(sessionId);
      } catch (error) {
        console.error('Failed to capture streaming session:', error);
      }
    }
  );
}

/**
 * Handle non-streaming responses from the provider
 */
async function handleNonStreamingResponse(
  providerResponse: Response,
  monitor: typeof monitors.$inferSelect,
  requestBody: CaptureRequest,
  startTime: number,
  shouldCaptureRequest: boolean
): Promise<Response> {
  const latencyMs = Date.now() - startTime;
  const responseBody = await providerResponse.json();

  if (shouldCaptureRequest) {
    // Parse and capture the response
    const parsed = parseNonStreamedResponse(responseBody);
    const capturedResponse: CaptureResponse = {
      content: parsed.content,
      model: parsed.model,
      usage: parsed.usage,
    };

    try {
      const sessionId = await captureSession({
        monitorId: monitor.id,
        personaId: monitor.personaId || undefined,
        request: requestBody,
        response: capturedResponse,
        latencyMs,
      });

      // Queue for personality analysis
      await queueForAnalysis(sessionId);
    } catch (error) {
      console.error('Failed to capture non-streaming session:', error);
    }
  }

  // Return the original response
  return NextResponse.json(responseBody, {
    status: providerResponse.status,
    headers: {
      'content-type': 'application/json',
    },
  });
}

// Support OPTIONS for CORS preflight
export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers':
        'Content-Type, Authorization, X-Lindr-API-Key, X-Lindr-Monitor-Id',
      'Access-Control-Max-Age': '86400',
    },
  });
}
