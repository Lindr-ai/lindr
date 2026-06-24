/**
 * Alerts Command
 */

import { Command } from 'commander';
import { Lindr } from '@lindr/sdk';
import ora from 'ora';
import chalk from 'chalk';
import { getConfig } from '../config';
import { error, success, table, json as jsonOutput } from '../utils/output';

function formatSeverity(severity: string): string {
  switch (severity) {
    case 'critical':
      return chalk.red.bold(severity);
    case 'high':
      return chalk.red(severity);
    case 'medium':
      return chalk.yellow(severity);
    case 'low':
      return chalk.gray(severity);
    default:
      return severity;
  }
}

export function createAlertsCommand(): Command {
  const cmd = new Command('alerts').description('Manage personality drift alerts');

  cmd
    .command('list')
    .description('List alerts')
    .option('-m, --monitor <id>', 'Filter by monitor ID')
    .option('-u, --unacknowledged', 'Show only unacknowledged alerts')
    .option('-l, --limit <number>', 'Maximum number of results', '20')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching alerts...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const alerts = await lindr.alerts.list({
          monitorId: options.monitor,
          acknowledged: options.unacknowledged ? false : undefined,
          limit: parseInt(options.limit || '20'),
        });

        spinner.stop();

        if (options.json) {
          jsonOutput(alerts);
          return;
        }

        if (alerts.length === 0) {
          console.log('No alerts found');
          return;
        }

        table(
          ['ID', 'Monitor', 'Type', 'Severity', 'Ack', 'Created'],
          alerts.map((a) => [
            a.id.slice(0, 8),
            (a.monitorName || a.monitorId).slice(0, 15),
            a.type,
            formatSeverity(a.severity),
            a.acknowledged ? chalk.green('✓') : chalk.red('✗'),
            new Date(a.createdAt).toLocaleString(),
          ])
        );
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to list alerts');
        process.exit(1);
      }
    });

  cmd
    .command('ack <id>')
    .description('Acknowledge an alert')
    .action(async (id: string) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Acknowledging alert...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        await lindr.alerts.acknowledge(id);

        spinner.stop();
        success('Alert acknowledged');
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to acknowledge alert');
        process.exit(1);
      }
    });

  cmd
    .command('ack-all')
    .description('Acknowledge all alerts')
    .option('-m, --monitor <id>', 'Filter by monitor ID')
    .action(async (options: { monitor?: string }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Acknowledging alerts...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const result = await lindr.alerts.acknowledgeAll(options.monitor);

        spinner.stop();
        success(`Acknowledged ${result.count} alert(s)`);
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to acknowledge alerts');
        process.exit(1);
      }
    });

  return cmd;
}
