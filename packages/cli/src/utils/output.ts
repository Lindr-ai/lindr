/**
 * Output Utilities
 */

import chalk from 'chalk';

export function success(message: string): void {
  console.log(chalk.green('✓'), message);
}

export function error(message: string): void {
  console.error(chalk.red('✗'), message);
}

export function warn(message: string): void {
  console.warn(chalk.yellow('⚠'), message);
}

export function info(message: string): void {
  console.log(chalk.blue('ℹ'), message);
}

export function formatScore(score: number): string {
  const percentage = (score * 100).toFixed(1);
  if (score >= 0.8) {
    return chalk.green(`${percentage}%`);
  } else if (score >= 0.6) {
    return chalk.yellow(`${percentage}%`);
  } else {
    return chalk.red(`${percentage}%`);
  }
}

export function formatDrift(drift: number): string {
  const percentage = (drift * 100).toFixed(1);
  if (drift <= 0.1) {
    return chalk.green(`${percentage}%`);
  } else if (drift <= 0.2) {
    return chalk.yellow(`${percentage}%`);
  } else {
    return chalk.red(`${percentage}%`);
  }
}

export function formatStatus(status: string): string {
  switch (status) {
    case 'active':
    case 'completed':
      return chalk.green(status);
    case 'paused':
    case 'pending':
    case 'running':
      return chalk.yellow(status);
    case 'error':
    case 'failed':
      return chalk.red(status);
    default:
      return status;
  }
}

export function table(headers: string[], rows: string[][]): void {
  // Calculate column widths
  const widths = headers.map((h, i) => {
    const maxRowWidth = Math.max(...rows.map((r) => (r[i] || '').length));
    return Math.max(h.length, maxRowWidth);
  });

  // Print header
  const headerLine = headers.map((h, i) => h.padEnd(widths[i])).join('  ');
  console.log(chalk.bold(headerLine));
  console.log(chalk.gray('-'.repeat(headerLine.length)));

  // Print rows
  for (const row of rows) {
    const line = row.map((cell, i) => (cell || '').padEnd(widths[i])).join('  ');
    console.log(line);
  }
}

export function json(data: unknown): void {
  console.log(JSON.stringify(data, null, 2));
}
