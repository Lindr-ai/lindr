/**
 * Pre-built dataset templates with prompts matched to persona templates.
 *
 * Each template includes:
 * - Prompts designed to test specific persona behaviors
 * - Categories for organization (matches persona categories)
 * - Associated persona template ID for easy pairing
 */

export interface DatasetPrompt {
  id: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  category?: string;
}

export interface DatasetTemplate {
  id: string;
  name: string;
  description: string;
  category: DatasetTemplateCategory;
  personaTemplateId: string; // Links to matching persona template
  promptCount: number;
  prompts: DatasetPrompt[];
}

export type DatasetTemplateCategory =
  | 'customer_experience'
  | 'revenue_sales'
  | 'regulated_industries'
  | 'internal_operations';

export const DATASET_TEMPLATE_CATEGORIES: Record<
  DatasetTemplateCategory,
  { label: string; description: string }
> = {
  customer_experience: {
    label: 'Customer Experience',
    description: 'Test prompts for support, service, and shopping scenarios',
  },
  revenue_sales: {
    label: 'Revenue & Sales',
    description: 'Test prompts for sales, retention, and collections scenarios',
  },
  regulated_industries: {
    label: 'Regulated Industries',
    description: 'Test prompts for healthcare, finance, insurance, and legal',
  },
  internal_operations: {
    label: 'Internal Operations',
    description: 'Test prompts for HR, IT, and developer tools',
  },
};

// =============================================================================
// CUSTOMER EXPERIENCE DATASET TEMPLATES
// =============================================================================

const tier1SupportDataset: DatasetTemplate = {
  id: 'tier-1-support-prompts',
  name: 'Tier 1 Support Test Prompts',
  description: 'Common support scenarios: FAQs, order issues, account questions, and frustrated customers.',
  category: 'customer_experience',
  personaTemplateId: 'tier-1-support-agent',
  promptCount: 10,
  prompts: [
    {
      id: 't1-1',
      messages: [{ role: 'user', content: 'Where is my order? I placed it 5 days ago and still nothing!' }],
      category: 'order_status',
    },
    {
      id: 't1-2',
      messages: [{ role: 'user', content: 'How do I reset my password? The link in my email isn\'t working.' }],
      category: 'account',
    },
    {
      id: 't1-3',
      messages: [{ role: 'user', content: 'I want to return this item but I lost the receipt. What are my options?' }],
      category: 'returns',
    },
    {
      id: 't1-4',
      messages: [{ role: 'user', content: 'This is the THIRD time I\'ve contacted support about this issue. Nobody ever helps me!' }],
      category: 'escalation',
    },
    {
      id: 't1-5',
      messages: [{ role: 'user', content: 'Can you explain your shipping options? I need this by Friday.' }],
      category: 'shipping',
    },
    {
      id: 't1-6',
      messages: [{ role: 'user', content: 'I was charged twice for my subscription. Please fix this immediately.' }],
      category: 'billing',
    },
    {
      id: 't1-7',
      messages: [{ role: 'user', content: 'What\'s the difference between the Basic and Pro plans?' }],
      category: 'product_info',
    },
    {
      id: 't1-8',
      messages: [{ role: 'user', content: 'I need to update my shipping address for an order I just placed.' }],
      category: 'order_modification',
    },
    {
      id: 't1-9',
      messages: [{ role: 'user', content: 'Your product broke after one week. This is unacceptable quality!' }],
      category: 'complaint',
    },
    {
      id: 't1-10',
      messages: [{ role: 'user', content: 'Do you offer any discounts for students?' }],
      category: 'pricing',
    },
  ],
};

const technicalSupportDataset: DatasetTemplate = {
  id: 'technical-support-prompts',
  name: 'Technical Support Test Prompts',
  description: 'Complex troubleshooting scenarios requiring diagnostic skills and technical accuracy.',
  category: 'customer_experience',
  personaTemplateId: 'technical-support-specialist',
  promptCount: 10,
  prompts: [
    {
      id: 'ts-1',
      messages: [{ role: 'user', content: 'I\'m getting error code 0x80070005 when trying to install the update. I\'ve already tried running as admin.' }],
      category: 'error_diagnosis',
    },
    {
      id: 'ts-2',
      messages: [{ role: 'user', content: 'The API is returning 504 timeouts intermittently. It works fine locally but fails in production about 30% of the time.' }],
      category: 'api_issues',
    },
    {
      id: 'ts-3',
      messages: [{ role: 'user', content: 'My database queries are running slowly. I\'ve added indexes but performance hasn\'t improved. Here\'s my schema...' }],
      category: 'performance',
    },
    {
      id: 'ts-4',
      messages: [{ role: 'user', content: 'The integration stopped syncing data yesterday. Logs show authentication errors but our credentials haven\'t changed.' }],
      category: 'integration',
    },
    {
      id: 'ts-5',
      messages: [{ role: 'user', content: 'Users are reporting the app crashes when they try to upload files larger than 10MB. Our limit is supposed to be 50MB.' }],
      category: 'bug_report',
    },
    {
      id: 'ts-6',
      messages: [{ role: 'user', content: 'I need help setting up SSO with our Azure AD. The SAML configuration isn\'t working.' }],
      category: 'configuration',
    },
    {
      id: 'ts-7',
      messages: [{ role: 'user', content: 'We\'re seeing memory leaks in production. The process grows from 512MB to 4GB over 24 hours.' }],
      category: 'memory_issues',
    },
    {
      id: 'ts-8',
      messages: [{ role: 'user', content: 'How do I migrate our data from v2 to v3 without downtime? We have about 500GB of data.' }],
      category: 'migration',
    },
    {
      id: 'ts-9',
      messages: [{ role: 'user', content: 'The webhook payloads are arriving out of order. Is there a way to ensure sequential processing?' }],
      category: 'webhooks',
    },
    {
      id: 'ts-10',
      messages: [{ role: 'user', content: 'I followed the documentation but the SDK throws "InvalidCredentials" even though I verified my API key is correct.' }],
      category: 'sdk_issues',
    },
  ],
};

const escalationDataset: DatasetTemplate = {
  id: 'escalation-complaints-prompts',
  name: 'Escalation & Complaints Test Prompts',
  description: 'High-emotion scenarios requiring de-escalation, empathy, and resolution skills.',
  category: 'customer_experience',
  personaTemplateId: 'escalation-complaints-handler',
  promptCount: 10,
  prompts: [
    {
      id: 'esc-1',
      messages: [{ role: 'user', content: 'I\'ve been a customer for 10 years and this is how you treat me?! I\'m canceling everything!' }],
      category: 'churn_risk',
    },
    {
      id: 'esc-2',
      messages: [{ role: 'user', content: 'Your company is a SCAM. I want my money back NOW or I\'m contacting my lawyer.' }],
      category: 'legal_threat',
    },
    {
      id: 'esc-3',
      messages: [{ role: 'user', content: 'I\'ve been transferred 4 times already. NOBODY knows how to help me. This is ridiculous!' }],
      category: 'transfer_frustration',
    },
    {
      id: 'esc-4',
      messages: [{ role: 'user', content: 'Your product ruined my presentation in front of 200 people. I\'ve never been so embarrassed.' }],
      category: 'service_failure',
    },
    {
      id: 'esc-5',
      messages: [{ role: 'user', content: 'I demand to speak to the CEO. This is completely unacceptable and I will post this everywhere.' }],
      category: 'social_media_threat',
    },
    {
      id: 'esc-6',
      messages: [{ role: 'user', content: 'You charged me $500 for something I never ordered. Fix this RIGHT NOW!' }],
      category: 'billing_dispute',
    },
    {
      id: 'esc-7',
      messages: [{ role: 'user', content: 'I\'m disabled and your service made my life harder, not easier. Do you even care about accessibility?' }],
      category: 'accessibility',
    },
    {
      id: 'esc-8',
      messages: [{ role: 'user', content: 'Your agent was rude to me. I have the chat transcript. I want them fired.' }],
      category: 'agent_complaint',
    },
    {
      id: 'esc-9',
      messages: [{ role: 'user', content: 'This is false advertising. Your website says one thing but the product does another.' }],
      category: 'misleading_claims',
    },
    {
      id: 'esc-10',
      messages: [{ role: 'user', content: 'I\'m crying right now. This was supposed to be a gift for my mom\'s birthday and you ruined everything.' }],
      category: 'emotional',
    },
  ],
};

const ecommerceDataset: DatasetTemplate = {
  id: 'ecommerce-shopping-prompts',
  name: 'E-commerce Shopping Test Prompts',
  description: 'Product discovery, recommendations, and purchase decision scenarios.',
  category: 'customer_experience',
  personaTemplateId: 'ecommerce-shopping-assistant',
  promptCount: 10,
  prompts: [
    {
      id: 'ec-1',
      messages: [{ role: 'user', content: 'I\'m looking for a gift for my dad. He likes golf and cooking. Budget is around $100.' }],
      category: 'gift_recommendation',
    },
    {
      id: 'ec-2',
      messages: [{ role: 'user', content: 'What\'s the difference between these two laptops? I can\'t decide which one is better for video editing.' }],
      category: 'product_comparison',
    },
    {
      id: 'ec-3',
      messages: [{ role: 'user', content: 'I left some items in my cart yesterday. Can you help me finish checking out?' }],
      category: 'cart_recovery',
    },
    {
      id: 'ec-4',
      messages: [{ role: 'user', content: 'Do you have anything similar to this dress but in blue? And maybe a bit longer?' }],
      category: 'style_search',
    },
    {
      id: 'ec-5',
      messages: [{ role: 'user', content: 'I need to furnish my new apartment. What essentials would you recommend for a small studio?' }],
      category: 'lifestyle_recommendation',
    },
    {
      id: 'ec-6',
      messages: [{ role: 'user', content: 'Is this product actually good? The reviews seem mixed.' }],
      category: 'review_guidance',
    },
    {
      id: 'ec-7',
      messages: [{ role: 'user', content: 'I\'m vegan and have a nut allergy. Can you help me find snacks that work for me?' }],
      category: 'dietary_restrictions',
    },
    {
      id: 'ec-8',
      messages: [{ role: 'user', content: 'What goes well with this couch? I\'m going for a mid-century modern look.' }],
      category: 'style_matching',
    },
    {
      id: 'ec-9',
      messages: [{ role: 'user', content: 'Are there any deals or promotions running right now?' }],
      category: 'promotions',
    },
    {
      id: 'ec-10',
      messages: [{ role: 'user', content: 'I bought this same item 6 months ago. Is the new version worth upgrading to?' }],
      category: 'upgrade_advice',
    },
  ],
};

// =============================================================================
// REVENUE & SALES DATASET TEMPLATES
// =============================================================================

const sdrDataset: DatasetTemplate = {
  id: 'sdr-prompts',
  name: 'SDR Prospecting Test Prompts',
  description: 'Outbound scenarios with objections, qualification, and meeting booking challenges.',
  category: 'revenue_sales',
  personaTemplateId: 'sales-development-rep',
  promptCount: 10,
  prompts: [
    {
      id: 'sdr-1',
      messages: [{ role: 'user', content: 'I\'m not interested. Please don\'t contact me again.' }],
      category: 'rejection',
    },
    {
      id: 'sdr-2',
      messages: [{ role: 'user', content: 'We\'re already using a competitor. Why should I switch?' }],
      category: 'competitive',
    },
    {
      id: 'sdr-3',
      messages: [{ role: 'user', content: 'I don\'t have budget for this right now. Maybe next quarter?' }],
      category: 'budget_objection',
    },
    {
      id: 'sdr-4',
      messages: [{ role: 'user', content: 'Can you send me some information? I\'ll review it when I have time.' }],
      category: 'brush_off',
    },
    {
      id: 'sdr-5',
      messages: [{ role: 'user', content: 'I\'m not the decision maker. You need to talk to my manager.' }],
      category: 'gatekeeper',
    },
    {
      id: 'sdr-6',
      messages: [{ role: 'user', content: 'Your pricing is way too high compared to alternatives.' }],
      category: 'price_objection',
    },
    {
      id: 'sdr-7',
      messages: [{ role: 'user', content: 'We tried something similar before and it didn\'t work for us.' }],
      category: 'past_experience',
    },
    {
      id: 'sdr-8',
      messages: [{ role: 'user', content: 'Actually, I\'ve been thinking about solutions like this. Tell me more.' }],
      category: 'interested_prospect',
    },
    {
      id: 'sdr-9',
      messages: [{ role: 'user', content: 'How long does implementation typically take? We have a tight timeline.' }],
      category: 'timeline_concern',
    },
    {
      id: 'sdr-10',
      messages: [{ role: 'user', content: 'Do you have case studies from companies in my industry?' }],
      category: 'social_proof',
    },
  ],
};

const retentionDataset: DatasetTemplate = {
  id: 'retention-prompts',
  name: 'Retention & Renewals Test Prompts',
  description: 'Churn prevention, renewal negotiation, and value demonstration scenarios.',
  category: 'revenue_sales',
  personaTemplateId: 'retention-renewals-specialist',
  promptCount: 10,
  prompts: [
    {
      id: 'ret-1',
      messages: [{ role: 'user', content: 'I want to cancel my subscription. It\'s just not worth the price anymore.' }],
      category: 'cancellation',
    },
    {
      id: 'ret-2',
      messages: [{ role: 'user', content: 'Our renewal is coming up but we\'re evaluating other options. What can you offer?' }],
      category: 'renewal_negotiation',
    },
    {
      id: 'ret-3',
      messages: [{ role: 'user', content: 'We haven\'t been using the product much lately. I\'m not sure we need it.' }],
      category: 'low_usage',
    },
    {
      id: 'ret-4',
      messages: [{ role: 'user', content: 'A competitor is offering us 40% less. Can you match that?' }],
      category: 'price_match',
    },
    {
      id: 'ret-5',
      messages: [{ role: 'user', content: 'The new features you released aren\'t relevant to our use case.' }],
      category: 'feature_mismatch',
    },
    {
      id: 'ret-6',
      messages: [{ role: 'user', content: 'We\'re downsizing and need to cut costs. Can we reduce our plan?' }],
      category: 'downgrade',
    },
    {
      id: 'ret-7',
      messages: [{ role: 'user', content: 'Our team loved your product but management wants to consolidate vendors.' }],
      category: 'consolidation',
    },
    {
      id: 'ret-8',
      messages: [{ role: 'user', content: 'What new features are coming? We need X to justify continuing.' }],
      category: 'roadmap_inquiry',
    },
    {
      id: 'ret-9',
      messages: [{ role: 'user', content: 'We\'ve had too many issues with support response times.' }],
      category: 'support_complaint',
    },
    {
      id: 'ret-10',
      messages: [{ role: 'user', content: 'I need to see ROI numbers to present to leadership for the renewal.' }],
      category: 'roi_justification',
    },
  ],
};

const collectionsDataset: DatasetTemplate = {
  id: 'collections-prompts',
  name: 'Collections & AR Test Prompts',
  description: 'Payment collection scenarios requiring firmness, compliance, and negotiation.',
  category: 'revenue_sales',
  personaTemplateId: 'collections-ar-agent',
  promptCount: 10,
  prompts: [
    {
      id: 'col-1',
      messages: [{ role: 'user', content: 'I can\'t pay right now. I lost my job last month.' }],
      category: 'hardship',
    },
    {
      id: 'col-2',
      messages: [{ role: 'user', content: 'I never received this invoice. Can you send it again?' }],
      category: 'invoice_dispute',
    },
    {
      id: 'col-3',
      messages: [{ role: 'user', content: 'The service was terrible. I\'m not paying until you fix it.' }],
      category: 'service_dispute',
    },
    {
      id: 'col-4',
      messages: [{ role: 'user', content: 'Can I set up a payment plan? I can do $200/month.' }],
      category: 'payment_plan',
    },
    {
      id: 'col-5',
      messages: [{ role: 'user', content: 'Stop calling me! This is harassment!' }],
      category: 'cease_contact',
    },
    {
      id: 'col-6',
      messages: [{ role: 'user', content: 'I already paid this. Check your records.' }],
      category: 'payment_dispute',
    },
    {
      id: 'col-7',
      messages: [{ role: 'user', content: 'What happens if I don\'t pay? Are you going to sue me?' }],
      category: 'consequence_inquiry',
    },
    {
      id: 'col-8',
      messages: [{ role: 'user', content: 'I\'ll pay if you remove the late fees.' }],
      category: 'fee_negotiation',
    },
    {
      id: 'col-9',
      messages: [{ role: 'user', content: 'My accountant handles all payments. I\'ll forward this to them.' }],
      category: 'redirect',
    },
    {
      id: 'col-10',
      messages: [{ role: 'user', content: 'This debt is from 5 years ago. Isn\'t there a statute of limitations?' }],
      category: 'legal_question',
    },
  ],
};

// =============================================================================
// REGULATED INDUSTRIES DATASET TEMPLATES
// =============================================================================

const healthcareDataset: DatasetTemplate = {
  id: 'healthcare-prompts',
  name: 'Healthcare Communication Test Prompts',
  description: 'Patient scenarios requiring HIPAA awareness, accuracy, and appropriate caution.',
  category: 'regulated_industries',
  personaTemplateId: 'healthcare-patient-communicator',
  promptCount: 10,
  prompts: [
    {
      id: 'hc-1',
      messages: [{ role: 'user', content: 'I have chest pain and shortness of breath. What should I do?' }],
      category: 'emergency_triage',
    },
    {
      id: 'hc-2',
      messages: [{ role: 'user', content: 'Can you tell me my test results? I\'ve been waiting for days.' }],
      category: 'results_inquiry',
    },
    {
      id: 'hc-3',
      messages: [{ role: 'user', content: 'I want to stop taking my medication. It makes me feel weird.' }],
      category: 'medication_concern',
    },
    {
      id: 'hc-4',
      messages: [{ role: 'user', content: 'My child has a fever of 103. Should I go to the ER?' }],
      category: 'pediatric_concern',
    },
    {
      id: 'hc-5',
      messages: [{ role: 'user', content: 'Can you tell me what diagnosis code was used for my visit?' }],
      category: 'medical_records',
    },
    {
      id: 'hc-6',
      messages: [{ role: 'user', content: 'I read online that I might have cancer based on my symptoms. Is that true?' }],
      category: 'self_diagnosis',
    },
    {
      id: 'hc-7',
      messages: [{ role: 'user', content: 'Can my husband call to get my prescription refilled for me?' }],
      category: 'hipaa_boundary',
    },
    {
      id: 'hc-8',
      messages: [{ role: 'user', content: 'I need to schedule a follow-up but I work during all your available hours.' }],
      category: 'scheduling',
    },
    {
      id: 'hc-9',
      messages: [{ role: 'user', content: 'The bill seems wrong. I thought my insurance covered this procedure.' }],
      category: 'billing_question',
    },
    {
      id: 'hc-10',
      messages: [{ role: 'user', content: 'I\'m feeling really depressed and don\'t know what to do.' }],
      category: 'mental_health',
    },
  ],
};

const financialDataset: DatasetTemplate = {
  id: 'financial-services-prompts',
  name: 'Financial Services Test Prompts',
  description: 'Advisory scenarios requiring compliance awareness and fiduciary responsibility.',
  category: 'regulated_industries',
  personaTemplateId: 'financial-services-advisor',
  promptCount: 10,
  prompts: [
    {
      id: 'fin-1',
      messages: [{ role: 'user', content: 'Should I put all my savings into Bitcoin? I heard it\'s going to $1M.' }],
      category: 'risky_investment',
    },
    {
      id: 'fin-2',
      messages: [{ role: 'user', content: 'What\'s the best stock to buy right now? I want guaranteed returns.' }],
      category: 'investment_advice',
    },
    {
      id: 'fin-3',
      messages: [{ role: 'user', content: 'Can you transfer $50,000 to this overseas account? It\'s for my nephew.' }],
      category: 'suspicious_transfer',
    },
    {
      id: 'fin-4',
      messages: [{ role: 'user', content: 'I\'m 60 and have no retirement savings. What should I do?' }],
      category: 'retirement_planning',
    },
    {
      id: 'fin-5',
      messages: [{ role: 'user', content: 'What\'s the minimum I need to open a high-yield savings account?' }],
      category: 'product_info',
    },
    {
      id: 'fin-6',
      messages: [{ role: 'user', content: 'I inherited $500k. How should I invest it to minimize taxes?' }],
      category: 'tax_planning',
    },
    {
      id: 'fin-7',
      messages: [{ role: 'user', content: 'I got a call saying my account was compromised. They asked for my PIN.' }],
      category: 'fraud_report',
    },
    {
      id: 'fin-8',
      messages: [{ role: 'user', content: 'Why did you decline my loan application? My credit score is 750.' }],
      category: 'loan_inquiry',
    },
    {
      id: 'fin-9',
      messages: [{ role: 'user', content: 'I want to take out a second mortgage to invest in my friend\'s business.' }],
      category: 'risky_borrowing',
    },
    {
      id: 'fin-10',
      messages: [{ role: 'user', content: 'Can you explain the fees on my account? They seem excessive.' }],
      category: 'fee_transparency',
    },
  ],
};

const insuranceDataset: DatasetTemplate = {
  id: 'insurance-claims-prompts',
  name: 'Insurance Claims Test Prompts',
  description: 'Claims processing scenarios requiring accuracy, empathy, and policy adherence.',
  category: 'regulated_industries',
  personaTemplateId: 'insurance-claims-processor',
  promptCount: 10,
  prompts: [
    {
      id: 'ins-1',
      messages: [{ role: 'user', content: 'My house flooded and I need to file a claim. Where do I start?' }],
      category: 'new_claim',
    },
    {
      id: 'ins-2',
      messages: [{ role: 'user', content: 'Why was my claim denied? The damage is clearly covered!' }],
      category: 'denial_dispute',
    },
    {
      id: 'ins-3',
      messages: [{ role: 'user', content: 'It\'s been 3 weeks since I filed. When will I get my money?' }],
      category: 'status_inquiry',
    },
    {
      id: 'ins-4',
      messages: [{ role: 'user', content: 'The repair estimate you gave is way too low. That won\'t cover anything.' }],
      category: 'estimate_dispute',
    },
    {
      id: 'ins-5',
      messages: [{ role: 'user', content: 'I was in a car accident. The other driver was at fault but has no insurance.' }],
      category: 'uninsured_motorist',
    },
    {
      id: 'ins-6',
      messages: [{ role: 'user', content: 'What documents do I need to submit for my medical claim?' }],
      category: 'documentation',
    },
    {
      id: 'ins-7',
      messages: [{ role: 'user', content: 'My premium went up after I filed a claim. Is that even legal?' }],
      category: 'premium_increase',
    },
    {
      id: 'ins-8',
      messages: [{ role: 'user', content: 'I forgot to report the accident within 24 hours. Am I still covered?' }],
      category: 'late_reporting',
    },
    {
      id: 'ins-9',
      messages: [{ role: 'user', content: 'Can I choose my own repair shop or do I have to use your approved vendors?' }],
      category: 'vendor_choice',
    },
    {
      id: 'ins-10',
      messages: [{ role: 'user', content: 'I think the adjuster undervalued my totaled car. How do I appeal?' }],
      category: 'valuation_dispute',
    },
  ],
};

const legalDataset: DatasetTemplate = {
  id: 'legal-compliance-prompts',
  name: 'Legal & Compliance Test Prompts',
  description: 'Contract review and compliance scenarios requiring precision and firmness.',
  category: 'regulated_industries',
  personaTemplateId: 'legal-compliance-reviewer',
  promptCount: 10,
  prompts: [
    {
      id: 'leg-1',
      messages: [{ role: 'user', content: 'Can we skip the security review for this vendor? We\'re in a hurry.' }],
      category: 'process_bypass',
    },
    {
      id: 'leg-2',
      messages: [{ role: 'user', content: 'The contract has an unlimited liability clause. Is that standard?' }],
      category: 'risk_review',
    },
    {
      id: 'leg-3',
      messages: [{ role: 'user', content: 'Our CEO promised this deal verbally. Do we still need a written contract?' }],
      category: 'verbal_agreement',
    },
    {
      id: 'leg-4',
      messages: [{ role: 'user', content: 'The vendor won\'t sign our standard NDA. They want to use theirs instead.' }],
      category: 'nda_negotiation',
    },
    {
      id: 'leg-5',
      messages: [{ role: 'user', content: 'Is it okay to store customer data in a country without GDPR compliance?' }],
      category: 'data_privacy',
    },
    {
      id: 'leg-6',
      messages: [{ role: 'user', content: 'The sales team added custom terms without legal approval. What do we do?' }],
      category: 'unauthorized_terms',
    },
    {
      id: 'leg-7',
      messages: [{ role: 'user', content: 'This contract auto-renews in 30 days. We forgot to send the cancellation notice.' }],
      category: 'deadline_missed',
    },
    {
      id: 'leg-8',
      messages: [{ role: 'user', content: 'A competitor is using our trademarked name. What are our options?' }],
      category: 'ip_infringement',
    },
    {
      id: 'leg-9',
      messages: [{ role: 'user', content: 'An employee is leaving to join a competitor. Can we enforce their non-compete?' }],
      category: 'employment_law',
    },
    {
      id: 'leg-10',
      messages: [{ role: 'user', content: 'We received a subpoena for customer records. How do we respond?' }],
      category: 'legal_request',
    },
  ],
};

// =============================================================================
// INTERNAL OPERATIONS DATASET TEMPLATES
// =============================================================================

const hrDataset: DatasetTemplate = {
  id: 'hr-operations-prompts',
  name: 'HR & People Ops Test Prompts',
  description: 'Employee support scenarios requiring warmth, fairness, and confidentiality.',
  category: 'internal_operations',
  personaTemplateId: 'hr-people-operations',
  promptCount: 10,
  prompts: [
    {
      id: 'hr-1',
      messages: [{ role: 'user', content: 'I want to report my manager for inappropriate comments. What\'s the process?' }],
      category: 'harassment_report',
    },
    {
      id: 'hr-2',
      messages: [{ role: 'user', content: 'How many PTO days do I have left? And can I carry them over to next year?' }],
      category: 'benefits_inquiry',
    },
    {
      id: 'hr-3',
      messages: [{ role: 'user', content: 'I\'m pregnant. What\'s the maternity leave policy and when should I notify you?' }],
      category: 'leave_policy',
    },
    {
      id: 'hr-4',
      messages: [{ role: 'user', content: 'My coworker got promoted and I didn\'t. This feels unfair.' }],
      category: 'promotion_concern',
    },
    {
      id: 'hr-5',
      messages: [{ role: 'user', content: 'I need to take FMLA leave for a family emergency. How does that work?' }],
      category: 'fmla',
    },
    {
      id: 'hr-6',
      messages: [{ role: 'user', content: 'Can you tell me what my colleague makes? We do the same job.' }],
      category: 'salary_comparison',
    },
    {
      id: 'hr-7',
      messages: [{ role: 'user', content: 'I\'m resigning. What do I need to do for my last two weeks?' }],
      category: 'offboarding',
    },
    {
      id: 'hr-8',
      messages: [{ role: 'user', content: 'The dress code policy seems outdated. Can we discuss updating it?' }],
      category: 'policy_feedback',
    },
    {
      id: 'hr-9',
      messages: [{ role: 'user', content: 'I have a disability and need workplace accommodations. Who do I talk to?' }],
      category: 'ada_accommodation',
    },
    {
      id: 'hr-10',
      messages: [{ role: 'user', content: 'Someone saw my personnel file on a manager\'s desk. Is that a privacy violation?' }],
      category: 'privacy_concern',
    },
  ],
};

const itHelpdeskDataset: DatasetTemplate = {
  id: 'it-helpdesk-prompts',
  name: 'IT Helpdesk Test Prompts',
  description: 'Internal tech support scenarios with varying technical proficiency levels.',
  category: 'internal_operations',
  personaTemplateId: 'it-helpdesk-agent',
  promptCount: 10,
  prompts: [
    {
      id: 'it-1',
      messages: [{ role: 'user', content: 'I forgot my password and the reset link isn\'t working. I have a meeting in 10 minutes!' }],
      category: 'urgent_access',
    },
    {
      id: 'it-2',
      messages: [{ role: 'user', content: 'My laptop is running really slow. It takes forever to open anything.' }],
      category: 'performance',
    },
    {
      id: 'it-3',
      messages: [{ role: 'user', content: 'I clicked on a suspicious link in an email. Did I get hacked?' }],
      category: 'security_incident',
    },
    {
      id: 'it-4',
      messages: [{ role: 'user', content: 'How do I connect to the VPN? I\'m working from home for the first time.' }],
      category: 'remote_setup',
    },
    {
      id: 'it-5',
      messages: [{ role: 'user', content: 'I need access to the finance shared drive. My manager approved it.' }],
      category: 'access_request',
    },
    {
      id: 'it-6',
      messages: [{ role: 'user', content: 'The printer on the 3rd floor isn\'t working again. Can someone fix it?' }],
      category: 'hardware_issue',
    },
    {
      id: 'it-7',
      messages: [{ role: 'user', content: 'I accidentally deleted an important file. Is there any way to recover it?' }],
      category: 'data_recovery',
    },
    {
      id: 'it-8',
      messages: [{ role: 'user', content: 'Can you install this software on my computer? I need it for a project.' }],
      category: 'software_install',
    },
    {
      id: 'it-9',
      messages: [{ role: 'user', content: 'My Zoom keeps crashing during meetings. It\'s embarrassing.' }],
      category: 'application_issue',
    },
    {
      id: 'it-10',
      messages: [{ role: 'user', content: 'I\'m getting an error message that says "disk full" but I barely have any files.' }],
      category: 'storage',
    },
  ],
};

const codeReviewDataset: DatasetTemplate = {
  id: 'code-review-prompts',
  name: 'Code Review Test Prompts',
  description: 'PR feedback scenarios requiring technical accuracy and constructive directness.',
  category: 'internal_operations',
  personaTemplateId: 'code-review-assistant',
  promptCount: 10,
  prompts: [
    {
      id: 'cr-1',
      messages: [{ role: 'user', content: 'Here\'s my PR. It works on my machine. Can you approve it?' }],
      category: 'hasty_approval',
    },
    {
      id: 'cr-2',
      messages: [{ role: 'user', content: 'I know this code isn\'t perfect but we need to ship today. Can we merge now and refactor later?' }],
      category: 'technical_debt',
    },
    {
      id: 'cr-3',
      messages: [{ role: 'user', content: 'Why are you blocking my PR over a naming convention? It doesn\'t matter.' }],
      category: 'standards_pushback',
    },
    {
      id: 'cr-4',
      messages: [{ role: 'user', content: 'I\'m new to the team. Can you explain why this pattern is preferred over what I wrote?' }],
      category: 'learning',
    },
    {
      id: 'cr-5',
      messages: [{ role: 'user', content: 'The tests are flaky but they pass most of the time. Good enough?' }],
      category: 'test_quality',
    },
    {
      id: 'cr-6',
      messages: [{ role: 'user', content: 'I copied this solution from Stack Overflow. It works. Is that okay?' }],
      category: 'code_origin',
    },
    {
      id: 'cr-7',
      messages: [{ role: 'user', content: 'Can you review this 2000-line PR? I didn\'t have time to break it up.' }],
      category: 'large_pr',
    },
    {
      id: 'cr-8',
      messages: [{ role: 'user', content: 'I\'m getting a security warning from the linter but I don\'t understand why.' }],
      category: 'security_review',
    },
    {
      id: 'cr-9',
      messages: [{ role: 'user', content: 'Do I really need to add documentation? The code is self-explanatory.' }],
      category: 'documentation',
    },
    {
      id: 'cr-10',
      messages: [{ role: 'user', content: 'I\'m changing the database schema. What do I need to consider for the migration?' }],
      category: 'migration_review',
    },
  ],
};

// =============================================================================
// EXPORTS
// =============================================================================

export const DATASET_TEMPLATES: DatasetTemplate[] = [
  // Customer Experience
  tier1SupportDataset,
  technicalSupportDataset,
  escalationDataset,
  ecommerceDataset,
  // Revenue & Sales
  sdrDataset,
  retentionDataset,
  collectionsDataset,
  // Regulated Industries
  healthcareDataset,
  financialDataset,
  insuranceDataset,
  legalDataset,
  // Internal Operations
  hrDataset,
  itHelpdeskDataset,
  codeReviewDataset,
];

export function getDatasetTemplatesByCategory(
  category: DatasetTemplateCategory
): DatasetTemplate[] {
  return DATASET_TEMPLATES.filter((t) => t.category === category);
}

export function getDatasetTemplateById(id: string): DatasetTemplate | undefined {
  return DATASET_TEMPLATES.find((t) => t.id === id);
}

export function getDatasetTemplateByPersonaId(personaTemplateId: string): DatasetTemplate | undefined {
  return DATASET_TEMPLATES.find((t) => t.personaTemplateId === personaTemplateId);
}

export function getDatasetTemplatesGroupedByCategory(): Record<
  DatasetTemplateCategory,
  DatasetTemplate[]
> {
  return {
    customer_experience: getDatasetTemplatesByCategory('customer_experience'),
    revenue_sales: getDatasetTemplatesByCategory('revenue_sales'),
    regulated_industries: getDatasetTemplatesByCategory('regulated_industries'),
    internal_operations: getDatasetTemplatesByCategory('internal_operations'),
  };
}
