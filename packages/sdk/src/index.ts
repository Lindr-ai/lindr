/**
 * Lindr SDK - LLM Personality Monitoring
 *
 * @packageDocumentation
 * @module @lindr/sdk
 *
 * @example
 * ```typescript
 * import { Lindr } from '@lindr/sdk';
 *
 * const lindr = new Lindr({
 *   apiKey: process.env.LINDR_API_KEY,
 *   baseUrl: 'http://localhost:3000/api', // or your self-hosted instance
 * });
 *
 * // Analyze text
 * const result = await lindr.analyze('Hello! How can I help you today?');
 * console.log(result.scores);
 *
 * // Use the gateway proxy
 * const response = await lindr.gateway.openai.chat.completions.create({
 *   model: 'gpt-4',
 *   messages: [{ role: 'user', content: 'Hello' }],
 * });
 * ```
 */

import { LindrClient } from './client';
import type { LindrConfig, AnalyzeOptions, AnalysisResult, GatewayConfig } from './types';
import {
  AnalyzeResource,
  PersonasResource,
  MonitorsResource,
  EvalsResource,
  DatasetsResource,
  CheckpointsResource,
  GatewayResource,
  AlertsResource,
  SessionsResource,
  ApiKeysResource,
} from './resources';

/**
 * Lindr SDK Client
 *
 * The main entry point for interacting with the Lindr API.
 *
 * @example
 * ```typescript
 * const lindr = new Lindr({ apiKey: 'your-api-key' });
 *
 * // Quick analysis
 * const result = await lindr.analyze('Hello!');
 *
 * // Access resources
 * const personas = await lindr.personas.list();
 * const monitors = await lindr.monitors.list();
 * ```
 */
export class Lindr {
  private readonly client: LindrClient;
  private readonly _analyze: AnalyzeResource;

  /** Persona management */
  public readonly personas: PersonasResource;

  /** Monitor management */
  public readonly monitors: MonitorsResource;

  /** Evaluation runs and comparisons */
  public readonly evals: EvalsResource;

  /** Dataset management */
  public readonly datasets: DatasetsResource;

  /** Model checkpoint management */
  public readonly checkpoints: CheckpointsResource;

  /** LLM gateway proxy */
  public readonly gateway: GatewayResource;

  /** Alert management */
  public readonly alerts: AlertsResource;

  /** Session history */
  public readonly sessions: SessionsResource;

  /** API key management */
  public readonly apiKeys: ApiKeysResource;

  /**
   * Create a new Lindr SDK instance
   *
   * @param config - SDK configuration
   *
   * @example
   * ```typescript
   * // With API key
   * const lindr = new Lindr({ apiKey: 'sk-...' });
   *
   * // Self-hosted
   * const lindr = new Lindr({
   *   apiKey: 'sk-...',
   *   baseUrl: 'http://localhost:3000/api',
   * });
   *
   * // With custom timeout
   * const lindr = new Lindr({
   *   apiKey: 'sk-...',
   *   timeout: 60000,
   * });
   * ```
   */
  constructor(config: LindrConfig = {}) {
    this.client = new LindrClient(config);

    // Initialize resources
    this._analyze = new AnalyzeResource(this.client);
    this.personas = new PersonasResource(this.client);
    this.monitors = new MonitorsResource(this.client);
    this.evals = new EvalsResource(this.client);
    this.datasets = new DatasetsResource(this.client);
    this.checkpoints = new CheckpointsResource(this.client);
    this.gateway = new GatewayResource(this.client);
    this.alerts = new AlertsResource(this.client);
    this.sessions = new SessionsResource(this.client);
    this.apiKeys = new ApiKeysResource(this.client);
  }

  /**
   * Analyze text for personality traits
   *
   * Convenience method that wraps `lindr.analyze.analyze()`.
   *
   * @param text - The text to analyze
   * @param options - Analysis options
   * @returns Analysis result with personality scores
   *
   * @example
   * ```typescript
   * const result = await lindr.analyze('Hello! How can I help you today?');
   * console.log(result.scores.openness);      // 0.72
   * console.log(result.scores.agreeableness); // 0.85
   * ```
   */
  async analyze(text: string, options: AnalyzeOptions = {}): Promise<AnalysisResult> {
    return this._analyze.analyze(text, options);
  }

  /**
   * Create a new Lindr instance with gateway configuration
   *
   * @param config - Gateway configuration
   * @returns New Lindr instance configured for gateway use
   *
   * @example
   * ```typescript
   * const lindrGateway = lindr.withGateway({
   *   openaiApiKey: process.env.OPENAI_API_KEY,
   *   monitorId: 'my-monitor',
   * });
   *
   * const response = await lindrGateway.gateway.openai.chat.completions.create({
   *   model: 'gpt-4',
   *   messages: [{ role: 'user', content: 'Hello' }],
   * });
   * ```
   */
  withGateway(gatewayConfig: GatewayConfig): Lindr {
    // Create new instance with same client config but new gateway
    const instance = Object.create(this);
    instance.gateway = new GatewayResource(this.client, gatewayConfig);
    return instance;
  }
}

// Re-export types
export type {
  LindrConfig,
  AnalyzeOptions,
  AnalysisResult,
  BatchAnalysisResult,
  PersonalityDimension,
  PersonalityScores,
  PersonalityConfidence,
  Persona,
  CreatePersonaInput,
  UpdatePersonaInput,
  Monitor,
  CreateMonitorInput,
  UpdateMonitorInput,
  EvalRun,
  EvalResult,
  CreateEvalInput,
  Dataset,
  DatasetPrompt,
  CreateDatasetInput,
  Checkpoint,
  CreateCheckpointInput,
  Comparison,
  DimensionDiff,
  CreateComparisonInput,
  Alert,
  Session,
  ApiKey,
  CreateApiKeyInput,
  CreateApiKeyResponse,
  GatewayConfig,
  PaginationParams,
  PaginatedResponse,
} from './types';

// Re-export errors
export {
  LindrError,
  AuthenticationError,
  RateLimitError,
  ValidationError,
  NotFoundError,
  ServerError,
  TimeoutError,
  NetworkError,
} from './errors';

// Default export
export default Lindr;
