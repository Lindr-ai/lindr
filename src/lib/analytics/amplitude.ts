"use client";

import * as amplitude from "@amplitude/analytics-browser";

type ValidPropertyType = string | number | boolean | (string | number)[];

const AMPLITUDE_API_KEY = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY;

let initialized = false;

export function initAmplitude() {
  if (initialized || !AMPLITUDE_API_KEY || typeof window === "undefined") {
    return;
  }

  amplitude.init(AMPLITUDE_API_KEY, {
    defaultTracking: {
      sessions: true,
      pageViews: true,
      formInteractions: true,
      fileDownloads: true,
    },
  });

  initialized = true;
}

export function identifyUser(userId: string, properties?: Record<string, unknown>) {
  if (!initialized) return;

  amplitude.setUserId(userId);

  if (properties) {
    const identifyEvent = new amplitude.Identify();
    Object.entries(properties).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        identifyEvent.set(key, value as ValidPropertyType);
      }
    });
    amplitude.identify(identifyEvent);
  }
}

export function setUserProperties(properties: Record<string, unknown>) {
  if (!initialized) return;

  const identifyEvent = new amplitude.Identify();
  Object.entries(properties).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      identifyEvent.set(key, value as ValidPropertyType);
    }
  });
  amplitude.identify(identifyEvent);
}

export function resetUser() {
  if (!initialized) return;
  amplitude.reset();
}

export function trackEvent(eventName: string, properties?: Record<string, unknown>) {
  if (!initialized) return;
  amplitude.track(eventName, properties);
}

// ============================================
// Lindr-Specific Event Tracking Functions
// ============================================

// --- Authentication Events ---
export const AuthEvents = {
  signUp: (method: "email" | "google" | "github") => {
    trackEvent("user_signed_up", { method });
  },
  signIn: (method: "email" | "google" | "github") => {
    trackEvent("user_signed_in", { method });
  },
  signOut: () => {
    trackEvent("user_signed_out");
  },
};

// --- Onboarding Events ---
export const OnboardingEvents = {
  started: () => {
    trackEvent("onboarding_started");
  },
  stepCompleted: (step: string, stepNumber: number) => {
    trackEvent("onboarding_step_completed", { step, step_number: stepNumber });
  },
  completed: (totalTimeSeconds?: number) => {
    trackEvent("onboarding_completed", { total_time_seconds: totalTimeSeconds });
  },
  skipped: (atStep: string) => {
    trackEvent("onboarding_skipped", { at_step: atStep });
  },
};

// --- Persona Events ---
export const PersonaEvents = {
  created: (personaId: string, hasBaseline: boolean, dimensionCount: number) => {
    trackEvent("persona_created", {
      persona_id: personaId,
      has_baseline: hasBaseline,
      dimension_count: dimensionCount,
    });
  },
  viewed: (personaId: string) => {
    trackEvent("persona_viewed", { persona_id: personaId });
  },
  updated: (personaId: string, fieldsChanged: string[]) => {
    trackEvent("persona_updated", {
      persona_id: personaId,
      fields_changed: fieldsChanged,
    });
  },
  deleted: (personaId: string) => {
    trackEvent("persona_deleted", { persona_id: personaId });
  },
  baselineSet: (personaId: string, dimensions: string[]) => {
    trackEvent("persona_baseline_set", {
      persona_id: personaId,
      dimensions: dimensions,
    });
  },
  toleranceUpdated: (personaId: string, dimension: string, newValue: number) => {
    trackEvent("persona_tolerance_updated", {
      persona_id: personaId,
      dimension: dimension,
      new_value: newValue,
    });
  },
};

// --- Eval Events ---
export const EvalEvents = {
  started: (evalId: string, personaId: string, promptCount: number) => {
    trackEvent("eval_started", {
      eval_id: evalId,
      persona_id: personaId,
      prompt_count: promptCount,
    });
  },
  completed: (evalId: string, personaId: string, durationSeconds: number, driftScore: number) => {
    trackEvent("eval_completed", {
      eval_id: evalId,
      persona_id: personaId,
      duration_seconds: durationSeconds,
      drift_score: driftScore,
    });
  },
  failed: (evalId: string, error: string) => {
    trackEvent("eval_failed", { eval_id: evalId, error });
  },
  resultViewed: (evalId: string) => {
    trackEvent("eval_result_viewed", { eval_id: evalId });
  },
  comparisonCreated: (evalIds: string[]) => {
    trackEvent("eval_comparison_created", {
      eval_ids: evalIds,
      eval_count: evalIds.length,
    });
  },
  comparisonViewed: (comparisonId: string) => {
    trackEvent("eval_comparison_viewed", { comparison_id: comparisonId });
  },
};

// --- Dataset Events ---
export const DatasetEvents = {
  created: (datasetId: string, promptCount: number, source: "manual" | "upload" | "template") => {
    trackEvent("dataset_created", {
      dataset_id: datasetId,
      prompt_count: promptCount,
      source: source,
    });
  },
  viewed: (datasetId: string) => {
    trackEvent("dataset_viewed", { dataset_id: datasetId });
  },
  updated: (datasetId: string, promptsAdded: number, promptsRemoved: number) => {
    trackEvent("dataset_updated", {
      dataset_id: datasetId,
      prompts_added: promptsAdded,
      prompts_removed: promptsRemoved,
    });
  },
  deleted: (datasetId: string) => {
    trackEvent("dataset_deleted", { dataset_id: datasetId });
  },
  templateUsed: (templateId: string, templateName: string) => {
    trackEvent("dataset_template_used", {
      template_id: templateId,
      template_name: templateName,
    });
  },
};

// --- Monitor Events ---
export const MonitorEvents = {
  created: (monitorId: string, personaId: string, alertsEnabled: boolean) => {
    trackEvent("monitor_created", {
      monitor_id: monitorId,
      persona_id: personaId,
      alerts_enabled: alertsEnabled,
    });
  },
  viewed: (monitorId: string) => {
    trackEvent("monitor_viewed", { monitor_id: monitorId });
  },
  updated: (monitorId: string, fieldsChanged: string[]) => {
    trackEvent("monitor_updated", {
      monitor_id: monitorId,
      fields_changed: fieldsChanged,
    });
  },
  deleted: (monitorId: string) => {
    trackEvent("monitor_deleted", { monitor_id: monitorId });
  },
  paused: (monitorId: string) => {
    trackEvent("monitor_paused", { monitor_id: monitorId });
  },
  resumed: (monitorId: string) => {
    trackEvent("monitor_resumed", { monitor_id: monitorId });
  },
  alertTriggered: (monitorId: string, alertType: string, driftScore: number) => {
    trackEvent("monitor_alert_triggered", {
      monitor_id: monitorId,
      alert_type: alertType,
      drift_score: driftScore,
    });
  },
};

// --- Session Events ---
export const SessionEvents = {
  viewed: (sessionId: string, monitorId: string) => {
    trackEvent("session_viewed", {
      session_id: sessionId,
      monitor_id: monitorId,
    });
  },
  drawerOpened: (sessionId: string) => {
    trackEvent("session_drawer_opened", { session_id: sessionId });
  },
  exportRequested: (sessionId: string, format: "json" | "csv") => {
    trackEvent("session_export_requested", {
      session_id: sessionId,
      format: format,
    });
  },
};

// --- Playground Events ---
export const PlaygroundEvents = {
  opened: (personaId?: string) => {
    trackEvent("playground_opened", { persona_id: personaId });
  },
  messageSent: (personaId: string, messageLength: number) => {
    trackEvent("playground_message_sent", {
      persona_id: personaId,
      message_length: messageLength,
    });
  },
  personaSwitched: (fromPersonaId: string | null, toPersonaId: string) => {
    trackEvent("playground_persona_switched", {
      from_persona_id: fromPersonaId,
      to_persona_id: toPersonaId,
    });
  },
  conversationCleared: (personaId: string, messageCount: number) => {
    trackEvent("playground_conversation_cleared", {
      persona_id: personaId,
      message_count: messageCount,
    });
  },
};

// --- Billing Events ---
export const BillingEvents = {
  planViewed: () => {
    trackEvent("billing_plan_viewed");
  },
  planSelected: (planId: string, planName: string) => {
    trackEvent("billing_plan_selected", {
      plan_id: planId,
      plan_name: planName,
    });
  },
  checkoutStarted: (planId: string, planName: string) => {
    trackEvent("billing_checkout_started", {
      plan_id: planId,
      plan_name: planName,
    });
  },
  subscriptionCreated: (planId: string, planName: string, billingPeriod: "monthly" | "yearly") => {
    trackEvent("billing_subscription_created", {
      plan_id: planId,
      plan_name: planName,
      billing_period: billingPeriod,
    });
  },
  subscriptionCancelled: (planId: string, reason?: string) => {
    trackEvent("billing_subscription_cancelled", {
      plan_id: planId,
      reason: reason,
    });
  },
  portalOpened: () => {
    trackEvent("billing_portal_opened");
  },
  usageViewed: () => {
    trackEvent("billing_usage_viewed");
  },
};

// --- API Key Events ---
export const ApiKeyEvents = {
  created: (keyId: string, hasExpiration: boolean) => {
    trackEvent("api_key_created", {
      key_id: keyId,
      has_expiration: hasExpiration,
    });
  },
  revoked: (keyId: string) => {
    trackEvent("api_key_revoked", { key_id: keyId });
  },
  copied: (keyId: string) => {
    trackEvent("api_key_copied", { key_id: keyId });
  },
};

// --- Settings Events ---
export const SettingsEvents = {
  viewed: (section: string) => {
    trackEvent("settings_viewed", { section });
  },
  updated: (section: string, fieldsChanged: string[]) => {
    trackEvent("settings_updated", {
      section: section,
      fields_changed: fieldsChanged,
    });
  },
  webhookConfigured: (webhookId: string, events: string[]) => {
    trackEvent("settings_webhook_configured", {
      webhook_id: webhookId,
      events: events,
    });
  },
  integrationConnected: (integrationName: string) => {
    trackEvent("settings_integration_connected", {
      integration_name: integrationName,
    });
  },
  integrationDisconnected: (integrationName: string) => {
    trackEvent("settings_integration_disconnected", {
      integration_name: integrationName,
    });
  },
};

// --- Navigation Events ---
export const NavigationEvents = {
  pageViewed: (pageName: string, pageUrl: string) => {
    trackEvent("page_viewed", {
      page_name: pageName,
      page_url: pageUrl,
    });
  },
  tabSwitched: (tabName: string, context: string) => {
    trackEvent("tab_switched", {
      tab_name: tabName,
      context: context,
    });
  },
  searchUsed: (query: string, resultCount: number, context: string) => {
    trackEvent("search_used", {
      query_length: query.length,
      result_count: resultCount,
      context: context,
    });
  },
  filterApplied: (filterName: string, filterValue: string, context: string) => {
    trackEvent("filter_applied", {
      filter_name: filterName,
      filter_value: filterValue,
      context: context,
    });
  },
};

// --- Feature Discovery Events ---
export const FeatureEvents = {
  tooltipViewed: (feature: string) => {
    trackEvent("tooltip_viewed", { feature });
  },
  docsLinkClicked: (feature: string, destination: string) => {
    trackEvent("docs_link_clicked", {
      feature: feature,
      destination: destination,
    });
  },
  featureTriedFirst: (feature: string) => {
    trackEvent("feature_tried_first", { feature });
  },
  errorEncountered: (errorType: string, context: string, errorMessage?: string) => {
    trackEvent("error_encountered", {
      error_type: errorType,
      context: context,
      error_message: errorMessage,
    });
  },
};
