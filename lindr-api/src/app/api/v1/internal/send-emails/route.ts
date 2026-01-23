import { NextRequest, NextResponse } from 'next/server';
import { sendDueOnboardingEmails } from '@/lib/email/onboarding';

/**
 * POST /api/v1/internal/send-emails
 *
 * Internal endpoint to send scheduled onboarding emails.
 * Should be called by a cron job (Railway, Vercel Cron, etc.) every hour.
 *
 * Requires INTERNAL_API_KEY header for authentication.
 */
export async function POST(request: NextRequest) {
  // Verify internal API key
  const apiKey = request.headers.get('x-internal-api-key');
  const expectedKey = process.env.INTERNAL_API_KEY;

  if (!expectedKey || apiKey !== expectedKey) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    console.log('[SendEmails] Starting scheduled email processing...');

    // Send due onboarding emails
    const result = await sendDueOnboardingEmails();

    console.log(`[SendEmails] Completed: ${result.sent} sent, ${result.failed} failed`);

    return NextResponse.json({
      success: true,
      onboarding: {
        sent: result.sent,
        failed: result.failed,
        errors: result.errors,
      },
      processedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[SendEmails] Error:', error);
    return NextResponse.json(
      { error: 'Failed to process scheduled emails' },
      { status: 500 }
    );
  }
}

/**
 * GET endpoint for health check / manual trigger in development
 */
export async function GET(request: NextRequest) {
  // In development, allow GET requests without auth for testing
  const isDev = process.env.NODE_ENV === 'development';

  if (!isDev) {
    return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
  }

  // Forward to POST handler
  return POST(request);
}
