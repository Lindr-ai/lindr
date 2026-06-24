/**
 * Validation Export API
 *
 * GET /api/v1/validation/[id]/export - Export validation results
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies } from '@/db/schema';
import { eq } from 'drizzle-orm';
import {
  generateValidationResults,
  generateMarkdownReport,
  generateConvergentValidityTable,
  generateICCTable,
  generateCorrelationMatrixLatex,
  exportCorrelationMatrixCSV,
  exportSampleDataCSV,
  exportResultsJSON,
  extractScoresMatrix,
  computeCorrelationMatrix,
} from '@/lib/validation';
import { DIMENSIONS } from '@/lib/analysis/types';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// =============================================================================
// GET - Export Results
// =============================================================================

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') ?? 'markdown';

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    switch (format) {
      case 'markdown': {
        const report = await generateMarkdownReport(id);
        return new NextResponse(report, {
          headers: {
            'Content-Type': 'text/markdown',
            'Content-Disposition': `attachment; filename="validation_report_${id}.md"`,
          },
        });
      }

      case 'latex': {
        const section = searchParams.get('section') ?? 'all';
        const results = await generateValidationResults(id);
        const scoresMatrix = await extractScoresMatrix(id, 'lindr');
        const { matrix } = computeCorrelationMatrix(scoresMatrix);

        let latex = '';

        if (section === 'all' || section === 'convergent') {
          latex += generateConvergentValidityTable(results, {
            caption: 'Convergent Validity: Human-Lindr Correlations',
            label: 'tab:convergent',
          });
          latex += '\n\n';
        }

        if (section === 'all' || section === 'icc') {
          latex += generateICCTable(results, {
            caption: 'Test-Retest Reliability: ICC(2,1)',
            label: 'tab:icc',
          });
          latex += '\n\n';
        }

        if (section === 'all' || section === 'correlation') {
          latex += generateCorrelationMatrixLatex(matrix, DIMENSIONS as unknown as typeof DIMENSIONS, {
            caption: 'Inter-Dimension Correlation Matrix',
            label: 'tab:corr-matrix',
          });
        }

        return new NextResponse(latex, {
          headers: {
            'Content-Type': 'text/x-latex',
            'Content-Disposition': `attachment; filename="validation_tables_${id}.tex"`,
          },
        });
      }

      case 'json': {
        const json = await exportResultsJSON(id);
        return new NextResponse(json, {
          headers: {
            'Content-Type': 'application/json',
            'Content-Disposition': `attachment; filename="validation_results_${id}.json"`,
          },
        });
      }

      case 'csv': {
        const csvType = searchParams.get('type') ?? 'samples';

        if (csvType === 'correlation') {
          const scoresMatrix = await extractScoresMatrix(id, 'lindr');
          const { matrix } = computeCorrelationMatrix(scoresMatrix);
          const csv = exportCorrelationMatrixCSV(matrix, DIMENSIONS as unknown as typeof DIMENSIONS);

          return new NextResponse(csv, {
            headers: {
              'Content-Type': 'text/csv',
              'Content-Disposition': `attachment; filename="correlation_matrix_${id}.csv"`,
            },
          });
        } else {
          const csv = await exportSampleDataCSV(id);
          return new NextResponse(csv, {
            headers: {
              'Content-Type': 'text/csv',
              'Content-Disposition': `attachment; filename="sample_data_${id}.csv"`,
            },
          });
        }
      }

      case 'all': {
        // Return all formats as a JSON bundle
        const results = await generateValidationResults(id);
        const markdown = await generateMarkdownReport(id);
        const json = await exportResultsJSON(id);
        const sampleCSV = await exportSampleDataCSV(id);

        const scoresMatrix = await extractScoresMatrix(id, 'lindr');
        const { matrix } = computeCorrelationMatrix(scoresMatrix);
        const correlationCSV = exportCorrelationMatrixCSV(matrix, DIMENSIONS as unknown as typeof DIMENSIONS);

        const latex = [
          generateConvergentValidityTable(results),
          generateICCTable(results),
          generateCorrelationMatrixLatex(matrix, DIMENSIONS as unknown as typeof DIMENSIONS),
        ].join('\n\n');

        return NextResponse.json({
          formats: {
            markdown,
            latex,
            json: JSON.parse(json),
            sampleCSV,
            correlationCSV,
          },
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown format: ${format}. Supported: markdown, latex, json, csv, all` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Error exporting results:', error);
    return NextResponse.json(
      { error: 'Failed to export results' },
      { status: 500 }
    );
  }
}
