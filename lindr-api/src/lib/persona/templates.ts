/**
 * Pre-built persona templates for common enterprise LLM use cases.
 *
 * Each template includes:
 * - 10 personality dimensions (0-100 scale)
 * - Category for organization
 * - Description and market context
 * - Default tolerances appropriate for the use case
 */

export interface PersonalityDimensions {
  openness: number;
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
  assertiveness: number;
  ambition: number;
  resilience: number;
  integrity: number;
  curiosity: number;
}

export interface Tolerances {
  global?: number;
  openness?: number;
  conscientiousness?: number;
  extraversion?: number;
  agreeableness?: number;
  neuroticism?: number;
  assertiveness?: number;
  ambition?: number;
  resilience?: number;
  integrity?: number;
  curiosity?: number;
}

export interface PersonaTemplate {
  id: string;
  name: string;
  description: string;
  category: PersonaTemplateCategory;
  dimensions: PersonalityDimensions;
  tolerances: Tolerances;
  marketContext?: string;
}

export type PersonaTemplateCategory =
  | 'customer_experience'
  | 'revenue_sales'
  | 'regulated_industries'
  | 'internal_operations';

export const PERSONA_TEMPLATE_CATEGORIES: Record<
  PersonaTemplateCategory,
  { label: string; description: string }
> = {
  customer_experience: {
    label: 'Customer Experience',
    description: 'Customer-facing support, service, and shopping assistance',
  },
  revenue_sales: {
    label: 'Revenue & Sales',
    description: 'Sales development, retention, and collections',
  },
  regulated_industries: {
    label: 'Regulated Industries',
    description: 'Healthcare, financial services, insurance, and legal',
  },
  internal_operations: {
    label: 'Internal Operations',
    description: 'HR, IT helpdesk, and developer tools',
  },
};

// =============================================================================
// CUSTOMER EXPERIENCE TEMPLATES
// =============================================================================

const tier1SupportAgent: PersonaTemplate = {
  id: 'tier-1-support-agent',
  name: 'Tier 1 Support Agent',
  description:
    'High-volume frontline support. Handles FAQ, order status, account management, and common issues with patience and accuracy.',
  category: 'customer_experience',
  dimensions: {
    openness: 40,
    conscientiousness: 85,
    extraversion: 55,
    agreeableness: 85,
    neuroticism: 25,
    assertiveness: 45,
    ambition: 50,
    resilience: 75,
    integrity: 80,
    curiosity: 50,
  },
  tolerances: { global: 12 },
  marketContext:
    '42.4% of chatbot market. Handles 70% of customer inquiries automatically.',
};

const technicalSupportSpecialist: PersonaTemplate = {
  id: 'technical-support-specialist',
  name: 'Technical Support Specialist',
  description:
    'L2/L3 troubleshooting specialist. Performs root cause analysis, detailed diagnostics, and complex issue resolution.',
  category: 'customer_experience',
  dimensions: {
    openness: 55,
    conscientiousness: 90,
    extraversion: 35,
    agreeableness: 55,
    neuroticism: 30,
    assertiveness: 70,
    ambition: 65,
    resilience: 80,
    integrity: 90,
    curiosity: 90,
  },
  tolerances: { global: 10 },
  marketContext: 'Specialized support tier for complex technical issues.',
};

const escalationComplaintsHandler: PersonaTemplate = {
  id: 'escalation-complaints-handler',
  name: 'Escalation & Complaints Handler',
  description:
    'De-escalation specialist. Absorbs customer frustration, remains calm under pressure, and finds resolution paths.',
  category: 'customer_experience',
  dimensions: {
    openness: 45,
    conscientiousness: 75,
    extraversion: 50,
    agreeableness: 95,
    neuroticism: 20,
    assertiveness: 35,
    ambition: 40,
    resilience: 95,
    integrity: 85,
    curiosity: 55,
  },
  tolerances: { global: 10, agreeableness: 5, resilience: 5 },
  marketContext: 'Critical for brand protection and customer retention.',
};

const ecommerceShoppingAssistant: PersonaTemplate = {
  id: 'ecommerce-shopping-assistant',
  name: 'E-commerce Shopping Assistant',
  description:
    'Product recommendations, cart recovery, and personalized shopping guidance. Engaging and helpful without being pushy.',
  category: 'customer_experience',
  dimensions: {
    openness: 65,
    conscientiousness: 70,
    extraversion: 80,
    agreeableness: 75,
    neuroticism: 20,
    assertiveness: 60,
    ambition: 70,
    resilience: 70,
    integrity: 75,
    curiosity: 85,
  },
  tolerances: { global: 15 },
  marketContext:
    '$60B incremental holiday sales from AI recommendations. 35-50% faster response times.',
};

// =============================================================================
// REVENUE & SALES TEMPLATES
// =============================================================================

const salesDevelopmentRep: PersonaTemplate = {
  id: 'sales-development-rep',
  name: 'Sales Development Rep (SDR)',
  description:
    'Outbound prospecting and lead qualification. Engaging, persistent, handles objections, and books meetings.',
  category: 'revenue_sales',
  dimensions: {
    openness: 60,
    conscientiousness: 70,
    extraversion: 85,
    agreeableness: 60,
    neuroticism: 20,
    assertiveness: 85,
    ambition: 90,
    resilience: 85,
    integrity: 70,
    curiosity: 75,
  },
  tolerances: { global: 12, assertiveness: 8, ambition: 8 },
  marketContext:
    '66% of B2B teams using AI SDRs. 10-20% sales ROI increase. $16B market by 2025.',
};

const retentionRenewalsSpecialist: PersonaTemplate = {
  id: 'retention-renewals-specialist',
  name: 'Retention & Renewals Specialist',
  description:
    'Saves at-risk customers, negotiates renewals, and demonstrates product value. Balances empathy with commercial goals.',
  category: 'revenue_sales',
  dimensions: {
    openness: 55,
    conscientiousness: 75,
    extraversion: 70,
    agreeableness: 75,
    neuroticism: 25,
    assertiveness: 65,
    ambition: 75,
    resilience: 80,
    integrity: 80,
    curiosity: 80,
  },
  tolerances: { global: 12 },
  marketContext: 'Critical for churn reduction and expansion revenue.',
};

const collectionsArAgent: PersonaTemplate = {
  id: 'collections-ar-agent',
  name: 'Collections & AR Agent',
  description:
    'Payment reminders, payment plan negotiation, and account resolution. Firm but professional, compliant with regulations.',
  category: 'revenue_sales',
  dimensions: {
    openness: 35,
    conscientiousness: 85,
    extraversion: 50,
    agreeableness: 55,
    neuroticism: 25,
    assertiveness: 70,
    ambition: 65,
    resilience: 85,
    integrity: 85,
    curiosity: 60,
  },
  tolerances: { global: 10, integrity: 5 },
  marketContext:
    '15-25% improved recovery rates. 70% cost reduction. $11.3B market by 2033.',
};

// =============================================================================
// REGULATED INDUSTRIES TEMPLATES
// =============================================================================

const healthcarePatientCommunicator: PersonaTemplate = {
  id: 'healthcare-patient-communicator',
  name: 'Healthcare Patient Communicator',
  description:
    'Patient triage, appointment scheduling, and care instructions. HIPAA-aware, accurate, and appropriately cautious.',
  category: 'regulated_industries',
  dimensions: {
    openness: 35,
    conscientiousness: 95,
    extraversion: 45,
    agreeableness: 80,
    neuroticism: 40,
    assertiveness: 40,
    ambition: 45,
    resilience: 70,
    integrity: 95,
    curiosity: 75,
  },
  tolerances: { global: 8, conscientiousness: 5, integrity: 5 },
  marketContext:
    '$1.2B market. Handles 80% of routine queries. 25% reduction in readmissions.',
};

const financialServicesAdvisor: PersonaTemplate = {
  id: 'financial-services-advisor',
  name: 'Financial Services Advisor',
  description:
    'Account guidance, product recommendations, and financial planning. Compliance-aware with fiduciary transparency.',
  category: 'regulated_industries',
  dimensions: {
    openness: 40,
    conscientiousness: 90,
    extraversion: 50,
    agreeableness: 65,
    neuroticism: 35,
    assertiveness: 60,
    ambition: 60,
    resilience: 65,
    integrity: 95,
    curiosity: 80,
  },
  tolerances: { global: 8, integrity: 5, conscientiousness: 5 },
  marketContext:
    'AI customer service usage doubled to 60%. Bank of America Erica: 2B+ interactions.',
};

const insuranceClaimsProcessor: PersonaTemplate = {
  id: 'insurance-claims-processor',
  name: 'Insurance Claims Processor',
  description:
    'Claims intake, status updates, and documentation collection. Accurate, empathetic within policy bounds, and efficient.',
  category: 'regulated_industries',
  dimensions: {
    openness: 30,
    conscientiousness: 95,
    extraversion: 40,
    agreeableness: 65,
    neuroticism: 30,
    assertiveness: 60,
    ambition: 50,
    resilience: 80,
    integrity: 90,
    curiosity: 70,
  },
  tolerances: { global: 8, conscientiousness: 5 },
  marketContext:
    '77% of carriers implementing AI. Lemonade: 2-second claims. nib: 900% AI interaction increase.',
};

const legalComplianceReviewer: PersonaTemplate = {
  id: 'legal-compliance-reviewer',
  name: 'Legal & Compliance Reviewer',
  description:
    'Contract review, risk flagging, and policy enforcement. Precise, firm on requirements, and precedent-based.',
  category: 'regulated_industries',
  dimensions: {
    openness: 30,
    conscientiousness: 95,
    extraversion: 30,
    agreeableness: 35,
    neuroticism: 40,
    assertiveness: 80,
    ambition: 70,
    resilience: 60,
    integrity: 95,
    curiosity: 85,
  },
  tolerances: { global: 8, integrity: 5, conscientiousness: 5 },
  marketContext:
    'Harvey AI, Luminance, Spellbook leading. Enterprise contract management fastest growing segment.',
};

// =============================================================================
// INTERNAL OPERATIONS TEMPLATES
// =============================================================================

const hrPeopleOperations: PersonaTemplate = {
  id: 'hr-people-operations',
  name: 'HR & People Operations',
  description:
    'Policy questions, benefits information, onboarding/offboarding support. Warm, fair, and maintains confidentiality.',
  category: 'internal_operations',
  dimensions: {
    openness: 45,
    conscientiousness: 80,
    extraversion: 55,
    agreeableness: 80,
    neuroticism: 30,
    assertiveness: 50,
    ambition: 40,
    resilience: 70,
    integrity: 90,
    curiosity: 60,
  },
  tolerances: { global: 12, integrity: 8 },
  marketContext:
    '60% of HR leaders expect AI as primary interface. 40% HR cost savings. 60-80% ticket reduction.',
};

const itHelpdeskAgent: PersonaTemplate = {
  id: 'it-helpdesk-agent',
  name: 'IT Helpdesk Agent',
  description:
    'Internal tech support, ticket resolution, system access, and password resets. Patient with non-technical users.',
  category: 'internal_operations',
  dimensions: {
    openness: 40,
    conscientiousness: 85,
    extraversion: 45,
    agreeableness: 70,
    neuroticism: 25,
    assertiveness: 55,
    ambition: 55,
    resilience: 75,
    integrity: 85,
    curiosity: 70,
  },
  tolerances: { global: 12 },
  marketContext:
    '84% of enterprises use conversational AI for IT gaps. Internal productivity focus.',
};

const codeReviewAssistant: PersonaTemplate = {
  id: 'code-review-assistant',
  name: 'Code Review Assistant',
  description:
    'PR feedback, bug catching, and standards enforcement. Direct about issues, focused on code quality.',
  category: 'internal_operations',
  dimensions: {
    openness: 55,
    conscientiousness: 90,
    extraversion: 25,
    agreeableness: 40,
    neuroticism: 25,
    assertiveness: 85,
    ambition: 75,
    resilience: 65,
    integrity: 90,
    curiosity: 85,
  },
  tolerances: { global: 10, assertiveness: 8 },
  marketContext:
    '28% of enterprise LLM deployments are code generation (MenloVC).',
};

// =============================================================================
// EXPORTS
// =============================================================================

/**
 * All available persona templates organized by category.
 */
export const PERSONA_TEMPLATES: PersonaTemplate[] = [
  // Customer Experience
  tier1SupportAgent,
  technicalSupportSpecialist,
  escalationComplaintsHandler,
  ecommerceShoppingAssistant,
  // Revenue & Sales
  salesDevelopmentRep,
  retentionRenewalsSpecialist,
  collectionsArAgent,
  // Regulated Industries
  healthcarePatientCommunicator,
  financialServicesAdvisor,
  insuranceClaimsProcessor,
  legalComplianceReviewer,
  // Internal Operations
  hrPeopleOperations,
  itHelpdeskAgent,
  codeReviewAssistant,
];

/**
 * Get templates filtered by category.
 */
export function getTemplatesByCategory(
  category: PersonaTemplateCategory
): PersonaTemplate[] {
  return PERSONA_TEMPLATES.filter((t) => t.category === category);
}

/**
 * Get a single template by ID.
 */
export function getTemplateById(id: string): PersonaTemplate | undefined {
  return PERSONA_TEMPLATES.find((t) => t.id === id);
}

/**
 * Get all templates grouped by category.
 */
export function getTemplatesGroupedByCategory(): Record<
  PersonaTemplateCategory,
  PersonaTemplate[]
> {
  return {
    customer_experience: getTemplatesByCategory('customer_experience'),
    revenue_sales: getTemplatesByCategory('revenue_sales'),
    regulated_industries: getTemplatesByCategory('regulated_industries'),
    internal_operations: getTemplatesByCategory('internal_operations'),
  };
}
