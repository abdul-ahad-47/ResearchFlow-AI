import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { AgentMonitorView } from './components/AgentMonitorView';
import { AuthView } from './components/AuthView';
import {
  DashboardView,
  HistoryView,
  NewProjectView,
} from './components/DashboardAndNewProject';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalOceanBackground } from './components/GlobalOceanBackground';
import { IntegrationsDashboardView } from './components/IntegrationsDashboardView';
import { LandingPage } from './components/LandingPage';
import {
  PaperEditorView,
  PdfExportView,
  SettingsView,
  VerificationReportView,
} from './components/PaperVerificationExportViews';
import {
  GapAnalysisView,
  LiteratureReviewView,
  SourcesLibraryView,
} from './components/SourcesAndAnalysisViews';
import { WorkspaceShell } from './components/WorkspaceShell';
import { auth, testConnection } from './lib/firebase';
import {
  appendAgentLog,
  approveFinalPaper,
  createResearchProject,
  deleteProjectSource,
  deleteResearchProject,
  ensureUserProfile,
  reopenApprovedPaper,
  savePaperEdits,
  saveSourcesToProject,
  subscribeAgentLogs,
  subscribeProjectSources,
  subscribeUserProjects,
  updateProjectWorkflowProgress,
  updateSourceFlags,
  updateUserProfile,
} from './lib/firestoreService';
import {
  loadIntegrationPrefs,
  loadLocalLogs,
  loadLocalProjects,
  loadLocalSources,
  saveIntegrationPrefs,
  saveLocalLogs,
  saveLocalProjects,
  saveLocalSources,
} from './lib/localStore';
import type {
  AcademicApiSelection,
  AgentErrorDetail,
  AgentId,
  AgentLogEntry,
  AgentStatesMap,
  AgentStatus,
  AppPage,
  CitationStyle,
  GapAnalysisData,
  GeminiModelId,
  LiteratureReviewData,
  PersistenceMode,
  ProjectStatus,
  ResearchProject,
  ResearchSource,
  StructuredPaper,
  UserProfile,
  VerificationReportData,
} from './types/research';

const LOCAL_PROFILE_STORAGE_KEY = 'rf_local_profile';

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadLocalProfile(fallbackEmail: string): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as UserProfile;
  } catch {
    // Ignore storage errors
  }
  return {
    uid: 'local_researcher',
    email: fallbackEmail || 'local@researchflow.local',
    displayName: 'Local Researcher',
    institution: '',
    defaultCitationStyle: 'APA',
    politeEmail: fallbackEmail || '',
  };
}

function ResearchFlowApp() {
  const initialPrefs = useMemo(() => loadIntegrationPrefs(), []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [persistenceMode, setPersistenceMode] = useState<PersistenceMode>(
    initialPrefs.persistenceMode
  );
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(
    initialPrefs.selectedModel
  );
  const [enabledApis, setEnabledApis] = useState<AcademicApiSelection>(
    initialPrefs.enabledApis
  );
  const [politeEmail, setPoliteEmail] = useState<string>(initialPrefs.politeEmail);

  const [currentPage, setCurrentPage] = useState<AppPage>('landing');
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [sources, setSources] = useState<ResearchSource[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>([]);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [liveAgentError, setLiveAgentError] = useState<AgentErrorDetail | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rf_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const activeEventSourceRef = useRef<EventSource | null>(null);
  const persistenceModeRef = useRef<PersistenceMode>(persistenceMode);

  useEffect(() => {
    persistenceModeRef.current = persistenceMode;
    saveIntegrationPrefs({ persistenceMode });
  }, [persistenceMode]);

  useEffect(() => {
    saveIntegrationPrefs({ selectedModel });
  }, [selectedModel]);

  useEffect(() => {
    saveIntegrationPrefs({ enabledApis });
  }, [enabledApis]);

  useEffect(() => {
    saveIntegrationPrefs({ politeEmail });
  }, [politeEmail]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('rf_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);

      if (nextUser) {
        try {
          const loadedProfile = await ensureUserProfile(nextUser);
          setProfile(loadedProfile);
          if (loadedProfile?.politeEmail && !loadIntegrationPrefs().politeEmail) {
            setPoliteEmail(loadedProfile.politeEmail);
          }
        } catch (err) {
          console.error('Failed to ensure profile:', err);
        }
        setCurrentPage((prev) =>
          prev === 'landing' || prev === 'auth' ? 'dashboard' : prev
        );
      } else {
        if (persistenceModeRef.current === 'local') {
          setProfile(loadLocalProfile(loadIntegrationPrefs().politeEmail));
        } else {
          setProfile(null);
          setProjects([]);
          setActiveProjectId(null);
          setSources([]);
          setAgentLogs([]);
          setCurrentPage((prev) => (prev === 'auth' ? 'auth' : 'landing'));
        }
      }
    });

    return () => {
      unsub();
      activeEventSourceRef.current?.close();
    };
  }, []);

  // Load projects from Firestore or Local Session Storage depending on persistenceMode
  useEffect(() => {
    if (!authReady) return;

    if (persistenceMode === 'local') {
      const localList = loadLocalProjects();
      setProjects(localList);
      setActiveProjectId((prev) => {
        if (prev && localList.some((p) => p.id === prev)) return prev;
        return localList[0]?.id || null;
      });
      if (!user) {
        setProfile(loadLocalProfile(politeEmail));
      }
      return;
    }

    if (!user) {
      setProjects([]);
      setActiveProjectId(null);
      return;
    }

    const unsub = subscribeUserProjects(user.uid, (list) => {
      setProjects(list);
      setActiveProjectId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id || null;
      });
    });
    return () => unsub();
  }, [authReady, user, persistenceMode, politeEmail]);

  // Load active project sources & agent logs
  useEffect(() => {
    if (!authReady || !activeProjectId) {
      setSources([]);
      setAgentLogs([]);
      return;
    }

    if (persistenceMode === 'local') {
      setSources(loadLocalSources(activeProjectId));
      setAgentLogs(loadLocalLogs(activeProjectId));
      return;
    }

    if (!user) {
      setSources([]);
      setAgentLogs([]);
      return;
    }

    const unsubSources = subscribeProjectSources(
      activeProjectId,
      user.uid,
      setSources
    );
    const unsubLogs = subscribeAgentLogs(
      activeProjectId,
      user.uid,
      setAgentLogs
    );
    return () => {
      unsubSources();
      unsubLogs();
    };
  }, [authReady, user, activeProjectId, persistenceMode]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  useEffect(() => {
    setLiveAgentError(activeProject?.lastError || null);
  }, [activeProject?.id, activeProject?.lastError]);

  const updateProjectInMode = useCallback(
    async (
      mode: PersistenceMode,
      projectId: string,
      updates: Parameters<typeof updateProjectWorkflowProgress>[1]
    ) => {
      if (mode === 'local') {
        setProjects((prev) => {
          const next = prev.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  ...updates,
                  updatedAt: new Date().toISOString(),
                }
              : p
          );
          saveLocalProjects(next);
          return next;
        });
        return;
      }

      if (user?.emailVerified) {
        await updateProjectWorkflowProgress(projectId, updates);
      }
    },
    [user]
  );

  const saveSourcesInMode = useCallback(
    async (
      mode: PersistenceMode,
      projectId: string,
      ownerId: string,
      incoming: ResearchSource[]
    ) => {
      if (mode === 'local') {
        setSources((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          for (const item of incoming) {
            map.set(item.id, item);
          }
          const next = Array.from(map.values());
          saveLocalSources(projectId, next);
          return next;
        });
        return;
      }

      if (user?.emailVerified) {
        await saveSourcesToProject(projectId, ownerId, incoming);
      }
    },
    [user]
  );

  const appendLogInMode = useCallback(
    async (
      mode: PersistenceMode,
      projectId: string,
      ownerId: string,
      entry: Omit<AgentLogEntry, 'projectId' | 'ownerId' | 'createdAt'>
    ) => {
      if (mode === 'local') {
        const fullEntry: AgentLogEntry = {
          ...entry,
          projectId,
          ownerId,
          createdAt: new Date().toISOString(),
        };
        setAgentLogs((prev) => {
          const next = [...prev, fullEntry];
          saveLocalLogs(projectId, next);
          return next;
        });
        return;
      }

      if (user?.emailVerified) {
        await appendAgentLog(projectId, ownerId, entry);
      }
    },
    [user]
  );

  const runWorkflowForProject = useCallback(
    async (
      project: ResearchProject,
      initialSources: ResearchSource[],
      options?: {
        resume?: boolean;
        modelOverride?: GeminiModelId;
        modeOverride?: PersistenceMode;
      }
    ) => {
      const mode = options?.modeOverride || persistenceModeRef.current;
      const effectiveOwnerId =
        mode === 'local' ? project.ownerId || 'local_researcher' : user?.uid || '';
      if (!effectiveOwnerId) return;

      activeEventSourceRef.current?.close();
      setIsStreaming(true);
      setStreamError(null);
      setLiveAgentError(null);

      const effectiveModel =
        options?.modelOverride || project.selectedModel || selectedModel;
      const nextRunCount = (project.workflowRunCount || 0) + 1;

      const resumeFrom = options?.resume
        ? {
            planSummary: project.planSummary,
            searchQueries: project.searchQueries,
            focusAreas: project.focusAreas,
            shouldSearchArxiv: project.shouldSearchArxiv,
            literatureReview: project.literatureReview,
            gapAnalysis: project.gapAnalysis,
            paper: project.paper,
            verificationReport: project.verificationReport,
          }
        : undefined;

      const res = await fetch('/api/workflow/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          ownerId: effectiveOwnerId,
          topic: project.topic,
          domain: project.domain,
          citationStyle: project.citationStyle,
          methodologyPreference: project.methodologyPreference || '',
          hasEmpiricalData: project.hasEmpiricalData,
          empiricalDataSummary: project.empiricalDataSummary || '',
          politeEmail: politeEmail || profile?.politeEmail || user?.email || '',
          modelId: effectiveModel,
          enabledApis: project.enabledApis || enabledApis,
          targetSourceCount: project.targetSourceCount ?? 15,
          existingSources: initialSources,
          resumeFrom,
        }),
      });

      const startData = (await res.json()) as {
        runId?: string;
        agentStates?: AgentStatesMap;
        error?: string;
      };
      if (!res.ok || !startData.runId) {
        setIsStreaming(false);
        throw new Error(startData.error || 'Failed to launch agent workflow.');
      }

      await updateProjectInMode(mode, project.id, {
        status: 'running',
        selectedModel: effectiveModel,
        workflowRunCount: nextRunCount,
        currentPhase: options?.resume
          ? 'Resuming Multi-Agent Pipeline'
          : 'Starting Multi-Agent Pipeline',
        agentStates: startData.agentStates,
        lastError: null,
      });

      const es = new EventSource(`/api/workflow/stream/${startData.runId}`);
      activeEventSourceRef.current = es;

      es.onmessage = async (msgEvent) => {
        try {
          const ev = JSON.parse(msgEvent.data) as {
            type: string;
            payload: Record<string, unknown>;
          };

          if (ev.type === 'status') {
            await updateProjectInMode(mode, project.id, {
              status: ev.payload.status as ProjectStatus,
              currentPhase: String(ev.payload.currentPhase || ''),
            });
          } else if (ev.type === 'agent_update') {
            await updateProjectInMode(mode, project.id, {
              agentStates: ev.payload.agentStates as AgentStatesMap,
            });
          } else if (ev.type === 'log') {
            await appendLogInMode(mode, project.id, effectiveOwnerId, {
              id: String(ev.payload.id),
              agent: ev.payload.agent as AgentId,
              status: ev.payload.status as AgentStatus,
              message: String(ev.payload.message),
              attempt: Number(ev.payload.attempt || 1),
            });
          } else if (ev.type === 'plan') {
            await updateProjectInMode(mode, project.id, {
              planSummary: String(ev.payload.planSummary || ''),
              searchQueries: Array.isArray(ev.payload.searchQueries)
                ? (ev.payload.searchQueries as string[])
                : undefined,
              focusAreas: Array.isArray(ev.payload.focusAreas)
                ? (ev.payload.focusAreas as string[])
                : undefined,
              shouldSearchArxiv:
                typeof ev.payload.shouldSearchArxiv === 'boolean'
                  ? ev.payload.shouldSearchArxiv
                  : undefined,
            });
          } else if (ev.type === 'sources') {
            const list = (ev.payload.sources as ResearchSource[]) || [];
            if (list.length > 0) {
              await saveSourcesInMode(mode, project.id, effectiveOwnerId, list);
              await updateProjectInMode(mode, project.id, {
                sourceCount: list.length,
              });
            }
          } else if (ev.type === 'literature') {
            await updateProjectInMode(mode, project.id, {
              literatureReview: ev.payload.literatureReview as LiteratureReviewData,
            });
          } else if (ev.type === 'gap') {
            await updateProjectInMode(mode, project.id, {
              gapAnalysis: ev.payload.gapAnalysis as GapAnalysisData,
            });
          } else if (ev.type === 'paper') {
            await updateProjectInMode(mode, project.id, {
              paper: ev.payload.paper as StructuredPaper,
            });
          } else if (ev.type === 'verification') {
            await updateProjectInMode(mode, project.id, {
              verificationReport: ev.payload.verificationReport as VerificationReportData,
            });
          } else if (ev.type === 'agent_error') {
            const detail = ev.payload.agentError as AgentErrorDetail;
            setLiveAgentError(detail);
            await updateProjectInMode(mode, project.id, {
              lastError: detail,
            });
          } else if (ev.type === 'completed') {
            setLiveAgentError(null);
            await updateProjectInMode(mode, project.id, {
              status: 'awaiting_approval',
              currentPhase: 'Awaiting Researcher Approval',
              paper: ev.payload.paper as StructuredPaper,
              verificationReport: ev.payload.verificationReport as VerificationReportData,
              lastError: null,
            });
            setIsStreaming(false);
            es.close();
          } else if (ev.type === 'error') {
            const msg = String(ev.payload.message || 'Workflow execution failed.');
            const detail = ev.payload.agentError as AgentErrorDetail | undefined;
            setStreamError(msg);
            if (detail) setLiveAgentError(detail);
            await updateProjectInMode(mode, project.id, {
              status: 'failed',
              currentPhase: 'Execution Halted',
              ...(detail ? { lastError: detail } : {}),
            });
            setIsStreaming(false);
            es.close();
          }
        } catch (err) {
          console.error('Error handling workflow SSE event:', err);
        }
      };

      es.onerror = () => {
        setIsStreaming(false);
        es.close();
      };
    },
    [
      user,
      profile,
      politeEmail,
      selectedModel,
      enabledApis,
      updateProjectInMode,
      saveSourcesInMode,
      appendLogInMode,
    ]
  );

  const uploadPdfToProject = async (
    projectId: string,
    ownerId: string,
    file: File
  ): Promise<ResearchSource> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('projectId', projectId);
    formData.append('ownerId', ownerId);

    const res = await fetch('/api/sources/upload-pdf', {
      method: 'POST',
      body: formData,
    });
    const data = (await res.json()) as { source?: ResearchSource; error?: string };
    if (!res.ok || !data.source) {
      throw new Error(data.error || 'PDF extraction failed.');
    }
    return data.source;
  };

  const handleCreateAndRun = async (params: {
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
  }) => {
    const targetMode = params.persistenceMode;
    setPersistenceMode(targetMode);
    setSelectedModel(params.selectedModel);
    setEnabledApis(params.enabledApis);

    let created: ResearchProject;
    const effectiveOwnerId =
      targetMode === 'local' ? user?.uid || 'local_researcher' : user?.uid || '';
    if (!effectiveOwnerId) {
      throw new Error('Sign in to Firebase or select Local Session Storage Mode first.');
    }

    if (targetMode === 'local') {
      const nowIso = new Date().toISOString();
      created = {
        id: makeLocalId('local_proj'),
        ownerId: effectiveOwnerId,
        topic: params.topic,
        domain: params.domain || 'Interdisciplinary',
        citationStyle: params.citationStyle,
        methodologyPreference: params.methodologyPreference,
        hasEmpiricalData: params.hasEmpiricalData,
        empiricalDataSummary: params.empiricalDataSummary,
        selectedModel: params.selectedModel,
        targetSourceCount: params.targetSourceCount,
        enabledApis: params.enabledApis,
        status: 'draft',
        userApproved: false,
        workflowRunCount: 0,
        currentPhase: 'Initialized',
        planSummary: '',
        agentStates: {
          manager: { status: 'waiting', message: 'Ready to plan research', attempts: 0, updatedAt: nowIso },
          research: { status: 'waiting', message: 'Waiting for Manager queries', attempts: 0, updatedAt: nowIso },
          literature: { status: 'waiting', message: 'Waiting for academic sources', attempts: 0, updatedAt: nowIso },
          gap: { status: 'waiting', message: 'Waiting for literature review', attempts: 0, updatedAt: nowIso },
          writing: { status: 'waiting', message: 'Waiting for gap analysis', attempts: 0, updatedAt: nowIso },
          verification: { status: 'waiting', message: 'Waiting for draft manuscript', attempts: 0, updatedAt: nowIso },
        },
        sourceCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setProjects((prev) => {
        const next = [created, ...prev];
        saveLocalProjects(next);
        return next;
      });
    } else {
      created = await createResearchProject({
        ownerId: effectiveOwnerId,
        topic: params.topic,
        domain: params.domain,
        citationStyle: params.citationStyle,
        methodologyPreference: params.methodologyPreference,
        hasEmpiricalData: params.hasEmpiricalData,
        empiricalDataSummary: params.empiricalDataSummary,
        selectedModel: params.selectedModel,
        targetSourceCount: params.targetSourceCount,
        enabledApis: params.enabledApis,
      });
    }

    setActiveProjectId(created.id);
    setCurrentPage('agent-monitor');

    const uploadedSources: ResearchSource[] = [];
    for (const file of params.pdfFiles) {
      const parsed = await uploadPdfToProject(created.id, effectiveOwnerId, file);
      uploadedSources.push(parsed);
    }

    if (uploadedSources.length > 0) {
      await saveSourcesInMode(targetMode, created.id, effectiveOwnerId, uploadedSources);
      await updateProjectInMode(targetMode, created.id, {
        sourceCount: uploadedSources.length,
      });
    }

    await runWorkflowForProject(created, uploadedSources, {
      resume: false,
      modelOverride: params.selectedModel,
      modeOverride: targetMode,
    });
  };

  const handleResendVerification = async () => {
    if (!user) return;
    await sendEmailVerification(user);
  };

  const handleRefreshVerification = async () => {
    if (!user) return;
    await user.reload();
    const refreshed = auth.currentUser;
    setEmailVerified(Boolean(refreshed?.emailVerified));
    if (refreshed?.emailVerified) {
      const loaded = await ensureUserProfile(refreshed);
      setProfile(loaded);
    }
  };

  const handleSignOut = async () => {
    activeEventSourceRef.current?.close();
    if (user) {
      await signOut(auth);
    }
    if (persistenceMode === 'local') {
      setPersistenceMode('firebase');
    }
    setCurrentPage('landing');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-transparent text-xs text-slate-500">
        Initializing ResearchFlow AI...
      </div>
    );
  }

  const canEnterWorkspace = Boolean(user) || persistenceMode === 'local';

  if (currentPage === 'landing') {
    return (
      <LandingPage
        isAuthenticated={canEnterWorkspace}
        onEnterWorkspace={() => setCurrentPage('dashboard')}
        onOpenAuth={() => setCurrentPage('auth')}
      />
    );
  }

  if (!canEnterWorkspace || currentPage === 'auth') {
    return (
      <AuthView
        onBackToLanding={() => setCurrentPage('landing')}
        onAuthSuccess={() => {
          setPersistenceMode('firebase');
          setCurrentPage('dashboard');
        }}
        onUseLocalMode={() => {
          setPersistenceMode('local');
          setProfile(loadLocalProfile(politeEmail));
          setCurrentPage('dashboard');
        }}
      />
    );
  }

  const activeOwnerId =
    persistenceMode === 'local' ? user?.uid || 'local_researcher' : user?.uid || '';

  return (
    <WorkspaceShell
      user={user}
      persistenceMode={persistenceMode}
      currentPage={currentPage}
      onNavigate={setCurrentPage}
      projects={projects}
      activeProject={activeProject}
      onSelectProject={(id) => setActiveProjectId(id)}
      onSignOut={() => void handleSignOut()}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      emailVerified={emailVerified}
      onResendVerification={() => void handleResendVerification()}
      onRefreshVerification={() => void handleRefreshVerification()}
    >
      {currentPage === 'dashboard' && (
        <DashboardView
          projects={projects}
          logs={agentLogs}
          activeProject={activeProject}
          onSelectProject={setActiveProjectId}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'new-project' && (
        <NewProjectView
          defaultCitationStyle={profile?.defaultCitationStyle || 'APA'}
          emailVerified={emailVerified}
          selectedModel={selectedModel}
          onChangeModel={setSelectedModel}
          enabledApis={enabledApis}
          onChangeEnabledApis={setEnabledApis}
          politeEmail={politeEmail}
          onChangePoliteEmail={setPoliteEmail}
          persistenceMode={persistenceMode}
          onChangePersistenceMode={setPersistenceMode}
          firebaseUserEmail={user?.email || null}
          onNavigate={setCurrentPage}
          onCreateAndRun={handleCreateAndRun}
        />
      )}

      {currentPage === 'integrations' && (
        <IntegrationsDashboardView
          selectedModel={selectedModel}
          onChangeModel={setSelectedModel}
          enabledApis={enabledApis}
          onChangeEnabledApis={setEnabledApis}
          politeEmail={politeEmail}
          onChangePoliteEmail={setPoliteEmail}
          persistenceMode={persistenceMode}
          onChangePersistenceMode={setPersistenceMode}
          firebaseUserEmail={user?.email || null}
        />
      )}

      {currentPage === 'agent-monitor' && (
        <AgentMonitorView
          project={activeProject}
          logs={agentLogs}
          isStreaming={isStreaming}
          streamError={streamError}
          liveAgentError={liveAgentError}
          onResumeWorkflow={async (modelOverride) => {
            if (!activeProject) return;
            if (activeProject.status === 'approved' && activeProject.userApproved) {
              if (persistenceMode === 'local') {
                await updateProjectInMode('local', activeProject.id, {
                  status: 'awaiting_approval',
                });
              } else {
                await reopenApprovedPaper(activeProject.id);
              }
            }
            if (modelOverride) setSelectedModel(modelOverride);
            await runWorkflowForProject(activeProject, sources, {
              resume: true,
              modelOverride,
            });
          }}
          onRerunFullWorkflow={async (modelOverride) => {
            if (!activeProject) return;
            if (activeProject.status === 'approved' && activeProject.userApproved) {
              if (persistenceMode === 'local') {
                await updateProjectInMode('local', activeProject.id, {
                  status: 'awaiting_approval',
                });
              } else {
                await reopenApprovedPaper(activeProject.id);
              }
            }
            if (modelOverride) setSelectedModel(modelOverride);
            const uploadedOnly = sources.filter(
              (s) => s.sourceApi === 'uploaded_pdf'
            );
            await runWorkflowForProject(activeProject, uploadedOnly, {
              resume: false,
              modelOverride,
            });
          }}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'sources' && (
        <SourcesLibraryView
          project={activeProject}
          sources={sources}
          politeEmail={politeEmail || profile?.politeEmail || user?.email || ''}
          enabledApis={enabledApis}
          onAddSources={async (newList) => {
            if (!activeProject) return;
            await saveSourcesInMode(
              persistenceMode,
              activeProject.id,
              activeOwnerId,
              newList
            );
            await updateProjectInMode(persistenceMode, activeProject.id, {
              sourceCount: sources.length + newList.length,
            });
          }}
          onToggleInclude={async (sourceId, included) => {
            if (!activeProject) return;
            if (persistenceMode === 'local') {
              setSources((prev) => {
                const next = prev.map((s) =>
                  s.id === sourceId ? { ...s, includedInPaper: included } : s
                );
                saveLocalSources(activeProject.id, next);
                return next;
              });
            } else {
              await updateSourceFlags(activeProject.id, sourceId, {
                includedInPaper: included,
              });
            }
          }}
          onVerifySingleDoi={async (src) => {
            if (!activeProject) return;
            const res = await fetch('/api/sources/verify-doi', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                doi: src.doi,
                title: src.title,
                politeEmail: politeEmail || profile?.politeEmail || user?.email || '',
              }),
            });
            const outcome = (await res.json()) as {
              crossrefFound: boolean;
              titleMatch: boolean;
              note: string;
            };
            const verified = outcome.crossrefFound && outcome.titleMatch;
            if (persistenceMode === 'local') {
              setSources((prev) => {
                const next = prev.map((s) =>
                  s.id === src.id
                    ? {
                        ...s,
                        doiVerified: verified,
                        doiVerificationNote: outcome.note,
                      }
                    : s
                );
                saveLocalSources(activeProject.id, next);
                return next;
              });
            } else {
              await updateSourceFlags(activeProject.id, src.id, {
                doiVerified: verified,
                doiVerificationNote: outcome.note,
              });
            }
          }}
          onDeleteSource={async (sourceId) => {
            if (!activeProject) return;
            if (persistenceMode === 'local') {
              setSources((prev) => {
                const next = prev.filter((s) => s.id !== sourceId);
                saveLocalSources(activeProject.id, next);
                return next;
              });
            } else {
              await deleteProjectSource(activeProject.id, sourceId);
            }
            await updateProjectInMode(persistenceMode, activeProject.id, {
              sourceCount: Math.max(0, sources.length - 1),
            });
          }}
          onUploadPdf={async (file) => {
            if (!activeProject) return;
            const parsed = await uploadPdfToProject(
              activeProject.id,
              activeOwnerId,
              file
            );
            await saveSourcesInMode(
              persistenceMode,
              activeProject.id,
              activeOwnerId,
              [parsed]
            );
            await updateProjectInMode(persistenceMode, activeProject.id, {
              sourceCount: sources.length + 1,
            });
          }}
        />
      )}

      {currentPage === 'literature-review' && (
        <LiteratureReviewView project={activeProject} sources={sources} />
      )}

      {currentPage === 'gap-analysis' && (
        <GapAnalysisView project={activeProject} sources={sources} />
      )}

      {currentPage === 'paper-editor' && (
        <PaperEditorView
          project={activeProject}
          onSaveEdits={async (paper) => {
            if (!activeProject) return;
            if (persistenceMode === 'local') {
              await updateProjectInMode('local', activeProject.id, {
                paper: { ...paper, updatedAt: new Date().toISOString() },
              });
            } else {
              await savePaperEdits(activeProject.id, paper);
            }
          }}
          onApproveFinal={async () => {
            if (!activeProject) return;
            if (persistenceMode === 'local') {
              setProjects((prev) => {
                const next = prev.map((p) =>
                  p.id === activeProject.id
                    ? { ...p, status: 'approved' as ProjectStatus, userApproved: true }
                    : p
                );
                saveLocalProjects(next);
                return next;
              });
            } else {
              await approveFinalPaper(activeProject.id);
            }
          }}
          onReopenApproved={async () => {
            if (!activeProject) return;
            if (persistenceMode === 'local') {
              setProjects((prev) => {
                const next = prev.map((p) =>
                  p.id === activeProject.id
                    ? {
                        ...p,
                        status: 'awaiting_approval' as ProjectStatus,
                        userApproved: false,
                      }
                    : p
                );
                saveLocalProjects(next);
                return next;
              });
            } else {
              await reopenApprovedPaper(activeProject.id);
            }
          }}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'verification' && (
        <VerificationReportView
          project={activeProject}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'pdf-export' && (
        <PdfExportView
          project={activeProject}
          profile={profile}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'history' && (
        <HistoryView
          projects={projects}
          activeProjectId={activeProjectId}
          onOpenProject={(id, page) => {
            setActiveProjectId(id);
            setCurrentPage(page);
          }}
          onDeleteProject={async (id) => {
            if (activeProjectId === id) {
              setActiveProjectId(null);
            }
            if (persistenceMode === 'local') {
              setProjects((prev) => {
                const next = prev.filter((p) => p.id !== id);
                saveLocalProjects(next);
                return next;
              });
              saveLocalSources(id, []);
              saveLocalLogs(id, []);
            } else {
              await deleteResearchProject(id);
            }
          }}
        />
      )}

      {currentPage === 'settings' && (
        <SettingsView
          profile={profile}
          emailVerified={emailVerified}
          persistenceMode={persistenceMode}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onSaveProfile={async (updates) => {
            setPoliteEmail(updates.politeEmail);
            if (persistenceMode === 'local' || !user) {
              const nextProfile: UserProfile = {
                ...(profile || loadLocalProfile(updates.politeEmail)),
                ...updates,
              };
              setProfile(nextProfile);
              try {
                localStorage.setItem(
                  LOCAL_PROFILE_STORAGE_KEY,
                  JSON.stringify(nextProfile)
                );
              } catch {
                // Ignore storage errors
              }
              return;
            }
            await updateUserProfile(user.uid, updates);
            setProfile((prev) =>
              prev ? { ...prev, ...updates } : null
            );
          }}
        />
      )}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <div className="rf-app-root relative isolate min-h-screen">
      <GlobalOceanBackground />
      <div className="relative z-10 min-h-screen">
        <ErrorBoundary>
          <ResearchFlowApp />
        </ErrorBoundary>
      </div>
    </div>
  );
}
