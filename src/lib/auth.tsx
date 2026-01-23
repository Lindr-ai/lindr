/**
 * Open-source authentication bypass for the frontend.
 *
 * Provides hooks that mimic Clerk's API but return static values.
 * This allows the dashboard to work without authentication.
 */

import React from 'react';

// Static user data for open-source mode
const OPEN_SOURCE_USER = {
  id: 'open-source-user',
  firstName: 'Local',
  lastName: 'User',
  fullName: 'Local User',
  emailAddresses: [{ emailAddress: 'user@localhost', id: 'email_1' }],
  primaryEmailAddress: { emailAddress: 'user@localhost', id: 'email_1' },
  imageUrl: '',
  hasImage: false,
};

const OPEN_SOURCE_ORG = {
  id: 'org_default',
  name: 'Default Organization',
  slug: 'default',
  imageUrl: '',
  hasImage: false,
  membersCount: 1,
};

/**
 * useAuth hook - returns authentication state.
 * In open-source mode, user is always signed in.
 */
export function useAuth() {
  return {
    isLoaded: true,
    isSignedIn: true,
    userId: OPEN_SOURCE_USER.id,
    orgId: OPEN_SOURCE_ORG.id,
    orgRole: 'admin' as const,
    orgSlug: OPEN_SOURCE_ORG.slug,
    sessionId: 'session_open_source',
    actor: null,
    getToken: async (_options?: { template?: string }) => null,
    has: (_params: { permission?: string; role?: string }) => true,
    signOut: async () => {
      // No-op in open-source mode
      window.location.href = '/';
    },
  };
}

/**
 * useUser hook - returns current user data.
 */
export function useUser() {
  return {
    isLoaded: true,
    isSignedIn: true,
    user: OPEN_SOURCE_USER,
  };
}

/**
 * useOrganization hook - returns current organization data.
 */
export function useOrganization() {
  return {
    isLoaded: true,
    organization: OPEN_SOURCE_ORG,
    membership: {
      role: 'admin',
      permissions: ['*'],
    },
  };
}

/**
 * useOrganizationList hook - returns list of organizations.
 * In open-source mode, there's only one organization.
 */
export function useOrganizationList() {
  return {
    isLoaded: true,
    setActive: async (_params: { organization: string }) => {},
    userMemberships: {
      isLoading: false,
      isFetching: false,
      count: 1,
      data: [
        {
          id: 'membership_1',
          organization: OPEN_SOURCE_ORG,
          role: 'admin',
        },
      ],
    },
    userInvitations: {
      isLoading: false,
      isFetching: false,
      count: 0,
      data: [],
    },
    userSuggestions: {
      isLoading: false,
      isFetching: false,
      count: 0,
      data: [],
    },
  };
}

/**
 * useSession hook - returns current session data.
 */
export function useSession() {
  return {
    isLoaded: true,
    isSignedIn: true,
    session: {
      id: 'session_open_source',
      status: 'active',
      user: OPEN_SOURCE_USER,
      lastActiveAt: new Date(),
      expireAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
    },
  };
}

/**
 * UserButton component placeholder.
 * Shows a simple user avatar/menu in open-source mode.
 */
export function UserButton() {
  return null; // Will be replaced with a simple component
}

/**
 * OrganizationSwitcher component placeholder.
 * Shows organization name in open-source mode.
 */
export function OrganizationSwitcher() {
  return null; // Will be replaced with a simple component
}

/**
 * SignedIn component - always renders children in open-source mode.
 */
export function SignedIn({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/**
 * SignedOut component - never renders children in open-source mode.
 */
export function SignedOut({ children }: { children: React.ReactNode }) {
  return null;
}

/**
 * RedirectToSignIn - redirects to dashboard in open-source mode.
 */
export function RedirectToSignIn() {
  if (typeof window !== 'undefined') {
    window.location.href = '/dashboard';
  }
  return null;
}

/**
 * Protect component - always allows access in open-source mode.
 */
export function Protect({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  permission?: string;
  role?: string;
}) {
  return <>{children}</>;
}

/**
 * ClerkLoaded component - always renders children immediately.
 */
export function ClerkLoaded({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/**
 * ClerkLoading component - never renders children.
 */
export function ClerkLoading({ children }: { children: React.ReactNode }) {
  return null;
}
