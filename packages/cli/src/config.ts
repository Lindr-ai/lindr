/**
 * CLI Configuration Management
 */

import Conf from 'conf';

interface ConfigSchema {
  apiKey?: string;
  baseUrl: string;
  defaultPersonaId?: string;
}

const config = new Conf<ConfigSchema>({
  projectName: 'lindr-cli',
  schema: {
    apiKey: {
      type: 'string',
    },
    baseUrl: {
      type: 'string',
      default: 'https://api.lindr.dev',
    },
    defaultPersonaId: {
      type: 'string',
    },
  },
});

export function getConfig(): ConfigSchema {
  return {
    apiKey: config.get('apiKey') || process.env.LINDR_API_KEY,
    baseUrl: config.get('baseUrl') || process.env.LINDR_API_URL || 'https://api.lindr.dev',
    defaultPersonaId: config.get('defaultPersonaId') || process.env.LINDR_PERSONA_ID,
  };
}

export function setConfig(key: keyof ConfigSchema, value: string): void {
  config.set(key, value);
}

export function clearConfig(key: keyof ConfigSchema): void {
  config.delete(key);
}

export function getConfigPath(): string {
  return config.path;
}

export default config;
