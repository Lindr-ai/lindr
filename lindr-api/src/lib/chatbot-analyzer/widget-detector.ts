/**
 * Widget detection for common chat widgets.
 * Uses CSS selectors to identify chat widget type on a page.
 */

import type { Page } from 'puppeteer';

export type WidgetType =
  | 'intercom'
  | 'drift'
  | 'zendesk'
  | 'hubspot'
  | 'crisp'
  | 'tidio'
  | 'freshchat'
  | 'livechat'
  | 'tawk'
  | 'olark'
  | 'custom'
  | 'none';

/**
 * Selectors for detecting different chat widget types.
 * Order matters - more specific selectors first.
 */
const WIDGET_SELECTORS: Record<Exclude<WidgetType, 'none'>, string[]> = {
  intercom: [
    '#intercom-container',
    '#intercom-frame',
    'iframe[name="intercom-launcher-frame"]',
    'iframe[name="intercom-messenger-frame"]',
    '[class*="intercom-"]',
    '.intercom-lightweight-app',
  ],
  drift: [
    '#drift-widget',
    '#drift-frame',
    'iframe[title*="Drift"]',
    '[class*="drift-"]',
    '.drift-widget',
  ],
  zendesk: [
    '#launcher',
    '#webWidget',
    'iframe[src*="zendesk"]',
    'iframe[title*="Zendesk"]',
    '[class*="zEWidget"]',
    '.zEWidget-launcher',
  ],
  hubspot: [
    '#hubspot-messages-iframe-container',
    '#hubspot-conversations-iframe',
    'iframe[src*="hubspot"]',
    '[class*="HubSpot"]',
    '.hs-messages-widget-open',
  ],
  crisp: [
    '#crisp-chatbox',
    '.crisp-client',
    '[class*="crisp-"]',
    'iframe[src*="crisp.chat"]',
  ],
  tidio: [
    '#tidio-chat',
    '#tidio-chat-iframe',
    '[class*="tidio"]',
    'iframe[src*="tidio"]',
  ],
  freshchat: [
    '#fc_frame',
    '#fc_widget',
    '[class*="freshchat"]',
    'iframe[src*="freshchat"]',
  ],
  livechat: [
    '#chat-widget-container',
    '#livechat-compact-container',
    '[class*="livechat"]',
    'iframe[src*="livechat"]',
  ],
  tawk: [
    '#tawk-bubble-container',
    '[class*="tawk-"]',
    'iframe[src*="tawk.to"]',
  ],
  olark: [
    '#olark-container',
    '#habla_window_div',
    '[class*="olark"]',
  ],
  custom: [
    // Generic chat widget patterns - check last
    '[data-testid*="chat"]',
    '[aria-label*="chat" i]',
    '[aria-label*="support" i]',
    'button[class*="chat"]',
    'div[class*="chat-widget"]',
    'div[class*="chat-button"]',
    'div[class*="chatbot"]',
  ],
};

/**
 * Detect which chat widget is present on the page.
 * Returns the widget type and the element handle if found.
 */
export async function detectWidget(page: Page): Promise<{
  type: WidgetType;
  selector: string | null;
}> {
  // Check each widget type in order
  for (const [widgetType, selectors] of Object.entries(WIDGET_SELECTORS)) {
    for (const selector of selectors) {
      try {
        const element = await page.$(selector);
        if (element) {
          // Verify it's visible
          const isVisible = await element.evaluate((el: Element) => {
            const style = window.getComputedStyle(el);
            return (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              style.opacity !== '0'
            );
          });

          if (isVisible) {
            console.log(`[Widget Detector] Found ${widgetType} widget with selector: ${selector}`);
            return { type: widgetType as WidgetType, selector };
          }
        }
      } catch {
        // Selector didn't match, continue
      }
    }
  }

  // No widget found
  console.log('[Widget Detector] No chat widget detected');
  return { type: 'none', selector: null };
}

/**
 * Wait for a chat widget to appear on the page.
 * Some widgets load asynchronously after page load.
 */
export async function waitForWidget(
  page: Page,
  timeout: number = 10000
): Promise<{ type: WidgetType; selector: string | null }> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    const result = await detectWidget(page);
    if (result.type !== 'none') {
      return result;
    }
    // Wait a bit before checking again
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  }

  return { type: 'none', selector: null };
}

/**
 * Get the launcher/trigger element for a widget type.
 * This is the button users click to open the chat.
 */
export function getLauncherSelectors(widgetType: WidgetType): string[] {
  const launchers: Record<string, string[]> = {
    intercom: [
      '.intercom-launcher',
      '[class*="intercom-launcher"]',
      'iframe[name="intercom-launcher-frame"]',
    ],
    drift: [
      '.drift-controller-icon',
      '#drift-widget-controller',
      '[class*="drift-controller"]',
    ],
    zendesk: [
      '#launcher',
      '.zEWidget-launcher',
      '[data-testid="launcher"]',
    ],
    hubspot: [
      '.hs-messages-widget-launcher',
      '#hubspot-conversations-inline-parent button',
    ],
    crisp: [
      '.crisp-1crylw2',
      '[data-chat-status]',
      '.crisp-client .crisp-1crylw2',
    ],
    tidio: [
      '#tidio-chat-code',
      '.tidio-trigger',
    ],
    freshchat: [
      '#fc_widget',
      '.fc_widget',
    ],
    livechat: [
      '#chat-widget-minimized',
      '.lc-minimized',
    ],
    tawk: [
      '.tawk-button',
      '#tawk-default-container',
    ],
    olark: [
      '#habla_beta_container_do_not_rely_on_div_class_okay',
      '.olark-launch-button',
    ],
    custom: [
      'button[class*="chat"]',
      '[aria-label*="chat" i]',
      '[aria-label*="support" i]',
    ],
  };

  return launchers[widgetType] || [];
}

/**
 * Get the input field selectors for a widget type.
 */
export function getInputSelectors(widgetType: WidgetType): string[] {
  const inputs: Record<string, string[]> = {
    intercom: [
      '.intercom-composer-textarea',
      'textarea[name="message"]',
      '.intercom-messenger textarea',
    ],
    drift: [
      '.drift-composer-input',
      'textarea[data-testid="composer"]',
      '.drift-widget-chat-composer textarea',
    ],
    zendesk: [
      'textarea[data-garden-id="forms.textarea"]',
      '.composer textarea',
      'textarea[placeholder*="message" i]',
    ],
    hubspot: [
      'textarea[data-test-id="chat-input"]',
      '.HubSpot-composer textarea',
    ],
    crisp: [
      '.crisp-composer textarea',
      'textarea[data-id="crisp-compose-field"]',
    ],
    tidio: [
      '#tidio-chat textarea',
      '.tidio-chat-input',
    ],
    freshchat: [
      '#fc_frame textarea',
      '.fc-composer textarea',
    ],
    livechat: [
      '#chat-widget-container textarea',
      '.lc-composer textarea',
    ],
    tawk: [
      '.tawk-chatinput-editor',
      'textarea[class*="tawk"]',
    ],
    olark: [
      '#habla_wcsend_input',
      '.olark-composer textarea',
    ],
    custom: [
      'textarea[placeholder*="message" i]',
      'textarea[placeholder*="type" i]',
      'input[placeholder*="message" i]',
      '[contenteditable="true"]',
    ],
  };

  return inputs[widgetType] || inputs.custom;
}

/**
 * Get the message container selectors for reading bot responses.
 */
export function getMessageContainerSelectors(widgetType: WidgetType): string[] {
  const containers: Record<string, string[]> = {
    intercom: [
      '.intercom-conversation-list',
      '[class*="conversation-part"]',
      '.intercom-message',
    ],
    drift: [
      '.drift-widget-message',
      '[data-testid="message"]',
      '.drift-conversation-message',
    ],
    zendesk: [
      '.c-message',
      '[data-garden-id="chat.message"]',
      '.conversation-log',
    ],
    hubspot: [
      '.HubSpot-messages',
      '[data-test-id="message-list"]',
    ],
    crisp: [
      '.crisp-message',
      '[data-from="operator"]',
    ],
    tidio: [
      '.tidio-message',
      '.message-operator',
    ],
    freshchat: [
      '.fc-message',
      '.agent-message',
    ],
    livechat: [
      '.lc-message',
      '.agent-message',
    ],
    tawk: [
      '.tawk-message',
      '.message-agent',
    ],
    olark: [
      '.olark-message',
      '.hbl_pal_remote_fg',
    ],
    custom: [
      '[class*="message"]',
      '[class*="response"]',
      '[class*="bot"]',
      '[class*="agent"]',
    ],
  };

  return containers[widgetType] || containers.custom;
}
