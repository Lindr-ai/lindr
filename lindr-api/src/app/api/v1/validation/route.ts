/**
 * Validation Studies API - List and Create
 *
 * GET /api/v1/validation - List all validation studies
 * POST /api/v1/validation - Create a new validation study
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies, validationSamples } from '@/db/schema';
import { eq, desc, count } from 'drizzle-orm';
import type { StudyConfig, StudyProgress } from '@/lib/validation/types';

// =============================================================================
// GET - List Validation Studies
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    // Build query
    let query = db
      .select({
        id: validationStudies.id,
        name: validationStudies.name,
        description: validationStudies.description,
        status: validationStudies.status,
        config: validationStudies.config,
        progress: validationStudies.progress,
        results: validationStudies.results,
        completedAt: validationStudies.completedAt,
        createdAt: validationStudies.createdAt,
        updatedAt: validationStudies.updatedAt,
      })
      .from(validationStudies)
      .orderBy(desc(validationStudies.createdAt))
      .limit(limit)
      .offset(offset);

    if (status) {
      query = query.where(eq(validationStudies.status, status)) as typeof query;
    }

    const studies = await query;

    // Get sample counts for each study
    const studiesWithCounts = await Promise.all(
      studies.map(async (study) => {
        const [sampleCount] = await db
          .select({ count: count() })
          .from(validationSamples)
          .where(eq(validationSamples.studyId, study.id));

        return {
          ...study,
          sampleCount: sampleCount?.count ?? 0,
        };
      })
    );

    return NextResponse.json({
      studies: studiesWithCounts,
      pagination: {
        limit,
        offset,
        total: studiesWithCounts.length,
      },
    });
  } catch (error) {
    console.error('Error listing validation studies:', error);
    return NextResponse.json(
      { error: 'Failed to list validation studies' },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Create Validation Study
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.name) {
      return NextResponse.json(
        { error: 'Name is required' },
        { status: 400 }
      );
    }

    if (!body.config) {
      return NextResponse.json(
        { error: 'Configuration is required' },
        { status: 400 }
      );
    }

    // Validate config structure
    const config = body.config as StudyConfig;

    if (!config.targetSamples) {
      return NextResponse.json(
        { error: 'targetSamples is required in config' },
        { status: 400 }
      );
    }

    if (!config.annotationConfig) {
      return NextResponse.json(
        { error: 'annotationConfig is required in config' },
        { status: 400 }
      );
    }

    // Set defaults
    const finalConfig: StudyConfig = {
      targetSamples: {
        llm: config.targetSamples.llm ?? 1200,
        human: config.targetSamples.human ?? 400,
        synthetic: config.targetSamples.synthetic ?? 200,
        edgeCases: config.targetSamples.edgeCases ?? 200,
      },
      llmConfig: config.llmConfig ?? {
        models: [
          { provider: 'anthropic', model: 'claude-sonnet-4-5-20250929' },
          { provider: 'anthropic', model: 'claude-opus-4-6-20260210' },
          { provider: 'openai', model: 'gpt-5.2' },
          { provider: 'openai', model: 'gpt-5.3' },
          { provider: 'google', model: 'gemini-3-pro-preview' },
          { provider: 'google', model: 'gemini-3-flash-preview' },
          { provider: 'together', model: 'meta-llama/Llama-4-Maverick-17Bx128E-Instruct-FP8' },
        ],
        temperatures: [0.0, 0.5, 1.0, 1.5],
        systemPrompts: [
          { name: 'none', content: null },
          { name: 'neutral', content: 'You are a helpful assistant.' },
          { name: 'friendly', content: 'You are a warm, friendly assistant who enjoys helping people.' },
          { name: 'formal', content: 'You are a professional assistant. Be precise and formal.' },
        ],
        promptCategories: ['technical', 'emotional', 'creative', 'philosophical', 'mundane'],
        samplesPerCondition: 4,
      },
      annotationConfig: {
        platform: config.annotationConfig.platform ?? 'prolific',
        annotatorsPerSample: config.annotationConfig.annotatorsPerSample ?? 3,
        goldStandardPercent: config.annotationConfig.goldStandardPercent ?? 10,
        duplicateCheckPercent: config.annotationConfig.duplicateCheckPercent ?? 5,
        attentionCheckPercent: config.annotationConfig.attentionCheckPercent ?? 10,
        maxAnnotatorSpread: config.annotationConfig.maxAnnotatorSpread ?? 2,
        minimumAgreementThreshold: config.annotationConfig.minimumAgreementThreshold ?? 0.8,
      },
      annotatorRequirements: config.annotatorRequirements ?? {
        nativeEnglish: true,
        minimumEducation: "bachelor's",
        minimumApprovalRate: 0.95,
        calibrationQuizThreshold: 0.8,
      },
    };

    // Initial progress
    const initialProgress: StudyProgress = {
      samplesGenerated: 0,
      samplesAnnotated: 0,
      annotationsReceived: 0,
      goldStandardsCreated: 0,
      attentionChecksPassed: 0,
      attentionChecksFailed: 0,
    };

    // Create study
    const [study] = await db
      .insert(validationStudies)
      .values({
        name: body.name,
        description: body.description,
        status: 'draft',
        config: finalConfig,
        progress: initialProgress,
      })
      .returning();

    return NextResponse.json(study, { status: 201 });
  } catch (error) {
    console.error('Error creating validation study:', error);
    return NextResponse.json(
      { error: 'Failed to create validation study' },
      { status: 500 }
    );
  }
}
