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
