import { NextRequest } from 'next/server';
import { requireAuth, AuthSession } from './verify';
import { AuthorizationError } from '../errors';
import { isOpenSourceMode } from './open';

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim()).filter(Boolean);

// Dynamic import for Clerk (only loaded when needed and available)
let clerkClient: { users: { getUser: (userId: string) => Promise<{ emailAddresses: Array<{ id: string; emailAddress: string }>; primaryEmailAddressId: string | null }> } } | null = null;
if (!isOpenSourceMode()) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const clerk = require('@clerk/backend');
    clerkClient = clerk.createClerkClient({
      secretKey: process.env.CLERK_SECRET_KEY,
    });
  } catch {
    console.warn('[Admin] Clerk not available - running in open-source mode');
  }
}

/**
 * Check if a user ID corresponds to an admin user.
 * In open-source mode, all users are treated as admins.
 */
export async function isAdmin(userId: string): Promise<boolean> {
  // In open-source mode, everyone is an admin
  if (isOpenSourceMode()) {
    return true;
  }

  // If Clerk is not available, fall back to open-source mode (everyone is admin)
  if (!clerkClient) {
    return true;
  }

  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryEmail = user.emailAddresses.find(
      (e) => e.id === user.primaryEmailAddressId
    )?.emailAddress;

    return primaryEmail ? ADMIN_EMAILS.includes(primaryEmail) : false;
  } catch (error) {
    console.error('[Admin] Failed to check admin status:', error);
    return false;
  }
}

/**
 * Require admin access for a request.
 * Verifies the user is authenticated AND their email is in ADMIN_EMAILS.
 */
export async function requireAdmin(request: NextRequest): Promise<AuthSession> {
  const session = await requireAuth(request);

  // API key users cannot be admins
  if (session.userId.startsWith('api-key:')) {
    throw new AuthorizationError('Admin access required');
  }

  const isUserAdmin = await isAdmin(session.userId);
  if (!isUserAdmin) {
    throw new AuthorizationError('Admin access required');
  }

  return session;
}
