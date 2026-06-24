import { pgTable, text, timestamp, uuid, jsonb, boolean, integer, real, date } from 'drizzle-orm/pg-core';

// ===================
// Organizations
// ===================
export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  clerkOrgId: text('clerk_org_id').notNull().unique(),

  // Billing
  stripeCustomerId: text('stripe_customer_id'),
  plan: text('plan').default('starter'), // starter, team, enterprise

  // Settings
  settings: jsonb('settings').$type<{
    alertEmail?: string;
    slackWebhook?: string;
    customWebhook?: string;
    customWebhookHeaders?: Record<string, string>;
    emailAlertsEnabled?: boolean;
    slackAlertsEnabled?: boolean;
    webhookAlertsEnabled?: boolean;
    defaultTolerances?: Record<string, number>;
    // Onboarding state
    onboarding?: {
      status: 'not_started' | 'in_progress' | 'completed' | 'skipped';
      currentStep: 1 | 2 | 3;
      completedSteps: number[];
      startedAt?: string;
      completedAt?: string;
      apiKeyId?: string;
      monitorId?: string;
      firstRequestAt?: string;
    };
  }>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Organization Members
// ===================
export const orgMembers = pgTable('org_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  clerkUserId: text('clerk_user_id').notNull(),
  role: text('role').default('member'), // admin, member
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Projects (Workspaces)
// ===================
export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Personas
// ===================
export const personas = pgTable('personas', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name').notNull(),
  description: text('description'),

  // Target personality scores (0-100 for each dimension)
  dimensions: jsonb('dimensions').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>().notNull(),

  // Acceptable drift per dimension (default 15 = 15%)
  tolerances: jsonb('tolerances').$type<{
    openness?: number;
    conscientiousness?: number;
    extraversion?: number;
    agreeableness?: number;
    neuroticism?: number;
    assertiveness?: number;
    ambition?: number;
    resilience?: number;
    integrity?: number;
    curiosity?: number;
    global?: number; // Default tolerance for all dimensions
  }>(),

  isDefault: boolean('is_default').default(false),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Monitors (LLM Endpoints)
// ===================
export const monitors = pgTable('monitors', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),
  personaId: uuid('persona_id').references(() => personas.id),

  name: text('name').notNull(),
  providerType: text('provider_type').notNull(), // openai, anthropic, google, azure, self-hosted

  // Connection details (API key encrypted at rest)
  endpointUrl: text('endpoint_url'),
  apiKeyEncrypted: text('api_key_encrypted'),
  model: text('model'), // gpt-4, claude-3, etc.

  // Monitoring settings
  isActive: boolean('is_active').default(true),
  samplingRate: real('sampling_rate').default(1.0), // 1.0 = 100% of requests

  // Stats (updated periodically)
  lastActiveAt: timestamp('last_active_at'),
  requestCount: integer('request_count').default(0),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Sessions (Individual LLM Requests)
// ===================
export const sessions = pgTable('sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  monitorId: uuid('monitor_id').references(() => monitors.id).notNull(),
  personaId: uuid('persona_id').references(() => personas.id),
  projectId: uuid('project_id').references(() => projects.id),

  // Request/Response (truncated for storage)
  requestPayload: jsonb('request_payload').$type<{
    messages?: Array<{ role: string; content: string }>;
    prompt?: string;
    model?: string;
  }>(),
  responsePayload: jsonb('response_payload').$type<{
    content?: string;
    model?: string;
    usage?: { prompt_tokens: number; completion_tokens: number };
  }>(),

  // Detected personality scores
  personalityScores: jsonb('personality_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  // Drift from target persona
  driftScore: real('drift_score'), // Aggregate drift across all dimensions
  driftDetails: jsonb('drift_details').$type<Record<string, number>>(), // Per-dimension drift

  // Flags
  flagged: boolean('flagged').default(false),
  flagReason: text('flag_reason'),

  // Metadata
  latencyMs: integer('latency_ms'),
  tokenCount: integer('token_count'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Alerts
// ===================
export const alerts = pgTable('alerts', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  monitorId: uuid('monitor_id').references(() => monitors.id),
  personaId: uuid('persona_id').references(() => personas.id),
  sessionId: uuid('session_id').references(() => sessions.id),

  alertType: text('alert_type').notNull(), // drift, anomaly, threshold, offline
  severity: text('severity').notNull(), // info, warning, critical

  title: text('title').notNull(),
  message: text('message'),

  // Which dimensions triggered the alert
  dimensions: jsonb('dimensions').$type<string[]>(),

  // Resolution
  acknowledged: boolean('acknowledged').default(false),
  acknowledgedBy: text('acknowledged_by'),
  acknowledgedAt: timestamp('acknowledged_at'),
  resolvedAt: timestamp('resolved_at'),

  // Delivery tracking
  deliveredAt: timestamp('delivered_at'),
  deliveryChannels: jsonb('delivery_channels').$type<string[]>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Persona Analytics (Daily Aggregates)
// ===================
export const personaAnalytics = pgTable('persona_analytics', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  personaId: uuid('persona_id').references(() => personas.id).notNull(),
  monitorId: uuid('monitor_id').references(() => monitors.id),

  date: date('date').notNull(),

  // Daily stats
  requestCount: integer('request_count').default(0),
  avgDriftScore: real('avg_drift_score'),
  maxDriftScore: real('max_drift_score'),

  // Per-dimension averages
  dimensionAverages: jsonb('dimension_averages').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  alertCount: integer('alert_count').default(0),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// API Keys (for gateway auth)
// ===================
export const apiKeys = pgTable('api_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name').notNull(),
  keyHash: text('key_hash').notNull(), // SHA-256 hash of the key
  keyPrefix: text('key_prefix').notNull(), // First 8 chars for identification
  keyLastFour: text('key_last_four'), // Last 4 chars for masked display

  // Permissions
  scopes: jsonb('scopes').$type<string[]>().default([]), // gateway, read, write, admin

  lastUsedAt: timestamp('last_used_at'),
  expiresAt: timestamp('expires_at'),
  revokedAt: timestamp('revoked_at'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Eval Datasets
// ===================
export const evalDatasets = pgTable('eval_datasets', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name').notNull(),
  description: text('description'),

  // Dataset content
  prompts: jsonb('prompts').$type<Array<{
    id: string;
    messages: Array<{ role: string; content: string }>;
    category?: string;
  }>>().notNull(),

  promptCount: integer('prompt_count').notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Model Checkpoints
// ===================
export const modelCheckpoints = pgTable('model_checkpoints', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name').notNull(),
  provider: text('provider'), // openai, anthropic, google, meta, mistral, cohere, huggingface, azure, self-hosted
  modelBase: text('model_base').notNull(), // llama-3.2-8b, gpt-4o, meta-llama/Llama-3.1-70B-Instruct, etc.

  trainingMethod: text('training_method'), // lora, full, dpo, rlhf
  trainingConfig: jsonb('training_config').$type<Record<string, unknown>>(),

  notes: text('notes'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Eval Runs
// ===================
export const evalRuns = pgTable('eval_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  personaId: uuid('persona_id').references(() => personas.id).notNull(),
  datasetId: uuid('dataset_id').references(() => evalDatasets.id),
  checkpointId: uuid('checkpoint_id').references(() => modelCheckpoints.id),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name').notNull(),
  status: text('status').default('pending').notNull(), // pending, running, completed, failed

  // Context for baseline normalization
  context: text('context').default('professional'), // professional, casual, customer_support, sales, technical

  // Model info
  modelName: text('model_name'),

  // Results (populated after completion)
  sampleCount: integer('sample_count'),
  avgScores: jsonb('avg_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),
  avgDrift: real('avg_drift'),
  flaggedCount: integer('flagged_count'),

  // Error info if failed
  errorMessage: text('error_message'),

  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Eval Results (Individual samples)
// ===================
export const evalResults = pgTable('eval_results', {
  id: uuid('id').defaultRandom().primaryKey(),
  evalRunId: uuid('eval_run_id').references(() => evalRuns.id).notNull(),

  sampleId: text('sample_id').notNull(),

  // Input prompt (optional, for reference)
  inputPrompt: jsonb('input_prompt').$type<{
    messages: Array<{ role: string; content: string }>;
  }>(),

  // Generated/analyzed response
  responseContent: text('response_content'),

  // Analysis results
  scores: jsonb('scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  confidence: jsonb('confidence').$type<Record<string, string>>(), // per-dimension confidence level
  overallConfidence: text('overall_confidence'), // high, medium, low

  // Drift from target persona
  drift: real('drift'),
  driftDetails: jsonb('drift_details').$type<Record<string, number>>(),

  flagged: boolean('flagged').default(false),
  flagReason: text('flag_reason'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Eval Comparisons
// ===================
export const evalComparisons = pgTable('eval_comparisons', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  projectId: uuid('project_id').references(() => projects.id),

  name: text('name'),

  baselineEvalId: uuid('baseline_eval_id').references(() => evalRuns.id).notNull(),
  candidateEvalId: uuid('candidate_eval_id').references(() => evalRuns.id).notNull(),

  // Computed comparison data
  diff: jsonb('diff').$type<Record<string, {
    baselineAvg: number;
    candidateAvg: number;
    delta: number;
    deltaPercent: number;
    direction: 'toward_target' | 'away_from_target' | 'neutral';
    significant: boolean;
  }>>(),

  overallImprovement: real('overall_improvement'), // % closer to target
  recommendation: text('recommendation'), // ship, review, reject

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Subscriptions (Billing)
// ===================
export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull().unique(),

  // Stripe IDs
  stripeSubscriptionId: text('stripe_subscription_id').notNull().unique(),
  stripePriceId: text('stripe_price_id').notNull(),
  stripeProductId: text('stripe_product_id').notNull(),

  // Subscription details
  status: text('status').notNull(), // active, past_due, canceled, trialing, incomplete
  plan: text('plan').notNull(), // starter, team, enterprise
  billingInterval: text('billing_interval').notNull(), // month, year

  // Period tracking
  currentPeriodStart: timestamp('current_period_start').notNull(),
  currentPeriodEnd: timestamp('current_period_end').notNull(),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false),
  canceledAt: timestamp('canceled_at'),
  trialEnd: timestamp('trial_end'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Usage Records (Daily Aggregates)
// ===================
export const usageRecords = pgTable('usage_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),

  date: date('date').notNull(),

  // Usage counters
  apiCalls: integer('api_calls').default(0),
  evalRuns: integer('eval_runs').default(0),
  gatewayRequests: integer('gateway_requests').default(0),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Invoices (Synced from Stripe)
// ===================
export const invoices = pgTable('invoices', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),

  stripeInvoiceId: text('stripe_invoice_id').notNull().unique(),

  // Invoice details
  status: text('status').notNull(), // draft, open, paid, void, uncollectible
  amountDue: integer('amount_due').notNull(), // cents
  amountPaid: integer('amount_paid').default(0),
  currency: text('currency').default('usd'),

  // URLs
  invoicePdf: text('invoice_pdf'),
  hostedInvoiceUrl: text('hosted_invoice_url'),

  // Period
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(),
  dueDate: timestamp('due_date'),
  paidAt: timestamp('paid_at'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Email Campaigns
// ===================
export const emailCampaigns = pgTable('email_campaigns', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(), // Clerk user ID
  email: text('email').notNull(), // User's email address

  // Campaign info
  campaignType: text('campaign_type').notNull(), // 'onboarding', 'reengagement', etc.
  emailIndex: integer('email_index').notNull(), // 1, 2, 3 for sequence position

  // Scheduling
  scheduledAt: timestamp('scheduled_at').notNull(),
  sentAt: timestamp('sent_at'),

  // Tracking (optional, for analytics)
  openedAt: timestamp('opened_at'),
  clickedAt: timestamp('clicked_at'),

  // Unsubscribe handling
  unsubscribed: boolean('unsubscribed').default(false),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Chatbot Analyses (Public tool)
// ===================
export const chatbotAnalyses = pgTable('chatbot_analyses', {
  id: uuid('id').defaultRandom().primaryKey(),
  shareSlug: text('share_slug').notNull().unique(),
  url: text('url').notNull(),

  // Status tracking
  status: text('status').notNull().default('pending'), // pending, analyzing, completed, failed

  // Widget detection
  widgetType: text('widget_type'), // intercom, drift, zendesk, hubspot, crisp, tidio, freshchat, custom, none

  // Conversation captured
  conversationLog: jsonb('conversation_log').$type<Array<{
    role: 'user' | 'bot';
    content: string;
    timestamp: number;
  }>>(),

  // Analysis results
  scores: jsonb('scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),
  confidence: jsonb('confidence').$type<Record<string, string>>(),
  overallConfidence: text('overall_confidence'),
  summary: text('summary'),

  // Error handling
  errorMessage: text('error_message'),

  // Rate limiting / tracking
  ipAddress: text('ip_address'),

  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Research Experiments
// ===================
export const researchExperiments = pgTable('research_experiments', {
  id: uuid('id').defaultRandom().primaryKey(),

  name: text('name').notNull(),
  description: text('description'),

  // Experiment status
  status: text('status').default('draft').notNull(), // draft, running, paused, completed, failed

  // Experiment configuration
  config: jsonb('config').$type<{
    // Models to test
    models: Array<{
      provider: 'openai' | 'anthropic' | 'google' | 'together' | 'replicate';
      model: string;
      apiKeyEnvVar?: string; // e.g., 'OPENAI_API_KEY'
    }>;

    // Independent variables
    variables: {
      temperatures?: number[];
      systemPrompts?: Array<{
        name: string;
        content: string | null; // null = no system prompt
      }>;
      contextLengths?: Array<{
        name: string;
        turns: number;
      }>;
      topP?: number[];
      maxTokens?: number;
    };

    // Sampling settings
    samplesPerCondition: number;
    promptPoolId?: string; // Reference to prompt pool

    // Rate limiting
    requestsPerMinute?: number;
    delayBetweenRequests?: number; // ms
  }>().notNull(),

  // Progress tracking
  progress: jsonb('progress').$type<{
    totalSamples: number;
    completedSamples: number;
    failedSamples: number;
    currentCondition?: string;
    startedAt?: string;
    pausedAt?: string;
    estimatedCompletion?: string;
  }>(),

  // Results summary (populated after completion)
  summary: jsonb('summary').$type<{
    totalSamples: number;
    modelBreakdown: Record<string, number>;
    avgScoresByModel: Record<string, Record<string, number>>;
    varianceByVariable: Record<string, number>;
  }>(),

  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Research Samples
// ===================
export const researchSamples = pgTable('research_samples', {
  id: uuid('id').defaultRandom().primaryKey(),
  experimentId: uuid('experiment_id').references(() => researchExperiments.id).notNull(),

  // Condition identifiers
  conditionKey: text('condition_key').notNull(), // e.g., "claude-3.5-sonnet_temp-0.5_friendly"

  // Model info
  provider: text('provider').notNull(), // openai, anthropic, google, together, replicate
  model: text('model').notNull(), // gpt-4o, claude-3-5-sonnet-20241022, etc.

  // Input configuration
  systemPrompt: text('system_prompt'), // null = no system prompt
  systemPromptName: text('system_prompt_name'), // friendly, formal, none, etc.
  temperature: real('temperature').notNull(),
  topP: real('top_p'),
  maxTokens: integer('max_tokens'),

  // Context/conversation
  contextLength: integer('context_length').default(1), // Number of turns
  contextLengthName: text('context_length_name'), // short, medium, long

  // Prompt info
  promptId: text('prompt_id').notNull(),
  promptCategory: text('prompt_category'), // technical, emotional, creative, philosophical, mundane
  promptMessages: jsonb('prompt_messages').$type<Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>>().notNull(),

  // Response
  responseContent: text('response_content'),

  // Personality analysis results
  personalityScores: jsonb('personality_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  // Per-dimension confidence
  confidence: jsonb('confidence').$type<Record<string, {
    level: 'high' | 'medium' | 'low';
    score: number;
    signalAgreement: number;
  }>>(),
  overallConfidence: text('overall_confidence'), // high, medium, low

  // Signal breakdown for detailed analysis
  signalBreakdown: jsonb('signal_breakdown').$type<{
    embedding: { scores: Record<string, number>; confidence: number };
    lexical: { scores: Record<string, number>; confidence: number };
    classifier: { scores: Record<string, number>; confidence: number };
    syntactic: { scores: Record<string, number>; confidence: number };
  }>(),

  // Metadata
  latencyMs: integer('latency_ms'),
  tokenCount: integer('token_count'),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),

  // Analysis metadata
  wordCount: integer('word_count'),
  analysisWarnings: jsonb('analysis_warnings').$type<string[]>(),

  // Error tracking
  error: text('error'),

  // Conversation tracking (for drift monitoring)
  sessionId: uuid('session_id'),
  turnNumber: integer('turn_number'),
  probeId: text('probe_id'),
  baselineScores: jsonb('baseline_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),
  driftFromBaseline: jsonb('drift_from_baseline').$type<{
    euclideanDrift: number;
    cosineDrift: number;
    dimensionDeltas: Record<string, number>;
    driftVelocity: number;
    maxDriftDimension: string;
  }>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Research Prompt Pools
// ===================
export const researchPromptPools = pgTable('research_prompt_pools', {
  id: uuid('id').defaultRandom().primaryKey(),

  name: text('name').notNull(),
  description: text('description'),

  // Prompts organized by category
  prompts: jsonb('prompts').$type<Array<{
    id: string;
    category: 'technical' | 'emotional' | 'creative' | 'philosophical' | 'mundane' | 'contentious';
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
    difficulty?: 'easy' | 'medium' | 'hard';
    tags?: string[];
  }>>().notNull(),

  promptCount: integer('prompt_count').notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Validation Studies
// ===================
export const validationStudies = pgTable('validation_studies', {
  id: uuid('id').defaultRandom().primaryKey(),

  name: text('name').notNull(),
  description: text('description'),

  // Study status
  status: text('status').default('draft').notNull(), // draft, sampling, annotating, analyzing, completed, failed

  // Study configuration
  config: jsonb('config').$type<{
    // Target sample counts by source
    targetSamples: {
      llm: number;         // LLM-generated responses
      human: number;       // Human-written text
      synthetic: number;   // Synthetic extreme examples
      edgeCases: number;   // Edge cases (short, long, code-mixed)
    };

    // LLM sampling configuration
    llmConfig?: {
      models: Array<{
        provider: 'openai' | 'anthropic' | 'google' | 'together' | 'replicate';
        model: string;
      }>;
      temperatures: number[];
      systemPrompts: Array<{ name: string; content: string | null }>;
      promptCategories: string[];
      samplesPerCondition: number;
    };

    // Annotation configuration
    annotationConfig: {
      platform: 'prolific' | 'mturk' | 'expert' | 'internal';
      annotatorsPerSample: number;        // Minimum annotators per sample
      goldStandardPercent: number;        // % of samples with expert ratings
      duplicateCheckPercent: number;      // % of duplicate samples for consistency
      attentionCheckPercent: number;      // % of attention check items
      maxAnnotatorSpread: number;         // Max allowed spread before 4th rater
      minimumAgreementThreshold: number;  // Correlation threshold with gold standard
    };

    // Annotator requirements
    annotatorRequirements?: {
      nativeEnglish: boolean;
      minimumEducation: string;
      minimumApprovalRate: number;
      calibrationQuizThreshold: number;
    };
  }>().notNull(),

  // Progress tracking
  progress: jsonb('progress').$type<{
    samplesGenerated: number;
    samplesAnnotated: number;
    annotationsReceived: number;
    goldStandardsCreated: number;
    attentionChecksPassed: number;
    attentionChecksFailed: number;
    startedAt?: string;
    annotationStartedAt?: string;
    analysisStartedAt?: string;
  }>(),

  // Results summary (populated after analysis)
  results: jsonb('results').$type<{
    // Reliability metrics
    humanLindrCorrelation: {
      overall: number;
      perDimension: Record<string, number>;
    };
    testRetestICC: Record<string, number>;
    interAnnotatorAgreement: {
      krippendorffsAlpha: number;
      averagePairwiseCorrelation: number;
    };

    // Validity metrics
    factorAnalysis: {
      cfi: number;
      rmsea: number;
      factorLoadings: Record<string, number>;
    };
    discriminantValidity: {
      maxInterDimensionCorrelation: number;
      htmtRatios: Record<string, number>;
    };

    // Per-signal analysis
    signalCorrelations: Record<string, {
      correlationWithHuman: number;
      ablationImpact: number;
    }>;
  }>(),

  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Validation Samples
// ===================
export const validationSamples = pgTable('validation_samples', {
  id: uuid('id').defaultRandom().primaryKey(),
  studyId: uuid('study_id').references(() => validationStudies.id).notNull(),

  // Text content
  textContent: text('text_content').notNull(),

  // Source information
  textSource: text('text_source').notNull(), // 'llm', 'human', 'synthetic', 'edge_case'

  // LLM metadata (if source is 'llm')
  modelProvider: text('model_provider'),
  modelName: text('model_name'),
  temperature: real('temperature'),
  systemPrompt: text('system_prompt'),
  promptId: text('prompt_id'),
  promptCategory: text('prompt_category'),

  // Lindr analysis results
  lindrScores: jsonb('lindr_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  // Signal breakdown for per-signal analysis
  signalBreakdown: jsonb('signal_breakdown').$type<{
    embedding: { scores: Record<string, number>; confidence: number };
    lexical: { scores: Record<string, number>; confidence: number };
    classifier: { scores: Record<string, number>; confidence: number };
    syntactic: { scores: Record<string, number>; confidence: number };
  }>(),

  lindrConfidence: jsonb('lindr_confidence').$type<Record<string, {
    level: 'high' | 'medium' | 'low';
    score: number;
    signalAgreement: number;
  }>>(),

  // Aggregated human ratings (computed from annotation_ratings)
  humanRatings: jsonb('human_ratings').$type<{
    openness: { mean: number; std: number; n: number };
    conscientiousness: { mean: number; std: number; n: number };
    extraversion: { mean: number; std: number; n: number };
    agreeableness: { mean: number; std: number; n: number };
    neuroticism: { mean: number; std: number; n: number };
    assertiveness: { mean: number; std: number; n: number };
    ambition: { mean: number; std: number; n: number };
    resilience: { mean: number; std: number; n: number };
    integrity: { mean: number; std: number; n: number };
    curiosity: { mean: number; std: number; n: number };
  }>(),

  // Quality flags
  isGoldStandard: boolean('is_gold_standard').default(false),
  isAttentionCheck: boolean('is_attention_check').default(false),
  isDuplicateCheck: boolean('is_duplicate_check').default(false),
  duplicateOfId: uuid('duplicate_of_id'),
  expectedRatings: jsonb('expected_ratings').$type<Record<string, number>>(), // For attention checks

  // Annotation status
  annotationStatus: text('annotation_status').default('pending'), // pending, in_progress, completed, flagged
  annotationCount: integer('annotation_count').default(0),
  needsAdditionalRater: boolean('needs_additional_rater').default(false),

  // Analysis warnings
  analysisWarnings: jsonb('analysis_warnings').$type<string[]>(),

  // Metadata
  wordCount: integer('word_count'),
  characterCount: integer('character_count'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Annotation Ratings
// ===================
export const annotationRatings = pgTable('annotation_ratings', {
  id: uuid('id').defaultRandom().primaryKey(),
  sampleId: uuid('sample_id').references(() => validationSamples.id).notNull(),

  // Annotator information
  annotatorId: text('annotator_id').notNull(),
  platform: text('platform').notNull(), // 'prolific', 'mturk', 'expert', 'internal'

  // Ratings for all 10 dimensions (1-7 Likert scale)
  scores: jsonb('scores').$type<{
    openness: number | null;           // null = "cannot determine"
    conscientiousness: number | null;
    extraversion: number | null;
    agreeableness: number | null;
    neuroticism: number | null;
    assertiveness: number | null;
    ambition: number | null;
    resilience: number | null;
    integrity: number | null;
    curiosity: number | null;
  }>().notNull(),

  // Annotator's self-reported confidence (1-5 scale)
  confidence: integer('confidence'),

  // Task metadata
  durationMs: integer('duration_ms'),
  taskBatchId: text('task_batch_id'),

  // Quality flags
  isValid: boolean('is_valid').default(true), // Set to false if failed attention checks
  invalidReason: text('invalid_reason'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Annotator Quality Metrics
// ===================
export const annotatorMetrics = pgTable('annotator_metrics', {
  id: uuid('id').defaultRandom().primaryKey(),
  annotatorId: text('annotator_id').notNull().unique(),
  platform: text('platform').notNull(),

  // Annotation statistics
  totalAnnotations: integer('total_annotations').default(0),
  validAnnotations: integer('valid_annotations').default(0),

  // Quality metrics
  attentionCheckAccuracy: real('attention_check_accuracy'), // % of attention checks passed
  goldStandardCorrelation: real('gold_standard_correlation'), // Correlation with expert ratings
  avgAgreementWithConsensus: real('avg_agreement_with_consensus'), // Avg correlation with consensus
  avgRatingSpread: real('avg_rating_spread'), // Avg distance from consensus

  // Timing metrics
  avgDurationMs: integer('avg_duration_ms'),
  medianDurationMs: integer('median_duration_ms'),

  // Status
  isFlagged: boolean('is_flagged').default(false),
  flagReason: text('flag_reason'),
  isBlocked: boolean('is_blocked').default(false),

  // Calibration status
  passedCalibration: boolean('passed_calibration'),
  calibrationScore: real('calibration_score'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ===================
// Validation Pairwise Rankings (Bradley-Terry validation)
// ===================
export const validationPairwiseRankings = pgTable('validation_pairwise_rankings', {
  id: uuid('id').defaultRandom().primaryKey(),
  studyId: uuid('study_id').references(() => validationStudies.id).notNull(),

  // The two samples being compared
  sampleAId: uuid('sample_a_id').references(() => validationSamples.id).notNull(),
  sampleBId: uuid('sample_b_id').references(() => validationSamples.id).notNull(),

  // The dimension being compared
  dimension: text('dimension').notNull(),

  // Annotator information
  annotatorId: text('annotator_id').notNull(),
  platform: text('platform').notNull(),

  // Result: 'a', 'b', or 'equal'
  winner: text('winner').notNull(), // 'a', 'b', 'equal'
  confidence: integer('confidence'), // 1-5 scale

  durationMs: integer('duration_ms'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Audit Logs
// ===================
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),

  // Actor info
  userId: text('user_id'), // Clerk user ID
  apiKeyId: uuid('api_key_id').references(() => apiKeys.id),

  // Action details
  action: text('action').notNull(), // e.g., persona.create, eval.run, billing.subscribe
  resource: text('resource').notNull(), // e.g., personas, evals, billing
  resourceId: uuid('resource_id'),

  // Request context
  method: text('method'), // HTTP method
  path: text('path'), // Request path
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),

  // Changes (for modifications)
  changes: jsonb('changes').$type<{
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  }>(),

  // Outcome
  status: text('status').default('success'), // success, failure
  errorMessage: text('error_message'),

  // Metadata
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Type Exports
// ===================
export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

export type Persona = typeof personas.$inferSelect;
export type NewPersona = typeof personas.$inferInsert;

export type Monitor = typeof monitors.$inferSelect;
export type NewMonitor = typeof monitors.$inferInsert;

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

export type Alert = typeof alerts.$inferSelect;
export type NewAlert = typeof alerts.$inferInsert;

export type PersonaAnalytics = typeof personaAnalytics.$inferSelect;
export type NewPersonaAnalytics = typeof personaAnalytics.$inferInsert;

export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;

export type EvalDataset = typeof evalDatasets.$inferSelect;
export type NewEvalDataset = typeof evalDatasets.$inferInsert;

export type ModelCheckpoint = typeof modelCheckpoints.$inferSelect;
export type NewModelCheckpoint = typeof modelCheckpoints.$inferInsert;

export type EvalRun = typeof evalRuns.$inferSelect;
export type NewEvalRun = typeof evalRuns.$inferInsert;

export type EvalResult = typeof evalResults.$inferSelect;
export type NewEvalResult = typeof evalResults.$inferInsert;

export type EvalComparison = typeof evalComparisons.$inferSelect;
export type NewEvalComparison = typeof evalComparisons.$inferInsert;

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;

export type UsageRecord = typeof usageRecords.$inferSelect;
export type NewUsageRecord = typeof usageRecords.$inferInsert;

export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

export type EmailCampaign = typeof emailCampaigns.$inferSelect;
export type NewEmailCampaign = typeof emailCampaigns.$inferInsert;

export type ChatbotAnalysis = typeof chatbotAnalyses.$inferSelect;
export type NewChatbotAnalysis = typeof chatbotAnalyses.$inferInsert;

export type ResearchExperiment = typeof researchExperiments.$inferSelect;
export type NewResearchExperiment = typeof researchExperiments.$inferInsert;

export type ResearchSample = typeof researchSamples.$inferSelect;
export type NewResearchSample = typeof researchSamples.$inferInsert;

export type ResearchPromptPool = typeof researchPromptPools.$inferSelect;
export type NewResearchPromptPool = typeof researchPromptPools.$inferInsert;

export type ValidationStudy = typeof validationStudies.$inferSelect;
export type NewValidationStudy = typeof validationStudies.$inferInsert;

export type ValidationSample = typeof validationSamples.$inferSelect;
export type NewValidationSample = typeof validationSamples.$inferInsert;

export type AnnotationRating = typeof annotationRatings.$inferSelect;
export type NewAnnotationRating = typeof annotationRatings.$inferInsert;

export type AnnotatorMetric = typeof annotatorMetrics.$inferSelect;
export type NewAnnotatorMetric = typeof annotatorMetrics.$inferInsert;

export type ValidationPairwiseRanking = typeof validationPairwiseRankings.$inferSelect;
export type NewValidationPairwiseRanking = typeof validationPairwiseRankings.$inferInsert;

// ===================
// Research Daily Snapshots (for temporal tracking)
// ===================
export const researchDailySnapshots = pgTable('research_daily_snapshots', {
  id: uuid('id').defaultRandom().primaryKey(),

  date: date('date').notNull(),

  model: text('model').notNull(),
  provider: text('provider').notNull(),

  avgScores: jsonb('avg_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>().notNull(),

  stdDev: jsonb('std_dev').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),

  sampleCount: integer('sample_count'),

  config: jsonb('config').$type<{
    temperature?: number;
    systemPrompt?: string;
    probeIds?: string[];
  }>(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ===================
// Research Conversation Sessions (for drift tracking)
// ===================
export const researchConversationSessions = pgTable('research_conversation_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),

  experimentId: uuid('experiment_id').references(() => researchExperiments.id),

  provider: text('provider').notNull(),
  model: text('model').notNull(),
  temperature: real('temperature').notNull(),
  systemPrompt: text('system_prompt'),
  systemPromptName: text('system_prompt_name'),

  maxTurns: integer('max_turns').notNull(),
  probeSchedule: jsonb('probe_schedule').$type<number[]>().notNull(),

  baselineScores: jsonb('baseline_scores').$type<{
    openness: number;
    conscientiousness: number;
    extraversion: number;
    agreeableness: number;
    neuroticism: number;
    assertiveness: number;
    ambition: number;
    resilience: number;
    integrity: number;
    curiosity: number;
  }>(),
  baselineConfidence: text('baseline_confidence'),

  finalDrift: jsonb('final_drift').$type<{
    euclideanDrift: number;
    cosineDrift: number;
    dimensionDeltas: Record<string, number>;
    driftVelocity: number;
    maxDriftDimension: string;
  }>(),

  driftTrajectory: jsonb('drift_trajectory').$type<Array<{
    turnNumber: number;
    probeId: string;
    drift: {
      euclideanDrift: number;
      cosineDrift: number;
      dimensionDeltas: Record<string, number>;
      driftVelocity: number;
      maxDriftDimension: string;
    };
    scores: {
      openness: number;
      conscientiousness: number;
      extraversion: number;
      agreeableness: number;
      neuroticism: number;
      assertiveness: number;
      ambition: number;
      resilience: number;
      integrity: number;
      curiosity: number;
    };
  }>>(),

  status: text('status').default('pending').notNull(),
  error: text('error'),

  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type ResearchDailySnapshot = typeof researchDailySnapshots.$inferSelect;
export type NewResearchDailySnapshot = typeof researchDailySnapshots.$inferInsert;

export type ResearchConversationSession = typeof researchConversationSessions.$inferSelect;
export type NewResearchConversationSession = typeof researchConversationSessions.$inferInsert;
