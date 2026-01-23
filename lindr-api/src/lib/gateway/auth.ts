/**
 * Gateway Authentication Module
 *
 * Re-exports API key utilities from the central api-keys module.
 * This file is kept for backwards compatibility with existing gateway code.
 */

export {
  validateApiKey,
  hasScope,
  type ApiKeyValidation,
} from '@/lib/api-keys/validate';

export {
  generateApiKey,
  hashApiKey,
  parseApiKey,
  maskApiKey,
  type KeyEnvironment,
  type GeneratedApiKey,
} from '@/lib/api-keys/generate';
