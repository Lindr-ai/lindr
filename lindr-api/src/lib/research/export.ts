/**
 * Research Export Pipeline
 *
 * Export research data for blog posts and analysis:
 * - CSV export with full metadata
 * - Markdown summary generation
 * - JSON data for visualizations
 */

import { db } from '@/db';
import { researchSamples, researchExperiments } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { DIMENSIONS, type Dimension } from '../analysis/types';
import { computeExperimentAnalytics, type ExperimentAnalytics } from './analytics';

// =============================================================================
// CSV EXPORT
// =============================================================================

export interface CSVExportOptions {
  includeResponseContent?: boolean;
  includeSignalBreakdown?: boolean;
  delimiter?: ',' | '\t';
}

export async function exportToCSV(
  experimentId: string,
  options: CSVExportOptions = {}
): Promise<string> {
  const { includeResponseContent = false, includeSignalBreakdown = false, delimiter = ',' } = options;

  const samples = await db.query.researchSamples.findMany({
    where: eq(researchSamples.experimentId, experimentId),
  });

  if (samples.length === 0) {
    return '';
  }

  // Build headers
  const headers: string[] = [
    'id',
    'condition_key',
    'provider',
    'model',
    'system_prompt_name',
    'temperature',
    'context_length',
    'prompt_id',
    'prompt_category',
    ...DIMENSIONS.map((d) => `score_${d}`),
    'overall_confidence',
    'latency_ms',
    'word_count',
    'created_at',
  ];

  if (includeResponseContent) {
    headers.push('response_content');
  }

  if (includeSignalBreakdown) {
    for (const signal of ['embedding', 'lexical', 'classifier', 'syntactic']) {
      for (const dim of DIMENSIONS) {
        headers.push(`${signal}_${dim}`);
      }
    }
  }

  headers.push('error');

  // Build rows
  const rows: string[][] = [];
  for (const sample of samples) {
    const row: string[] = [
      sample.id,
      sample.conditionKey,
      sample.provider,
      sample.model,
      sample.systemPromptName ?? '',
      String(sample.temperature),
      String(sample.contextLength),
      sample.promptId,
      sample.promptCategory ?? '',
      ...DIMENSIONS.map((d) => String(sample.personalityScores?.[d] ?? '')),
      sample.overallConfidence ?? '',
      String(sample.latencyMs ?? ''),
      String(sample.wordCount ?? ''),
      sample.createdAt.toISOString(),
    ];

    if (includeResponseContent) {
      row.push(escapeCSV(sample.responseContent ?? '', delimiter));
    }

    if (includeSignalBreakdown) {
      const breakdown = sample.signalBreakdown as Record<string, { scores: Record<string, number> }> | null;
      for (const signal of ['embedding', 'lexical', 'classifier', 'syntactic']) {
        for (const dim of DIMENSIONS) {
          row.push(String(breakdown?.[signal]?.scores?.[dim] ?? ''));
        }
      }
    }

    row.push(escapeCSV(sample.error ?? '', delimiter));
    rows.push(row);
  }

  // Convert to CSV string
  const csvLines = [headers.join(delimiter), ...rows.map((r) => r.join(delimiter))];

  return csvLines.join('\n');
}

function escapeCSV(value: string, delimiter: string): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// =============================================================================
// JSON EXPORT FOR VISUALIZATIONS
// =============================================================================

export interface VisualizationData {
  experiment: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    createdAt: string;
    completedAt: string | null;
  };
  summary: {
    totalSamples: number;
    validSamples: number;
    invalidRate: number;
    models: string[];
    temperatures: number[];
    systemPrompts: string[];
  };
  fingerprints: Array<{
    model: string;
    provider: string;
    sampleCount: number;
    dimensions: Record<Dimension, { mean: number; std: number }>;
  }>;
  comparisons: Array<{
    modelA: string;
    modelB: string;
    similarity: number;
    deltas: Record<Dimension, number>;
  }>;
  variance: {
    model: number;
    temperature: number;
    systemPrompt: number;
    contextLength: number;
    prompt: number;
    residual: number;
  };
  timeSeries?: Array<{
    timestamp: string;
    model: string;
    dimensions: Record<Dimension, number>;
  }>;
}

export async function exportVisualizationData(experimentId: string): Promise<VisualizationData> {
  const experiment = await db.query.researchExperiments.findFirst({
    where: eq(researchExperiments.id, experimentId),
  });

  if (!experiment) {
    throw new Error(`Experiment not found: ${experimentId}`);
  }

  const analytics = await computeExperimentAnalytics(experimentId);

  // Build time series from samples
  const samples = await db.query.researchSamples.findMany({
    where: eq(researchSamples.experimentId, experimentId),
    orderBy: (researchSamples, { asc }) => [asc(researchSamples.createdAt)],
  });

  const timeSeries = samples
    .filter((s) => s.personalityScores !== null)
    .map((s) => ({
      timestamp: s.createdAt.toISOString(),
      model: s.model,
      dimensions: s.personalityScores as Record<Dimension, number>,
    }));

  return {
    experiment: {
      id: experiment.id,
      name: experiment.name,
      description: experiment.description,
      status: experiment.status,
      createdAt: experiment.createdAt.toISOString(),
      completedAt: experiment.completedAt?.toISOString() ?? null,
    },
    summary: {
      totalSamples: analytics.totalSamples,
      validSamples: analytics.validSamples,
      invalidRate: analytics.invalidRate,
      models: analytics.modelProfiles.map((p) => p.model),
      temperatures: [...new Set(samples.map((s) => s.temperature))].sort(),
      systemPrompts: [...new Set(samples.map((s) => s.systemPromptName ?? 'none'))],
    },
    fingerprints: analytics.modelProfiles.map((p) => ({
      model: p.model,
      provider: p.provider,
      sampleCount: p.validSampleCount,
      dimensions: Object.fromEntries(
        DIMENSIONS.map((d) => [d, { mean: p.dimensions[d].mean, std: p.dimensions[d].std }])
      ) as Record<Dimension, { mean: number; std: number }>,
    })),
    comparisons: analytics.modelComparisons.map((c) => ({
      modelA: c.modelA,
      modelB: c.modelB,
      similarity: c.cosineSimilarity,
      deltas: Object.fromEntries(
        DIMENSIONS.map((d) => [d, c.dimensionDeltas[d]?.delta ?? 0])
      ) as Record<Dimension, number>,
    })),
    variance: {
      model: analytics.varianceDecomposition.modelPercent,
      temperature: analytics.varianceDecomposition.temperaturePercent,
      systemPrompt: analytics.varianceDecomposition.systemPromptPercent,
      contextLength: analytics.varianceDecomposition.contextLengthPercent,
      prompt: analytics.varianceDecomposition.promptPercent,
      residual: analytics.varianceDecomposition.residualPercent,
    },
    timeSeries,
  };
}

// =============================================================================
// MARKDOWN SUMMARY
// =============================================================================

export async function generateMarkdownSummary(experimentId: string): Promise<string> {
  const data = await exportVisualizationData(experimentId);
  const analytics = await computeExperimentAnalytics(experimentId);

  const lines: string[] = [];

  // Title
  lines.push(`# ${data.experiment.name}`);
  lines.push('');

  // Description
  if (data.experiment.description) {
    lines.push(`> ${data.experiment.description}`);
    lines.push('');
  }

  // Summary stats
  lines.push('## Summary Statistics');
  lines.push('');
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Total Samples | ${data.summary.totalSamples.toLocaleString()} |`);
  lines.push(`| Valid Samples | ${data.summary.validSamples.toLocaleString()} |`);
  lines.push(`| Invalid Rate | ${(data.summary.invalidRate * 100).toFixed(1)}% |`);
  lines.push(`| Models Tested | ${data.summary.models.length} |`);
  lines.push(`| Temperatures | ${data.summary.temperatures.join(', ')} |`);
  lines.push('');

  // Model fingerprints
  lines.push('## Model Personality Fingerprints');
  lines.push('');

  for (const fp of data.fingerprints) {
    lines.push(`### ${fp.model.split('/').pop()}`);
    lines.push('');
    lines.push(`Provider: ${fp.provider} | Samples: ${fp.sampleCount}`);
    lines.push('');
    lines.push('| Dimension | Mean | Std Dev |');
    lines.push('|-----------|------|---------|');

    for (const dim of DIMENSIONS) {
      const d = fp.dimensions[dim];
      lines.push(`| ${dim} | ${d.mean.toFixed(1)} | ${d.std.toFixed(1)} |`);
    }
    lines.push('');
  }

  // Variance decomposition
  lines.push('## Variance Decomposition');
  lines.push('');
  lines.push('What factors contribute most to personality variation?');
  lines.push('');
  lines.push('| Factor | Variance Explained |');
  lines.push('|--------|-------------------|');
  lines.push(`| Model Choice | ${data.variance.model.toFixed(1)}% |`);
  lines.push(`| Temperature | ${data.variance.temperature.toFixed(1)}% |`);
  lines.push(`| System Prompt | ${data.variance.systemPrompt.toFixed(1)}% |`);
  lines.push(`| Context Length | ${data.variance.contextLength.toFixed(1)}% |`);
  lines.push(`| Prompt Content | ${data.variance.prompt.toFixed(1)}% |`);
  lines.push(`| Residual | ${data.variance.residual.toFixed(1)}% |`);
  lines.push('');

  // Model comparisons
  if (data.comparisons.length > 0) {
    lines.push('## Model Comparisons');
    lines.push('');

    for (const comp of data.comparisons) {
      lines.push(
        `### ${comp.modelA.split('/').pop()} vs ${comp.modelB.split('/').pop()}`
      );
      lines.push('');
      lines.push(`Cosine Similarity: **${(comp.similarity * 100).toFixed(1)}%**`);
      lines.push('');

      const significantDeltas = DIMENSIONS.filter(
        (d) => Math.abs(comp.deltas[d]) > 5
      );
      if (significantDeltas.length > 0) {
        lines.push('Notable differences:');
        for (const dim of significantDeltas) {
          const delta = comp.deltas[dim];
          lines.push(`- **${dim}**: ${delta > 0 ? '+' : ''}${delta.toFixed(1)}`);
        }
        lines.push('');
      }
    }
  }

  // Key findings
  lines.push('## Key Findings');
  lines.push('');

  // Auto-generate insights based on data
  if (data.variance.model > 30) {
    lines.push(
      `1. **Model choice is highly influential**: ${data.variance.model.toFixed(1)}% of personality variance comes from model selection. Each model has a distinct "personality fingerprint."`
    );
    lines.push('');
  }

  if (data.variance.temperature > 15) {
    lines.push(
      `2. **Temperature affects stability**: ${data.variance.temperature.toFixed(1)}% of variance is explained by temperature settings. Higher temperatures lead to more variable personalities.`
    );
    lines.push('');
  }

  if (data.variance.residual > 40) {
    lines.push(
      `3. **Inherent instability**: ${data.variance.residual.toFixed(1)}% of variance is unexplained, suggesting significant inherent personality instability in LLM responses.`
    );
    lines.push('');
  }

  // Footer
  lines.push('---');
  lines.push('');
  lines.push(`*Generated by Lindr Research on ${new Date().toLocaleDateString()}*`);

  return lines.join('\n');
}

// =============================================================================
// EXPORT API ROUTE HANDLER
// =============================================================================

export interface ExportResult {
  csv?: string;
  json?: VisualizationData;
  markdown?: string;
}

export async function exportExperiment(
  experimentId: string,
  formats: ('csv' | 'json' | 'markdown')[]
): Promise<ExportResult> {
  const result: ExportResult = {};

  if (formats.includes('csv')) {
    result.csv = await exportToCSV(experimentId, {
      includeResponseContent: true,
      includeSignalBreakdown: true,
    });
  }

  if (formats.includes('json')) {
    result.json = await exportVisualizationData(experimentId);
  }

  if (formats.includes('markdown')) {
    result.markdown = await generateMarkdownSummary(experimentId);
  }

  return result;
}
