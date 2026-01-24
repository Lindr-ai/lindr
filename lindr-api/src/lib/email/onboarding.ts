/**
 * Onboarding Email Sequence
 *
 * 3-day drip campaign to drive user activation:
 * Day 1: Try the demo (analyze a conversation)
 * Day 2: Create your first brand voice
 * Day 3: Set up monitoring
 */

import { Resend } from 'resend';
import { db } from '@/db';
import { emailCampaigns } from '@/db/schema';
import { eq, and, lte, isNull } from 'drizzle-orm';

let resend: Resend | null = null;

function getResend() {
  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY || 're_dummy_key_for_build');
  }
  return resend;
}

const EMAIL_FROM = process.env.EMAIL_FROM || 'noreply@localhost';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
const WWW_URL = process.env.NEXT_PUBLIC_WWW_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

/**
 * Onboarding email templates
 */
const ONBOARDING_EMAILS = [
  {
    index: 1,
    delayDays: 0, // Send immediately
    subject: "Your AI has a personality. Do you know what it is?",
    buildHtml: (userName: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #09090b; color: #fafafa;">
  <div style="max-width: 560px; margin: 0 auto; padding: 40px 20px;">
    <!-- Logo -->
    <div style="text-align: center; margin-bottom: 32px;">
      <img src="${WWW_URL}/logo.png" alt="Lindr" width="40" height="40" style="display: inline-block;">
    </div>

    <!-- Content -->
    <h1 style="font-size: 24px; font-weight: 700; margin: 0 0 16px; color: #fafafa;">
      Hi${userName ? ` ${userName}` : ''},
    </h1>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px; color: #a1a1aa;">
      Every AI assistant has a distinct personality that shapes how users perceive your brand. Some are warm and empathetic. Others are direct and efficient. Many drift over time without anyone noticing.
    </p>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 24px; color: #a1a1aa;">
      <strong style="color: #fafafa;">Try it yourself.</strong> Paste any conversation from your chatbot into our free demo and see its personality profile in seconds.
    </p>

    <!-- CTA Button -->
    <div style="text-align: center; margin: 32px 0;">
      <a href="${WWW_URL}/demo" style="display: inline-block; background-color: #FBBF24; color: #09090b; font-size: 14px; font-weight: 700; padding: 14px 32px; border-radius: 6px; text-decoration: none;">
        Analyze a Conversation →
      </a>
    </div>

    <p style="font-size: 14px; line-height: 1.6; margin: 0; color: #71717a;">
      No signup required. Takes 30 seconds.
    </p>

    <!-- Footer -->
    <div style="margin-top: 48px; padding-top: 24px; border-top: 1px solid #27272a;">
      <p style="font-size: 13px; color: #52525b; margin: 0;">
        — The Lindr Team
      </p>
    </div>
  </div>
</body>
</html>
    `,
  },
  {
    index: 2,
    delayDays: 1,
    subject: "What should your AI sound like?",
    buildHtml: (userName: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #09090b; color: #fafafa;">
  <div style="max-width: 560px; margin: 0 auto; padding: 40px 20px;">
    <!-- Logo -->
    <div style="text-align: center; margin-bottom: 32px;">
      <img src="${WWW_URL}/logo.png" alt="Lindr" width="40" height="40" style="display: inline-block;">
    </div>

    <!-- Content -->
    <h1 style="font-size: 24px; font-weight: 700; margin: 0 0 16px; color: #fafafa;">
      Define your brand voice
    </h1>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px; color: #a1a1aa;">
      Now that you've seen how personality analysis works, let's define what your AI <em>should</em> sound like.
    </p>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px; color: #a1a1aa;">
      Create a brand voice profile in under 2 minutes. Choose from pre-built templates or customize all 10 personality dimensions.
    </p>

    <div style="background-color: #18181b; border: 1px solid #27272a; border-radius: 8px; padding: 16px; margin: 24px 0;">
      <p style="font-size: 14px; font-weight: 600; color: #fafafa; margin: 0 0 8px;">Popular templates:</p>
      <ul style="font-size: 14px; color: #a1a1aa; margin: 0; padding-left: 20px; line-height: 1.8;">
        <li>Professional Customer Support</li>
        <li>Friendly Sales Assistant</li>
        <li>Technical Documentation Helper</li>
      </ul>
    </div>

    <!-- CTA Button -->
    <div style="text-align: center; margin: 32px 0;">
      <a href="${APP_URL}/dashboard/personas/new" style="display: inline-block; background-color: #FBBF24; color: #09090b; font-size: 14px; font-weight: 700; padding: 14px 32px; border-radius: 6px; text-decoration: none;">
        Create a Brand Voice →
      </a>
    </div>

    <!-- Footer -->
    <div style="margin-top: 48px; padding-top: 24px; border-top: 1px solid #27272a;">
      <p style="font-size: 13px; color: #52525b; margin: 0;">
        — The Lindr Team
      </p>
    </div>
  </div>
</body>
</html>
    `,
  },
  {
    index: 3,
    delayDays: 2,
    subject: "Get alerted when your AI drifts",
    buildHtml: (userName: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #09090b; color: #fafafa;">
  <div style="max-width: 560px; margin: 0 auto; padding: 40px 20px;">
    <!-- Logo -->
    <div style="text-align: center; margin-bottom: 32px;">
      <img src="${WWW_URL}/logo.png" alt="Lindr" width="40" height="40" style="display: inline-block;">
    </div>

    <!-- Content -->
    <h1 style="font-size: 24px; font-weight: 700; margin: 0 0 16px; color: #fafafa;">
      Start monitoring production
    </h1>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px; color: #a1a1aa;">
      You've defined your ideal brand voice. Now let's make sure your AI stays on track.
    </p>

    <p style="font-size: 16px; line-height: 1.6; margin: 0 0 16px; color: #a1a1aa;">
      Connect your LLM endpoint and get alerted the moment your AI's personality drifts from your target.
    </p>

    <div style="background-color: #18181b; border: 1px solid #27272a; border-radius: 8px; padding: 16px; margin: 24px 0;">
      <p style="font-size: 14px; font-weight: 600; color: #fafafa; margin: 0 0 8px;">Works with any provider:</p>
      <p style="font-size: 14px; color: #a1a1aa; margin: 0;">
        OpenAI, Anthropic, Google, Azure, Mistral, self-hosted, and more.
      </p>
    </div>

    <p style="font-size: 14px; line-height: 1.6; margin: 0 0 24px; color: #71717a;">
      Takes 5 minutes. Free up to 10K messages/month.
    </p>

    <!-- CTA Button -->
    <div style="text-align: center; margin: 32px 0;">
      <a href="${APP_URL}/dashboard/monitoring" style="display: inline-block; background-color: #FBBF24; color: #09090b; font-size: 14px; font-weight: 700; padding: 14px 32px; border-radius: 6px; text-decoration: none;">
        Set Up Monitoring →
      </a>
    </div>

    <!-- Footer -->
    <div style="margin-top: 48px; padding-top: 24px; border-top: 1px solid #27272a;">
      <p style="font-size: 13px; color: #52525b; margin: 0;">
        — The Lindr Team
      </p>
      <p style="font-size: 12px; color: #3f3f46; margin: 16px 0 0;">
        Questions? Reply to this email or check our <a href="${WWW_URL}/docs" style="color: #FBBF24; text-decoration: none;">documentation</a>.
      </p>
    </div>
  </div>
</body>
</html>
    `,
  },
];

/**
 * Schedule onboarding emails for a new user.
 * Called when user.created webhook is received from Clerk.
 */
export async function scheduleOnboardingEmails(
  userId: string,
  email: string,
  userName?: string
): Promise<void> {
  const now = new Date();

  // Create scheduled emails for each step
  const emailsToInsert = ONBOARDING_EMAILS.map((template) => ({
    userId,
    email,
    campaignType: 'onboarding',
    emailIndex: template.index,
    scheduledAt: addDays(now, template.delayDays),
  }));

  await db.insert(emailCampaigns).values(emailsToInsert);

  console.log(`[Onboarding] Scheduled ${emailsToInsert.length} emails for user ${userId}`);
}

/**
 * Send all due onboarding emails.
 * Should be called by a cron job (hourly or more frequently).
 */
export async function sendDueOnboardingEmails(): Promise<{
  sent: number;
  failed: number;
  errors: string[];
}> {
  const now = new Date();
  const errors: string[] = [];
  let sent = 0;
  let failed = 0;

  // Find emails that are due and haven't been sent
  const dueEmails = await db
    .select()
    .from(emailCampaigns)
    .where(
      and(
        eq(emailCampaigns.campaignType, 'onboarding'),
        lte(emailCampaigns.scheduledAt, now),
        isNull(emailCampaigns.sentAt),
        eq(emailCampaigns.unsubscribed, false)
      )
    )
    .limit(50); // Process in batches to avoid timeout

  console.log(`[Onboarding] Found ${dueEmails.length} due emails to send`);

  for (const campaign of dueEmails) {
    try {
      const template = ONBOARDING_EMAILS.find((t) => t.index === campaign.emailIndex);
      if (!template) {
        console.warn(`[Onboarding] No template for email index ${campaign.emailIndex}`);
        continue;
      }

      // Send email via Resend
      const client = getResend();
      const result = await client.emails.send({
        from: EMAIL_FROM,
        to: campaign.email,
        subject: template.subject,
        html: template.buildHtml(''), // TODO: Fetch user name from Clerk if needed
      });

      if (result.error) {
        throw new Error(result.error.message);
      }

      // Mark as sent
      await db
        .update(emailCampaigns)
        .set({ sentAt: new Date() })
        .where(eq(emailCampaigns.id, campaign.id));

      sent++;
      console.log(`[Onboarding] Sent email ${campaign.emailIndex} to ${campaign.email}`);
    } catch (error) {
      failed++;
      const message = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Email ${campaign.id}: ${message}`);
      console.error(`[Onboarding] Failed to send email ${campaign.id}:`, error);
    }
  }

  return { sent, failed, errors };
}

/**
 * Unsubscribe a user from onboarding emails.
 */
export async function unsubscribeFromOnboarding(userId: string): Promise<void> {
  await db
    .update(emailCampaigns)
    .set({ unsubscribed: true })
    .where(
      and(
        eq(emailCampaigns.userId, userId),
        eq(emailCampaigns.campaignType, 'onboarding')
      )
    );

  console.log(`[Onboarding] Unsubscribed user ${userId} from onboarding emails`);
}

/**
 * Helper: Add days to a date
 */
function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
