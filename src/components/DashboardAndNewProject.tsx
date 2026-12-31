import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  FileText,
  Plug,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useVoiceRecognition } from '../hooks/useVoiceRecognition';
import { VoiceMicButton, VoiceStatusBar } from './VoiceMicControl';
import type {
  AcademicApiSelection,
  AgentLogEntry,
  AppPage,
  CitationStyle,
  GeminiModelId,
  GeminiModelInfo,
  IntegrationId,
  IntegrationSummary,
  PersistenceMode,
  ProjectStatus,
  ResearchProject,
} from '../types/research';

export function formatProjectStatus(status: ProjectStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'approved':
      return { label: 'Approved Final', textClass: 'text-emerald-700 dark:text-emerald-400' };
    case 'awaiting_approval':
      return { label: 'Awaiting Approval', textClass: 'text-blue-900 dark:text-blue-400' };
    case 'running':
      return { label: 'Running Agents', textClass: 'text-blue-700 dark:text-blue-300' };
    case 'needs_revision':
      return { label: 'Needs Revision', textClass: 'text-amber-700 dark:text-amber-400' };
    case 'failed':
      return { label: 'Failed', textClass: 'text-red-700 dark:text-red-400' };
    default:
      return { label: 'Draft', textClass: 'text-slate-600 dark:text-slate-400' };
  }
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleDateString();
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Recent';
}

interface DashboardViewProps {
  projects: ResearchProject[];
  logs: AgentLogEntry[];
  activeProject: ResearchProject | null;
  onSelectProject: (projectId: string) => void;
  onNavigate: (page: AppPage) => void;
}

export function DashboardView({
  projects,
  logs,
  activeProject,
  onSelectProject,
  onNavigate,
}: DashboardViewProps) {
  const activeAgentCount = projects.reduce(
    (count, project) =>
      count +
      Object.values(project.agentStates || {}).filter(
        (agent) => agent.status === 'running'
      ).length,
    0
  );
  const generatedPaperCount = projects.filter((project) => project.paper).length;
  const pendingVerificationCount = projects.filter(
    (project) =>
      project.status === 'awaiting_approval' || project.status === 'needs_revision'
  ).length;
  const recentActivity = logs.slice(-5).reverse();

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-700 dark:text-blue-400 mb-2">
            Research workspace
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Good research starts here.
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            A clear view of your projects, agents, and review queue.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new-project')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors cursor-pointer shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          New research
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Active Agents',
            value: activeAgentCount,
            detail: 'Currently running across projects',
            Icon: Bot,
          },
          {
            label: 'Papers Generated',
            value: generatedPaperCount,
            detail: 'Saved research manuscripts',
            Icon: FileText,
          },
          {
            label: 'Pending Verifications',
            value: pendingVerificationCount,
            detail: 'Awaiting review or revision',
            Icon: CheckCircle2,
          },
          {
            label: 'API Requests',
            value: '—',
            detail: 'Usage totals are not tracked',
            Icon: Plug,
          },
        ].map(({ label, value, detail, Icon }) => (
          <div
            key={label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {label}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                  {value}
                </p>
              </div>
              <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
              {detail}
            </p>
          </div>
        ))}
      </div>

      {/* Active Project Focus Panel */}
      {activeProject ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{activeProject.domain}</span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.citationStyle}</span>
                <span aria-hidden="true">·</span>
                <span className={formatProjectStatus(activeProject.status).textClass}>
                  {formatProjectStatus(activeProject.status).label}
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {activeProject.topic}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Current phase: {activeProject.currentPhase} · {activeProject.sourceCount} verified sources
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('agent-monitor')}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Monitor Agents
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(activeProject.paper ? 'paper-editor' : 'sources')
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors cursor-pointer"
              >
                {activeProject.paper ? 'Open Paper Editor' : 'Inspect Sources'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <FilePlus2 className="w-8 h-8 text-blue-900 dark:text-blue-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
            Start your first multi-agent research project
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            Enter a research topic, optionally attach primary PDFs or empirical findings, and let the six Gemini agents discover real literature, map research gaps, and draft a citation-verified manuscript.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('new-project')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors cursor-pointer"
          >
            Create Research Project
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent research projects
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Your latest saved work
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-900 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              View history
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 text-center">
              <FilePlus2 className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                No research projects yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Create a project to start building your research workspace.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4">
              {projects.slice(0, 6).map((project) => {
                const status = formatProjectStatus(project.status);
                return (
                  <article
                    key={project.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors min-w-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {project.domain} · {project.citationStyle}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 line-clamp-2">
                          {project.paper?.title || project.topic}
                        </h3>
                      </div>
                      <span className={`text-[11px] font-medium whitespace-nowrap ${status.textClass}`}>
                        {status.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 line-clamp-2">
                      {project.currentPhase || 'Research project'}
                    </p>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {project.sourceCount} sources · Updated {formatTimestamp(project.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(project.id);
                          onNavigate(project.paper ? 'paper-editor' : 'agent-monitor');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                      >
                        Open
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent activity
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Active project agent events
            </p>
          </div>
          {recentActivity.length > 0 ? (
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="px-5 py-3.5 flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Activity className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white capitalize">
                      {entry.agent} agent · {entry.status.replace('_', ' ')}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 break-words">
                      {entry.message}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      {formatTimestamp(entry.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="p-8 text-center">
              <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recorded agent activity for the active project yet.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

interface NewProjectViewProps {
  defaultCitationStyle: CitationStyle;
  emailVerified: boolean;
  selectedModel: GeminiModelId;
  onChangeModel: (model: GeminiModelId) => void;
  enabledApis: AcademicApiSelection;
  onChangeEnabledApis: (apis: AcademicApiSelection) => void;
  politeEmail: string;
  onChangePoliteEmail: (email: string) => void;
  persistenceMode: PersistenceMode;
  onChangePersistenceMode: (mode: PersistenceMode) => void;
  firebaseUserEmail: string | null;
  onNavigate: (page: AppPage) => void;
  onCreateAndRun: (params: {
    topic: string;
    domain: string;
    citationStyle: CitationStyle;
    methodologyPreference: string;
    hasEmpiricalData: boolean;
    empiricalDataSummary: string;
    pdfFiles: File[];
    selectedModel: GeminiModelId;
    targetSourceCount: number;
    enabledApis: AcademicApiSelection;
    persistenceMode: PersistenceMode;
  }) => Promise<void>;
}

const WIZARD_STEPS = [
  '1. AI Model',
  '2. Academic APIs',
  '3. Persistence',
  '4. Research Scope',
  '5. Pre-Launch Check',
];

export function NewProjectView({
  defaultCitationStyle,
  emailVerified,
  selectedModel,
  onChangeModel,
  enabledApis,
  onChangeEnabledApis,
  politeEmail,
  onChangePoliteEmail,
  persistenceMode,
  onChangePersistenceMode,
  firebaseUserEmail,
  onNavigate,
  onCreateAndRun,
}: NewProjectViewProps) {
  const [step, setStep] = useState<number>(0);

  // Step 1: Gemini model & live check
  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [keyStatusMsg, setKeyStatusMsg] = useState<string>('Checking Gemini API status...');
  const [paidConfirmed, setPaidConfirmed] = useState<boolean>(
    selectedModel === 'gemini-4-neon' ||
      selectedModel === 'gemini-4-carbon' ||
      selectedModel === 'gemini-4-argon'
  );
  const [checkingGemini, setCheckingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<IntegrationSummary | null>(null);

  // Step 2: Academic APIs & live checks
  const [checkingApis, setCheckingApis] = useState(false);
  const [apiResults, setApiResults] = useState<Record<string, IntegrationSummary>>({});

  // Step 4: Research configuration
  const [topic, setTopic] = useState('');
  const [domain, setDomain] = useState('Computer Science & AI');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>(defaultCitationStyle);
  const [methodologyPreference, setMethodologyPreference] = useState('');
  const [targetSourceCount, setTargetSourceCount] = useState<number>(15);
  const [hasEmpiricalData, setHasEmpiricalData] = useState(false);
  const [empiricalDataSummary, setEmpiricalDataSummary] = useState('');
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);

  // Step 5: Launch gate
  const [launchConfirmed, setLaunchConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const voice = useVoiceRecognition({
    value: topic,
    onChange: setTopic,
    active: step === 3,
    maxLength: 500,
  });

  useEffect(() => {
    let active = true;
    const loadModels = async () => {
      try {
        const res = await fetch('/api/gemini/models');
        const data = (await res.json()) as {
          keyConfigured?: boolean;
          keyValid?: boolean;
          statusMessage?: string;
          models?: GeminiModelInfo[];
        };
        if (!active) return;
        setKeyConfigured(Boolean(data.keyConfigured));
        setKeyStatusMsg(data.statusMessage || 'Model list retrieved.');
        if (data.models) setModels(data.models);
      } catch (err) {
        if (!active) return;
        setKeyStatusMsg(
          err instanceof Error ? err.message : 'Unable to query Gemini models.'
        );
      }
    };
    void loadModels();
    return () => {
      active = false;
    };
  }, []);

  const runGeminiCheck = async () => {
    setCheckingGemini(true);
    setError(null);
    try {
      const res = await fetch('/api/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'gemini', modelId: selectedModel }),
      });
      const data = (await res.json()) as { results?: IntegrationSummary[] };
      const outcome = data.results?.[0] || null;
      setGeminiTestResult(outcome);
      if (outcome) {
        setKeyConfigured(outcome.status !== 'not_configured');
        setKeyStatusMsg(outcome.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingGemini(false);
    }
  };

  const runAcademicChecks = async () => {
    setCheckingApis(true);
    setError(null);
    try {
      const selectedIds = (
        ['openalex', 'crossref', 'arxiv', 'semantic_scholar'] as const
      ).filter((id) => enabledApis[id]);

      const responses = await Promise.all(
        selectedIds.map(async (id) => {
          const res = await fetch('/api/integrations/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ target: id as IntegrationId, politeEmail }),
          });
          const data = (await res.json()) as { results?: IntegrationSummary[] };
          return data.results?.[0];
        })
      );

      const nextMap: Record<string, IntegrationSummary> = { ...apiResults };
      for (const item of responses) {
        if (item) nextMap[item.id] = item;
      }
      setApiResults(nextMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingApis(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    setPdfFiles((prev) => [...prev, ...files].slice(0, 5));
  };

  const removePdf = (index: number) => {
    setPdfFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const validateStep = (currentStep: number): boolean => {
    setError(null);
    if (currentStep === 0) {
      const selectedInfo = models.find((m) => m.id === selectedModel);
      if (selectedInfo?.tier === 'paid' && !paidConfirmed) {
        setError(
          'Please explicitly confirm paid-tier billing or choose a free-tier model (Gemini 4 Hydrogen or Gemini 3.5 Flash-Lite).'
        );
        return false;
      }
      if (keyConfigured === false) {
        setError(
          'GEMINI_API_KEY is not configured in AI Studio Settings → Secrets. Configure it first and run the availability check.'
        );
        return false;
      }
    }
    if (currentStep === 1) {
      const anyApiEnabled =
        enabledApis.openalex ||
        enabledApis.crossref ||
        enabledApis.arxiv ||
        enabledApis.semantic_scholar;
      if (!anyApiEnabled) {
        setError(
          'Enable at least one academic discovery API (e.g., OpenAlex or Crossref) or proceed only if uploading primary PDFs.'
        );
        return false;
      }
    }
    if (currentStep === 2) {
      if (persistenceMode === 'firebase' && firebaseUserEmail && !emailVerified) {
        setError(
          'Your Firebase email is not yet verified. Verify your email or select Local Session Storage Mode to run without Firestore.'
        );
        return false;
      }
      if (persistenceMode === 'firebase' && !firebaseUserEmail) {
        setError(
          'You are not signed in to Firebase. Select Local Session Storage Mode or sign in first.'
        );
        return false;
      }
    }
    if (currentStep === 3) {
      if (topic.trim().length < 5) {
        setError('Please provide a descriptive research topic (at least 5 characters).');
        return false;
      }
      if (hasEmpiricalData && empiricalDataSummary.trim().length < 15) {
        setError(
          'Please summarize your actual empirical results/dataset or uncheck the empirical data option.'
        );
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(s + 1, WIZARD_STEPS.length - 1));
    }
  };

  const handleLaunch = async () => {
    setError(null);
    if (!validateStep(0) || !validateStep(2) || !validateStep(3)) return;
    if (!launchConfirmed) {
      setError('Please confirm the configuration summary before starting the multi-agent pipeline.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateAndRun({
        topic: topic.trim(),
        domain: domain.trim(),
        citationStyle,
        methodologyPreference: methodologyPreference.trim(),
        hasEmpiricalData,
        empiricalDataSummary: empiricalDataSummary.trim(),
        pdfFiles,
        selectedModel,
        targetSourceCount,
        enabledApis,
        persistenceMode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  };

  const selectedModelInfo = models.find((m) => m.id === selectedModel);
  const enabledApiNames = (
    [
      ['openalex', 'OpenAlex'],
      ['crossref', 'Crossref'],
      ['arxiv', 'arXiv'],
      ['semantic_scholar', 'Semantic Scholar'],
    ] as const
  )
    .filter(([k]) => enabledApis[k])
    .map(([, label]) => label);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Interactive Research Setup Assistant
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Validate your Gemini model, academic discovery APIs, persistence mode, and research brief before launching the six agents.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('integrations')}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          Open API &amp; Integrations
        </button>
      </div>

      {/* Step Indicator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {WIZARD_STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (idx <= step || validateStep(step)) setStep(idx);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                idx === step
                  ? 'bg-blue-900 text-white'
                  : idx < step
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: AI MODEL & GEMINI KEY READINESS */}
        {step === 0 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Step 1 — AI Model &amp; Gemini API Configuration
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Choose the Gemini model powering the six agents, review free-tier limits, and verify your server API key before making any agent calls.
              </p>
            </div>

            <div
              className={`p-4 rounded-xl border text-xs space-y-2 ${
                keyConfigured === false
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Gemini API Key Status:{' '}
                  {keyConfigured === null
                    ? 'Checking...'
                    : keyConfigured
                      ? 'Configured via Server Secrets'
                      : 'Not Configured'}
                </span>
                <button
                  type="button"
                  disabled={checkingGemini}
                  onClick={() => void runGeminiCheck()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  {checkingGemini ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Check Availability &amp; Key
                </button>
              </div>
              <p>{keyStatusMsg}</p>
              {geminiTestResult && (
                <p className="font-medium text-slate-900 dark:text-white">
                  Live Check: {geminiTestResult.status.toUpperCase()} — {geminiTestResult.message}
                </p>
              )}
              {keyConfigured === false && (
                <div className="pt-2 border-t border-amber-200 dark:border-amber-800 space-y-1">
                  <p className="font-semibold">How to configure GEMINI_API_KEY:</p>
                  <p>
                    1. Create or copy your key at{' '}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-semibold"
                    >
                      Google AI Studio API Keys
                    </a>
                    .
                  </p>
                  <p>
                    2. Add <code className="font-mono">GEMINI_API_KEY</code> in{' '}
                    <strong>AI Studio Settings → Secrets</strong> (server-side only for security).
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Select Gemini Model
              </label>
              <div className="grid grid-cols-1 gap-2.5">
                {models.map((m) => {
                  const selected = selectedModel === m.id;
                  return (
                    <label
                      key={m.id}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-colors block ${
                        selected
                          ? 'border-blue-900 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="geminiModel"
                            checked={selected}
                            onChange={() => onChangeModel(m.id)}
                            className="mt-1 text-blue-900"
                          />
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {m.label}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                              {m.description}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              Limits &amp; Pricing: {m.limitsSummary} · {m.pricingNote}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap ${
                            m.tier === 'free'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {m.tier === 'free' ? 'Free-Tier Compatible' : 'Paid Key Required'}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {selectedModelInfo?.tier === 'paid' && (
              <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={paidConfirmed}
                  onChange={(e) => setPaidConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-blue-900"
                />
                <span>
                  I explicitly approve using paid model <strong>{selectedModelInfo.label}</strong> and confirm Cloud Billing is enabled on my Gemini API key.
                </span>
              </label>
            )}
          </div>
        )}

        {/* STEP 2: ACADEMIC APIS */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Step 2 — Academic Discovery APIs
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Select which real academic databases the Research Agent queries. All four provide free access; test connectivity or skip optional providers.
                </p>
              </div>
              <button
                type="button"
                disabled={checkingApis}
                onClick={() => void runAcademicChecks()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {checkingApis ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                Test Selected APIs
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'openalex' as const,
                    name: 'OpenAlex',
                    note: 'Free · 100k req/day polite pool · Broad scholarly works & reconstructed abstracts',
                    docs: 'https://docs.openalex.org/',
                  },
                  {
                    id: 'crossref' as const,
                    name: 'Crossref',
                    note: 'Free · Keyless REST API · Official DOI metadata & Verification Agent validation',
                    docs: 'https://api.crossref.org/swagger-ui/index.html',
                  },
                  {
                    id: 'arxiv' as const,
                    name: 'arXiv',
                    note: 'Free · Keyless Atom API · Preprints for CS, AI, Physics, Math & Quantitative fields',
                    docs: 'https://info.arxiv.org/help/api/index.html',
                  },
                  {
                    id: 'semantic_scholar' as const,
                    name: 'Semantic Scholar',
                    note: 'Free shared quota · Citation counts & abstracts (optional API key in Secrets raises limits)',
                    docs: 'https://www.semanticscholar.org/product/api',
                  },
                ] as const
              ).map((api) => {
                const live = apiResults[api.id];
                return (
                  <div
                    key={api.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enabledApis[api.id]}
                          onChange={(e) =>
                            onChangeEnabledApis({
                              ...enabledApis,
                              [api.id]: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300 text-blue-900"
                        />
                        {api.name}
                      </label>
                      <a
                        href={api.docs}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-900 dark:text-blue-400 hover:underline"
                      >
                        Docs
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{api.note}</p>
                    {live && (
                      <p
                        className={`text-[11px] font-medium ${
                          live.status === 'connected'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {live.status.toUpperCase()}: {live.message}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Polite Pool Contact Email (Optional — improves OpenAlex &amp; Crossref reliability)
              </label>
              <input
                type="email"
                value={politeEmail}
                onChange={(e) => onChangePoliteEmail(e.target.value)}
                placeholder="researcher@university.edu"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        )}

        {/* STEP 3: DATABASE & PERSISTENCE */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Step 3 — Database &amp; Project Persistence
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Choose whether to save this research project, sources, and agent checkpoints in Cloud Firestore or run in browser Local Session Storage mode.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <label
                className={`p-4 rounded-xl border cursor-pointer space-y-2 ${
                  persistenceMode === 'firebase'
                    ? 'border-blue-900 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <input
                    type="radio"
                    name="persistenceMode"
                    checked={persistenceMode === 'firebase'}
                    onChange={() => onChangePersistenceMode('firebase')}
                  />
                  Firebase Auth &amp; Cloud Firestore (Recommended)
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Persists projects, verified sources, agent logs, and workflow checkpoints across sessions and devices.
                </p>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  Status:{' '}
                  {firebaseUserEmail
                    ? emailVerified
                      ? `Signed in & verified (${firebaseUserEmail})`
                      : `Signed in (${firebaseUserEmail}) — Email verification required`
                    : 'Not signed in'}
                </p>
              </label>

              <label
                className={`p-4 rounded-xl border cursor-pointer space-y-2 ${
                  persistenceMode === 'local'
                    ? 'border-blue-900 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <input
                    type="radio"
                    name="persistenceMode"
                    checked={persistenceMode === 'local'}
                    onChange={() => onChangePersistenceMode('local')}
                  />
                  Local Session Storage Mode (No Cloud Writes)
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Stores projects, sources, and agent checkpoints strictly inside your browser&apos;s local storage. Works immediately even without Firestore writes.
                </p>
                <p className="font-medium text-emerald-700 dark:text-emerald-400">
                  Status: Ready locally
                </p>
              </label>
            </div>
          </div>
        )}

        {/* STEP 4: RESEARCH TOPIC & SCOPE */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Step 4 — Research Topic &amp; Manuscript Scope
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Provide your working question, domain, citation standard, target source count, and any primary PDFs or empirical measurements.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Research Topic or Working Question
              </label>
              <div className="relative">
                <textarea
                  rows={3}
                  required
                  maxLength={500}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Retrieval-augmented verification methods for reducing citation hallucination in clinical decision support"
                  className="w-full pl-3.5 pr-12 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
                <div className="absolute top-2.5 right-2.5">
                  <VoiceMicButton
                    status={voice.status}
                    isSupported={voice.isSupported}
                    onToggle={voice.toggle}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {topic.length}/500 characters
                </p>
              </div>
              <VoiceStatusBar
                status={voice.status}
                isSupported={voice.isSupported}
                errorMessage={voice.errorMessage}
                accent={voice.accent}
                onChangeAccent={voice.setAccent}
                hasExistingText={topic.trim().length > 0}
                insertMode={voice.insertMode}
                onChangeInsertMode={voice.setInsertMode}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Academic Domain
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Citation Standard
                </label>
                <select
                  value={citationStyle}
                  onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="APA">APA 7th Edition</option>
                  <option value="IEEE">IEEE</option>
                  <option value="MLA">MLA 9th Edition</option>
                  <option value="Chicago">Chicago Author-Date</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Desired Source Count ({targetSourceCount})
                </label>
                <input
                  type="range"
                  min={5}
                  max={25}
                  step={1}
                  value={targetSourceCount}
                  onChange={(e) => setTargetSourceCount(Number(e.target.value))}
                  className="w-full mt-2 accent-blue-900"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Fewer sources (8–12) reduce TPM usage on free Gemini tiers.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Preferred Research Methodology (Optional)
              </label>
              <input
                type="text"
                maxLength={250}
                value={methodologyPreference}
                onChange={(e) => setMethodologyPreference(e.target.value)}
                placeholder="e.g., Systematic mixed-methods benchmark with blind human evaluation"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50 dark:bg-slate-950/60 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasEmpiricalData}
                  onChange={(e) => setHasEmpiricalData(e.target.checked)}
                  className="mt-1 rounded border-slate-300 text-blue-900"
                />
                <div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                    I have actual experimental results or dataset findings to include
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    Leave unchecked if you want a Proposed Methodology without invented results.
                  </span>
                </div>
              </label>

              {hasEmpiricalData && (
                <textarea
                  rows={4}
                  maxLength={8000}
                  value={empiricalDataSummary}
                  onChange={(e) => setEmpiricalDataSummary(e.target.value)}
                  placeholder="Provide exact sample sizes, metrics, control comparisons, and statistical results..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Attach Primary Research PDFs (Optional, max 5)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Uploaded PDFs are parsed directly as Full-Text sources alongside discovered records.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Select PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {pdfFiles.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                  {pdfFiles.map((f, i) => (
                    <li
                      key={`${f.name}-${i}`}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{f.name}</span>
                        <span className="text-slate-400 tabular-nums">
                          ({(f.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removePdf(i)}
                        className="text-red-600 hover:text-red-700 p-1 cursor-pointer"
                        aria-label="Remove PDF"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: PRE-LAUNCH CHECK & EXPLICIT CONFIRMATION */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Step 5 — Pre-Launch Readiness Check &amp; Final Confirmation
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Confirm every selected integration and research parameter below. No multi-agent API requests are sent until you explicitly launch.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-slate-500 dark:text-slate-400">AI Model &amp; Credential Check</p>
                <p className="font-semibold text-slate-900 dark:text-white">{selectedModel}</p>
                <p className={keyConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                  {keyConfigured ? 'Server API key present' : 'Server API key missing'}
                  {geminiTestResult ? ` · Live check: ${geminiTestResult.status}` : ''}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-slate-500 dark:text-slate-400">Academic Discovery APIs</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {enabledApiNames.join(', ') || 'None (PDFs only)'}
                </p>
                <p className="text-slate-600 dark:text-slate-400 tabular-nums">
                  Target cap: {targetSourceCount} deduplicated papers · {pdfFiles.length} PDF(s)
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-slate-500 dark:text-slate-400">Persistence Mode</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {persistenceMode === 'firebase'
                    ? 'Firebase Auth + Cloud Firestore'
                    : 'Local Session Browser Storage'}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-slate-500 dark:text-slate-400">Research Parameters</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {domain} · {citationStyle}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Empirical Data: {hasEmpiricalData ? 'Provided' : 'None (Proposed Methodology)'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white mb-1">
                Working Topic
              </p>
              <p className="text-slate-700 dark:text-slate-300">{topic}</p>
            </div>

            <label className="flex items-start gap-2.5 p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={launchConfirmed}
                onChange={(e) => setLaunchConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-900"
              />
              <span>
                I confirm these model, API, persistence, and topic settings and want to start the six-agent research workflow now.
              </span>
            </label>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={step === 0 || submitting}
            onClick={() => {
              setError(null);
              setStep((s) => Math.max(s - 1, 0));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          {step < WIZARD_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white cursor-pointer"
            >
              Continue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !launchConfirmed || keyConfigured === false}
              onClick={() => void handleLaunch()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting ? 'Launching Pipeline...' : 'Confirm & Launch Research Pipeline'}
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface HistoryViewProps {
  projects: ResearchProject[];
  activeProjectId: string | null;
  onOpenProject: (projectId: string, page: AppPage) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export function HistoryView({
  projects,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchesSearch =
      p.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.domain.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteProject(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Research History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            All projects, source sets, and generated drafts stored in your Firestore library.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by topic or domain..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <option value="all">All Statuses</option>
            <option value="approved">Approved Final</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="running">Running</option>
            <option value="needs_revision">Needs Revision</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Clock className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No matching research projects
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Adjust your filter or start a new research project.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const st = formatProjectStatus(p.status);
            const isActive = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className={`bg-white dark:bg-slate-900 border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isActive
                    ? 'border-blue-900 dark:border-blue-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{p.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span>{p.citationStyle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{p.sourceCount} sources</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${st.textClass}`}>{st.label}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {p.paper?.title || p.topic}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Updated {formatTimestamp(p.updatedAt)} · Workflow runs: {p.workflowRunCount}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {p.userApproved && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 mr-2">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approved
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenProject(p.id, p.paper ? 'paper-editor' : 'agent-monitor')
                    }
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === p.id}
                    onClick={() => handleDelete(p.id)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300 transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Delete project"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
