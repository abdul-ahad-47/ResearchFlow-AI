import crypto from 'crypto';
import type {
  AcademicApiSelection,
  AgentErrorDetail,
  AgentId,
  AgentStatesMap,
  AgentStatus,
  CitationStyle,
  GapAnalysisData,
  GeminiModelId,
  LiteratureReviewData,
  ProjectStatus,
  ResearchSource,
  StructuredPaper,
  VerificationReportData,
} from '../src/types/research.ts';
import { discoverAcademicLiterature } from './academicApis.ts';
import {
  ClassifiedAgentError,
  classifyGeminiError,
  getIncompletePaperSections,
  isPaidGeminiModel,
  normalizeModelId,
  runGapAnalysisAgent,
  runLiteratureReviewAgent,
  runManagerPlanningAgent,
  runVerificationAgent,
  runWritingAgent,
} from './agents.ts';

export interface WorkflowResumeCheckpoint {
  planSummary?: string;
  searchQueries?: string[];
  focusAreas?: string[];
  shouldSearchArxiv?: boolean;
  literatureReview?: LiteratureReviewData;
  gapAnalysis?: GapAnalysisData;
  paper?: StructuredPaper;
  verificationReport?: VerificationReportData;
}

export interface StartWorkflowPayload {
  projectId: string;
  ownerId: string;
  topic: string;
  domain: string;
  citationStyle: CitationStyle;
  methodologyPreference: string;
  hasEmpiricalData: boolean;
  empiricalDataSummary: string;
  politeEmail?: string;
  modelId?: GeminiModelId;
  enabledApis?: AcademicApiSelection;
  targetSourceCount?: number;
  existingSources: ResearchSource[];
  resumeFrom?: WorkflowResumeCheckpoint;
}

export interface WorkflowEvent {
  type:
    | 'agent_update'
    | 'agent_error'
    | 'log'
    | 'plan'
    | 'sources'
    | 'literature'
    | 'gap'
    | 'paper'
    | 'verification'
    | 'status'
    | 'completed'
    | 'error';
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface WorkflowRunRecord {
  runId: string;
  projectId: string;
  done: boolean;
  error?: string;
  agentError?: AgentErrorDetail;
  agentStates: AgentStatesMap;
  events: WorkflowEvent[];
  listeners: Set<(ev: WorkflowEvent) => void>;
  createdAtMs: number;
}

const RUN_TTL_MS = 1000 * 60 * 45;

const runs = new Map<string, WorkflowRunRecord>();

function cleanupOldRuns(): void {
  const cutoff = Date.now() - RUN_TTL_MS;
  for (const [id, run] of runs.entries()) {
    if (run.done && run.createdAtMs < cutoff) {
      runs.delete(id);
    }
  }
}

export function createInitialAgentStates(resumeFrom?: WorkflowResumeCheckpoint, existingSourcesCount = 0): AgentStatesMap {
  const now = new Date().toISOString();
  const hasPlan = Boolean(resumeFrom?.planSummary && resumeFrom?.searchQueries?.length);
  const hasSources = existingSourcesCount > 0;
  const hasLit = Boolean(resumeFrom?.literatureReview);
  const hasGap = Boolean(resumeFrom?.gapAnalysis);
  const hasPaper = Boolean(resumeFrom?.paper);
  const hasVerif = Boolean(resumeFrom?.verificationReport && !resumeFrom.verificationReport.revisionRequested);

  return {
    manager: {
      status: hasPlan ? 'completed' : 'waiting',
      message: hasPlan ? 'Saved execution plan loaded' : 'Awaiting research brief',
      attempts: hasPlan ? 1 : 0,
      updatedAt: now,
    },
    research: {
      status: hasSources ? 'completed' : 'waiting',
      message: hasSources ? 'Saved academic sources loaded' : 'Waiting for search plan',
      attempts: hasSources ? 1 : 0,
      updatedAt: now,
    },
    literature: {
      status: hasLit ? 'completed' : 'waiting',
      message: hasLit ? 'Saved literature review loaded' : 'Waiting for academic sources',
      attempts: hasLit ? 1 : 0,
      updatedAt: now,
    },
    gap: {
      status: hasGap ? 'completed' : 'waiting',
      message: hasGap ? 'Saved gap analysis loaded' : 'Waiting for literature synthesis',
      attempts: hasGap ? 1 : 0,
      updatedAt: now,
    },
    writing: {
      status: hasPaper ? 'completed' : 'waiting',
      message: hasPaper ? 'Saved manuscript draft loaded' : 'Waiting for gap analysis & questions',
      attempts: hasPaper ? 1 : 0,
      updatedAt: now,
    },
    verification: {
      status: hasVerif ? 'completed' : 'waiting',
      message: hasVerif ? 'Saved verification report loaded' : 'Waiting for manuscript draft',
      attempts: hasVerif ? 1 : 0,
      updatedAt: now,
    },
  };
}

function emitEvent(run: WorkflowRunRecord, type: WorkflowEvent['type'], payload: Record<string, unknown>): void {
  const ev: WorkflowEvent = {
    type,
    timestamp: new Date().toISOString(),
    payload,
  };
  run.events.push(ev);
  for (const listener of run.listeners) {
    try {
      listener(ev);
    } catch {
      // Ignore closed SSE listener
    }
  }
}

function updateAgent(
  run: WorkflowRunRecord,
  agent: AgentId,
  status: AgentStatus,
  message: string,
  incrementAttempt = false
): void {
  const prev = run.agentStates[agent];
  const attempts = incrementAttempt ? prev.attempts + 1 : prev.attempts;
  run.agentStates[agent] = {
    status,
    message,
    attempts,
    updatedAt: new Date().toISOString(),
  };

  emitEvent(run, 'agent_update', {
    agent,
    state: run.agentStates[agent],
    agentStates: run.agentStates,
  });

  emitEvent(run, 'log', {
    id: `log_${crypto.randomBytes(6).toString('hex')}`,
    agent,
    status,
    message: message.slice(0, 1150),
    attempt: Math.max(attempts, 1),
  });
}

async function runAgentStep<T>(
  run: WorkflowRunRecord,
  agent: AgentId,
  modelId: GeminiModelId,
  runningMessage: string,
  fn: () => Promise<T>
): Promise<T> {
  updateAgent(run, agent, 'running', runningMessage, true);
  try {
    return await fn();
  } catch (err) {
    const detail =
      err instanceof ClassifiedAgentError
        ? { ...err.detail, agent }
        : classifyGeminiError(err, modelId, agent);
    run.agentError = detail;
    updateAgent(run, agent, 'failed', `${detail.title}: ${detail.explanation}`);
    emitEvent(run, 'agent_error', { agentError: detail });
    throw new ClassifiedAgentError(detail);
  }
}

async function executeWorkflow(run: WorkflowRunRecord, input: StartWorkflowPayload): Promise<void> {
  const modelId = normalizeModelId(input.modelId);
  const maxRevisionCycles = isPaidGeminiModel(modelId) ? 2 : 1;
  const resume = input.resumeFrom;

  try {
    emitEvent(run, 'status', {
      status: 'running' as ProjectStatus,
      currentPhase: 'Manager Planning',
    });

    // 1. Manager Agent: Plan & Search Strategy (or resume from saved plan)
    let plan: {
      planSummary: string;
      searchQueries: string[];
      shouldSearchArxiv: boolean;
      focusAreas: string[];
    };

    if (resume?.planSummary && resume.searchQueries && resume.searchQueries.length > 0) {
      plan = {
        planSummary: resume.planSummary,
        searchQueries: resume.searchQueries,
        shouldSearchArxiv: Boolean(resume.shouldSearchArxiv ?? true),
        focusAreas: resume.focusAreas || [],
      };
      updateAgent(
        run,
        'manager',
        'completed',
        `Resumed using saved execution plan (${plan.searchQueries.length} queries preserved).`
      );
    } else {
      plan = await runAgentStep(
        run,
        'manager',
        modelId,
        `Analyzing topic with ${modelId} and drafting multi-agent execution plan...`,
        () =>
          runManagerPlanningAgent({
            topic: input.topic,
            domain: input.domain,
            citationStyle: input.citationStyle,
            methodologyPreference: input.methodologyPreference,
            hasEmpiricalData: input.hasEmpiricalData,
            empiricalDataSummary: input.empiricalDataSummary,
            uploadedSourceCount: input.existingSources.length,
            modelId,
          })
      );

      updateAgent(
        run,
        'manager',
        'completed',
        `Execution plan ready (${plan.searchQueries.length} queries assigned to Research Agent).`
      );
      emitEvent(run, 'plan', {
        planSummary: plan.planSummary,
        searchQueries: plan.searchQueries,
        focusAreas: plan.focusAreas,
        shouldSearchArxiv: plan.shouldSearchArxiv,
      });
    }

    // 2. Research Agent: Real academic discovery + deduplication (or resume from saved sources)
    emitEvent(run, 'status', {
      status: 'running' as ProjectStatus,
      currentPhase: 'Academic Literature Discovery',
    });

    const hasSavedDiscoveredSources = input.existingSources.some(
      (s) => s.sourceApi !== 'uploaded_pdf'
    );

    let mergedSources: ResearchSource[];
    if (hasSavedDiscoveredSources) {
      mergedSources = input.existingSources;
      updateAgent(
        run,
        'research',
        'completed',
        `Resumed with ${mergedSources.length} already-retrieved academic sources.`
      );
    } else {
      const apis = input.enabledApis || {
        openalex: true,
        crossref: true,
        arxiv: plan.shouldSearchArxiv,
        semantic_scholar: false,
      };
      const enabledLabels = [
        apis.openalex ? 'OpenAlex' : null,
        apis.crossref ? 'Crossref' : null,
        apis.arxiv && plan.shouldSearchArxiv ? 'arXiv' : null,
        apis.semantic_scholar ? 'Semantic Scholar' : null,
      ]
        .filter(Boolean)
        .join(', ');

      const discoveryResult = await runAgentStep(
        run,
        'research',
        modelId,
        `Querying ${enabledLabels || 'academic APIs'} for verified papers...`,
        async () => {
          const res = await discoverAcademicLiterature({
            queries: plan.searchQueries,
            includeArxiv: plan.shouldSearchArxiv,
            politeEmail: input.politeEmail,
            enabledApis: apis,
            targetSourceCount: input.targetSourceCount ?? 15,
          });
          if (res.papers.length === 0 && input.existingSources.length === 0) {
            throw new Error(
              'Selected Academic APIs returned 0 matching records for these queries. Try broadening your topic keywords, enabling additional APIs, or uploading source PDFs.'
            );
          }
          return res;
        }
      );

      const existingUploaded = input.existingSources.filter(
        (s) => s.sourceApi === 'uploaded_pdf'
      );
      mergedSources = [
        ...existingUploaded,
        ...discoveryResult.papers.map((p) => ({
          ...p,
          projectId: input.projectId,
          ownerId: input.ownerId,
          includedInPaper: true,
        })),
      ];

      updateAgent(
        run,
        'research',
        'completed',
        `Retrieved ${discoveryResult.papers.length} deduplicated papers (${discoveryResult.apiDiagnostics.join(' · ')}).`
      );
      emitEvent(run, 'sources', {
        sources: mergedSources,
        diagnostics: discoveryResult.apiDiagnostics,
      });
    }

    // 3. Literature Review Agent (or resume from saved review)
    emitEvent(run, 'status', {
      status: 'running' as ProjectStatus,
      currentPhase: 'Literature Review Synthesis',
    });

    let literatureReview: LiteratureReviewData;
    if (resume?.literatureReview) {
      literatureReview = resume.literatureReview;
      updateAgent(
        run,
        'literature',
        'completed',
        `Resumed with saved synthesis (${literatureReview.themes.length} themes preserved).`
      );
    } else {
      literatureReview = await runAgentStep(
        run,
        'literature',
        modelId,
        `Synthesizing ${mergedSources.length} verified records into thematic clusters (${modelId})...`,
        () =>
          runLiteratureReviewAgent({
            topic: input.topic,
            domain: input.domain,
            focusAreas: plan.focusAreas,
            sources: mergedSources,
            modelId,
          })
      );

      updateAgent(
        run,
        'literature',
        'completed',
        `Synthesized ${literatureReview.themes.length} thematic clusters and ${literatureReview.studySummaries.length} study summaries.`
      );
      emitEvent(run, 'literature', { literatureReview });
    }

    // 4. Gap Analysis Agent (or resume from saved gap analysis)
    emitEvent(run, 'status', {
      status: 'running' as ProjectStatus,
      currentPhase: 'Research Gap Analysis',
    });

    let gapAnalysis: GapAnalysisData;
    if (resume?.gapAnalysis) {
      gapAnalysis = resume.gapAnalysis;
      updateAgent(
        run,
        'gap',
        'completed',
        `Resumed with saved gap analysis (${gapAnalysis.gaps.length} gaps preserved).`
      );
    } else {
      gapAnalysis = await runAgentStep(
        run,
        'gap',
        modelId,
        `Comparing study limitations and formulating research gaps (${modelId})...`,
        () =>
          runGapAnalysisAgent({
            topic: input.topic,
            domain: input.domain,
            literatureReview,
            sources: mergedSources,
            modelId,
          })
      );

      updateAgent(
        run,
        'gap',
        'completed',
        `Identified ${gapAnalysis.gaps.length} research gaps and ${gapAnalysis.researchQuestions.length} research questions.`
      );
      emitEvent(run, 'gap', { gapAnalysis });
    }

    // 5 & 6. Writing -> Verification -> Manager Revision Loop
    let currentPaper: StructuredPaper | undefined = resume?.paper;
    let verificationReport: VerificationReportData | undefined = resume?.verificationReport;
    let latestSources = mergedSources;
    const incompleteSavedSections = currentPaper
      ? getIncompletePaperSections(currentPaper)
      : [];
    let revisionInstructions = [
      verificationReport?.revisionRequested ? verificationReport.revisionInstructions : '',
      incompleteSavedSections.length > 0
        ? `Complete the missing saved manuscript sections: ${incompleteSavedSections.join(', ')}.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const startCycle =
      currentPaper &&
      (verificationReport?.revisionRequested || incompleteSavedSections.length > 0)
        ? 1
        : 0;

    if (
      currentPaper &&
      verificationReport &&
      !verificationReport.revisionRequested &&
      incompleteSavedSections.length === 0
    ) {
      updateAgent(
        run,
        'writing',
        'completed',
        `Resumed with existing drafted manuscript "${currentPaper.title}".`
      );
      updateAgent(
        run,
        'verification',
        'completed',
        `Resumed with verified audit report (${verificationReport.doiVerifiedCount}/${verificationReport.doiCheckedCount} DOIs verified).`
      );
    } else {
      for (let cycle = startCycle; cycle <= maxRevisionCycles; cycle++) {
        const isRevision = cycle > 0;
        const reuseInitialDraft = !isRevision && Boolean(currentPaper);

        if (!reuseInitialDraft) {
          emitEvent(run, 'status', {
            status: (isRevision ? 'needs_revision' : 'running') as ProjectStatus,
            currentPhase: isRevision
              ? `Manuscript Revision Cycle ${cycle}`
              : 'Structured Manuscript Drafting',
          });

          currentPaper = await runAgentStep(
            run,
            'writing',
            modelId,
            isRevision
              ? `Revising manuscript to resolve Verification Agent findings (cycle ${cycle})...`
              : `Drafting structured 12-section paper (${input.citationStyle} citations, ${modelId})...`,
            () =>
              runWritingAgent({
                topic: input.topic,
                domain: input.domain,
                citationStyle: input.citationStyle,
                methodologyPreference: input.methodologyPreference,
                hasEmpiricalData: input.hasEmpiricalData,
                empiricalDataSummary: input.empiricalDataSummary,
                sources: latestSources,
                literatureReview,
                gapAnalysis,
                previousPaper: currentPaper,
                revisionInstructions: isRevision ? revisionInstructions : undefined,
                modelId,
              })
          );

          updateAgent(
            run,
            'writing',
            'completed',
            `Drafted "${currentPaper.title}" with ${currentPaper.references.length} verified references.`
          );
          emitEvent(run, 'paper', { paper: currentPaper });
        } else {
          updateAgent(
            run,
            'writing',
            'completed',
            `Resumed with saved draft "${currentPaper!.title}".`
          );
        }

        emitEvent(run, 'status', {
          status: 'running' as ProjectStatus,
          currentPhase: 'Crossref DOI & Claim Verification',
        });

        const verificationOutcome = await runAgentStep(
          run,
          'verification',
          modelId,
          `Verifying DOIs against Crossref and auditing claims (${modelId})...`,
          () =>
            runVerificationAgent({
              paper: currentPaper!,
              sources: latestSources,
              hasEmpiricalData: input.hasEmpiricalData,
              politeEmail: input.politeEmail,
              modelId,
            })
        );

        verificationReport = verificationOutcome.report;
        latestSources = verificationOutcome.updatedSources;

        const sourceVerifyMap = new Map(latestSources.map((s) => [s.id, s.doiVerified]));
        currentPaper = {
          ...currentPaper!,
          references: currentPaper!.references.map((ref) => ({
            ...ref,
            doiVerified: sourceVerifyMap.get(ref.sourceId) ?? ref.doiVerified,
          })),
        };

        emitEvent(run, 'sources', { sources: latestSources, diagnostics: [] });
        emitEvent(run, 'paper', { paper: currentPaper });
        emitEvent(run, 'verification', { verificationReport });

        if (verificationReport.revisionRequested && cycle < maxRevisionCycles) {
          updateAgent(
            run,
            'verification',
            'needs_revision',
            `Verification flagged issues: ${verificationReport.unsupportedClaims.length} unsupported claim(s), ${verificationReport.citationMismatches.length} mismatch(es).`
          );
          updateAgent(
            run,
            'manager',
            'needs_revision',
            `Requesting manuscript revision (cycle ${cycle + 1}/${maxRevisionCycles}): ${verificationReport.revisionInstructions.slice(0, 300)}`,
            true
          );
          updateAgent(
            run,
            'writing',
            'needs_revision',
            'Revision queued by Manager Agent based on Verification Report.'
          );
          revisionInstructions = verificationReport.revisionInstructions;
        } else {
          updateAgent(
            run,
            'verification',
            'completed',
            `Audit complete: ${verificationReport.doiVerifiedCount}/${verificationReport.doiCheckedCount} DOIs verified via Crossref.`
          );
          break;
        }
      }
    }

    updateAgent(
      run,
      'manager',
      'completed',
      'All agents completed. Draft is ready for researcher review and approval.'
    );

    emitEvent(run, 'status', {
      status: 'awaiting_approval' as ProjectStatus,
      currentPhase: 'Awaiting Researcher Approval',
    });

    emitEvent(run, 'completed', {
      status: 'awaiting_approval',
      planSummary: plan.planSummary,
      sources: latestSources,
      literatureReview,
      gapAnalysis,
      paper: currentPaper,
      verificationReport,
    });
    run.done = true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    run.error = message;
    run.done = true;
    emitEvent(run, 'status', {
      status: 'failed' as ProjectStatus,
      currentPhase: 'Execution Halted',
    });
    emitEvent(run, 'error', {
      message,
      agentError: run.agentError || null,
    });
  }
}

export function startWorkflowRun(payload: StartWorkflowPayload): WorkflowRunRecord {
  cleanupOldRuns();
  const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
  const run: WorkflowRunRecord = {
    runId,
    projectId: payload.projectId,
    done: false,
    agentStates: createInitialAgentStates(
      payload.resumeFrom,
      payload.existingSources.filter((s) => s.sourceApi !== 'uploaded_pdf').length
    ),
    events: [],
    listeners: new Set(),
    createdAtMs: Date.now(),
  };
  runs.set(runId, run);
  void executeWorkflow(run, payload);
  return run;
}

export function getWorkflowRun(runId: string): WorkflowRunRecord | undefined {
  return runs.get(runId);
}
