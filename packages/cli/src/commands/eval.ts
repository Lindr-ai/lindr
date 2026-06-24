/**
 * Eval Command
 */

import { Command } from 'commander';
import { Lindr } from '@lindr/sdk';
import ora from 'ora';
import chalk from 'chalk';
import * as fs from 'fs';
import { getConfig } from '../config';
import { error, success, formatDrift, formatStatus, table, json as jsonOutput } from '../utils/output';

interface Sample {
  id: string;
  content: string;
  messages?: Array<{ role: string; content: string }>;
}

export function createEvalCommand(): Command {
  const cmd = new Command('eval').description('Run personality evaluations');

  cmd
    .command('run')
    .description('Run a new evaluation')
    .requiredOption('-p, --persona <id>', 'Persona ID to evaluate against')
    .option('-d, --dataset <path>', 'Path to JSON dataset file')
    .option('-n, --name <name>', 'Name for the evaluation run')
    .option('-t, --threshold <number>', 'Drift threshold for pass/fail (0-1)', '0.2')
    .option('-j, --json', 'Output as JSON')
    .option('--no-wait', 'Do not wait for completion')
    .action(async (options) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      let samples: Sample[] | undefined;

      if (options.dataset) {
        try {
          const content = fs.readFileSync(options.dataset, 'utf-8');
          const data = JSON.parse(content);
          samples = Array.isArray(data) ? data : data.samples || data.prompts;
        } catch (err) {
          error(`Failed to read dataset: ${err instanceof Error ? err.message : 'Unknown error'}`);
          process.exit(1);
        }
      }

      const spinner = ora('Creating evaluation...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const evalRun = await lindr.evals.create({
          name: options.name || `CLI Eval - ${new Date().toISOString()}`,
          personaId: options.persona,
          samples,
        });

        if (!options.wait) {
          spinner.stop();
          success(`Evaluation created: ${evalRun.id}`);
          console.log(`Run 'lindr eval status ${evalRun.id}' to check progress`);
          return;
        }

        spinner.text = 'Running evaluation...';

        const result = await lindr.evals.wait(evalRun.id, {
          interval: 2000,
          timeout: 600000,
        });

        spinner.stop();

        if (options.json) {
          jsonOutput(result);
          return;
        }

        const { evalRun: completed, results } = result;

        console.log();
        console.log(chalk.bold('Evaluation Results'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(`ID: ${completed.id}`);
        console.log(`Name: ${completed.name}`);
        console.log(`Status: ${formatStatus(completed.status)}`);
        console.log(`Samples: ${completed.sampleCount || 0}`);
        console.log(`Average Drift: ${formatDrift(completed.avgDrift || 0)}`);
        console.log(`Flagged: ${completed.flaggedCount || 0}`);

        if (results && results.length > 0) {
          console.log();
          console.log(chalk.bold('Per-Sample Results'));
          table(
            ['Sample', 'Drift', 'Flagged'],
            results.map((r) => [
              r.sampleId,
              formatDrift(r.drift),
              r.flagged ? chalk.red('Yes') : chalk.green('No'),
            ])
          );
        }

        // CI/CD pass/fail
        const threshold = parseFloat(options.threshold);
        const passed = (completed.avgDrift || 0) <= threshold;

        console.log();
        if (passed) {
          success(`Evaluation PASSED (drift ${((completed.avgDrift || 0) * 100).toFixed(1)}% <= ${threshold * 100}%)`);
        } else {
          error(`Evaluation FAILED (drift ${((completed.avgDrift || 0) * 100).toFixed(1)}% > ${threshold * 100}%)`);
          process.exit(1);
        }
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Evaluation failed');
        process.exit(1);
      }
    });

  cmd
    .command('status <id>')
    .description('Check evaluation status')
    .option('-j, --json', 'Output as JSON')
    .action(async (id: string, options: { json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching evaluation...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const result = await lindr.evals.get(id);

        spinner.stop();

        if (options.json) {
          jsonOutput(result);
          return;
        }

        const { evalRun } = result;

        console.log();
        console.log(chalk.bold('Evaluation Status'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(`ID: ${evalRun.id}`);
        console.log(`Name: ${evalRun.name}`);
        console.log(`Status: ${formatStatus(evalRun.status)}`);

        if (evalRun.status === 'completed') {
          console.log(`Samples: ${evalRun.sampleCount || 0}`);
          console.log(`Average Drift: ${formatDrift(evalRun.avgDrift || 0)}`);
          console.log(`Flagged: ${evalRun.flaggedCount || 0}`);
        } else if (evalRun.status === 'failed') {
          console.log(`Error: ${evalRun.errorMessage}`);
        }
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to fetch evaluation');
        process.exit(1);
      }
    });

  cmd
    .command('list')
    .description('List evaluations')
    .option('-l, --limit <number>', 'Maximum number of results', '10')
    .option('-j, --json', 'Output as JSON')
    .action(async (options: { limit?: string; json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Fetching evaluations...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const evals = await lindr.evals.list({ limit: parseInt(options.limit || '10') });

        spinner.stop();

        if (options.json) {
          jsonOutput(evals);
          return;
        }

        if (evals.length === 0) {
          console.log('No evaluations found');
          return;
        }

        table(
          ['ID', 'Name', 'Status', 'Drift', 'Created'],
          evals.map((e) => [
            e.id.slice(0, 8),
            e.name.slice(0, 30),
            formatStatus(e.status),
            e.avgDrift !== undefined ? formatDrift(e.avgDrift) : '-',
            new Date(e.createdAt).toLocaleDateString(),
          ])
        );
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Failed to list evaluations');
        process.exit(1);
      }
    });

  return cmd;
}
