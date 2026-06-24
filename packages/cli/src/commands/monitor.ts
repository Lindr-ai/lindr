/**
 * Monitor Command
 */

import { Command } from 'commander';
import { Lindr } from '@lindr/sdk';
import ora from 'ora';
import chalk from 'chalk';
import { getConfig } from '../config';
import { error, success, formatDrift, formatStatus, table, json as jsonOutput } from '../utils/output';

export function createMonitorCommand(): Command {
  const cmd = new Command('monitor').description('Manage personality monitors');

  cmd
    .command('list')
    .description('List all monitors')
    .option('-s, --status <status>', 'Filter by status (active, paused)')
    .option('-j, --json', 'Output as JSON')
    .action(async (options: { status?: string; json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching monitors...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const monitors = await lindr.monitors.list({ status: options.status });

        spinner.stop();

        if (options.json) {
          jsonOutput(monitors);
          return;
        }

        if (monitors.length === 0) {
          console.log('No monitors found');
          return;
        }

        table(
          ['ID', 'Name', 'Status', 'Sessions', 'Avg Drift', 'Alerts'],
          monitors.map((m) => [
            m.id.slice(0, 8),
            m.name.slice(0, 25),
            formatStatus(m.status),
            m.sessionCount.toString(),
            m.avgDrift !== undefined ? formatDrift(m.avgDrift) : '-',
            m.alertsEnabled ? chalk.green('On') : chalk.gray('Off'),
          ])
        );
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to list monitors');
        process.exit(1);
      }
    });

  cmd
    .command('get <id>')
    .description('Get monitor details')
    .option('-j, --json', 'Output as JSON')
    .action(async (id: string, options: { json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching monitor...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const monitor = await lindr.monitors.get(id);

        spinner.stop();

        if (options.json) {
          jsonOutput(monitor);
          return;
        }

        console.log();
        console.log(chalk.bold('Monitor Details'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(`ID: ${monitor.id}`);
        console.log(`Name: ${monitor.name}`);
        console.log(`Status: ${formatStatus(monitor.status)}`);
        console.log(`Persona: ${monitor.personaName || monitor.personaId}`);
        console.log(`Sessions: ${monitor.sessionCount}`);
        console.log(`Avg Drift: ${monitor.avgDrift !== undefined ? formatDrift(monitor.avgDrift) : '-'}`);
        console.log(`Alerts: ${monitor.alertsEnabled ? chalk.green('Enabled') : chalk.gray('Disabled')}`);
        console.log(`Channels: ${monitor.alertChannels.join(', ') || 'None'}`);
        console.log(`Created: ${new Date(monitor.createdAt).toLocaleString()}`);

        if (monitor.lastSessionAt) {
          console.log(`Last Session: ${new Date(monitor.lastSessionAt).toLocaleString()}`);
        }
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to fetch monitor');
        process.exit(1);
      }
    });

  cmd
    .command('sessions <id>')
    .description('List sessions for a monitor')
    .option('-l, --limit <number>', 'Maximum number of results', '20')
    .option('-j, --json', 'Output as JSON')
    .action(async (id: string, options: { limit?: string; json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching sessions...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const sessions = await lindr.monitors.sessions(id, {
          limit: parseInt(options.limit || '20'),
        });

        spinner.stop();

        if (options.json) {
          jsonOutput(sessions);
          return;
        }

        if (sessions.length === 0) {
          console.log('No sessions found');
          return;
        }

        table(
          ['ID', 'Model', 'Drift', 'Flagged', 'Created'],
          sessions.map((s) => [
            s.id.slice(0, 8),
            (s.model || '-').slice(0, 20),
            s.drift !== undefined ? formatDrift(s.drift) : '-',
            s.flagged ? chalk.red('Yes') : chalk.green('No'),
            new Date(s.createdAt).toLocaleTimeString(),
          ])
        );
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to list sessions');
        process.exit(1);
      }
    });

  cmd
    .command('pause <id>')
    .description('Pause a monitor')
    .action(async (id: string) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Pausing monitor...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        await lindr.monitors.pause(id);

        spinner.stop();
        success('Monitor paused');
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to pause monitor');
        process.exit(1);
      }
    });

  cmd
    .command('resume <id>')
    .description('Resume a paused monitor')
    .action(async (id: string) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Resuming monitor...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        await lindr.monitors.resume(id);

        spinner.stop();
        success('Monitor resumed');
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to resume monitor');
        process.exit(1);
      }
    });

  return cmd;
}
