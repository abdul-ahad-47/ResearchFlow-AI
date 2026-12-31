import type {
  AcademicApiSelection,
  AgentLogEntry,
  GeminiModelId,
  PersistenceMode,
  ResearchProject,
  ResearchSource,
} from '../types/research';

const STORAGE_KEYS = {
  persistenceMode: 'rf_persistence_mode',
  selectedModel: 'rf_selected_model',
  enabledApis: 'rf_enabled_apis',
  politeEmail: 'rf_polite_email',
  localProjects: 'rf_local_projects',
  localSourcesPrefix: 'rf_local_sources_',
  localLogsPrefix: 'rf_local_logs_',
};

export function loadIntegrationPrefs(): {
  persistenceMode: PersistenceMode;
  selectedModel: GeminiModelId;
  enabledApis: AcademicApiSelection;
  politeEmail: string;
} {
  try {
    const mode = (localStorage.getItem(STORAGE_KEYS.persistenceMode) as PersistenceMode) || 'firebase';
    const selectedModel =
      (localStorage.getItem(STORAGE_KEYS.selectedModel) as GeminiModelId) || 'gemini-4-hydrogen';
    const rawApis = localStorage.getItem(STORAGE_KEYS.enabledApis);
    const enabledApis: AcademicApiSelection = rawApis
      ? (JSON.parse(rawApis) as AcademicApiSelection)
      : { openalex: true, crossref: true, arxiv: true, semantic_scholar: false };
    const politeEmail = localStorage.getItem(STORAGE_KEYS.politeEmail) || '';
    return { persistenceMode: mode, selectedModel, enabledApis, politeEmail };
  } catch {
    return {
      persistenceMode: 'firebase',
      selectedModel: 'gemini-4-hydrogen',
      enabledApis: { openalex: true, crossref: true, arxiv: true, semantic_scholar: false },
      politeEmail: '',
    };
  }
}

export function saveIntegrationPrefs(prefs: {
  persistenceMode?: PersistenceMode;
  selectedModel?: GeminiModelId;
  enabledApis?: AcademicApiSelection;
  politeEmail?: string;
}): void {
  try {
    if (prefs.persistenceMode) {
      localStorage.setItem(STORAGE_KEYS.persistenceMode, prefs.persistenceMode);
    }
    if (prefs.selectedModel) {
      localStorage.setItem(STORAGE_KEYS.selectedModel, prefs.selectedModel);
    }
    if (prefs.enabledApis) {
      localStorage.setItem(STORAGE_KEYS.enabledApis, JSON.stringify(prefs.enabledApis));
    }
    if (prefs.politeEmail !== undefined) {
      localStorage.setItem(STORAGE_KEYS.politeEmail, prefs.politeEmail);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalProjects(): ResearchProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.localProjects);
    return raw ? (JSON.parse(raw) as ResearchProject[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalProjects(projects: ResearchProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.localProjects, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalSources(projectId: string): ResearchSource[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.localSourcesPrefix}${projectId}`);
    return raw ? (JSON.parse(raw) as ResearchSource[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalSources(projectId: string, sources: ResearchSource[]): void {
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.localSourcesPrefix}${projectId}`,
      JSON.stringify(sources)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalLogs(projectId: string): AgentLogEntry[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.localLogsPrefix}${projectId}`);
    return raw ? (JSON.parse(raw) as AgentLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalLogs(projectId: string, logs: AgentLogEntry[]): void {
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.localLogsPrefix}${projectId}`,
      JSON.stringify(logs.slice(-150))
    );
  } catch {
    // Ignore storage quota errors
  }
}
