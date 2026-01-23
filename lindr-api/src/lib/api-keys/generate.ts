/**
 * API Key Generation Module
 *
 * Generates cryptographically secure API keys with environment prefixes.
 * Keys are hashed with SHA-256 before storage - only the hash is stored.
 */

import { Buffer } from 'buffer';

export type KeyEnvironment = 'prod' | 'test';

export interface GeneratedApiKey {
  /** Full key to show user ONCE (e.g., lindr_prod_a1b2c3d4...) */
  key: string;
  /** SHA-256 hash for database storage */
  hash: string;
  /** First 8 characters after prefix for identification */
  prefix: string;
  /** Last 4 characters for masked display */
  lastFour: string;
}

/**
 * Generate a cryptographically secure API key
 *
 * Format: lindr_${env}_${randomBytes(24).toString('base64url')}
 *
 * @param env - Environment: 'prod' for production, 'test' for development
 * @returns Object with key (show once), hash (store), and prefix (identify)
 */
export async function generateApiKey(env: KeyEnvironment = 'prod'): Promise<GeneratedApiKey> {
  // Generate 24 random bytes (produces 32 base64url characters)
  const randomBytes = new Uint8Array(24);
  crypto.getRandomValues(randomBytes);

  // Convert to base64url encoding (URL-safe, no padding)
  const keyBody = base64UrlEncode(randomBytes);

  // Construct the full key
  const key = `lindr_${env}_${keyBody}`;

  // Hash with SHA-256 for storage
  const hash = await hashApiKey(key);

  // Extract prefix (first 8 chars of the random portion)
  const prefix = keyBody.substring(0, 8);
  const lastFour = keyBody.substring(keyBody.length - 4);

  return { key, hash, prefix, lastFour };
}

/**
 * Hash an API key using SHA-256
 * @param key - The raw API key
 * @returns Hex-encoded SHA-256 hash
 */
export async function hashApiKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Parse an API key to extract its components
 * @param key - The raw API key
 * @returns Parsed components or null if invalid format
 */
export function parseApiKey(key: string): { env: KeyEnvironment; prefix: string; body: string } | null {
  const match = key.match(/^lindr_(prod|test)_([A-Za-z0-9_-]{32})$/);
  if (!match) {
    return null;
  }

  return {
    env: match[1] as KeyEnvironment,
    prefix: match[2].substring(0, 8),
    body: match[2],
  };
}

/**
 * Mask an API key for display (shows prefix and last 4 characters)
 * @param prefix - The key prefix
 * @returns Masked key like "lindr_prod_a1b2c3d4...wxyz"
 */
export function maskApiKey(prefix: string, env: KeyEnvironment = 'prod', lastFour?: string): string {
  const suffix = lastFour ? `...${lastFour}` : '...';
  return `lindr_${env}_${prefix}${suffix}`;
}

/**
 * Base64url encode (URL-safe, no padding)
 */
function base64UrlEncode(bytes: Uint8Array): string {
  const base64 = Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
