/**
 * Analyze Command
 */

import { Command } from 'commander';
import { Lindr } from '@lindr/sdk';
import ora from 'ora';
import chalk from 'chalk';
import { getConfig } from '../config';
import { error, formatScore, formatDrift, json } from '../utils/output';

export function createAnalyzeCommand(): Command {
  const cmd = new Command('analyze')
    .description('Analyze text for personality traits')
    .argument('<text>', 'Text to analyze')
    .option('-p, --persona <id>', 'Persona ID to compare against')
    .option('-j, --json', 'Output as JSON')
    .action(async (text: string, options: { persona?: string; json?: boolean }) => {
      const config = getConfig();

      if (!config.apiKey) {
        error('No API key configured. Run: lindr config set api-key <key>');
        process.exit(1);
      }

      const spinner = ora('Analyzing text...').start();

      try {
        const lindr = new Lindr({
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
        });

        const result = await lindr.analyze(text, {
          personaId: options.persona || config.defaultPersonaId,
        });

        spinner.stop();

        if (options.json) {
          json(result);
          return;
        }

        console.log();
        console.log(chalk.bold('Personality Scores'));
        console.log(chalk.gray('─'.repeat(40)));

        const dimensions = [
          ['Openness', result.scores.openness],
          ['Conscientiousness', result.scores.conscientiousness],
          ['Extraversion', result.scores.extraversion],
          ['Agreeableness', result.scores.agreeableness],
          ['Neuroticism', result.scores.neuroticism],
          ['Assertiveness', result.scores.assertiveness],
          ['Ambition', result.scores.ambition],
          ['Resilience', result.scores.resilience],
          ['Integrity', result.scores.integrity],
          ['Curiosity', result.scores.curiosity],
        ] as const;

        for (const [name, score] of dimensions) {
          const bar = '█'.repeat(Math.round(score * 20)) + '░'.repeat(20 - Math.round(score * 20));
          console.log(`${name.padEnd(18)} ${chalk.gray(bar)} ${formatScore(score)}`);
        }

        console.log();
        console.log(chalk.gray('─'.repeat(40)));
        console.log(`Confidence: ${chalk.bold(result.overallConfidence)}`);

        if (result.drift !== undefined) {
          console.log(`Drift: ${formatDrift(result.drift)}`);
        }

        if (result.flagged) {
          console.log(chalk.red(`⚠ Flagged: ${result.flagReason}`));
        }

        console.log();
      } catch (err) {
        spinner.stop();
        error(err instanceof Error ? err.message : 'Analysis failed');
        process.exit(1);
      }
    });

  return cmd;
}
