/**
 * Gateway Resource - LLM Proxy with Automatic Monitoring
 */

import type { LindrClient } from '../client';
import type { GatewayConfig } from '../types';

/**
 * OpenAI-compatible message format
 */
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * OpenAI-compatible chat completion request
 */
interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string | string[];
  stream?: boolean;
  [key: string]: unknown;
}

/**
 * OpenAI-compatible chat completion response
 */
interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: 'stop' | 'length' | 'tool_calls' | 'content_filter';
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  // Lindr additions
  lindr?: {
    sessionId: string;
    scores: Record<string, number>;
    drift?: number;
    flagged: boolean;
  };
}

/**
 * OpenAI-compatible completions API
 */
class OpenAICompletions {
  constructor(
    private readonly client: LindrClient,
    private readonly config: GatewayConfig
  ) {}

  /**
   * Create a chat completion through the Lindr gateway
   *
   * The response is monitored and personality metrics are automatically captured.
   *
   * @param request - OpenAI-compatible chat completion request
   * @returns Chat completion response with Lindr metadata
   *
   * @example
   * ```typescript
   * const response = await lindr.gateway.openai.chat.completions.create({
   *   model: 'gpt-4',
   *   messages: [
   *     { role: 'system', content: 'You are a helpful assistant.' },
   *     { role: 'user', content: 'Hello!' }
   *   ],
   * });
   *
   * console.log(response.choices[0].message.content);
   * console.log(response.lindr?.scores); // Personality scores
   * ```
   */
  async create(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const headers: Record<string, string> = {};

    if (this.config.openaiApiKey) {
      headers['X-OpenAI-Api-Key'] = this.config.openaiApiKey;
    }
    if (this.config.monitorId) {
      headers['X-Lindr-Monitor-Id'] = this.config.monitorId;
    }
    if (this.config.personaId) {
      headers['X-Lindr-Persona-Id'] = this.config.personaId;
    }

    // Stream not yet supported through SDK
    if (request.stream) {
      throw new Error('Streaming is not yet supported through the SDK. Use the gateway URL directly.');
    }

    return this.client.request<ChatCompletionResponse>('POST', '/v1/gateway/openai/chat/completions', {
      body: request,
    });
  }
}

/**
 * OpenAI-compatible chat API
 */
class OpenAIChat {
  public readonly completions: OpenAICompletions;

  constructor(client: LindrClient, config: GatewayConfig) {
    this.completions = new OpenAICompletions(client, config);
  }
}

/**
 * OpenAI-compatible gateway
 */
class OpenAIGateway {
  public readonly chat: OpenAIChat;

  constructor(client: LindrClient, config: GatewayConfig) {
    this.chat = new OpenAIChat(client, config);
  }
}

/**
 * Anthropic-compatible message format
 */
interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Anthropic-compatible message request
 */
interface AnthropicMessageRequest {
  model: string;
  max_tokens: number;
  messages: AnthropicMessage[];
  system?: string;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  stop_sequences?: string[];
  stream?: boolean;
  [key: string]: unknown;
}

/**
 * Anthropic-compatible message response
 */
interface AnthropicMessageResponse {
  id: string;
  type: 'message';
  role: 'assistant';
  content: Array<{
    type: 'text';
    text: string;
  }>;
  model: string;
  stop_reason: 'end_turn' | 'max_tokens' | 'stop_sequence';
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
  // Lindr additions
  lindr?: {
    sessionId: string;
    scores: Record<string, number>;
    drift?: number;
    flagged: boolean;
  };
}

/**
 * Anthropic-compatible messages API
 */
class AnthropicMessages {
  constructor(
    private readonly client: LindrClient,
    private readonly config: GatewayConfig
  ) {}

  /**
   * Create a message through the Lindr gateway
   *
   * @param request - Anthropic-compatible message request
   * @returns Message response with Lindr metadata
   */
  async create(request: AnthropicMessageRequest): Promise<AnthropicMessageResponse> {
    const headers: Record<string, string> = {};

    if (this.config.anthropicApiKey) {
      headers['X-Anthropic-Api-Key'] = this.config.anthropicApiKey;
    }
    if (this.config.monitorId) {
      headers['X-Lindr-Monitor-Id'] = this.config.monitorId;
    }
    if (this.config.personaId) {
      headers['X-Lindr-Persona-Id'] = this.config.personaId;
    }

    if (request.stream) {
      throw new Error('Streaming is not yet supported through the SDK. Use the gateway URL directly.');
    }

    return this.client.request<AnthropicMessageResponse>('POST', '/v1/gateway/anthropic/messages', {
      body: request,
    });
  }
}

/**
 * Anthropic-compatible gateway
 */
class AnthropicGateway {
  public readonly messages: AnthropicMessages;

  constructor(client: LindrClient, config: GatewayConfig) {
    this.messages = new AnthropicMessages(client, config);
  }
}

/**
 * Gateway Resource for proxying LLM requests with automatic monitoring
 */
export class GatewayResource {
  public readonly openai: OpenAIGateway;
  public readonly anthropic: AnthropicGateway;

  constructor(client: LindrClient, config: GatewayConfig = {}) {
    this.openai = new OpenAIGateway(client, config);
    this.anthropic = new AnthropicGateway(client, config);
  }

  /**
   * Get the gateway base URL for direct integration
   *
   * @returns Gateway base URL
   *
   * @example
   * ```typescript
   * // Use with OpenAI client directly
   * import OpenAI from 'openai';
   *
   * const openai = new OpenAI({
   *   baseURL: lindr.gateway.getBaseUrl() + '/openai',
   *   apiKey: 'your-openai-key',
   *   defaultHeaders: {
   *     'Authorization': `Bearer ${lindrApiKey}`,
   *     'X-Lindr-Monitor-Id': 'monitor-id',
   *   },
   * });
   * ```
   */
  getBaseUrl(): string {
    return '/v1/gateway';
  }
}
