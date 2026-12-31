export type AgentId =
  | 'manager'
  | 'research'
  | 'literature'
  | 'gap'
  | 'writing'
  | 'verification';

export type AgentStatus =
  | 'waiting'
  | 'running'
  | 'completed'
  | 'failed'
  | 'needs_revision';

export type CitationStyle = 'APA' | 'IEEE' | 'MLA' | 'Chicago';

export type ContentDepth =
  | 'metadata_only'
  | 'abstract_available'
  | 'full_text_uploaded';

export type SourceApi =
  | 'openalex'
  | 'crossref'
  | 'arxiv'
  | 'semantic_scholar'
  | 'uploaded_pdf';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-4-argon';

export type PersistenceMode = 'firebase' | 'local';

export type IntegrationId =
  | 'gemini'
  | 'openalex'
  | 'crossref'
  | 'arxiv'
  | 'semantic_scholar'
  | 'firebase';

export type IntegrationStatus =
  | 'connected'
  | 'not_configured'
  | 'invalid_credentials'
  | 'rate_limited'
  | 'service_unavailable';

export interface IntegrationSummary {
  id: IntegrationId;
  name: string;
  category: 'ai' | 'academic' | 'database';
  status: IntegrationStatus;
  keyStatus: string;
  tierInfo: string;
  freeTierAvailable: boolean;
  docsUrl: string;
  lastCheckedAt: string | null;
  latencyMs?: number | null;
  message: string;
  enabled: boolean;
}

export interface GeminiModelInfo {
  id: GeminiModelId;
  label: string;
  tier: 'free' | 'paid';
  description: string;
  limitsSummary: string;
  pricingNote: string;
  availableInApi: boolean;
  recommendedFallback?: boolean;
}

export interface AcademicApiSelection {
  openalex: boolean;
  crossref: boolean;
  arxiv: boolean;
  semantic_scholar: boolean;
}

export type AgentErrorCategory =
  | 'rate_limit_rpm'
  | 'rate_limit_tpm'
  | 'rate_limit_rpd'
  | 'invalid_credentials'
  | 'missing_config'
  | 'service_unavailable'
  | 'validation_error';

export interface AgentErrorDetail {
  agent: AgentId;
  category: AgentErrorCategory;
  title: string;
  explanation: string;
  affectedTarget: string;
  temporary: boolean;
  retryable: boolean;
  retryAfterSeconds?: number;
  solutions: string[];
  suggestedAlternativeModels: Array<{
    id: GeminiModelId;
    label: string;
    tier: 'free' | 'paid';
    note: string;
  }>;
  rawMessage?: string;
  occurredAt: string;
}

export type ProjectStatus =
  | 'draft'
  | 'running'
  | 'needs_revision'
  | 'awaiting_approval'
  | 'approved'
  | 'failed';

export interface AgentStepState {
  status: AgentStatus;
  message: string;
  attempts: number;
  updatedAt: string;
}

export type AgentStatesMap = Record<AgentId, AgentStepState>;

export interface ResearchSource {
  id: string;
  projectId: string;
  ownerId: string;
  title: string;
  authors: string[];
  publicationDate: string;
  year: number;
  doi: string;
  url: string;
  sourceApi: SourceApi;
  contentDepth: ContentDepth;
  abstract: string;
  extractedNotes?: string;
  venue?: string;
  citationCount?: number;
  doiVerified: boolean;
  doiVerificationNote?: string;
  includedInPaper: boolean;
  createdAt?: unknown;
}

export interface LiteratureTheme {
  themeTitle: string;
  synthesis: string;
  sourceIds: string[];
}

export interface StudySummary {
  sourceId: string;
  title: string;
  contentBasis: ContentDepth;
  summary: string;
  methodology: string;
  keyFindings: string;
  limitations: string;
}

export interface LiteratureReviewData {
  overview: string;
  themes: LiteratureTheme[];
  studySummaries: StudySummary[];
  methodologicalComparison: string;
}

export interface IdentifiedGap {
  gapId: string;
  title: string;
  description: string;
  supportingSourceIds: string[];
  limitationsObserved: string;
}

export interface CandidateResearchQuestion {
  questionId: string;
  question: string;
  rationale: string;
  linkedGapId: string;
}

export interface GapAnalysisData {
  summary: string;
  gaps: IdentifiedGap[];
  researchQuestions: CandidateResearchQuestion[];
}

export interface PaperReference {
  refNumber: number;
  sourceId: string;
  formattedCitation: string;
  doi: string;
  url: string;
  doiVerified: boolean;
  contentDepth: ContentDepth;
}

export interface StructuredPaper {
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
  references: PaperReference[];
  updatedAt?: string;
}

export interface DoiVerificationResult {
  sourceId: string;
  doi: string;
  crossrefFound: boolean;
  titleMatch: boolean;
  resolvedTitle: string;
  note: string;
}

export interface UnsupportedClaimFlag {
  claim: string;
  section: string;
  reason: string;
  severity: 'high' | 'medium';
}

export interface CitationMismatchFlag {
  citationText: string;
  section: string;
  issue: string;
}

export interface CompletenessCheckItem {
  section: string;
  present: boolean;
  note: string;
}

export interface VerificationReportData {
  overallStatus: 'verified' | 'needs_revision' | 'issues_found';
  doiCheckedCount: number;
  doiVerifiedCount: number;
  doiResults: DoiVerificationResult[];
  unsupportedClaims: UnsupportedClaimFlag[];
  citationMismatches: CitationMismatchFlag[];
  completenessChecks: CompletenessCheckItem[];
  revisionRequested: boolean;
  revisionInstructions: string;
  summary: string;
}

export interface ResearchProject {
  id: string;
  ownerId: string;
  topic: string;
  domain: string;
  citationStyle: CitationStyle;
  methodologyPreference?: string;
  hasEmpiricalData: boolean;
  empiricalDataSummary?: string;
  selectedModel?: GeminiModelId;
  targetSourceCount?: number;
  enabledApis?: AcademicApiSelection;
  searchQueries?: string[];
  focusAreas?: string[];
  shouldSearchArxiv?: boolean;
  lastError?: AgentErrorDetail | null;
  status: ProjectStatus;
  userApproved: boolean;
  workflowRunCount: number;
  currentPhase: string;
  planSummary?: string;
  agentStates?: AgentStatesMap;
  literatureReview?: LiteratureReviewData;
  gapAnalysis?: GapAnalysisData;
  paper?: StructuredPaper;
  verificationReport?: VerificationReportData;
  sourceCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentLogEntry {
  id: string;
  projectId: string;
  ownerId: string;
  agent: AgentId;
  status: AgentStatus;
  message: string;
  attempt: number;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  institution?: string;
  defaultCitationStyle: CitationStyle;
  politeEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppPage =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'new-project'
  | 'integrations'
  | 'agent-monitor'
  | 'sources'
  | 'literature-review'
  | 'gap-analysis'
  | 'paper-editor'
  | 'verification'
  | 'pdf-export'
  | 'history'
  | 'settings';
