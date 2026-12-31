import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  AcademicApiSelection,
  AgentErrorDetail,
  AgentLogEntry,
  AgentStatesMap,
  CitationStyle,
  GapAnalysisData,
  GeminiModelId,
  LiteratureReviewData,
  ProjectStatus,
  ResearchProject,
  ResearchSource,
  StructuredPaper,
  UserProfile,
  VerificationReportData,
} from '../types/research';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizeString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : '';
}

export async function ensureUserProfile(user: User): Promise<UserProfile | null> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    if (!user.emailVerified) {
      return {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'Researcher',
        institution: '',
        defaultCitationStyle: 'APA',
        politeEmail: user.email || '',
      };
    }
    const profilePayload = {
      uid: user.uid,
      email: sanitizeString(user.email || 'unknown@researchflow.local', 254),
      displayName: sanitizeString(
        user.displayName || user.email?.split('@')[0] || 'Researcher',
        120
      ),
      institution: '',
      defaultCitationStyle: 'APA' as CitationStyle,
      politeEmail: sanitizeString(user.email || '', 254),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return profilePayload as unknown as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    institution: string;
    defaultCitationStyle: CitationStyle;
    politeEmail: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeString(updates.displayName.trim() || 'Researcher', 120),
      institution: sanitizeString(updates.institution.trim(), 200),
      defaultCitationStyle: updates.defaultCitationStyle,
      politeEmail: sanitizeString(updates.politeEmail.trim(), 254),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeUserProjects(
  uid: string,
  onData: (projects: ResearchProject[]) => void
): Unsubscribe {
  const path = 'projects';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const toMillis = (v: unknown): number => {
        if (!v) return 0;
        if (typeof v === 'object' && v !== null && 'toMillis' in v) {
          return (v as { toMillis: () => number }).toMillis();
        }
        return 0;
      };
      const list = snapshot.docs
        .map((d) => d.data() as ResearchProject)
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeProjectSources(
  projectId: string,
  uid: string,
  onData: (sources: ResearchSource[]) => void
): Unsubscribe {
  const path = `projects/${projectId}/sources`;
  const q = query(
    collection(db, 'projects', projectId, 'sources'),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as ResearchSource);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAgentLogs(
  projectId: string,
  uid: string,
  onData: (logs: AgentLogEntry[]) => void
): Unsubscribe {
  const path = `projects/${projectId}/agentLogs`;
  const q = query(
    collection(db, 'projects', projectId, 'agentLogs'),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const toMillis = (v: unknown): number => {
        if (!v) return 0;
        if (typeof v === 'object' && v !== null && 'toMillis' in v) {
          return (v as { toMillis: () => number }).toMillis();
        }
        return 0;
      };
      const list = snapshot.docs
        .map((d) => d.data() as AgentLogEntry)
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createResearchProject(params: {
  ownerId: string;
  topic: string;
  domain: string;
  citationStyle: CitationStyle;
  methodologyPreference: string;
  hasEmpiricalData: boolean;
  empiricalDataSummary: string;
  selectedModel?: GeminiModelId;
  targetSourceCount?: number;
  enabledApis?: AcademicApiSelection;
}): Promise<ResearchProject> {
  const id = makeId('proj');
  const path = `projects/${id}`;
  const nowIso = new Date().toISOString();
  const initialAgentStates: AgentStatesMap = {
    manager: { status: 'waiting', message: 'Ready to plan research', attempts: 0, updatedAt: nowIso },
    research: { status: 'waiting', message: 'Waiting for Manager queries', attempts: 0, updatedAt: nowIso },
    literature: { status: 'waiting', message: 'Waiting for academic sources', attempts: 0, updatedAt: nowIso },
    gap: { status: 'waiting', message: 'Waiting for literature review', attempts: 0, updatedAt: nowIso },
    writing: { status: 'waiting', message: 'Waiting for gap analysis', attempts: 0, updatedAt: nowIso },
    verification: { status: 'waiting', message: 'Waiting for draft manuscript', attempts: 0, updatedAt: nowIso },
  };

  const payload = {
    id,
    ownerId: params.ownerId,
    topic: sanitizeString(params.topic.trim(), 500),
    domain: sanitizeString(params.domain.trim() || 'Interdisciplinary', 120),
    citationStyle: params.citationStyle,
    methodologyPreference: sanitizeString(params.methodologyPreference.trim(), 250),
    hasEmpiricalData: Boolean(params.hasEmpiricalData),
    empiricalDataSummary: sanitizeString(params.empiricalDataSummary.trim(), 8000),
    selectedModel: params.selectedModel || 'gemini-4-hydrogen',
    targetSourceCount: Math.min(Math.max(params.targetSourceCount ?? 15, 5), 25),
    enabledApis: params.enabledApis || {
      openalex: true,
      crossref: true,
      arxiv: true,
      semantic_scholar: false,
    },
    status: 'draft' as ProjectStatus,
    userApproved: false,
    workflowRunCount: 0,
    currentPhase: 'Initialized',
    planSummary: '',
    agentStates: initialAgentStates,
    sourceCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'projects', id), payload);
    return payload as unknown as ResearchProject;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProjectWorkflowProgress(
  projectId: string,
  updates: {
    selectedModel?: GeminiModelId;
    targetSourceCount?: number;
    enabledApis?: AcademicApiSelection;
    searchQueries?: string[];
    focusAreas?: string[];
    shouldSearchArxiv?: boolean;
    lastError?: AgentErrorDetail | null;
    status?: ProjectStatus;
    workflowRunCount?: number;
    currentPhase?: string;
    planSummary?: string;
    agentStates?: AgentStatesMap;
    literatureReview?: LiteratureReviewData;
    gapAnalysis?: GapAnalysisData;
    paper?: StructuredPaper;
    verificationReport?: VerificationReportData;
    sourceCount?: number;
  }
): Promise<void> {
  const path = `projects/${projectId}`;
  const cleanPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.selectedModel !== undefined)
    cleanPayload.selectedModel = updates.selectedModel;
  if (updates.targetSourceCount !== undefined)
    cleanPayload.targetSourceCount = Math.min(
      Math.max(Math.round(updates.targetSourceCount), 3),
      30
    );
  if (updates.enabledApis !== undefined)
    cleanPayload.enabledApis = updates.enabledApis;
  if (updates.searchQueries !== undefined)
    cleanPayload.searchQueries = updates.searchQueries.slice(0, 6);
  if (updates.focusAreas !== undefined)
    cleanPayload.focusAreas = updates.focusAreas.slice(0, 10);
  if (updates.shouldSearchArxiv !== undefined)
    cleanPayload.shouldSearchArxiv = Boolean(updates.shouldSearchArxiv);
  if (updates.lastError !== undefined)
    cleanPayload.lastError = updates.lastError;
  if (updates.status !== undefined) cleanPayload.status = updates.status;
  if (updates.workflowRunCount !== undefined)
    cleanPayload.workflowRunCount = updates.workflowRunCount;
  if (updates.currentPhase !== undefined)
    cleanPayload.currentPhase = sanitizeString(updates.currentPhase, 120);
  if (updates.planSummary !== undefined)
    cleanPayload.planSummary = sanitizeString(updates.planSummary, 6000);
  if (updates.agentStates !== undefined) cleanPayload.agentStates = updates.agentStates;
  if (updates.literatureReview !== undefined)
    cleanPayload.literatureReview = updates.literatureReview;
  if (updates.gapAnalysis !== undefined) cleanPayload.gapAnalysis = updates.gapAnalysis;
  if (updates.paper !== undefined) cleanPayload.paper = updates.paper;
  if (updates.verificationReport !== undefined)
    cleanPayload.verificationReport = updates.verificationReport;
  if (updates.sourceCount !== undefined) cleanPayload.sourceCount = updates.sourceCount;

  try {
    await updateDoc(doc(db, 'projects', projectId), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function savePaperEdits(
  projectId: string,
  paper: StructuredPaper
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      paper: {
        ...paper,
        updatedAt: new Date().toISOString(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function approveFinalPaper(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status: 'approved',
      userApproved: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reopenApprovedPaper(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status: 'awaiting_approval',
      userApproved: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteResearchProject(projectId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `projects/${projectId}`;
  try {
    // Delete subcollections first to avoid orphaned records
    const sourcesSnap = await getDocs(
      query(
        collection(db, 'projects', projectId, 'sources'),
        where('ownerId', '==', uid),
        limit(200)
      )
    );
    const logsSnap = await getDocs(
      query(
        collection(db, 'projects', projectId, 'agentLogs'),
        where('ownerId', '==', uid),
        limit(200)
      )
    );

    const batch = writeBatch(db);
    sourcesSnap.docs.forEach((d) => batch.delete(d.ref));
    logsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'projects', projectId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveSourcesToProject(
  projectId: string,
  ownerId: string,
  sources: ResearchSource[]
): Promise<void> {
  const path = `projects/${projectId}/sources`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'projects', projectId, 'sources'),
        where('ownerId', '==', ownerId),
        limit(150)
      )
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const s of sources.slice(0, 50)) {
      const safeId = s.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const ref = doc(db, 'projects', projectId, 'sources', safeId);

      if (existingIds.has(safeId)) {
        batch.update(ref, {
          includedInPaper: Boolean(s.includedInPaper),
          doiVerified: Boolean(s.doiVerified),
          doiVerificationNote: sanitizeString(s.doiVerificationNote || '', 500),
          extractedNotes: sanitizeString(s.extractedNotes || '', 10000),
        });
      } else {
        const clampedYear =
          Number.isInteger(s.year) && s.year >= 0 && s.year <= 2100 ? s.year : 0;
        batch.set(ref, {
          id: safeId,
          projectId,
          ownerId,
          title: sanitizeString(s.title || 'Untitled Source', 600),
          authors: Array.isArray(s.authors)
            ? s.authors.slice(0, 40).map((a) => sanitizeString(a, 150))
            : [],
          publicationDate: sanitizeString(s.publicationDate || 'Unknown', 40),
          year: clampedYear,
          doi: sanitizeString(s.doi || '', 200),
          url: sanitizeString(s.url || '', 800),
          sourceApi: s.sourceApi,
          contentDepth: s.contentDepth,
          abstract: sanitizeString(s.abstract || '', 16000),
          extractedNotes: sanitizeString(s.extractedNotes || '', 10000),
          venue: sanitizeString(s.venue || '', 300),
          citationCount:
            typeof s.citationCount === 'number' && s.citationCount >= 0
              ? Math.min(Math.round(s.citationCount), 10000000)
              : 0,
          doiVerified: Boolean(s.doiVerified),
          doiVerificationNote: sanitizeString(s.doiVerificationNote || '', 500),
          includedInPaper: Boolean(s.includedInPaper),
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateSourceFlags(
  projectId: string,
  sourceId: string,
  updates: {
    includedInPaper?: boolean;
    doiVerified?: boolean;
    doiVerificationNote?: string;
    extractedNotes?: string;
  }
): Promise<void> {
  const path = `projects/${projectId}/sources/${sourceId}`;
  const clean: Record<string, unknown> = {};
  if (updates.includedInPaper !== undefined)
    clean.includedInPaper = Boolean(updates.includedInPaper);
  if (updates.doiVerified !== undefined)
    clean.doiVerified = Boolean(updates.doiVerified);
  if (updates.doiVerificationNote !== undefined)
    clean.doiVerificationNote = sanitizeString(updates.doiVerificationNote, 500);
  if (updates.extractedNotes !== undefined)
    clean.extractedNotes = sanitizeString(updates.extractedNotes, 10000);

  try {
    await updateDoc(doc(db, 'projects', projectId, 'sources', sourceId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProjectSource(
  projectId: string,
  sourceId: string
): Promise<void> {
  const path = `projects/${projectId}/sources/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'sources', sourceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function appendAgentLog(
  projectId: string,
  ownerId: string,
  entry: Omit<AgentLogEntry, 'projectId' | 'ownerId' | 'createdAt'>
): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `projects/${projectId}/agentLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'projects', projectId, 'agentLogs', safeId), {
      id: safeId,
      projectId,
      ownerId,
      agent: entry.agent,
      status: entry.status,
      message: sanitizeString(entry.message, 1200),
      attempt: Math.max(1, Math.min(entry.attempt || 1, 20)),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
