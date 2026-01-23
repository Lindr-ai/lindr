/**
 * API Key Validation Module
 *
 * Validates API keys against the database and returns org context.
 */

import { db } from '@/db';
import { apiKeys } from '@/db/schema';
import { eq, and, isNull, or, gt } from 'drizzle-orm';
import { hashApiKey, parseApiKey } from './generate';

export interface ApiKeyValidation {
  orgId: string;
  apiKeyId: string;
  scopes: string[];
  name: string;
}

/**
 * Validate an API key and return organization context
 *
 * @param key - The raw API key (e.g., "lindr_prod_xxx")
 * @returns Validation result with orgId and scopes, or null if invalid
 */
export async function validateApiKey(key: string): Promise<ApiKeyValidation | null> {
  if (!key || typeof key !== 'string') {
    return null;
  }

  // Validate key format
  const parsed = parseApiKey(key);
  if (!parsed) {
    return null;
  }

  // Hash the incoming key with SHA-256
  const keyHash = await hashApiKey(key);

  // Look up the key by hash
  const apiKey = await db.query.apiKeys.findFirst({
    where: and(
      eq(apiKeys.keyHash, keyHash),
      // Not revoked
      isNull(apiKeys.revokedAt),
      // Not expired (null means no expiration, or expiration is in the future)
      or(
        isNull(apiKeys.expiresAt),
        gt(apiKeys.expiresAt, new Date())
      )
    ),
  });

  if (!apiKey) {
    return null;
  }

  // Update last used timestamp (fire and forget)
  db.update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, apiKey.id))
    .catch((err) => console.error('Failed to update API key lastUsedAt:', err));

  return {
    orgId: apiKey.orgId,
    apiKeyId: apiKey.id,
    scopes: apiKey.scopes || [],
    name: apiKey.name,
  };
}

/**
 * Check if a scope is included in the API key's scopes
 * Admin scope has access to everything.
 *
 * @param scopes - Array of scopes from the API key
 * @param requiredScope - The scope required for the operation
 * @returns Whether the key has the required scope
 */
export function hasScope(scopes: string[], requiredScope: string): boolean {
  // Admin scope has access to everything
  if (scopes.includes('admin')) {
    return true;
  }
  return scopes.includes(requiredScope);
}

/**
 * Available scopes for API keys
 */
export const AVAILABLE_SCOPES = [
  { id: 'gateway', label: 'Gateway', description: 'Can use the LLM proxy' },
  { id: 'read', label: 'Read', description: 'Can read personas, monitors, analytics' },
  { id: 'write', label: 'Write', description: 'Can create/update personas, monitors' },
  { id: 'admin', label: 'Admin', description: 'Full access including billing' },
] as const;

export type Scope = typeof AVAILABLE_SCOPES[number]['id'];

/**
 * Default scopes for new API keys
 */
export const DEFAULT_SCOPES: Scope[] = ['gateway', 'read'];

/**
 * Default expiration time for API keys (1 year in milliseconds)
 */
export const DEFAULT_EXPIRATION_MS = 365 * 24 * 60 * 60 * 1000;
