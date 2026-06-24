/**
 * Research Provider Adapters
 *
 * Unified interface for calling various LLM providers during research experiments.
 * Each provider has its own API format, so we normalize them here.
 */

import type { ResearchProvider } from './types';

// =============================================================================
// TYPES
// =============================================================================

export interface ProviderMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderRequest {
  messages: ProviderMessage[];
  temperature: number;
  topP?: number;
  maxTokens?: number;
}

export interface ProviderResponse {
  content: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

interface ProviderAdapter {
  call(request: ProviderRequest, model: string, apiKey: string): Promise<ProviderResponse>;
}

// =============================================================================
// OPENAI ADAPTER
// =============================================================================

const openaiAdapter: ProviderAdapter = {
  async call(request, model, apiKey) {
    const startTime = Date.now();

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: request.messages,
        temperature: request.temperature,
        top_p: request.topP,
        max_completion_tokens: request.maxTokens ?? 1024,
      }),
    });

    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error (${response.status}): ${error}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];

    return {
      content: choice?.message?.content ?? '',
      model: data.model,
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
      latencyMs,
    };
  },
};

// =============================================================================
// ANTHROPIC ADAPTER
// =============================================================================

const anthropicAdapter: ProviderAdapter = {
  async call(request, model, apiKey) {
    const startTime = Date.now();

    // Anthropic requires system message to be separate
    const systemMessage = request.messages.find((m) => m.role === 'system');
    const otherMessages = request.messages.filter((m) => m.role !== 'system');

    const body: Record<string, unknown> = {
      model,
      messages: otherMessages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      temperature: request.temperature,
      top_p: request.topP,
      max_tokens: request.maxTokens ?? 1024,
    };

    if (systemMessage) {
      body.system = systemMessage.content;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });

    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error (${response.status}): ${error}`);
    }

    const data = await response.json();
    const content = data.content
      ?.filter((block: { type: string }) => block.type === 'text')
      .map((block: { text: string }) => block.text)
      .join('') ?? '';

    return {
      content,
      model: data.model,
      inputTokens: data.usage?.input_tokens,
      outputTokens: data.usage?.output_tokens,
      latencyMs,
    };
  },
};

// =============================================================================
// GOOGLE (GEMINI) ADAPTER
// =============================================================================

const googleAdapter: ProviderAdapter = {
  async call(request, model, apiKey) {
    const startTime = Date.now();

    // Convert messages to Gemini format
    const systemInstruction = request.messages.find((m) => m.role === 'system')?.content;
    const contents = request.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: request.temperature,
        topP: request.topP,
        maxOutputTokens: request.maxTokens ?? 1024,
      },
    };

    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Google API error (${response.status}): ${error}`);
    }

    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts
      ?.map((part: { text: string }) => part.text)
      .join('') ?? '';

    return {
      content,
      model: data.modelVersion ?? model,
      inputTokens: data.usageMetadata?.promptTokenCount,
      outputTokens: data.usageMetadata?.candidatesTokenCount,
      latencyMs,
    };
  },
};

// =============================================================================
// TOGETHER AI ADAPTER (OpenAI-compatible)
// =============================================================================

const togetherAdapter: ProviderAdapter = {
  async call(request, model, apiKey) {
    const startTime = Date.now();

    const response = await fetch('https://api.together.xyz/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: request.messages,
        temperature: request.temperature,
        top_p: request.topP,
        max_tokens: request.maxTokens ?? 1024,
      }),
    });

    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Together API error (${response.status}): ${error}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];

    return {
      content: choice?.message?.content ?? '',
      model: data.model,
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
      latencyMs,
    };
  },
};

// =============================================================================
// REPLICATE ADAPTER
// =============================================================================

const replicateAdapter: ProviderAdapter = {
  async call(request, model, apiKey) {
    const startTime = Date.now();

    // Replicate uses a different format - create prediction and poll
    const createResponse = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${apiKey}`,
      },
      body: JSON.stringify({
        version: model, // Replicate uses version IDs
        input: {
          prompt: request.messages
            .map((m) => {
              if (m.role === 'system') return `System: ${m.content}`;
              if (m.role === 'user') return `Human: ${m.content}`;
              return `Assistant: ${m.content}`;
            })
            .join('\n\n'),
          temperature: request.temperature,
          top_p: request.topP,
          max_new_tokens: request.maxTokens ?? 1024,
        },
      }),
    });

    if (!createResponse.ok) {
      const error = await createResponse.text();
      throw new Error(`Replicate API error (${createResponse.status}): ${error}`);
    }

    const prediction = await createResponse.json();

    // Poll for completion
    let result = prediction;
    while (result.status === 'starting' || result.status === 'processing') {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const pollResponse = await fetch(
        `https://api.replicate.com/v1/predictions/${result.id}`,
        {
          headers: {
            Authorization: `Token ${apiKey}`,
          },
        }
      );

      if (!pollResponse.ok) {
        throw new Error(`Replicate poll error: ${pollResponse.status}`);
      }

      result = await pollResponse.json();
    }

    const latencyMs = Date.now() - startTime;

    if (result.status === 'failed') {
      throw new Error(`Replicate prediction failed: ${result.error}`);
    }

    // Output format varies by model
    const content = Array.isArray(result.output)
      ? result.output.join('')
      : String(result.output ?? '');

    return {
      content,
      model: result.model ?? model,
      latencyMs,
    };
  },
};

// =============================================================================
// PROVIDER REGISTRY
// =============================================================================

const adapters: Record<ResearchProvider, ProviderAdapter> = {
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  google: googleAdapter,
  together: togetherAdapter,
  replicate: replicateAdapter,
};

// =============================================================================
// API KEY RESOLUTION
// =============================================================================

export function getApiKey(provider: ResearchProvider, envVar?: string): string {
  // Use custom env var if provided
  if (envVar) {
    const key = process.env[envVar];
    if (key) return key;
  }

  // Fall back to default env vars
  const defaultEnvVars: Record<ResearchProvider, string> = {
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    google: 'GOOGLE_API_KEY',
    together: 'TOGETHER_API_KEY',
    replicate: 'REPLICATE_API_TOKEN',
  };

  const key = process.env[defaultEnvVars[provider]];
  if (!key) {
    throw new Error(
      `No API key found for ${provider}. Set ${envVar ?? defaultEnvVars[provider]} environment variable.`
    );
  }

  return key;
}

// =============================================================================
// PUBLIC API
// =============================================================================

export async function callProvider(
  provider: ResearchProvider,
  model: string,
  request: ProviderRequest,
  apiKeyEnvVar?: string
): Promise<ProviderResponse> {
  const adapter = adapters[provider];
  if (!adapter) {
    throw new Error(`Unknown provider: ${provider}`);
  }

  const apiKey = getApiKey(provider, apiKeyEnvVar);
  return adapter.call(request, model, apiKey);
}
