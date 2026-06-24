/**
 * Config Command
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { getConfig, setConfig, clearConfig, getConfigPath } from '../config';
import { success, error, info } from '../utils/output';

export function createConfigCommand(): Command {
  const cmd = new Command('config').description('Manage CLI configuration');

  cmd
    .command('set <key> <value>')
    .description('Set a configuration value')
    .action((key: string, value: string) => {
      const validKeys = ['api-key', 'base-url', 'default-persona'];

      if (!validKeys.includes(key)) {
        error(`Invalid key. Valid keys: ${validKeys.join(', ')}`);
        process.exit(1);
      }

      // Map CLI key names to config keys
      const keyMap: Record<string, 'apiKey' | 'baseUrl' | 'defaultPersonaId'> = {
        'api-key': 'apiKey',
        'base-url': 'baseUrl',
        'default-persona': 'defaultPersonaId',
      };

      setConfig(keyMap[key], value);
      success(`Set ${key}`);
    });

  cmd
    .command('get <key>')
    .description('Get a configuration value')
    .action((key: string) => {
      const config = getConfig();

      const keyMap: Record<string, 'apiKey' | 'baseUrl' | 'defaultPersonaId'> = {
        'api-key': 'apiKey',
        'base-url': 'baseUrl',
        'default-persona': 'defaultPersonaId',
      };

      const configKey = keyMap[key];
      if (!configKey) {
        error(`Invalid key. Valid keys: api-key, base-url, default-persona`);
        process.exit(1);
      }

      const value = config[configKey];
      if (value) {
        // Mask API key
        if (key === 'api-key' && typeof value === 'string') {
          console.log(`${value.slice(0, 8)}...${value.slice(-4)}`);
        } else {
          console.log(value);
        }
      } else {
        console.log(chalk.gray('(not set)'));
      }
    });

  cmd
    .command('clear <key>')
    .description('Clear a configuration value')
    .action((key: string) => {
      const keyMap: Record<string, 'apiKey' | 'baseUrl' | 'defaultPersonaId'> = {
        'api-key': 'apiKey',
        'base-url': 'baseUrl',
        'default-persona': 'defaultPersonaId',
      };

      const configKey = keyMap[key];
      if (!configKey) {
        error(`Invalid key. Valid keys: api-key, base-url, default-persona`);
        process.exit(1);
      }

      clearConfig(configKey);
      success(`Cleared ${key}`);
    });

  cmd
    .command('list')
    .description('Show all configuration')
    .action(() => {
      const config = getConfig();

      console.log();
      console.log(chalk.bold('Lindr CLI Configuration'));
      console.log(chalk.gray('─'.repeat(50)));

      console.log(`API Key: ${config.apiKey ? chalk.green(`${config.apiKey.slice(0, 8)}...`) : chalk.gray('(not set)')}`);
      console.log(`Base URL: ${chalk.cyan(config.baseUrl)}`);
      console.log(`Default Persona: ${config.defaultPersonaId || chalk.gray('(not set)')}`);

      console.log();
      console.log(chalk.gray(`Config file: ${getConfigPath()}`));
    });

  cmd
    .command('path')
    .description('Show config file path')
    .action(() => {
      console.log(getConfigPath());
    });

  return cmd;
}
