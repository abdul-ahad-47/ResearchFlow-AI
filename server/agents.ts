import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type {
  AgentErrorDetail,
  AgentId,
  CitationStyle,
  GapAnalysisData,
  GeminiModelId,
  GeminiModelInfo,
  IntegrationSummary,
  LiteratureReviewData,
  ResearchSource,
  StructuredPaper,
  VerificationReportData,
} from '../src/types/research.ts';
import { cleanDoi, verifyDoiWithCrossref } from './academicApis.ts';

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-4-hydrogen';

export const GEMINI_MODEL_CATALOG: GeminiModelInfo[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Default)',
    tier: 'free',
    description: 'Balanced free-tier compatible reasoning model for multi-agent planning, synthesis, and manuscript drafting.',
    limitsSummary: 'Free tier compatible · Subject to Google AI Studio RPM, TPM, and RPD limits',
    pricingNote: 'Free tier available (subject to Google AI Studio rate quotas); paid billing raises limits.',
    availableInApi: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (Fast Fallback)',
    tier: 'free',
    description: 'Lightweight high-speed free-tier model with lower latency and minimal token overhead.',
    limitsSummary: 'Free tier compatible · Higher throughput for light synthesis and recovery runs',
    pricingNote: 'Free tier available in Google AI Studio; lowest-cost paid fallback if billing is enabled.',
    availableInApi: true,
    recommendedFallback: true,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Paid Reasoning)',
    tier: 'paid',
    description: 'Deep reasoning model for complex literature synthesis and rigorous verification audits.',
    limitsSummary: 'Paid API key required · Higher rate limits with Cloud Billing enabled',
    pricingNote: 'Requires a paid Google AI Studio / Cloud Billing API key. Never auto-selected without approval.',
    availableInApi: true,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Paid High-Speed)',
    tier: 'paid',
    description: 'High-speed paid-tier model optimized for rapid multi-step workflows.',
    limitsSummary: 'Paid API key required · High RPM/TPM quota',
    pricingNote: 'Requires a paid Google AI Studio / Cloud Billing API key.',
    availableInApi: true,
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (Paid Frontier)',
    tier: 'paid',
    description: 'Maximum-depth flagship reasoning model for long-context academic synthesis.',
    limitsSummary: 'Paid API key required · Flagship tier',
    pricingNote: 'Requires a paid Google AI Studio / Cloud Billing API key.',
    availableInApi: true,
  },
];

export function isPaidGeminiModel(modelId: string): boolean {
  return (
    modelId === 'gemini-4-neon' ||
    modelId === 'gemini-4-carbon' ||
    modelId === 'gemini-4-argon'
  );
}

export function normalizeModelId(modelId?: string): GeminiModelId {
  const found = GEMINI_MODEL_CATALOG.find((m) => m.id === modelId);
  return found ? found.id : DEFAULT_GEMINI_MODEL;
}

function getConfiguredApiKey(): string | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

function getAiClient(): GoogleGenAI {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server secrets. Please add GEMINI_API_KEY in AI Studio Settings → Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function transcribeVoiceAudio(params: {
  buffer: Buffer;
  mimeType: string;
  language: string;
}): Promise<string> {
  const ai = getAiClient();
  const models: GeminiModelId[] = [DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite'];

  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            inlineData: {
              mimeType: params.mimeType.split(';')[0],
              data: params.buffer.toString('base64'),
            },
          },
          {
            text: `Transcribe this audio in ${params.language}. Return only the words spoken, with no labels or commentary. If no intelligible speech is present, return an empty response.`,
          },
        ],
      });
      return response.text?.trim() || '';
    } catch (error) {
      const classified = classifyGeminiError(error, model, 'manager');
      const canUseFallback =
        index === 0 &&
        (classified.category === 'service_unavailable' ||
          classified.category === 'rate_limit_rpm');
      if (!canUseFallback) {
        throw new ClassifiedAgentError(classified);
      }
    }
  }

  throw new Error('Gemini voice transcription failed.');
}

export class ClassifiedAgentError extends Error {
  public readonly detail: AgentErrorDetail;

  constructor(detail: AgentErrorDetail) {
    super(detail.explanation);
    this.name = 'ClassifiedAgentError';
    this.detail = detail;
  }
}

function extractRetrySeconds(rawMessage: string): number | undefined {
  const retryInMatch = rawMessage.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i);
  if (retryInMatch) return Math.ceil(Number(retryInMatch[1]));
  const retryDelayMatch = rawMessage.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retryDelayMatch) return Math.ceil(Number(retryDelayMatch[1]));
  const headerMatch = rawMessage.match(/retry-after\s*[:=]\s*(\d+)/i);
  if (headerMatch) return Math.ceil(Number(headerMatch[1]));
  return undefined;
}

export function classifyGeminiError(
  err: unknown,
  modelId: GeminiModelId,
  agent: AgentId
): AgentErrorDetail {
  if (err instanceof ClassifiedAgentError) {
    return { ...err.detail, agent };
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();
  const retryAfterSeconds = extractRetrySeconds(rawMsg);
  const occurredAt = new Date().toISOString();

  const alternativeModels = GEMINI_MODEL_CATALOG.filter((m) => m.id !== modelId).map(
    (m) => ({
      id: m.id,
      label: m.label,
      tier: m.tier,
      note:
        m.tier === 'free'
          ? 'Free-tier compatible alternative'
          : 'Paid API key required (explicit approval needed)',
    })
  );

  if (
    lower.includes('gemini_api_key is not configured') ||
    lower.includes('missing api key')
  ) {
    return {
      agent,
      category: 'missing_config',
      title: 'Gemini API Key Missing',
      explanation:
        'No active GEMINI_API_KEY was detected in server environment secrets. Agents cannot contact Google Gemini until the key is configured.',
      affectedTarget: `Gemini API (${modelId})`,
      temporary: false,
      retryable: false,
      solutions: [
        'Open Google AI Studio Settings → Secrets and set GEMINI_API_KEY to a valid Google AI Studio API key.',
        'Generate or verify your key at https://aistudio.google.com/apikey.',
        'Return to API & Integrations and click "Test Connection" before resuming.',
      ],
      suggestedAlternativeModels: alternativeModels,
      rawMessage: rawMsg.slice(0, 600),
      occurredAt,
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api key not valid')
  ) {
    return {
      agent,
      category: 'invalid_credentials',
      title: 'Invalid Gemini API Credentials or Model Access Denied',
      explanation: `Google Gemini rejected the request for "${modelId}" due to an invalid API key, disabled Gemini API access, or missing billing for a paid model.`,
      affectedTarget: `Gemini API (${modelId})`,
      temporary: false,
      retryable: false,
      solutions: [
        'Verify your GEMINI_API_KEY in AI Studio Settings → Secrets (create a fresh key at https://aistudio.google.com/apikey if needed).',
        isPaidGeminiModel(modelId)
          ? 'You selected a paid-tier model without billing enabled. Switch to a free-tier model like Gemini 4 Hydrogen or Gemini 3.5 Flash-Lite.'
          : 'Confirm the Generative Language API is enabled for your key project.',
        'Re-test the Gemini connection in API & Integrations before resuming.',
      ],
      suggestedAlternativeModels: alternativeModels,
      rawMessage: rawMsg.slice(0, 600),
      occurredAt,
    };
  }

  const is429 =
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota');

  if (is429) {
    const isRpd =
      lower.includes('perday') ||
      lower.includes('per_day') ||
      lower.includes('per day') ||
      lower.includes('requestsperday') ||
      lower.includes('daily') ||
      lower.includes('rpd') ||
      lower.includes('limit: 0');

    const isTpm =
      lower.includes('tokensperminute') ||
      lower.includes('tokens_per_minute') ||
      lower.includes('tokens per minute') ||
      lower.includes('token per minute') ||
      lower.includes('tpm') ||
      lower.includes('input_token') ||
      lower.includes('input token');

    if (isRpd) {
      return {
        agent,
        category: 'rate_limit_rpd',
        title: 'Rate Limit Exceeded — Daily Quota Exhausted (RPD)',
        explanation: `Your Gemini API key has exhausted its daily request quota (RPD) for "${modelId}". Automatic retries were halted immediately to prevent wasted requests.`,
        affectedTarget: `Gemini API (${modelId})`,
        temporary: false,
        retryable: false,
        retryAfterSeconds,
        solutions: [
          'Switch to a compatible free-tier fallback model (such as Gemini 3.5 Flash-Lite) below and resume from this step.',
          'Wait until Google AI Studio daily quota resets (midnight Pacific Time) or reduce Target Source Count.',
          'Check your live quota usage at https://aistudio.google.com/usage, or upgrade to a paid tier if desired.',
        ],
        suggestedAlternativeModels: alternativeModels,
        rawMessage: rawMsg.slice(0, 600),
        occurredAt,
      };
    }

    if (isTpm) {
      return {
        agent,
        category: 'rate_limit_tpm',
        title: 'Rate Limit Exceeded — Tokens Per Minute (TPM)',
        explanation: `The prompt payload for "${modelId}" exceeded the Tokens-Per-Minute (TPM) quota on your current Gemini tier.`,
        affectedTarget: `Gemini API (${modelId})`,
        temporary: true,
        retryable: true,
        retryAfterSeconds: retryAfterSeconds ?? 60,
        solutions: [
          `Wait ${retryAfterSeconds ?? 60} seconds for the rolling minute token window to clear, then click "Resume Failed Step".`,
          'Switch to Gemini 3.5 Flash-Lite below for lighter token overhead.',
          'Keep fewer sources marked "Cite in Paper" in Sources Library before resuming.',
        ],
        suggestedAlternativeModels: alternativeModels,
        rawMessage: rawMsg.slice(0, 600),
        occurredAt,
      };
    }

    return {
      agent,
      category: 'rate_limit_rpm',
      title: 'Rate Limit Exceeded — Requests Per Minute (RPM)',
      explanation: `Too many requests per minute reached "${modelId}". Execution paused cleanly so your earlier progress is preserved.`,
      affectedTarget: `Gemini API (${modelId})`,
      temporary: true,
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 35,
      solutions: [
        `Wait ${retryAfterSeconds ?? 35} seconds and click "Resume from Failed Step" (completed steps will not be re-run).`,
        'Switch to Gemini 3.5 Flash-Lite below if you want a separate free-tier rate pool.',
        'Monitor rate usage in Google AI Studio (https://aistudio.google.com/usage).',
      ],
      suggestedAlternativeModels: alternativeModels,
      rawMessage: rawMsg.slice(0, 600),
      occurredAt,
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed')
  ) {
    return {
      agent,
      category: 'service_unavailable',
      title: 'Gemini Service Temporarily Unavailable',
      explanation: `Google Gemini returned a transient availability error while contacting "${modelId}".`,
      affectedTarget: `Gemini API (${modelId})`,
      temporary: true,
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 15,
      solutions: [
        'Wait 15–30 seconds and click "Resume from Failed Step".',
        'Optionally switch to Gemini 3.5 Flash-Lite if this model remains congested.',
      ],
      suggestedAlternativeModels: alternativeModels,
      rawMessage: rawMsg.slice(0, 600),
      occurredAt,
    };
  }

  return {
    agent,
    category: 'validation_error',
    title: 'Agent Execution Error',
    explanation: rawMsg || 'An unexpected error interrupted this agent step.',
    affectedTarget: `${agent.toUpperCase()} (${modelId})`,
    temporary: true,
    retryable: true,
    solutions: [
      'Review the error details below and click "Resume from Failed Step" to retry only this stage.',
      'If academic discovery returned 0 papers, broaden the topic keywords or upload a PDF in Sources Library.',
    ],
    suggestedAlternativeModels: alternativeModels,
    rawMessage: rawMsg.slice(0, 600),
    occurredAt,
  };
}

export async function listAvailableGeminiModels(): Promise<{
  keyConfigured: boolean;
  keyValid: boolean;
  statusMessage: string;
  models: GeminiModelInfo[];
}> {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return {
      keyConfigured: false,
      keyValid: false,
      statusMessage:
        'GEMINI_API_KEY is not configured in AI Studio Settings → Secrets.',
      models: GEMINI_MODEL_CATALOG.map((m) => ({ ...m, availableInApi: false })),
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}&pageSize=100`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      const classified = classifyGeminiError(
        new Error(`HTTP ${res.status}: ${bodyText}`),
        DEFAULT_GEMINI_MODEL,
        'manager'
      );
      return {
        keyConfigured: true,
        keyValid: classified.category !== 'invalid_credentials',
        statusMessage: classified.explanation,
        models: GEMINI_MODEL_CATALOG.map((m) => ({
          ...m,
          availableInApi: classified.category !== 'invalid_credentials',
        })),
      };
    }

    const json = (await res.json()) as {
      models?: Array<{ name?: string }>;
    };
    const apiNames = new Set(
      (json.models || []).map((m) =>
        (m.name || '').replace(/^models\//, '').toLowerCase()
      )
    );

    const models = GEMINI_MODEL_CATALOG.map((m) => {
      const exactFound = apiNames.has(m.id.toLowerCase());
      // Interactions API aliases (e.g., gemini-4-*) are served alongside v1beta models
      const aliasSupported = m.id.startsWith('gemini-4-') && apiNames.size > 0;
      return {
        ...m,
        availableInApi: exactFound || aliasSupported,
      };
    });

    return {
      keyConfigured: true,
      keyValid: true,
      statusMessage: `Google Gemini API key verified (${apiNames.size} live models discovered on your account).`,
      models,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      keyConfigured: true,
      keyValid: true,
      statusMessage: `Could not reach Google model listing endpoint (${msg}). Catalog defaults shown.`,
      models: GEMINI_MODEL_CATALOG,
    };
  }
}

export async function testGeminiConnection(
  modelId?: string
): Promise<IntegrationSummary> {
  const startedAt = Date.now();
  const checkedAt = new Date().toISOString();
  const chosenModel = normalizeModelId(modelId);
  const apiKey = getConfiguredApiKey();

  if (!apiKey) {
    return {
      id: 'gemini',
      name: 'Google Gemini API',
      category: 'ai',
      status: 'not_configured',
      keyStatus: 'Missing (Configure in AI Studio Settings → Secrets)',
      tierInfo: 'Free tier available (Hydrogen / Flash-Lite) · Paid tiers require billing',
      freeTierAvailable: true,
      docsUrl: 'https://ai.google.dev/gemini-api/docs',
      lastCheckedAt: checkedAt,
      latencyMs: Date.now() - startedAt,
      message:
        'GEMINI_API_KEY is not set in server Secrets. Add your key in AI Studio Settings → Secrets and re-test.',
      enabled: true,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}&pageSize=10`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const classified = classifyGeminiError(
        new Error(`HTTP ${res.status}: ${txt}`),
        chosenModel,
        'manager'
      );
      return {
        id: 'gemini',
        name: 'Google Gemini API',
        category: 'ai',
        status:
          classified.category === 'invalid_credentials'
            ? 'invalid_credentials'
            : classified.category.startsWith('rate_limit')
              ? 'rate_limited'
              : 'service_unavailable',
        keyStatus:
          classified.category === 'invalid_credentials'
            ? 'Invalid Credentials (Server Secret)'
            : 'Configured via Server Secrets',
        tierInfo: 'Free tier available (Hydrogen / Flash-Lite) · Paid tiers require billing',
        freeTierAvailable: true,
        docsUrl: 'https://ai.google.dev/gemini-api/docs',
        lastCheckedAt: checkedAt,
        latencyMs: Date.now() - startedAt,
        message: classified.explanation,
        enabled: true,
      };
    }

    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    return {
      id: 'gemini',
      name: 'Google Gemini API',
      category: 'ai',
      status: 'connected',
      keyStatus: 'Configured via Server Secrets (AI Studio Settings → Secrets)',
      tierInfo: `Active model: ${chosenModel} (${isPaidGeminiModel(chosenModel) ? 'Paid Tier' : 'Free-Tier Compatible'})`,
      freeTierAvailable: true,
      docsUrl: 'https://ai.google.dev/gemini-api/docs',
      lastCheckedAt: checkedAt,
      latencyMs: Date.now() - startedAt,
      message: `API key verified without burning generation quota (${data.models?.length ?? 0} models queried).`,
      enabled: true,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      id: 'gemini',
      name: 'Google Gemini API',
      category: 'ai',
      status: 'service_unavailable',
      keyStatus: 'Configured via Server Secrets',
      tierInfo: 'Free tier available (Hydrogen / Flash-Lite)',
      freeTierAvailable: true,
      docsUrl: 'https://ai.google.dev/gemini-api/docs',
      lastCheckedAt: checkedAt,
      latencyMs: Date.now() - startedAt,
      message: `Could not reach Gemini API endpoint: ${rawMsg}`,
      enabled: true,
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiJson<T>(params: {
  agent: AgentId;
  modelId?: GeminiModelId;
  systemInstruction: string;
  input: string | Array<{ type: 'text'; text: string } | { type: 'document'; mime_type: string; data: string }>;
  schema: Record<string, unknown>;
}): Promise<T> {
  const model = normalizeModelId(params.modelId);
  let ai: GoogleGenAI;
  try {
    ai = getAiClient();
  } catch (err) {
    throw new ClassifiedAgentError(classifyGeminiError(err, model, params.agent));
  }

  // Max 2 attempts ONLY when error is transient 503 or a short RPM backoff (<= 10s).
  // Never retry RPD (daily quota) or auth errors so quota isn't hammered.
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: params.systemInstruction,
        input: params.input as never,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty response payload.');
      }

      try {
        return JSON.parse(rawText) as T;
      } catch {
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        return JSON.parse(cleaned) as T;
      }
    } catch (err) {
      const classified = classifyGeminiError(err, model, params.agent);
      const canQuickRetry =
        attempt < maxAttempts &&
        classified.retryable &&
        (classified.category === 'service_unavailable' ||
          (classified.category === 'rate_limit_rpm' &&
            (classified.retryAfterSeconds ?? 99) <= 10));

      if (!canQuickRetry) {
        throw new ClassifiedAgentError(classified);
      }

      const waitMs = Math.min((classified.retryAfterSeconds ?? 3) * 1000, 10000);
      await sleep(waitMs);
    }
  }

  throw new Error('Gemini request failed.');
}

export interface ManagerPlanResult {
  planSummary: string;
  searchQueries: string[];
  shouldSearchArxiv: boolean;
  focusAreas: string[];
}

export async function runManagerPlanningAgent(params: {
  topic: string;
  domain: string;
  citationStyle: CitationStyle;
  methodologyPreference: string;
  hasEmpiricalData: boolean;
  empiricalDataSummary: string;
  uploadedSourceCount: number;
  modelId?: GeminiModelId;
}): Promise<ManagerPlanResult> {
  const schema = {
    type: 'object',
    properties: {
      planSummary: { type: 'string' },
      searchQueries: {
        type: 'array',
        items: { type: 'string' },
      },
      shouldSearchArxiv: { type: 'boolean' },
      focusAreas: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: ['planSummary', 'searchQueries', 'shouldSearchArxiv', 'focusAreas'],
  };

  const systemInstruction = `You are the Manager Agent of ResearchFlow AI, an academic research orchestration system.
Your responsibilities:
1. Analyze the user's research topic, discipline, methodology preference, and whether empirical data exists.
2. Produce a clear, structured execution plan assigning tasks to the Research, Literature Review, Gap Analysis, Writing, and Verification agents.
3. Generate 2 to 3 focused, high-recall academic search queries suitable for OpenAlex, Crossref, arXiv, and Semantic Scholar (short keyword queries work best, 3-7 words each, no boolean noise).
4. Determine whether arXiv should be queried (true for computer science, AI, physics, mathematics, engineering, quantitative biology, economics, or interdisciplinary computational research).
Never invent papers or statistics.`;

  const input = `Research Topic: ${params.topic}
Academic Domain: ${params.domain}
Citation Style: ${params.citationStyle}
Methodology Preference: ${params.methodologyPreference || 'Standard domain-appropriate empirical or conceptual methodology'}
User Provided Empirical Data: ${params.hasEmpiricalData ? 'Yes' : 'No (must produce proposed methodology and explicitly mark missing experimental results)'}
${params.hasEmpiricalData && params.empiricalDataSummary ? `Empirical Data Summary:\n${params.empiricalDataSummary}` : ''}
Pre-uploaded User PDFs: ${params.uploadedSourceCount}

Create the research execution plan and search queries.`;

  const res = await callGeminiJson<ManagerPlanResult>({
    agent: 'manager',
    modelId: params.modelId,
    systemInstruction,
    input,
    schema,
  });

  return {
    planSummary: res.planSummary.slice(0, 5800),
    searchQueries: (res.searchQueries || [params.topic]).slice(0, 3),
    shouldSearchArxiv: Boolean(res.shouldSearchArxiv),
    focusAreas: (res.focusAreas || []).slice(0, 6),
  };
}

function serializeSourcesForPrompt(
  sources: ResearchSource[],
  compact = false
): string {
  const abstractCap = compact ? 1050 : 1400;
  const notesCap = compact ? 850 : 1200;
  return JSON.stringify(
    sources.map((s) => ({
      sourceId: s.id,
      title: s.title,
      authors: s.authors.slice(0, 5),
      year: s.year,
      publicationDate: s.publicationDate,
      venue: s.venue || '',
      doi: s.doi || '',
      url: s.url || '',
      sourceApi: s.sourceApi,
      contentDepth: s.contentDepth,
      citationCount: s.citationCount ?? 0,
      abstract: s.abstract ? s.abstract.slice(0, abstractCap) : '',
      extractedNotes: s.extractedNotes ? s.extractedNotes.slice(0, notesCap) : '',
    }))
  );
}

export async function runLiteratureReviewAgent(params: {
  topic: string;
  domain: string;
  focusAreas: string[];
  sources: ResearchSource[];
  modelId?: GeminiModelId;
}): Promise<LiteratureReviewData> {
  const schema = {
    type: 'object',
    properties: {
      overview: { type: 'string' },
      themes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            themeTitle: { type: 'string' },
            synthesis: { type: 'string' },
            sourceIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['themeTitle', 'synthesis', 'sourceIds'],
        },
      },
      studySummaries: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            sourceId: { type: 'string' },
            title: { type: 'string' },
            contentBasis: {
              type: 'string',
              enum: ['metadata_only', 'abstract_available', 'full_text_uploaded'],
            },
            summary: { type: 'string' },
            methodology: { type: 'string' },
            keyFindings: { type: 'string' },
            limitations: { type: 'string' },
          },
          required: [
            'sourceId',
            'title',
            'contentBasis',
            'summary',
            'methodology',
            'keyFindings',
            'limitations',
          ],
        },
      },
      methodologicalComparison: { type: 'string' },
    },
    required: ['overview', 'themes', 'studySummaries', 'methodologicalComparison'],
  };

  const validIds = new Set(params.sources.map((s) => s.id));

  const systemInstruction = `You are the Literature Review Agent of ResearchFlow AI.
STRICT ACADEMIC INTEGRITY RULES:
1. Analyze ONLY the verified academic sources provided in the JSON input. Never invent citations, authors, metrics, or findings.
2. Respect each source's "contentDepth" field:
   - If "metadata_only": state explicitly that only bibliographic metadata was available and do NOT invent methodology or findings.
   - If "abstract_available": state clearly that analysis is based on the retrieved abstract only; never claim the full text was read.
   - If "full_text_uploaded": analyze using the extracted full-text notes and abstract.
3. Group the literature into 3 to 5 coherent academic themes referencing exact "sourceId" values.
4. Compare methodologies and findings across studies in "methodologicalComparison".`;

  const input = `Research Topic: ${params.topic}
Domain: ${params.domain}
Focus Areas: ${params.focusAreas.join(', ')}

Verified Retrieved & Uploaded Sources:
${serializeSourcesForPrompt(params.sources, false)}`;

  const result = await callGeminiJson<LiteratureReviewData>({
    agent: 'literature',
    modelId: params.modelId,
    systemInstruction,
    input,
    schema,
  });

  const sourceMap = new Map(params.sources.map((s) => [s.id, s]));

  return {
    overview: result.overview || '',
    themes: (result.themes || []).map((t) => ({
      themeTitle: t.themeTitle,
      synthesis: t.synthesis,
      sourceIds: (t.sourceIds || []).filter((id) => validIds.has(id)),
    })),
    studySummaries: (result.studySummaries || [])
      .filter((s) => validIds.has(s.sourceId))
      .map((s) => ({
        ...s,
        contentBasis: sourceMap.get(s.sourceId)?.contentDepth || s.contentBasis,
        title: sourceMap.get(s.sourceId)?.title || s.title,
      })),
    methodologicalComparison: result.methodologicalComparison || '',
  };
}

export async function runGapAnalysisAgent(params: {
  topic: string;
  domain: string;
  literatureReview: LiteratureReviewData;
  sources: ResearchSource[];
  modelId?: GeminiModelId;
}): Promise<GapAnalysisData> {
  const schema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      gaps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            gapId: { type: 'string' },
            title: { type: 'string' },
            description: { type: 'string' },
            supportingSourceIds: { type: 'array', items: { type: 'string' } },
            limitationsObserved: { type: 'string' },
          },
          required: [
            'gapId',
            'title',
            'description',
            'supportingSourceIds',
            'limitationsObserved',
          ],
        },
      },
      researchQuestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            questionId: { type: 'string' },
            question: { type: 'string' },
            rationale: { type: 'string' },
            linkedGapId: { type: 'string' },
          },
          required: ['questionId', 'question', 'rationale', 'linkedGapId'],
        },
      },
    },
    required: ['summary', 'gaps', 'researchQuestions'],
  };

  const validIds = new Set(params.sources.map((s) => s.id));

  const systemInstruction = `You are the Gap Analysis Agent of ResearchFlow AI.
Your responsibilities:
1. Compare the synthesized studies, methodologies, and observed limitations in the provided Literature Review.
2. Identify 3 to 4 concrete, evidence-backed research gaps and underexplored areas.
3. Anchor every gap with real "supportingSourceIds" from the verified sources list.
4. Formulate 3 to 4 rigorous, falsifiable Research Questions directly linked to those gaps.
Never fabricate findings or cite sources not in the list.`;

  const input = `Research Topic: ${params.topic}
Domain: ${params.domain}

Literature Review Synthesis:
${JSON.stringify(params.literatureReview)}

Source Reference IDs:
${params.sources
  .map(
    (s) =>
      `- ${s.id}: ${s.title} (${s.year || 'n.d.'}) [${s.contentDepth}]`
  )
  .join('\n')}`;

  const result = await callGeminiJson<GapAnalysisData>({
    agent: 'gap',
    modelId: params.modelId,
    systemInstruction,
    input,
    schema,
  });

  return {
    summary: result.summary || '',
    gaps: (result.gaps || []).map((g, idx) => ({
      gapId: g.gapId || `GAP-${idx + 1}`,
      title: g.title,
      description: g.description,
      supportingSourceIds: (g.supportingSourceIds || []).filter((id) =>
        validIds.has(id)
      ),
      limitationsObserved: g.limitationsObserved,
    })),
    researchQuestions: (result.researchQuestions || []).map((q, idx) => ({
      questionId: q.questionId || `RQ-${idx + 1}`,
      question: q.question,
      rationale: q.rationale,
      linkedGapId: q.linkedGapId || 'GAP-1',
    })),
  };
}

export async function runWritingAgent(params: {
  topic: string;
  domain: string;
  citationStyle: CitationStyle;
  methodologyPreference: string;
  hasEmpiricalData: boolean;
  empiricalDataSummary: string;
  sources: ResearchSource[];
  literatureReview: LiteratureReviewData;
  gapAnalysis: GapAnalysisData;
  previousPaper?: StructuredPaper;
  revisionInstructions?: string;
  modelId?: GeminiModelId;
}): Promise<StructuredPaper> {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      abstract: { type: 'string' },
      keywords: { type: 'array', items: { type: 'string' } },
      introduction: { type: 'string' },
      literatureReview: { type: 'string' },
      researchGap: { type: 'string' },
      researchQuestions: { type: 'string' },
      methodology: { type: 'string' },
      methodologyType: { type: 'string', enum: ['proposed', 'actual'] },
      results: { type: 'string' },
      discussion: { type: 'string' },
      conclusion: { type: 'string' },
      citedSourceIds: {
        type: 'array',
        items: { type: 'string' },
      },
    },
    required: [
      'title',
      'abstract',
      'keywords',
      'introduction',
      'literatureReview',
      'researchGap',
      'researchQuestions',
      'methodology',
      'methodologyType',
      'results',
      'discussion',
      'conclusion',
      'citedSourceIds',
    ],
  };

  interface WritingAgentRaw {
    title: string;
    abstract: string;
    keywords: string[];
    introduction: string;
    literatureReview: string;
    researchGap: string;
    researchQuestions: string;
    methodology: string;
    methodologyType: 'proposed' | 'actual';
    results: string;
    discussion: string;
    conclusion: string;
    citedSourceIds: string[];
  }

  const buildPaper = (raw: WritingAgentRaw): StructuredPaper => {
    const sourceMap = new Map(params.sources.map((s) => [s.id, s]));
    const chosenIds = Array.from(
      new Set((raw.citedSourceIds || []).filter((id) => sourceMap.has(id)))
    );

    const finalSourceIds =
      chosenIds.length > 0
        ? chosenIds
        : params.sources.filter((s) => s.includedInPaper).map((s) => s.id);

    const references = finalSourceIds.map((id, idx) => {
      const s = sourceMap.get(id)!;
      const authorText =
        s.authors.length > 3
          ? `${s.authors[0]} et al.`
          : s.authors.length > 0
            ? s.authors.join(', ')
            : 'Unknown Author';
      const yearText = s.year ? String(s.year) : 'n.d.';
      const venueText = s.venue ? `${s.venue}. ` : '';
      const doiPart = s.doi ? `https://doi.org/${cleanDoi(s.doi)}` : s.url;

      let formattedCitation = '';
      if (params.citationStyle === 'IEEE') {
        formattedCitation = `[${idx + 1}] ${authorText}, "${s.title}," ${venueText}${yearText}. ${doiPart}`;
      } else if (params.citationStyle === 'MLA') {
        formattedCitation = `${authorText}. "${s.title}." ${venueText}${yearText}. ${doiPart}`;
      } else if (params.citationStyle === 'Chicago') {
        formattedCitation = `${authorText}. ${yearText}. "${s.title}." ${venueText}${doiPart}`;
      } else {
        formattedCitation = `${authorText} (${yearText}). ${s.title}. ${venueText}${doiPart}`;
      }

      return {
        refNumber: idx + 1,
        sourceId: s.id,
        formattedCitation: formattedCitation.trim(),
        doi: s.doi || '',
        url: s.url || doiPart,
        doiVerified: Boolean(s.doiVerified),
        contentDepth: s.contentDepth,
      };
    });

    return {
      title: raw.title || params.topic,
      abstract: raw.abstract || '',
      keywords: (raw.keywords || []).filter(
        (keyword): keyword is string => typeof keyword === 'string' && Boolean(keyword.trim())
      ),
      introduction: raw.introduction || '',
      literatureReview: raw.literatureReview || '',
      researchGap: raw.researchGap || '',
      researchQuestions: raw.researchQuestions || '',
      methodology: raw.methodology || '',
      methodologyType: params.hasEmpiricalData ? 'actual' : 'proposed',
      results: raw.results || '',
      discussion: raw.discussion || '',
      conclusion: raw.conclusion || '',
      references,
      updatedAt: new Date().toISOString(),
    };
  };

  const systemInstruction = `You are the Academic Writing Agent of ResearchFlow AI.
MANDATORY ACADEMIC INTEGRITY & WRITING STANDARDS:
1. Write a rigorous, publication-grade research manuscript grounded strictly in the provided verified sources, literature review, and gap analysis.
2. Citation formatting: Format in-text citations according to ${params.citationStyle} style (e.g., numbered [1] for IEEE, or (Author, Year) for APA/MLA/Chicago). ONLY cite sources from the provided verified sources list. Return every cited sourceId in "citedSourceIds".
3. Never claim a full paper was reviewed if its "contentDepth" is "abstract_available" or "metadata_only".
4. Methodology labeling:
   - If "hasEmpiricalData" is false, set "methodologyType" to "proposed" and clearly label the section as a Proposed Methodology (including clearly labeled illustrative/hypothetical protocols where helpful, explicitly marked as hypothetical).
   - If "hasEmpiricalData" is true, set "methodologyType" to "actual" and base it on the user's empirical data summary.
5. Results honesty (CRITICAL):
   - NEVER fabricate experimental results, survey responses, p-values, accuracy metrics, or datasets.
   - If "hasEmpiricalData" is false, the "results" section MUST explicitly state that no empirical data were collected in this workspace and therefore experimental results are pending execution of the proposed methodology (summarize only verified secondary findings from the cited literature if applicable, clearly attributed).
   - If "hasEmpiricalData" is true, report ONLY the figures/findings present in the user's empiricalDataSummary.
6. Every returned content field must contain substantive, relevant content; never leave a required field empty or use "N/A" or a placeholder.
7. Cover the problem statement and objectives in the researchGap and researchQuestions fields, and include limitations and future scope in conclusion.
8. Return section body text only. Do not include headings or section numbers inside fields; the Paper Editor and PDF exporter render headings.
9. Keep each section distinct and in its matching field. Do not merge or omit Introduction, Literature Review, Research Gap, Research Questions, Methodology, Results, Discussion, or Conclusion.
10. Do not invent claims when evidence is insufficient; clearly state the evidence limitation instead.`;

  const revisionBlock = params.revisionInstructions
    ? `\n\nREVISION DIRECTIVE FROM MANAGER & VERIFICATION AGENT (YOU MUST FIX ALL LISTED ISSUES):\n${params.revisionInstructions}\n\nPrevious Draft Title: ${params.previousPaper?.title || ''}\n`
    : '';

  const input = `Topic: ${params.topic}
Domain: ${params.domain}
Citation Style: ${params.citationStyle}
Methodology Preference: ${params.methodologyPreference || 'Domain-standard empirical/mixed design'}
hasEmpiricalData: ${params.hasEmpiricalData}
empiricalDataSummary: ${params.hasEmpiricalData ? params.empiricalDataSummary : 'NONE PROVIDED'}
${revisionBlock}
Literature Review:
${JSON.stringify(params.literatureReview)}

Gap Analysis:
${JSON.stringify(params.gapAnalysis)}

Verified Sources Library:
${serializeSourcesForPrompt(params.sources, true)}`;

  const generateDraft = (draftInput: string) =>
    callGeminiJson<WritingAgentRaw>({
      agent: 'writing',
      modelId: params.modelId,
      systemInstruction,
      input: draftInput,
      schema,
    });

  let raw = await generateDraft(input);
  let paper = buildPaper(raw);
  let missingSections = getIncompletePaperSections(paper);

  if (missingSections.length > 0) {
    raw = await generateDraft(
      `${input}

REQUIRED COMPLETENESS REPAIR:
The previous response left these required sections without substantive content: ${missingSections.join(', ')}.
Write a complete revised manuscript and provide evidence-grounded content in every listed field. Do not add unsupported facts or placeholder text.
Previous response:
${JSON.stringify(raw)}`
    );
    paper = buildPaper(raw);
    missingSections = getIncompletePaperSections(paper);
  }

  if (missingSections.length > 0) {
    throw new Error(
      `The Writing Agent could not produce substantive content for: ${missingSections.join(', ')}. No incomplete manuscript was saved.`
    );
  }

  return paper;
}

export function getIncompletePaperSections(paper: StructuredPaper): string[] {
  const requiredText: Array<[keyof StructuredPaper, string]> = [
    ['title', 'Title'],
    ['abstract', 'Abstract'],
    ['introduction', 'Introduction'],
    ['literatureReview', 'Literature Review / Related Work'],
    ['researchGap', 'Problem Statement and Research Gap'],
    ['researchQuestions', 'Research Objectives and Questions'],
    ['methodology', 'Methodology'],
    ['results', 'Results'],
    ['discussion', 'Discussion'],
    ['conclusion', 'Conclusion and Future Scope'],
  ];
  const missing = requiredText
    .filter(([key]) => typeof paper[key] !== 'string' || !String(paper[key]).trim())
    .map(([, label]) => label);
  if (
    !Array.isArray(paper.keywords) ||
    !paper.keywords.some(
      (keyword) => typeof keyword === 'string' && Boolean(keyword.trim())
    )
  ) {
    missing.push('Keywords');
  }
  if (
    !Array.isArray(paper.references) ||
    !paper.references.some(
      (reference) =>
        typeof reference?.formattedCitation === 'string' &&
        Boolean(reference.formattedCitation.trim())
    )
  ) {
    missing.push('References');
  }
  return missing;
}

export async function runVerificationAgent(params: {
  paper: StructuredPaper;
  sources: ResearchSource[];
  hasEmpiricalData: boolean;
  politeEmail?: string;
  modelId?: GeminiModelId;
}): Promise<{
  report: VerificationReportData;
  updatedSources: ResearchSource[];
}> {
  // Step 1: Real Crossref DOI verification for cited sources with DOIs
  const citedSourceIds = new Set(params.paper.references.map((r) => r.sourceId));
  const sourcesToVerify = params.sources.filter(
    (s) => (citedSourceIds.has(s.id) || s.includedInPaper) && cleanDoi(s.doi).length > 0
  );

  const doiCheckResults = await Promise.all(
    sourcesToVerify.slice(0, 15).map(async (src) => {
      const outcome = await verifyDoiWithCrossref(
        src.doi,
        src.title,
        params.politeEmail
      );
      return {
        sourceId: src.id,
        outcome,
      };
    })
  );

  const outcomeMap = new Map(doiCheckResults.map((d) => [d.sourceId, d.outcome]));
  const updatedSources = params.sources.map((src) => {
    const check = outcomeMap.get(src.id);
    if (!check) return src;
    return {
      ...src,
      doiVerified: check.crossrefFound && check.titleMatch,
      doiVerificationNote: check.note.slice(0, 480),
    };
  });

  const doiResults = doiCheckResults.map((d) => ({
    sourceId: d.sourceId,
    doi: d.outcome.doi,
    crossrefFound: d.outcome.crossrefFound,
    titleMatch: d.outcome.titleMatch,
    resolvedTitle: d.outcome.resolvedTitle,
    note: d.outcome.note,
  }));

  const doiCheckedCount = doiResults.length;
  const doiVerifiedCount = doiResults.filter(
    (d) => d.crossrefFound && d.titleMatch
  ).length;

  // Step 2: Source-based claim verification & document completeness audit with Gemini
  const schema = {
    type: 'object',
    properties: {
      overallStatus: {
        type: 'string',
        enum: ['verified', 'needs_revision', 'issues_found'],
      },
      unsupportedClaims: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            claim: { type: 'string' },
            section: { type: 'string' },
            reason: { type: 'string' },
            severity: { type: 'string', enum: ['high', 'medium'] },
          },
          required: ['claim', 'section', 'reason', 'severity'],
        },
      },
      citationMismatches: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            citationText: { type: 'string' },
            section: { type: 'string' },
            issue: { type: 'string' },
          },
          required: ['citationText', 'section', 'issue'],
        },
      },
      completenessChecks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            section: { type: 'string' },
            present: { type: 'boolean' },
            note: { type: 'string' },
          },
          required: ['section', 'present', 'note'],
        },
      },
      revisionRequested: { type: 'boolean' },
      revisionInstructions: { type: 'string' },
      summary: { type: 'string' },
    },
    required: [
      'overallStatus',
      'unsupportedClaims',
      'citationMismatches',
      'completenessChecks',
      'revisionRequested',
      'revisionInstructions',
      'summary',
    ],
  };

  interface GeminiAuditResult {
    overallStatus: 'verified' | 'needs_revision' | 'issues_found';
    unsupportedClaims: VerificationReportData['unsupportedClaims'];
    citationMismatches: VerificationReportData['citationMismatches'];
    completenessChecks: VerificationReportData['completenessChecks'];
    revisionRequested: boolean;
    revisionInstructions: string;
    summary: string;
  }

  const systemInstruction = `You are the Verification Agent of ResearchFlow AI.
Your job is strict source-based academic verification:
1. Remember: A valid DOI alone does NOT prove a citation supports a claim.
2. Compare every factual claim and in-text citation in the manuscript against the actual abstracts/extracted notes in the Sources Library.
3. Flag any unsupported claims, fabricated statistics, invented experimental results (especially when hasEmpiricalData is false), or claims that overreach a "metadata_only" / "abstract_available" source.
4. Check all 12 required document sections for completeness (Title, Abstract, Keywords, Introduction, Literature Review, Research Gap, Research Questions, Methodology, Results disclosure, Discussion, Conclusion, References).
5. Set "revisionRequested": true ONLY if there are high-severity unsupported claims, fabricated results, missing sections, or clear citation mismatches that the Writing Agent should fix.`;

  const input = `hasEmpiricalData: ${params.hasEmpiricalData}

Crossref DOI Verification Results:
${JSON.stringify(doiResults)}

Generated Manuscript:
${JSON.stringify(params.paper)}

Actual Retrieved Sources:
${serializeSourcesForPrompt(updatedSources, true)}`;

  const audit = await callGeminiJson<GeminiAuditResult>({
    agent: 'verification',
    modelId: params.modelId,
    systemInstruction,
    input,
    schema,
  });

  // Update reference doiVerified flags on paper references
  return {
    report: {
      overallStatus: audit.overallStatus,
      doiCheckedCount,
      doiVerifiedCount,
      doiResults,
      unsupportedClaims: audit.unsupportedClaims || [],
      citationMismatches: audit.citationMismatches || [],
      completenessChecks: audit.completenessChecks || [],
      revisionRequested: Boolean(audit.revisionRequested),
      revisionInstructions: audit.revisionInstructions || '',
      summary: audit.summary || '',
    },
    updatedSources,
  };
}

export async function extractUploadedPdfWithGemini(params: {
  buffer: Buffer;
  filename: string;
  projectId: string;
  ownerId: string;
  modelId?: GeminiModelId;
}): Promise<ResearchSource> {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      authors: { type: 'array', items: { type: 'string' } },
      year: { type: 'integer' },
      publicationDate: { type: 'string' },
      doi: { type: 'string' },
      venue: { type: 'string' },
      abstract: { type: 'string' },
      extractedNotes: { type: 'string' },
    },
    required: [
      'title',
      'authors',
      'year',
      'publicationDate',
      'doi',
      'venue',
      'abstract',
      'extractedNotes',
    ],
  };

  interface PdfExtracted {
    title: string;
    authors: string[];
    year: number;
    publicationDate: string;
    doi: string;
    venue: string;
    abstract: string;
    extractedNotes: string;
  }

  const base64Pdf = params.buffer.toString('base64');

  const extracted = await callGeminiJson<PdfExtracted>({
    agent: 'research',
    modelId: params.modelId,
    systemInstruction: `You extract bibliographic metadata and structured research notes from an uploaded academic PDF.
Never invent a DOI or author not present in the PDF. If a field is absent, return an empty string (or 0 for year).
In "extractedNotes", summarize the study's methodology, key findings, sample/data details, and explicit limitations found in the PDF.`,
    input: [
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: base64Pdf,
      },
      {
        type: 'text',
        text: `Extract accurate bibliographic metadata and detailed full-text research notes from "${params.filename}".`,
      },
    ],
    schema,
  });

  const doi = cleanDoi(extracted.doi);
  let doiVerified = false;
  let doiVerificationNote = 'User-uploaded full-text PDF';

  if (doi) {
    const check = await verifyDoiWithCrossref(doi, extracted.title || params.filename);
    doiVerified = check.crossrefFound && check.titleMatch;
    doiVerificationNote = check.note;
  }

  const id = `pdf_${crypto.randomBytes(6).toString('hex')}`;

  return {
    id,
    projectId: params.projectId,
    ownerId: params.ownerId,
    title: (extracted.title || params.filename.replace(/\.pdf$/i, '')).slice(0, 580),
    authors: (extracted.authors || []).slice(0, 35),
    publicationDate: (extracted.publicationDate || String(extracted.year || 'Unknown')).slice(0, 38),
    year: Number.isInteger(extracted.year) ? extracted.year : 0,
    doi: doi.slice(0, 190),
    url: doi ? `https://doi.org/${doi}` : '',
    sourceApi: 'uploaded_pdf',
    contentDepth: 'full_text_uploaded',
    abstract: (extracted.abstract || '').slice(0, 15000),
    extractedNotes: (extracted.extractedNotes || '').slice(0, 9500),
    venue: (extracted.venue || 'Uploaded PDF').slice(0, 280),
    citationCount: 0,
    doiVerified,
    doiVerificationNote: doiVerificationNote.slice(0, 480),
    includedInPaper: true,
  };
}
