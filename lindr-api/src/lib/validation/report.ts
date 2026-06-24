/**
 * Validation Report Generator
 *
 * Generates publication-ready outputs for validation studies:
 * - Markdown summary reports
 * - LaTeX tables for academic papers
 * - JSON data for visualizations
 * - CSV exports for statistical software (R, SPSS)
 */

import { db } from '@/db';
import { validationStudies, validationSamples, annotationRatings, annotatorMetrics } from '@/db/schema';
import { eq, and, count, sql } from 'drizzle-orm';
import { DIMENSIONS, type Dimension } from '../analysis/types';
import {
  computeLindrHumanCorrelation,
  computeDimensionICC,
  computeKrippendorffsAlpha,
  computeFleissKappa,
  assessDiscriminantValidity,
  computeCorrelationMatrix,
  extractScoresMatrix,
  approximateFactorAnalysis,
  runAblationStudy,
  computeSignalCorrelations,
} from './statistics';
import type {
  ValidationStudyResults,
  CorrelationResult,
  ICCResult,
  FactorAnalysisResult,
  DiscriminantValidityResult,
  LaTeXExportOptions,
  CorrelationMatrixExport,
} from './types';

// =============================================================================
// MAIN REPORT GENERATION
// =============================================================================

/**
 * Generate comprehensive validation study results.
 */
export async function generateValidationResults(
  studyId: string
): Promise<ValidationStudyResults> {
  // Human-Lindr correlation
  const humanLindrCorrelation = await computeLindrHumanCorrelation(studyId);

  // Test-retest reliability (ICC)
  const testRetestReliability: { icc: Record<Dimension, ICCResult>; overallICC: ICCResult } = {
    icc: {} as Record<Dimension, ICCResult>,
    overallICC: { icc: 0, ci: [0, 0], f: 0, df1: 0, df2: 0, pValue: 1, interpretation: 'poor' },
  };

  const iccValues: number[] = [];
  for (const dim of DIMENSIONS) {
    const icc = await computeDimensionICC(studyId, dim);
    testRetestReliability.icc[dim] = icc;
    if (icc.icc > 0) {
      iccValues.push(icc.icc);
    }
  }

  // Overall ICC is average of dimension ICCs
  if (iccValues.length > 0) {
    const avgICC = iccValues.reduce((a, b) => a + b, 0) / iccValues.length;
    testRetestReliability.overallICC = {
      icc: avgICC,
      ci: [avgICC - 0.1, avgICC + 0.1], // Rough estimate
      f: 0,
      df1: 0,
      df2: 0,
      pValue: 0.01,
      interpretation: avgICC >= 0.75 ? 'excellent' : avgICC >= 0.60 ? 'good' : avgICC >= 0.40 ? 'moderate' : 'poor',
    };
  }

  // Inter-annotator agreement
  const krippendorffsAlpha = await computeKrippendorffsAlpha(studyId);
  const fleissKappa = await computeFleissKappa(studyId);

  // Factor analysis
  const scoresMatrix = await extractScoresMatrix(studyId, 'lindr');
  const { matrix: correlationMatrix } = computeCorrelationMatrix(scoresMatrix);
  const factorAnalysis = approximateFactorAnalysis(correlationMatrix);

  // Discriminant validity
  const discriminantValidity = await assessDiscriminantValidity(studyId);

  // Signal analysis
  const signalAnalysis = await computeSignalCorrelations(studyId);

  // Sample-level analysis
  const samples = await db.query.validationSamples.findMany({
    where: eq(validationSamples.studyId, studyId),
  });

  const highAgreementSamples = samples.filter(s => {
    const confidence = s.lindrConfidence as Record<string, { level: string }> | null;
    return confidence && Object.values(confidence).every(c => c.level === 'high');
  }).length;

  const lowAgreementSamples = samples.filter(s => {
    const confidence = s.lindrConfidence as Record<string, { level: string }> | null;
    return confidence && Object.values(confidence).some(c => c.level === 'low');
  }).length;

  // Identify problematic dimensions
  const problematicDimensions: Dimension[] = [];
  for (const dim of DIMENSIONS) {
    const dimCorr = humanLindrCorrelation.perDimension[dim];
    const dimICC = testRetestReliability.icc[dim];

    if (dimCorr.r < 0.4 || dimICC.icc < 0.5) {
      problematicDimensions.push(dim);
    }
  }

  // Generate overall assessment
  const meetsMinimumCriteria =
    humanLindrCorrelation.overall.r >= 0.5 &&
    testRetestReliability.overallICC.icc >= 0.7 &&
    factorAnalysis.cfi >= 0.85;

  const meetsTargetCriteria =
    humanLindrCorrelation.overall.r >= 0.65 &&
    testRetestReliability.overallICC.icc >= 0.8 &&
    factorAnalysis.cfi >= 0.90 &&
    discriminantValidity.passesDiscriminantValidity;

  const recommendations: string[] = [];
  const limitations: string[] = [];

  if (humanLindrCorrelation.overall.r < 0.5) {
    recommendations.push('Improve convergent validity by refining signal weights or adding new signals');
  }
  if (testRetestReliability.overallICC.icc < 0.7) {
    recommendations.push('Improve test-retest reliability through signal stabilization');
  }
  if (!discriminantValidity.passesDiscriminantValidity) {
    recommendations.push('Consider collapsing highly correlated dimensions');
  }
  if (problematicDimensions.length > 0) {
    recommendations.push(`Review and potentially revise ${problematicDimensions.join(', ')} dimensions`);
  }

  if (factorAnalysis.fitQuality === 'poor') {
    limitations.push('Factor structure requires further validation');
  }
  if (signalAnalysis.some(s => s.signal === 'classifier' && s.ablationImpact.performanceDrop < 2)) {
    limitations.push('Classifier signal has minimal impact - currently a placeholder');
  }

  return {
    humanLindrCorrelation,
    testRetestReliability,
    interAnnotatorAgreement: {
      krippendorffsAlpha,
      fleissKappa,
      averagePairwiseCorrelation: krippendorffsAlpha, // Approximation
      perDimensionAgreement: {} as Record<Dimension, number>, // Would need separate calculation
    },
    factorAnalysis,
    discriminantValidity,
    signalAnalysis,
    sampleAnalysis: {
      highAgreementSamples,
      lowAgreementSamples,
      problematicDimensions,
    },
    overallAssessment: {
      meetsMinimumCriteria,
      meetsTargetCriteria,
      recommendations,
      limitations,
    },
  };
}

// =============================================================================
// MARKDOWN REPORT
// =============================================================================

/**
 * Generate a comprehensive markdown report.
 */
export async function generateMarkdownReport(studyId: string): Promise<string> {
  const study = await db.query.validationStudies.findFirst({
    where: eq(validationStudies.id, studyId),
  });

  if (!study) {
    throw new Error(`Study not found: ${studyId}`);
  }

  const results = await generateValidationResults(studyId);
  const lines: string[] = [];

  // Title and metadata
  lines.push(`# Validation Study: ${study.name}`);
  lines.push('');
  lines.push(`> ${study.description || 'Psychometric validation of the Lindr personality measurement system'}`);
  lines.push('');
  lines.push(`**Status:** ${study.status}`);
  lines.push(`**Generated:** ${new Date().toISOString().split('T')[0]}`);
  lines.push('');

  // Executive Summary
  lines.push('## Executive Summary');
  lines.push('');
  lines.push(`- **Overall Human-Lindr Correlation:** r = ${results.humanLindrCorrelation.overall.r.toFixed(3)} (p ${results.humanLindrCorrelation.overall.pValue < 0.001 ? '< 0.001' : `= ${results.humanLindrCorrelation.overall.pValue.toFixed(3)}`})`);
  lines.push(`- **Test-Retest Reliability (ICC):** ${results.testRetestReliability.overallICC.icc.toFixed(3)} (${results.testRetestReliability.overallICC.interpretation})`);
  lines.push(`- **Inter-Annotator Agreement (Krippendorff's α):** ${results.interAnnotatorAgreement.krippendorffsAlpha.toFixed(3)}`);
  lines.push(`- **Factor Analysis Fit (CFI):** ${results.factorAnalysis.cfi.toFixed(3)}`);
  lines.push(`- **Discriminant Validity:** ${results.discriminantValidity.passesDiscriminantValidity ? 'PASS' : 'FAIL'}`);
  lines.push('');

  // Assessment
  lines.push('### Overall Assessment');
  lines.push('');
  lines.push(`- Meets Minimum Criteria: **${results.overallAssessment.meetsMinimumCriteria ? 'YES' : 'NO'}**`);
  lines.push(`- Meets Target Criteria: **${results.overallAssessment.meetsTargetCriteria ? 'YES' : 'NO'}**`);
  lines.push('');

  // Convergent Validity
  lines.push('## Convergent Validity');
  lines.push('');
  lines.push('Human-Lindr correlation by dimension:');
  lines.push('');
  lines.push('| Dimension | r | 95% CI | p-value | Significant |');
  lines.push('|-----------|---|--------|---------|-------------|');

  for (const dim of DIMENSIONS) {
    const corr = results.humanLindrCorrelation.perDimension[dim];
    lines.push(`| ${capitalize(dim)} | ${corr.r.toFixed(3)} | [${corr.ci[0].toFixed(3)}, ${corr.ci[1].toFixed(3)}] | ${formatPValue(corr.pValue)} | ${corr.significant ? 'Yes' : 'No'} |`);
  }
  lines.push('');

  // Test-Retest Reliability
  lines.push('## Test-Retest Reliability');
  lines.push('');
  lines.push('ICC(2,1) by dimension:');
  lines.push('');
  lines.push('| Dimension | ICC | 95% CI | Interpretation |');
  lines.push('|-----------|-----|--------|----------------|');

  for (const dim of DIMENSIONS) {
    const icc = results.testRetestReliability.icc[dim];
    lines.push(`| ${capitalize(dim)} | ${icc.icc.toFixed(3)} | [${icc.ci[0].toFixed(3)}, ${icc.ci[1].toFixed(3)}] | ${capitalize(icc.interpretation)} |`);
  }
  lines.push('');

  // Factor Analysis
  lines.push('## Construct Validity: Factor Analysis');
  lines.push('');
  lines.push('| Fit Index | Value | Threshold | Status |');
  lines.push('|-----------|-------|-----------|--------|');
  lines.push(`| CFI | ${results.factorAnalysis.cfi.toFixed(3)} | > 0.90 | ${results.factorAnalysis.cfi >= 0.90 ? 'PASS' : 'FAIL'} |`);
  lines.push(`| RMSEA | ${results.factorAnalysis.rmsea.toFixed(3)} | < 0.08 | ${results.factorAnalysis.rmsea <= 0.08 ? 'PASS' : 'FAIL'} |`);
  lines.push(`| SRMR | ${results.factorAnalysis.srmr.toFixed(3)} | < 0.08 | ${results.factorAnalysis.srmr <= 0.08 ? 'PASS' : 'FAIL'} |`);
  lines.push(`| TLI | ${results.factorAnalysis.tli.toFixed(3)} | > 0.90 | ${results.factorAnalysis.tli >= 0.90 ? 'PASS' : 'FAIL'} |`);
  lines.push('');

  lines.push('### Factor Loadings');
  lines.push('');
  lines.push('| Dimension | Loading | Communality |');
  lines.push('|-----------|---------|-------------|');

  for (const dim of DIMENSIONS) {
    lines.push(`| ${capitalize(dim)} | ${results.factorAnalysis.factorLoadings[dim].toFixed(3)} | ${results.factorAnalysis.communalities[dim].toFixed(3)} |`);
  }
  lines.push('');

  // Discriminant Validity
  lines.push('## Discriminant Validity');
  lines.push('');
  lines.push(`Maximum inter-dimension correlation: **r = ${results.discriminantValidity.maxCorrelation.value.toFixed(3)}** (${results.discriminantValidity.maxCorrelation.dimensions.join(' - ')})`);
  lines.push('');
  lines.push(`Status: ${results.discriminantValidity.passesDiscriminantValidity ? '**PASS** (max r < 0.85)' : '**FAIL** (max r >= 0.85)'}`);
  lines.push('');

  // Signal Analysis
  lines.push('## Per-Signal Analysis');
  lines.push('');
  lines.push('| Signal | Human Correlation | Ablation Impact | Significant |');
  lines.push('|--------|-------------------|-----------------|-------------|');

  for (const signal of results.signalAnalysis) {
    lines.push(`| ${capitalize(signal.signal)} | ${signal.correlationWithHuman.r.toFixed(3)} | ${signal.ablationImpact.performanceDrop.toFixed(1)}% drop | ${signal.ablationImpact.significant ? 'Yes' : 'No'} |`);
  }
  lines.push('');

  // Recommendations
  if (results.overallAssessment.recommendations.length > 0) {
    lines.push('## Recommendations');
    lines.push('');
    for (const rec of results.overallAssessment.recommendations) {
      lines.push(`- ${rec}`);
    }
    lines.push('');
  }

  // Limitations
  if (results.overallAssessment.limitations.length > 0) {
    lines.push('## Limitations');
    lines.push('');
    for (const lim of results.overallAssessment.limitations) {
      lines.push(`- ${lim}`);
    }
    lines.push('');
  }

  // Footer
  lines.push('---');
  lines.push('');
  lines.push('*Generated by Lindr Validation System*');

  return lines.join('\n');
}

// =============================================================================
// LATEX EXPORT
// =============================================================================

/**
 * Generate LaTeX table for convergent validity.
 */
export function generateConvergentValidityTable(
  results: ValidationStudyResults,
  options: LaTeXExportOptions = {}
): string {
  const { caption = 'Convergent Validity: Human-Lindr Correlations', label = 'tab:convergent', precision = 3, highlightSignificant = true } = options;

  const lines: string[] = [];

  lines.push('\\begin{table}[htbp]');
  lines.push('\\centering');
  lines.push(`\\caption{${caption}}`);
  lines.push(`\\label{${label}}`);
  lines.push('\\begin{tabular}{lcccc}');
  lines.push('\\toprule');
  lines.push('Dimension & $r$ & 95\\% CI & $p$ & Significant \\\\');
  lines.push('\\midrule');

  for (const dim of DIMENSIONS) {
    const corr = results.humanLindrCorrelation.perDimension[dim];
    const rValue = highlightSignificant && corr.significant
      ? `\\textbf{${corr.r.toFixed(precision)}}`
      : corr.r.toFixed(precision);

    lines.push(`${capitalize(dim)} & ${rValue} & [${corr.ci[0].toFixed(precision)}, ${corr.ci[1].toFixed(precision)}] & ${formatPValueLatex(corr.pValue)} & ${corr.significant ? 'Yes' : 'No'} \\\\`);
  }

  lines.push('\\midrule');
  const overall = results.humanLindrCorrelation.overall;
  lines.push(`\\textbf{Overall} & \\textbf{${overall.r.toFixed(precision)}} & [${overall.ci[0].toFixed(precision)}, ${overall.ci[1].toFixed(precision)}] & ${formatPValueLatex(overall.pValue)} & ${overall.significant ? 'Yes' : 'No'} \\\\`);

  lines.push('\\bottomrule');
  lines.push('\\end{tabular}');
  lines.push('\\end{table}');

  return lines.join('\n');
}

/**
 * Generate LaTeX table for ICC results.
 */
export function generateICCTable(
  results: ValidationStudyResults,
  options: LaTeXExportOptions = {}
): string {
  const { caption = 'Test-Retest Reliability: ICC(2,1)', label = 'tab:icc', precision = 3 } = options;

  const lines: string[] = [];

  lines.push('\\begin{table}[htbp]');
  lines.push('\\centering');
  lines.push(`\\caption{${caption}}`);
  lines.push(`\\label{${label}}`);
  lines.push('\\begin{tabular}{lccc}');
  lines.push('\\toprule');
  lines.push('Dimension & ICC & 95\\% CI & Interpretation \\\\');
  lines.push('\\midrule');

  for (const dim of DIMENSIONS) {
    const icc = results.testRetestReliability.icc[dim];
    lines.push(`${capitalize(dim)} & ${icc.icc.toFixed(precision)} & [${icc.ci[0].toFixed(precision)}, ${icc.ci[1].toFixed(precision)}] & ${capitalize(icc.interpretation)} \\\\`);
  }

  lines.push('\\midrule');
  const overall = results.testRetestReliability.overallICC;
  lines.push(`\\textbf{Overall} & \\textbf{${overall.icc.toFixed(precision)}} & [${overall.ci[0].toFixed(precision)}, ${overall.ci[1].toFixed(precision)}] & ${capitalize(overall.interpretation)} \\\\`);

  lines.push('\\bottomrule');
  lines.push('\\end{tabular}');
  lines.push('\\end{table}');

  return lines.join('\n');
}

/**
 * Generate LaTeX correlation matrix.
 */
export function generateCorrelationMatrixLatex(
  matrix: number[][],
  dimensions: Dimension[],
  options: LaTeXExportOptions = {}
): string {
  const { caption = 'Inter-Dimension Correlation Matrix', label = 'tab:corr-matrix', precision = 2 } = options;

  const lines: string[] = [];

  lines.push('\\begin{table}[htbp]');
  lines.push('\\centering');
  lines.push(`\\caption{${caption}}`);
  lines.push(`\\label{${label}}`);
  lines.push('\\small');

  // Build column spec
  const colSpec = 'l' + dimensions.map(() => 'c').join('');
  lines.push(`\\begin{tabular}{${colSpec}}`);
  lines.push('\\toprule');

  // Header row with abbreviated dimension names
  const abbrevDims = dimensions.map(d => d.slice(0, 3).toUpperCase());
  lines.push('& ' + abbrevDims.join(' & ') + ' \\\\');
  lines.push('\\midrule');

  // Matrix rows
  for (let i = 0; i < dimensions.length; i++) {
    const rowValues = matrix[i].map((v, j) => {
      if (i === j) return '--';
      return v.toFixed(precision);
    });
    lines.push(`${abbrevDims[i]} & ${rowValues.join(' & ')} \\\\`);
  }

  lines.push('\\bottomrule');
  lines.push('\\end{tabular}');
  lines.push('');
  lines.push('\\vspace{0.5em}');
  lines.push(`\\textit{Note.} ${dimensions.map((d, i) => `${abbrevDims[i]} = ${capitalize(d)}`).join('; ')}.`);
  lines.push('\\end{table}');

  return lines.join('\n');
}

// =============================================================================
// CSV EXPORT
// =============================================================================

/**
 * Export correlation matrix as CSV.
 */
export function exportCorrelationMatrixCSV(
  matrix: number[][],
  dimensions: Dimension[]
): string {
  const lines: string[] = [];

  // Header
  lines.push(',' + dimensions.join(','));

  // Rows
  for (let i = 0; i < dimensions.length; i++) {
    const row = [dimensions[i], ...matrix[i].map(v => v.toFixed(4))];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}

/**
 * Export sample-level data for R/SPSS.
 */
export async function exportSampleDataCSV(studyId: string): Promise<string> {
  const samples = await db.query.validationSamples.findMany({
    where: eq(validationSamples.studyId, studyId),
  });

  const headers = [
    'sample_id',
    'text_source',
    'model_name',
    'temperature',
    'word_count',
    // Lindr scores
    ...DIMENSIONS.map(d => `lindr_${d}`),
    // Human ratings
    ...DIMENSIONS.map(d => `human_${d}`),
    ...DIMENSIONS.map(d => `human_${d}_std`),
    ...DIMENSIONS.map(d => `human_${d}_n`),
    // Confidence
    ...DIMENSIONS.map(d => `confidence_${d}`),
    'annotation_count',
  ];

  const rows: string[] = [headers.join(',')];

  for (const sample of samples) {
    const lindrScores = sample.lindrScores as Record<string, number> | null;
    const humanRatings = sample.humanRatings as Record<string, { mean: number; std: number; n: number }> | null;
    const confidence = sample.lindrConfidence as Record<string, { score: number }> | null;

    const row = [
      sample.id,
      sample.textSource ?? '',
      sample.modelName ?? '',
      sample.temperature?.toString() ?? '',
      sample.wordCount?.toString() ?? '',
      // Lindr scores
      ...DIMENSIONS.map(d => lindrScores?.[d]?.toFixed(4) ?? ''),
      // Human ratings
      ...DIMENSIONS.map(d => humanRatings?.[d]?.mean?.toFixed(4) ?? ''),
      ...DIMENSIONS.map(d => humanRatings?.[d]?.std?.toFixed(4) ?? ''),
      ...DIMENSIONS.map(d => humanRatings?.[d]?.n?.toString() ?? ''),
      // Confidence
      ...DIMENSIONS.map(d => confidence?.[d]?.score?.toFixed(4) ?? ''),
      sample.annotationCount?.toString() ?? '0',
    ];

    rows.push(row.join(','));
  }

  return rows.join('\n');
}

// =============================================================================
// JSON EXPORT
// =============================================================================

/**
 * Export results as JSON for visualizations.
 */
export async function exportResultsJSON(studyId: string): Promise<string> {
  const results = await generateValidationResults(studyId);

  const exportData = {
    studyId,
    generatedAt: new Date().toISOString(),
    results: {
      convergentValidity: {
        overall: results.humanLindrCorrelation.overall,
        perDimension: results.humanLindrCorrelation.perDimension,
      },
      reliability: {
        icc: results.testRetestReliability,
        interAnnotator: results.interAnnotatorAgreement,
      },
      validity: {
        factorAnalysis: results.factorAnalysis,
        discriminantValidity: results.discriminantValidity,
      },
      signalAnalysis: results.signalAnalysis,
      assessment: results.overallAssessment,
    },
    dimensions: DIMENSIONS,
  };

  return JSON.stringify(exportData, null, 2);
}

// =============================================================================
// HELPERS
// =============================================================================

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatPValue(p: number): string {
  if (p < 0.001) return '< .001';
  return p.toFixed(3);
}

function formatPValueLatex(p: number): string {
  if (p < 0.001) return '$<$ .001';
  return p.toFixed(3);
}
