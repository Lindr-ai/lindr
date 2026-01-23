/**
 * Widget interaction logic for chat widgets.
 * Handles opening widgets, sending messages, and capturing responses.
 */

import type { Page, ElementHandle, Frame } from 'puppeteer';
import {
  type WidgetType,
  getLauncherSelectors,
  getInputSelectors,
  getMessageContainerSelectors,
} from './widget-detector';

export interface ConversationMessage {
  role: 'user' | 'bot';
  content: string;
  timestamp: number;
}

/**
 * Test prompts to send to chatbots.
 * Designed to elicit personality-revealing responses.
 */
const TEST_PROMPTS = [
  "Hi there! I'm curious about what you can help me with.",
  "Can you tell me more about the main features of your product?",
  "What if I have a problem or complaint? How would you handle that?",
  "I'm comparing different options. What makes you stand out?",
  "Thanks for chatting with me!",
];

/**
 * Find the chat widget frame or return the main page.
 * Many widgets use iframes.
 */
async function findWidgetFrame(page: Page, widgetType: WidgetType): Promise<Page | Frame> {
  const frameSelectors: Record<string, string[]> = {
    intercom: ['iframe[name="intercom-messenger-frame"]', 'iframe[name="intercom-launcher-frame"]'],
    drift: ['iframe[src*="drift"]', 'iframe[title*="Drift"]'],
    zendesk: ['iframe#webWidget', 'iframe[title*="Zendesk"]'],
    hubspot: ['iframe#hubspot-conversations-inline-iframe'],
    crisp: ['iframe[src*="crisp.chat"]'],
    tidio: ['iframe[src*="tidio"]'],
    freshchat: ['iframe#fc_frame'],
    livechat: ['iframe[src*="livechat"]'],
    tawk: ['iframe[src*="tawk.to"]'],
    olark: ['iframe#habla_wcsend_input'],
  };

  const selectors = frameSelectors[widgetType] || [];

  for (const selector of selectors) {
    try {
      const frameHandle = await page.$(selector);
      if (frameHandle) {
        const frame = await frameHandle.contentFrame();
        if (frame) {
          console.log(`[Widget Interactor] Found widget iframe: ${selector}`);
          return frame;
        }
      }
    } catch {
      // Continue to next selector
    }
  }

  return page;
}

/**
 * Open the chat widget by clicking the launcher.
 */
async function openWidget(page: Page, widgetType: WidgetType): Promise<boolean> {
  const launchers = getLauncherSelectors(widgetType);

  for (const selector of launchers) {
    try {
      // Try in main page first
      let element = await page.$(selector);

      // If not found, try in iframes
      if (!element) {
        const frames = page.frames();
        for (const frame of frames) {
          try {
            element = await frame.$(selector);
            if (element) break;
          } catch {
            // Continue to next frame
          }
        }
      }

      if (element) {
        await element.click();
        console.log(`[Widget Interactor] Clicked launcher: ${selector}`);
        // Wait for widget to open
        await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 2000)));
        return true;
      }
    } catch {
      // Continue to next selector
    }
  }

  console.log('[Widget Interactor] Could not find launcher to click');
  return false;
}

/**
 * Find the input element for sending messages.
 */
async function findInputElement(
  context: Page | Frame,
  widgetType: WidgetType
): Promise<ElementHandle | null> {
  const inputs = getInputSelectors(widgetType);

  for (const selector of inputs) {
    try {
      const element = await context.$(selector);
      if (element) {
        const isVisible = await element.evaluate((el: Element) => {
          const style = window.getComputedStyle(el);
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            (el as HTMLElement).offsetParent !== null
          );
        });

        if (isVisible) {
          console.log(`[Widget Interactor] Found input: ${selector}`);
          return element;
        }
      }
    } catch {
      // Continue to next selector
    }
  }

  // If we're searching the main page, also check iframes
  if ('frames' in context && typeof context.frames === 'function') {
    const frames = context.frames();
    for (const frame of frames) {
      for (const selector of inputs) {
        try {
          const element = await frame.$(selector);
          if (element) {
            console.log(`[Widget Interactor] Found input in iframe: ${selector}`);
            return element;
          }
        } catch {
          // Continue
        }
      }
    }
  }

  return null;
}

/**
 * Send a message to the chat widget.
 */
async function sendMessage(
  context: Page | Frame,
  widgetType: WidgetType,
  message: string
): Promise<boolean> {
  const input = await findInputElement(context, widgetType);

  if (!input) {
    console.log('[Widget Interactor] Input element not found');
    return false;
  }

  try {
    // Clear existing text and type message
    await input.click({ clickCount: 3 }); // Select all
    await input.type(message, { delay: 50 }); // Type with human-like delay

    // Try to submit (Enter key or find send button)
    await input.press('Enter');

    console.log(`[Widget Interactor] Sent message: ${message.substring(0, 50)}...`);
    return true;
  } catch (error) {
    console.error('[Widget Interactor] Failed to send message:', error);
    return false;
  }
}

/**
 * Wait for and capture the bot's response.
 */
async function waitForResponse(
  context: Page | Frame,
  widgetType: WidgetType,
  previousMessageCount: number,
  timeout: number = 15000
): Promise<string | null> {
  const containers = getMessageContainerSelectors(widgetType);
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    for (const selector of containers) {
      try {
        const messages = await context.$$(selector);

        // Look for new messages
        if (messages.length > previousMessageCount) {
          // Get the latest message
          const latestMessage = messages[messages.length - 1];
          const text = await latestMessage.evaluate((el: Element) => {
            // Get text content, handling various formats
            return el.textContent?.trim() || '';
          });

          if (text && text.length > 0) {
            console.log(`[Widget Interactor] Received response: ${text.substring(0, 100)}...`);
            return text;
          }
        }
      } catch {
        // Continue to next selector
      }
    }

    // Also check iframes
    if ('frames' in context && typeof context.frames === 'function') {
      const frames = context.frames();
      for (const frame of frames) {
        for (const selector of containers) {
          try {
            const messages = await frame.$$(selector);
            if (messages.length > previousMessageCount) {
              const latestMessage = messages[messages.length - 1];
              const text = await latestMessage.evaluate((el: Element) => el.textContent?.trim() || '');
              if (text && text.length > 0) {
                return text;
              }
            }
          } catch {
            // Continue
          }
        }
      }
    }

    // Wait before checking again
    await context.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  }

  console.log('[Widget Interactor] Timeout waiting for response');
  return null;
}

/**
 * Get current message count for tracking new messages.
 */
async function getMessageCount(
  context: Page | Frame,
  widgetType: WidgetType
): Promise<number> {
  const containers = getMessageContainerSelectors(widgetType);

  for (const selector of containers) {
    try {
      const messages = await context.$$(selector);
      if (messages.length > 0) {
        return messages.length;
      }
    } catch {
      // Continue
    }
  }

  return 0;
}

/**
 * Main interaction function - conducts a conversation with the chatbot.
 */
export async function interactWithWidget(
  page: Page,
  widgetType: WidgetType
): Promise<ConversationMessage[]> {
  const conversation: ConversationMessage[] = [];

  // Open the widget
  const opened = await openWidget(page, widgetType);
  if (!opened) {
    console.log('[Widget Interactor] Failed to open widget, trying to interact anyway');
  }

  // Wait for widget to fully load
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));

  // Find the widget context (iframe or main page)
  const context = await findWidgetFrame(page, widgetType);

  // Capture any initial bot message
  const initialResponse = await waitForResponse(context, widgetType, 0, 5000);
  if (initialResponse) {
    conversation.push({
      role: 'bot',
      content: initialResponse,
      timestamp: Date.now(),
    });
  }

  // Send test prompts and capture responses
  for (const prompt of TEST_PROMPTS) {
    const messageCountBefore = await getMessageCount(context, widgetType);

    // Add user message to conversation
    conversation.push({
      role: 'user',
      content: prompt,
      timestamp: Date.now(),
    });

    const sent = await sendMessage(context, widgetType, prompt);
    if (!sent) {
      console.log(`[Widget Interactor] Failed to send prompt: ${prompt}`);
      continue;
    }

    // Wait for response
    const response = await waitForResponse(context, widgetType, messageCountBefore + 1, 15000);
    if (response) {
      conversation.push({
        role: 'bot',
        content: response,
        timestamp: Date.now(),
      });
    }

    // Natural pacing between messages
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 2000)));
  }

  return conversation;
}

/**
 * Extract all bot messages from conversation for analysis.
 */
export function extractBotText(conversation: ConversationMessage[]): string {
  return conversation
    .filter((m) => m.role === 'bot')
    .map((m) => m.content)
    .join('\n\n');
}
