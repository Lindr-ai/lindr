import type { Monitor } from '@/db/schema';

export type ProviderType = 'openai' | 'anthropic' | 'google' | 'azure' | 'huggingface' | 'meta' | 'mistral' | 'cohere' | 'self-hosted';

// Base URLs for each provider
const PROVIDER_BASE_URLS: Record<ProviderType, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1',
  azure: '', // Uses custom endpoint from monitor config
  huggingface: 'https://api-inference.huggingface.co/models', // HuggingFace Inference API
  meta: '', // Uses custom endpoint from monitor config
  mistral: 'https://api.mistral.ai/v1',
  cohere: 'https://api.cohere.ai/v1',
  'self-hosted': '', // Uses custom endpoint from monitor config
};

export interface ProxyRequest {
  provider: ProviderType;
  path: string;
  body: unknown;
  headers: Headers;
  monitor?: Monitor;
}

export interface ProxyResponse {
  response: Response;
  isStreaming: boolean;
}

/**
 * Build the target URL for the LLM provider
 */
export function buildProviderUrl(provider: ProviderType, path: string, monitor?: Monitor, body?: unknown): string {
  // For Azure, meta, and self-hosted, use the custom endpoint from monitor config
  if (provider === 'azure' || provider === 'self-hosted' || provider === 'meta') {
    if (!monitor?.endpointUrl) {
      throw new Error(`No endpoint URL configured for ${provider} provider`);
    }
    // Ensure path starts with /
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${monitor.endpointUrl.replace(/\/$/, '')}${normalizedPath}`;
  }

  // HuggingFace uses the unified router API - model is passed in the body, not URL
  if (provider === 'huggingface') {
    // HuggingFace Router API: https://router.huggingface.co/v1/chat/completions
    // Model is specified in the request body, just like OpenAI
    return `https://router.huggingface.co/v1/chat/completions`;
  }

  const baseUrl = PROVIDER_BASE_URLS[provider];
  if (!baseUrl) {
    throw new Error(`Unsupported provider: ${provider}`);
  }

  // Normalize path - remove leading /v1 if present since base URL already includes it
  let normalizedPath = path;
  if (normalizedPath.startsWith('/v1/')) {
    normalizedPath = normalizedPath.substring(3);
  } else if (!normalizedPath.startsWith('/')) {
    normalizedPath = `/${normalizedPath}`;
  }

  return `${baseUrl}${normalizedPath}`;
}

/**
 * Prepare headers for forwarding to the provider
 */
export function prepareProviderHeaders(
  originalHeaders: Headers,
  provider: ProviderType,
  monitor?: Monitor
): Headers {
  const forwardHeaders = new Headers();

  // Copy relevant headers
  const headersToCopy = [
    'accept',
    'content-type',
    'authorization',
    'x-api-key', // Anthropic uses this
    'x-goog-api-key', // Google Gemini
    'api-key', // Azure
    'anthropic-version',
    'anthropic-beta',
    'openai-organization',
    'openai-project',
  ];

  for (const header of headersToCopy) {
    const value = originalHeaders.get(header);
    if (value) {
      forwardHeaders.set(header, value);
    }
  }

  // Ensure content-type is set for JSON
  if (!forwardHeaders.has('content-type')) {
    forwardHeaders.set('content-type', 'application/json');
  }

  const providerKey = monitor?.apiKeyEncrypted || null;
  if (providerKey) {
    switch (provider) {
      case 'openai': {
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      case 'anthropic': {
        if (!forwardHeaders.has('x-api-key')) {
          forwardHeaders.set('x-api-key', providerKey);
        }
        break;
      }
      case 'google': {
        if (!forwardHeaders.has('x-goog-api-key')) {
          forwardHeaders.set('x-goog-api-key', providerKey);
        }
        break;
      }
      case 'azure': {
        if (!forwardHeaders.has('api-key')) {
          forwardHeaders.set('api-key', providerKey);
        }
        break;
      }
      case 'self-hosted': {
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      case 'huggingface': {
        // HuggingFace uses Bearer token in Authorization header
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      case 'mistral': {
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      case 'cohere': {
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      case 'meta': {
        if (!forwardHeaders.has('authorization')) {
          forwardHeaders.set('authorization', `Bearer ${providerKey}`);
        }
        break;
      }
      default:
        break;
    }
  }

  return forwardHeaders;
}

/**
 * Check if the response should be streamed
 */
export function isStreamingRequest(body: unknown): boolean {
  if (typeof body === 'object' && body !== null) {
    return (body as Record<string, unknown>).stream === true;
  }
  return false;
}

/**
 * Proxy a request to the LLM provider
 */
export async function proxyToProvider(request: ProxyRequest): Promise<ProxyResponse> {
  const { provider, path, body, headers, monitor } = request;

  const targetUrl = buildProviderUrl(provider, path, monitor, body);
  const providerHeaders = prepareProviderHeaders(headers, provider, monitor);
  const isStreaming = isStreamingRequest(body);

  const response = await fetch(targetUrl, {
    method: 'POST',
    headers: providerHeaders,
    body: JSON.stringify(body),
  });

  return {
    response,
    isStreaming,
  };
}

/**
 * Create a streaming response that captures data while forwarding
 */
export function createStreamingResponse(
  providerResponse: Response,
  onChunk?: (chunk: string) => void,
  onComplete?: (fullResponse: string) => void
): Response {
  const reader = providerResponse.body?.getReader();
  if (!reader) {
    throw new Error('No response body to stream');
  }

  let fullResponse = '';
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            onComplete?.(fullResponse);
            controller.close();
            break;
          }

          const chunk = decoder.decode(value, { stream: true });
          fullResponse += chunk;
          onChunk?.(chunk);
          controller.enqueue(value);
        }
      } catch (error) {
        console.error('Streaming error:', error);
        controller.error(error);
      }
    },
    cancel() {
      reader.cancel();
    },
  });

  // Copy headers from the provider response
  const headers = new Headers();
  providerResponse.headers.forEach((value, key) => {
    // Skip transfer-encoding as we're handling the stream ourselves
    if (key.toLowerCase() !== 'transfer-encoding') {
      headers.set(key, value);
    }
  });

  return new Response(stream, {
    status: providerResponse.status,
    statusText: providerResponse.statusText,
    headers,
  });
}

/**
 * Parse a streaming response to extract the full content
 * Handles OpenAI SSE format: data: {...}\n\n
 */
export function parseStreamedResponse(rawResponse: string): {
  content: string;
  model?: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
} {
  const lines = rawResponse.split('\n');
  let content = '';
  let model: string | undefined;
  let usage: { prompt_tokens: number; completion_tokens: number } | undefined;

  for (const line of lines) {
    if (!line.startsWith('data: ')) continue;

    const data = line.substring(6);
    if (data === '[DONE]') continue;

    try {
      const parsed = JSON.parse(data);

      // OpenAI format
      if (parsed.choices?.[0]?.delta?.content) {
        content += parsed.choices[0].delta.content;
      }
      // Anthropic format
      if (parsed.delta?.text) {
        content += parsed.delta.text;
      }
      // Google Gemini format
      const geminiText = extractGeminiText(parsed);
      if (geminiText) {
        content += geminiText;
      }

      if (parsed.model) {
        model = parsed.model;
      }
      if (parsed.usage) {
        usage = {
          prompt_tokens: parsed.usage.prompt_tokens ?? 0,
          completion_tokens: parsed.usage.completion_tokens ?? 0,
        };
      }
      if (!usage && parsed.usageMetadata) {
        usage = {
          prompt_tokens: parsed.usageMetadata.promptTokenCount ?? 0,
          completion_tokens: parsed.usageMetadata.candidatesTokenCount ?? 0,
        };
      }
    } catch {
      // Skip malformed JSON lines
    }
  }

  return { content, model, usage };
}

/**
 * Parse a non-streaming response to extract content
 */
export function parseNonStreamedResponse(response: unknown): {
  content: string;
  model?: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
} {
  if (typeof response !== 'object' || response === null) {
    return { content: '' };
  }

  const data = response as Record<string, unknown>;

  // OpenAI format
  if (Array.isArray(data.choices) && data.choices.length > 0) {
    const choice = data.choices[0] as Record<string, unknown>;
    const message = choice.message as Record<string, unknown> | undefined;
    return {
      content: (message?.content as string) || (choice.text as string) || '',
      model: data.model as string | undefined,
      usage: data.usage as { prompt_tokens: number; completion_tokens: number } | undefined,
    };
  }

  // Anthropic format
  if (Array.isArray(data.content)) {
    const textBlocks = (data.content as Array<{ type: string; text?: string }>)
      .filter((block) => block.type === 'text')
      .map((block) => block.text || '')
      .join('');
    return {
      content: textBlocks,
      model: data.model as string | undefined,
      usage: data.usage as { prompt_tokens: number; completion_tokens: number } | undefined,
    };
  }

  // Google Gemini format
  if (Array.isArray(data.candidates)) {
    const text = extractGeminiText(data);
    const usageMetadata = data.usageMetadata as
      | { promptTokenCount?: number; candidatesTokenCount?: number }
      | undefined;
    return {
      content: text ?? '',
      model: (data.model as string | undefined) || (data.modelVersion as string | undefined),
      usage: usageMetadata
        ? {
            prompt_tokens: usageMetadata.promptTokenCount ?? 0,
            completion_tokens: usageMetadata.candidatesTokenCount ?? 0,
          }
        : undefined,
    };
  }

  // Generic fallback
  if (typeof data.output === 'string') {
    return { content: data.output as string };
  }
  if (typeof data.text === 'string') {
    return { content: data.text as string };
  }
  if (typeof data.response === 'string') {
    return { content: data.response as string };
  }

  return { content: '' };
}

function extractGeminiText(payload: Record<string, unknown>): string | null {
  const candidates = payload.candidates as Array<{
    content?: { parts?: Array<{ text?: string }> };
  }> | undefined;

  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }

  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return null;
  }

  const text = parts.map((part) => part.text || '').join('');
  return text.length > 0 ? text : null;
}
