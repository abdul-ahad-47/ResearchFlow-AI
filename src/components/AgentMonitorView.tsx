import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type {
  AgentErrorDetail,
  AgentId,
  AgentLogEntry,
  AgentStatus,
  AppPage,
  GeminiModelId,
  ResearchProject,
} from '../types/research';

interface AgentMonitorViewProps {
  project: ResearchProject | null;
  logs: AgentLogEntry[];
  isStreaming: boolean;
  streamError: string | null;
  liveAgentError: AgentErrorDetail | null;
  onResumeWorkflow: (modelOverride?: GeminiModelId) => Promise<void>;
  onRerunFullWorkflow: (modelOverride?: GeminiModelId) => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

const AGENT_ORDER: {
  id: AgentId;
  title: string;
  responsibility: string;
}[] = [
  {
    id: 'manager',
    title: '01. Manager Agent',
    responsibility: 'Plans search strategy, orchestrates handoffs, and enforces revision loops.',
  },
  {
    id: 'research',
    title: '02. Research Agent',
    responsibility: 'Queries OpenAlex, Crossref, arXiv, and Semantic Scholar; deduplicates metadata.',
  },
  {
    id: 'literature',
    title: '03. Literature Review Agent',
    responsibility: 'Synthesizes studies by theme while honoring abstract vs. full-text boundaries.',
  },
  {
    id: 'gap',
    title: '04. Gap Analysis Agent',
    responsibility: 'Identifies evidence-backed gaps and formulates research questions.',
  },
  {
    id: 'writing',
    title: '05. Writing Agent',
    responsibility: 'Drafts all 12 manuscript sections with verified citations and honest results.',
  },
  {
    id: 'verification',
    title: '06. Verification Agent',
    responsibility: 'Verifies DOIs via Crossref and audits claim-to-source alignment.',
  },
];

function statusPresentation(status: AgentStatus): {
  label: string;
  className: string;
  Icon: typeof Clock;
  spin?: boolean;
} {
  switch (status) {
    case 'running':
      return {
        label: 'Running',
        className: 'text-blue-700 dark:text-blue-300',
        Icon: Loader2,
        spin: true,
      };
    case 'completed':
      return {
        label: 'Completed',
        className: 'rf-agent-status-completed',
        Icon: CheckCircle2,
      };
    case 'needs_revision':
      return {
        label: 'Needs revision',
        className: 'text-amber-700 dark:text-amber-400',
        Icon: RefreshCw,
      };
    case 'failed':
      return {
        label: 'Failed',
        className: 'rf-agent-status-failed',
        Icon: AlertTriangle,
      };
    default:
      return {
        label: 'Waiting',
        className: 'text-slate-500 dark:text-slate-400',
        Icon: Clock,
      };
  }
}

function statusBadgeClass(status: AgentStatus): string {
  if (status === 'completed') return 'rf-agent-status-completed-badge';
  if (status === 'failed') return 'rf-agent-status-failed-badge';
  return '';
}

function categoryBadgeLabel(category: AgentErrorDetail['category']): string {
  switch (category) {
    case 'rate_limit_rpd':
      return 'RATE LIMIT — DAILY QUOTA (RPD)';
    case 'rate_limit_tpm':
      return 'RATE LIMIT — TOKENS PER MINUTE (TPM)';
    case 'rate_limit_rpm':
      return 'RATE LIMIT — REQUESTS PER MINUTE (RPM)';
    case 'invalid_credentials':
      return 'INVALID CREDENTIALS / ACCESS DENIED';
    case 'missing_config':
      return 'MISSING CONFIGURATION';
    case 'service_unavailable':
      return 'SERVICE UNAVAILABLE';
    default:
      return 'EXECUTION ERROR';
  }
}

export function AgentMonitorView({
  project,
  logs,
  isStreaming,
  streamError,
  liveAgentError,
  onResumeWorkflow,
  onRerunFullWorkflow,
  onNavigate,
}: AgentMonitorViewProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>('manager');
  const [selectedRecoveryModel, setSelectedRecoveryModel] = useState<GeminiModelId>(
    project?.selectedModel || 'gemini-4-hydrogen'
  );
  const [paidModelApproved, setPaidModelApproved] = useState(false);

  useEffect(() => {
    const runningAgent = AGENT_ORDER.find(
      (agent) => project?.agentStates?.[agent.id]?.status === 'running'
    );
    setSelectedAgentId(runningAgent?.id || 'manager');
  }, [project?.id]);

  useEffect(() => {
    setSelectedRecoveryModel(project?.selectedModel || 'gemini-4-hydrogen');
    setPaidModelApproved(false);
  }, [project?.id, project?.selectedModel]);

  if (!project) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          No active project selected
        </p>
        <button
          type="button"
          onClick={() => onNavigate('new-project')}
          className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 text-white cursor-pointer"
        >
          Create Research Project
        </button>
      </div>
    );
  }

  const activeError = liveAgentError || project.lastError || null;
  const hasSavedCheckpoints = Boolean(
    project.planSummary ||
      project.sourceCount > 0 ||
      project.literatureReview ||
      project.gapAnalysis ||
      project.paper
  );

  const selectedAltMeta = activeError?.suggestedAlternativeModels.find(
    (m) => m.id === selectedRecoveryModel
  );
  const requiresPaidConsent = selectedAltMeta?.tier === 'paid' && !paidModelApproved;
  const selectedAgent =
    AGENT_ORDER.find((agent) => agent.id === selectedAgentId) || AGENT_ORDER[0];
  const selectedAgentState = project.agentStates?.[selectedAgent.id] || {
    status: 'waiting' as AgentStatus,
    message: 'Waiting',
    attempts: 0,
    updatedAt: '',
  };
  const selectedAgentStatus = statusPresentation(selectedAgentState.status);
  const SelectedAgentStatusIcon = selectedAgentStatus.Icon;
  const selectedAgentLogs = logs
    .filter((log) => log.agent === selectedAgent.id)
    .slice(-4)
    .reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            AI Agent Monitoring
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Phase: {project.currentPhase} · Model: {project.selectedModel || 'gemini-4-hydrogen'} · Run #{Math.max(project.workflowRunCount, 1)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasSavedCheckpoints && (
            <button
              type="button"
              disabled={isStreaming}
              onClick={() => void onResumeWorkflow(project.selectedModel)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {isStreaming ? 'Pipeline Running...' : 'Resume from Last Checkpoint'}
            </button>
          )}

          <button
            type="button"
            disabled={isStreaming}
            onClick={() => void onRerunFullWorkflow(project.selectedModel)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isStreaming ? 'Running...' : 'Restart Full Pipeline'}
          </button>

          {project.paper && (
            <button
              type="button"
              onClick={() => onNavigate('paper-editor')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-blue-900 text-blue-900 dark:text-blue-400 dark:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
            >
              Review Paper
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Structured Interactive Agent Error Diagnostics & Recovery Card */}
      {activeError && (
        <div className="rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-mono font-semibold text-red-700 dark:text-red-400 uppercase">
                  {activeError.agent} Agent · {categoryBadgeLabel(activeError.category)}
                </p>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {activeError.title}
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                  {activeError.explanation}
                </p>
              </div>
            </div>

            <div className="text-xs space-y-1 shrink-0 sm:text-right">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Affected: {activeError.affectedTarget}
              </p>
              <p className={activeError.temporary ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-red-700 dark:text-red-400 font-medium'}>
                {activeError.temporary ? 'Temporary Limit / Outage' : 'Persistent / Quota Exhausted'}
              </p>
              {typeof activeError.retryAfterSeconds === 'number' && (
                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  Suggested wait: ~{activeError.retryAfterSeconds}s
                </p>
              )}
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Auto-retry: {activeError.retryable ? 'Available on resume' : 'Stopped to protect quota'}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-red-200/80 dark:border-red-900/60 rounded-lg p-4 space-y-2 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">
              Suggested Recovery Actions
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-300">
              {activeError.solutions.map((sol, i) => (
                <li key={i}>{sol}</li>
              ))}
            </ol>
          </div>

          {/* Model Switcher + Explicit Approval + Resume Failed Step */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 space-y-1">
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  Switch Model Before Resuming (Never Auto-Switched to Paid)
                </label>
                <select
                  value={selectedRecoveryModel}
                  onChange={(e) => {
                    setSelectedRecoveryModel(e.target.value as GeminiModelId);
                    setPaidModelApproved(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value={project.selectedModel || 'gemini-4-hydrogen'}>
                    Keep current model ({project.selectedModel || 'gemini-4-hydrogen'})
                  </option>
                  {activeError.suggestedAlternativeModels.map((alt) => (
                    <option key={alt.id} value={alt.id}>
                      {alt.label} — {alt.tier === 'free' ? 'Free-Tier Compatible' : 'Paid API Key Required'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 md:pt-5">
                <button
                  type="button"
                  onClick={() => onNavigate('integrations')}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Check API &amp; Integrations
                </button>
                <button
                  type="button"
                  disabled={isStreaming || requiresPaidConsent}
                  onClick={() => void onResumeWorkflow(selectedRecoveryModel)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry / Resume Failed Step
                </button>
              </div>
            </div>

            {selectedAltMeta?.tier === 'paid' && (
              <label className="flex items-start gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-amber-900 dark:text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={paidModelApproved}
                  onChange={(e) => setPaidModelApproved(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-blue-900"
                />
                <span>
                  I explicitly approve switching to paid model <strong>{selectedAltMeta.label}</strong> and confirm my Gemini API key supports paid billing.
                </span>
              </label>
            )}
          </div>
        </div>
      )}

      {!activeError && streamError && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Workflow Execution Error</p>
              <p className="mt-1">{streamError}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isStreaming}
            onClick={() => void onResumeWorkflow(project.selectedModel)}
            className="px-3 py-1.5 rounded-lg bg-red-800 text-white font-semibold shrink-0 cursor-pointer"
          >
            Resume Failed Step
          </button>
        </div>
      )}

      {/* Workflow Order Flow Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 overflow-x-auto">
        <div className="flex items-center gap-2 text-xs whitespace-nowrap min-w-max">
          <span className="font-medium text-slate-500 dark:text-slate-400">User Brief</span>
          {AGENT_ORDER.map((a) => {
            const st = project.agentStates?.[a.id]?.status || 'waiting';
            const pres = statusPresentation(st);
            return (
              <div key={a.id} className="flex items-center gap-2">
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className={`font-semibold ${pres.className}`}>
                  {a.title.replace(/^\d+\.\s/, '')} ({pres.label})
                </span>
              </div>
            );
          })}
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-medium text-slate-500 dark:text-slate-400">
            Manager Review → Final Draft
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.5fr)] gap-4">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Pipeline agents
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Select an agent to inspect its live state and recent events.
            </p>
          </div>
          <div className="space-y-2">
            {AGENT_ORDER.map((agent) => {
              const state = project.agentStates?.[agent.id] || {
                status: 'waiting' as AgentStatus,
                message: 'Waiting',
                attempts: 0,
                updatedAt: '',
              };
              const pres = statusPresentation(state.status);
              const StatusIcon = pres.Icon;
              const selected = selectedAgent.id === agent.id;

              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => setSelectedAgentId(agent.id)}
                  aria-pressed={selected}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    selected
                      ? 'rf-agent-list-selected border-blue-300 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {agent.title}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${pres.className} ${statusBadgeClass(state.status)}`}>
                      <StatusIcon
                        className={`w-3.5 h-3.5 ${pres.spin ? 'animate-spin' : ''}`}
                      />
                      {pres.label}
                    </span>
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                    {state.message}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rf-agent-details-panel bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-900 dark:text-white">
                Selected agent
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">
                {selectedAgent.title}
              </h2>
            </div>
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${selectedAgentStatus.className} ${statusBadgeClass(selectedAgentState.status)}`}>
              <SelectedAgentStatusIcon
                className={`w-4 h-4 ${selectedAgentStatus.spin ? 'animate-spin' : ''}`}
              />
              {selectedAgentStatus.label}
            </span>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mt-3">
            {selectedAgent.responsibility}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 p-3">
              <p className="text-[11px] font-medium text-slate-900 dark:text-white">
                Current task
              </p>
              <p className="text-xs text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                {selectedAgentState.message}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Execution attempts
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                {selectedAgentState.attempts}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
              Recent agent events
            </h3>
            {selectedAgentLogs.length > 0 ? (
              <ol className="space-y-2.5">
                {selectedAgentLogs.map((log) => {
                  const pres = statusPresentation(log.status);
                  return (
                    <li key={log.id} className="flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className={`font-semibold ${pres.className} ${statusBadgeClass(log.status)}`}>
                          {pres.label}
                        </span>
                        <p className="text-slate-600 dark:text-slate-400 mt-1 break-words">
                          {log.message}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        Try #{log.attempt}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No recorded events for this agent yet.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Manager Execution Plan */}
      {project.planSummary && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
            Manager Execution Plan
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {project.planSummary}
          </p>
        </div>
      )}

      {/* Chronological Agent Log Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Execution Trace Log
          </h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {logs.length} events
          </span>
        </div>

        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Execution events will appear here as agents run.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {logs.map((log) => {
              const pres = statusPresentation(log.status);
              return (
                <div
                  key={log.id}
                  className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 w-24 shrink-0 capitalize">
                      {log.agent}
                    </span>
                    <span className={`font-medium w-28 shrink-0 ${pres.className} ${statusBadgeClass(log.status)}`}>
                      {pres.label}
                    </span>
                    <span className="text-slate-700 dark:text-slate-300 break-words">
                      {log.message}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                    Try #{log.attempt}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
