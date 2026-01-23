import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { organizations, apiKeys, monitors } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { generateApiKey } from '@/lib/api-keys';

// Step 1: Create API Key
const step1Schema = z.object({
  apiKeyName: z.string().min(1).max(100).default('Quick Start Key'),
});

// Step 2: Connect Provider
const step2Schema = z.object({
  providerType: z.enum(['openai', 'anthropic', 'google', 'azure', 'meta', 'mistral', 'cohere', 'huggingface', 'self-hosted']),
  providerApiKey: z.string().min(1),
  model: z.string().max(200).optional(),
  endpointUrl: z.string().url().optional(),
});

// Code snippet generators
function generateCodeSnippets(lindrApiKey: string, monitorId: string, model?: string) {
  const modelName = model || 'gpt-4';

  return {
    python: `from openai import OpenAI

client = OpenAI(
    api_key="${lindrApiKey}",
    base_url="https://gateway.lindr.io/v1"
)

response = client.chat.completions.create(
    model="${modelName}",
    messages=[{"role": "user", "content": "Hello!"}],
    extra_headers={"X-Lindr-Monitor-Id": "${monitorId}"}
)

print(response.choices[0].message.content)`,

    javascript: `import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: '${lindrApiKey}',
  baseURL: 'https://gateway.lindr.io/v1',
});

const response = await client.chat.completions.create({
  model: '${modelName}',
  messages: [{ role: 'user', content: 'Hello!' }],
}, {
  headers: { 'X-Lindr-Monitor-Id': '${monitorId}' }
});

console.log(response.choices[0].message.content);`,

    curl: `curl https://gateway.lindr.io/v1/chat/completions \\
  -H "Authorization: Bearer ${lindrApiKey}" \\
  -H "X-Lindr-Monitor-Id: ${monitorId}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelName}",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`,
  };
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ step: string }> }
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { step } = await params;
    const stepNum = parseInt(step, 10);

    if (![1, 2, 3].includes(stepNum)) {
      return NextResponse.json(
        { error: 'Invalid step. Must be 1, 2, or 3.' },
        { status: 400 }
      );
    }

    // Get current org and onboarding state
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const currentOnboarding = org.settings?.onboarding || {
      status: 'not_started' as const,
      currentStep: 1 as const,
      completedSteps: [],
    };

    const body = await request.json().catch(() => ({}));

    // Handle each step
    if (stepNum === 1) {
      // Step 1: Create API Key
      const validated = step1Schema.parse(body);

      // Generate the API key
      const { key, hash, prefix, lastFour } = await generateApiKey('prod');
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

      const [newKey] = await db
        .insert(apiKeys)
        .values({
          orgId,
          name: validated.apiKeyName,
          keyHash: hash,
          keyPrefix: prefix,
          keyLastFour: lastFour,
          scopes: ['gateway', 'read'],
          expiresAt,
        })
        .returning();

      // Update onboarding state
      const updatedOnboarding = {
        ...currentOnboarding,
        status: 'in_progress' as const,
        currentStep: 2 as const,
        completedSteps: [...new Set([...currentOnboarding.completedSteps, 1])],
        startedAt: currentOnboarding.startedAt || new Date().toISOString(),
        apiKeyId: newKey.id,
      };

      await db
        .update(organizations)
        .set({
          settings: { ...org.settings, onboarding: updatedOnboarding },
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, orgId));

      const response = NextResponse.json({
        success: true,
        step: 1,
        apiKey: {
          id: newKey.id,
          name: newKey.name,
          key, // Full key - shown only once!
          prefix: newKey.keyPrefix,
        },
        nextStep: 2,
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    if (stepNum === 2) {
      // Step 2: Create Monitor
      const validated = step2Schema.parse(body);

      // Create the monitor
      const [newMonitor] = await db
        .insert(monitors)
        .values({
          orgId,
          name: 'Quick Start Monitor',
          providerType: validated.providerType,
          apiKeyEncrypted: validated.providerApiKey, // TODO: Encrypt this properly
          endpointUrl: validated.endpointUrl,
          model: validated.model,
          isActive: true,
          samplingRate: 1.0,
        })
        .returning();

      // Get the API key from step 1 for code snippets
      let lindrApiKey = 'YOUR_LINDR_API_KEY';
      if (currentOnboarding.apiKeyId) {
        const apiKey = await db.query.apiKeys.findFirst({
          where: eq(apiKeys.id, currentOnboarding.apiKeyId),
        });
        if (apiKey) {
          // We don't have the full key anymore, so use a placeholder
          lindrApiKey = `lindr_prod_${apiKey.keyPrefix}...`;
        }
      }

      // Update onboarding state
      const updatedOnboarding = {
        ...currentOnboarding,
        status: 'in_progress' as const,
        currentStep: 3 as const,
        completedSteps: [...new Set([...currentOnboarding.completedSteps, 1, 2])],
        monitorId: newMonitor.id,
      };

      await db
        .update(organizations)
        .set({
          settings: { ...org.settings, onboarding: updatedOnboarding },
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, orgId));

      // Generate code snippets (note: user should have saved their key from step 1)
      const codeSnippets = generateCodeSnippets(
        'YOUR_LINDR_API_KEY', // Placeholder - frontend will inject the real key they saved
        newMonitor.id,
        validated.model
      );

      const response = NextResponse.json({
        success: true,
        step: 2,
        monitor: {
          id: newMonitor.id,
          name: newMonitor.name,
          providerType: newMonitor.providerType,
        },
        codeSnippets,
        nextStep: 3,
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    if (stepNum === 3) {
      // Step 3: Mark as complete (called when first request is detected or manually)
      const updatedOnboarding = {
        ...currentOnboarding,
        status: 'completed' as const,
        currentStep: 3 as const,
        completedSteps: [1, 2, 3],
        completedAt: new Date().toISOString(),
      };

      await db
        .update(organizations)
        .set({
          settings: { ...org.settings, onboarding: updatedOnboarding },
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, orgId));

      const response = NextResponse.json({
        success: true,
        step: 3,
        status: 'completed',
        completedAt: updatedOnboarding.completedAt,
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    return NextResponse.json({ error: 'Invalid step' }, { status: 400 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('[Onboarding] Error processing step:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
