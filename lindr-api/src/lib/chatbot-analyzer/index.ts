/**
 * Chatbot Analyzer
 *
 * Main orchestrator for analyzing website chatbots.
 * Uses Puppeteer to load pages, detect widgets, interact with them,
 * and analyze the personality of responses.
 */

import puppeteer, { Browser, Page } from 'puppeteer';
import { detectWidget, waitForWidget, type WidgetType } from './widget-detector';
import { interactWithWidget, extractBotText, type ConversationMessage } from './widget-interactor';
import { ensembleAnalyzer, type EnsembleAnalysisResult } from '@/lib/analysis/ensemble-analyzer';
import type { PersonalityScores } from '@/lib/analysis/types';

export interface ChatbotAnalysisResult {
  widgetType: WidgetType;
  conversationLog: ConversationMessage[];
  scores: PersonalityScores;
  confidence: Record<string, string>;
  overallConfidence: string;
  summary: string;
}

/**
 * Browser launch options for Puppeteer.
 * Configured for headless operation in containers.
 */
function getBrowserOptions() {
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
    ],
    // Use system-installed Chromium in production (Docker)
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    // Slower in production to avoid detection
    slowMo: isProduction ? 50 : 0,
  };
}

/**
 * Set up page with stealth configurations to avoid bot detection.
 */
async function setupStealthPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();

  // Set realistic viewport
  await page.setViewport({ width: 1920, height: 1080 });

  // Set user agent
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  // Override navigator properties
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    Object.defineProperty(navigator, 'plugins', {
      get: () => [
        { name: 'Chrome PDF Plugin' },
        { name: 'Chrome PDF Viewer' },
        { name: 'Native Client' },
      ],
    });
    Object.defineProperty(navigator, 'languages', {
      get: () => ['en-US', 'en'],
    });
  });

  return page;
}

/**
 * Generate a summary of the chatbot's personality.
 */
function generateSummary(scores: PersonalityScores, widgetType: WidgetType): string {
  const traits: string[] = [];

  // High traits (>65)
  if (scores.agreeableness > 65) traits.push('friendly and helpful');
  if (scores.openness > 65) traits.push('creative and adaptable');
  if (scores.conscientiousness > 65) traits.push('professional and thorough');
  if (scores.extraversion > 65) traits.push('engaging and enthusiastic');
  if (scores.assertiveness > 65) traits.push('confident and direct');
  if (scores.curiosity > 65) traits.push('inquisitive');

  // Low traits (<35)
  if (scores.neuroticism < 35) traits.push('calm and composed');
  if (scores.agreeableness < 35) traits.push('more formal in tone');
  if (scores.extraversion < 35) traits.push('reserved');

  // Build summary
  if (traits.length === 0) {
    return `This ${widgetType} chatbot has a balanced, neutral communication style.`;
  }

  const traitList = traits.slice(0, 3).join(', ');
  const conjunction = traits.length > 3 ? ' among other traits' : '';

  return `This ${widgetType} chatbot comes across as ${traitList}${conjunction}. It maintains a consistent personality throughout the conversation.`;
}

/**
 * Simplify confidence levels for storage.
 */
function simplifyConfidence(
  confidence: EnsembleAnalysisResult['confidence']
): Record<string, string> {
  const simplified: Record<string, string> = {};

  for (const [dimension, data] of Object.entries(confidence)) {
    simplified[dimension] = data.level;
  }

  return simplified;
}

/**
 * Main analysis function.
 * Loads a URL, detects the chatbot widget, interacts with it,
 * and returns personality analysis.
 */
export async function analyzeChatbot(url: string): Promise<ChatbotAnalysisResult> {
  let browser: Browser | null = null;

  try {
    console.log(`[Chatbot Analyzer] Starting analysis for: ${url}`);

    // Launch browser
    browser = await puppeteer.launch(getBrowserOptions());
    const page = await setupStealthPage(browser);

    // Navigate to URL
    console.log(`[Chatbot Analyzer] Loading page...`);
    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    // Wait a bit for dynamic widgets to load
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 3000)));

    // Detect chat widget
    console.log(`[Chatbot Analyzer] Detecting chat widget...`);
    const { type: widgetType } = await waitForWidget(page, 15000);

    if (widgetType === 'none') {
      throw new Error('No chat widget detected on this page. The website may not have a chatbot, or it may be behind a login.');
    }

    console.log(`[Chatbot Analyzer] Found ${widgetType} widget`);

    // Interact with widget
    console.log(`[Chatbot Analyzer] Starting conversation...`);
    const conversationLog = await interactWithWidget(page, widgetType);

    if (conversationLog.filter((m) => m.role === 'bot').length === 0) {
      throw new Error('Could not get responses from the chatbot. The widget may require login or may be misconfigured.');
    }

    console.log(`[Chatbot Analyzer] Captured ${conversationLog.length} messages`);

    // Extract bot text for analysis
    const botText = extractBotText(conversationLog);

    if (!botText || botText.trim().length < 50) {
      throw new Error('Not enough chatbot responses to analyze. The bot may not be responding or responses were too short.');
    }

    // Analyze personality
    console.log(`[Chatbot Analyzer] Analyzing personality...`);
    const analysis = await ensembleAnalyzer.analyze(botText);

    // Build result
    const result: ChatbotAnalysisResult = {
      widgetType,
      conversationLog,
      scores: analysis.scores,
      confidence: simplifyConfidence(analysis.confidence),
      overallConfidence: analysis.overallConfidence,
      summary: generateSummary(analysis.scores, widgetType),
    };

    console.log(`[Chatbot Analyzer] Analysis complete`);
    return result;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Re-export types
export type { WidgetType } from './widget-detector';
export type { ConversationMessage } from './widget-interactor';
