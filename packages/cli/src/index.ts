#!/usr/bin/env node

/**
 * Lindr CLI
 *
 * Command-line interface for Lindr - LLM personality monitoring.
 */

import { Command } from 'commander';
import { createAnalyzeCommand } from './commands/analyze';
import { createEvalCommand } from './commands/eval';
import { createMonitorCommand } from './commands/monitor';
import { createConfigCommand } from './commands/config';
import { createAlertsCommand } from './commands/alerts';

const program = new Command();

program
  .name('lindr')
  .description('CLI for Lindr - LLM personality monitoring')
  .version('0.1.0');

// Add commands
program.addCommand(createAnalyzeCommand());
program.addCommand(createEvalCommand());
program.addCommand(createMonitorCommand());
program.addCommand(createAlertsCommand());
program.addCommand(createConfigCommand());

// Parse arguments
program.parse();
