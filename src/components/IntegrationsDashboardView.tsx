import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings2,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { testConnection as testFirebaseConnection } from '../lib/firebase';
import type {
  AcademicApiSelection,
  GeminiModelId,
  GeminiModelInfo,
  IntegrationId,
  IntegrationStatus,
  IntegrationSummary,
  PersistenceMode,
} from '../types/research';

interface IntegrationsDashboardViewProps {
  selectedModel: GeminiModelId;
  onChangeModel: (model: GeminiModelId) => void;
  enabledApis: AcademicApiSelection;
  onChangeEnabledApis: (apis: AcademicApiSelection) => void;
  politeEmail: string;
  onChangePoliteEmail: (email: string) => void;
  persistenceMode: PersistenceMode;
  onChangePersistenceMode: (mode: PersistenceMode) => void;
  firebaseUserEmail: string | null;
}

function statusMeta(status: IntegrationStatus): {
  label: string;
  textClass: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case 'connected':
      return {
        label: 'Connected',
        textClass: 'text-emerald-700 dark:text-emerald-400',
        Icon: CheckCircle2,
      };
    case 'not_configured':
      return {
        label: 'Not Configured',
        textClass: 'text-amber-700 dark:text-amber-400',
        Icon: AlertTriangle,
      };
    case 'invalid_credentials':
      return {
        label: 'Invalid Credentials',
        textClass: 'text-red-700 dark:text-red-400',
        Icon: XCircle,
      };
    case 'rate_limited':
      return {
        label: 'Rate Limited',
        textClass: 'text-amber-700 dark:text-amber-400',
        Icon: ShieldAlert,
      };
    default:
      return {
        label: 'Service Unavailable',
        textClass: 'text-red-700 dark:text-red-400',
        Icon: WifiOff,
      };
  }
}

export function IntegrationsDashboardView({
  selectedModel,
  onChangeModel,
  enabledApis,
  onChangeEnabledApis,
  politeEmail,
  onChangePoliteEmail,
  persistenceMode,
  onChangePersistenceMode,
  firebaseUserEmail,
}: IntegrationsDashboardViewProps) {
  const [items, setItems] = useState<IntegrationSummary[]>([]);
  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<IntegrationId | 'all' | null>(null);
  const [configuringId, setConfiguringId] = useState<IntegrationId | null>(null);
  const [paidConfirmed, setPaidConfirmed] = useState<boolean>(
    selectedModel === 'gemini-4-neon' ||
      selectedModel === 'gemini-4-carbon' ||
      selectedModel === 'gemini-4-argon'
  );
  const [draftEmail, setDraftEmail] = useState(politeEmail);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const buildFirebaseSummary = useCallback(
    (status: IntegrationStatus, msg: string, checkedAt: string | null): IntegrationSummary => ({
      id: 'firebase',
      name: 'Firebase Auth & Cloud Firestore',
      category: 'database',
      status,
      keyStatus: firebaseUserEmail
        ? `Authenticated (${firebaseUserEmail})`
        : persistenceMode === 'local'
          ? 'Local Session Mode Selected'
          : 'Client Config Provisioned',
      tierInfo: 'Free Spark tier · Persistent cloud sync or Local Session fallback',
      freeTierAvailable: true,
      docsUrl: 'https://firebase.google.com/docs/firestore',
      lastCheckedAt: checkedAt,
      message: msg,
      enabled: persistenceMode === 'firebase',
    }),
    [firebaseUserEmail, persistenceMode]
  );

  const loadInitialStatus = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, modelsRes] = await Promise.all([
        fetch(`/api/integrations/status?politeEmail=${encodeURIComponent(politeEmail)}`),
        fetch('/api/gemini/models'),
      ]);
      const statusJson = (await statusRes.json()) as {
        integrations?: IntegrationSummary[];
      };
      const modelsJson = (await modelsRes.json()) as {
        models?: GeminiModelInfo[];
      };
      if (modelsJson.models) {
        setModels(modelsJson.models);
      }

      const serverList = (statusJson.integrations || []).map((item) => {
        if (
          item.id === 'openalex' ||
          item.id === 'crossref' ||
          item.id === 'arxiv' ||
          item.id === 'semantic_scholar'
        ) {
          return { ...item, enabled: enabledApis[item.id] };
        }
        return item;
      });

      const fbItem = buildFirebaseSummary(
        persistenceMode === 'local' || firebaseUserEmail ? 'connected' : 'not_configured',
        persistenceMode === 'local'
          ? 'Running in Local Session Storage mode (cloud Firestore sync paused by user).'
          : firebaseUserEmail
            ? 'Firebase Authentication and Firestore rules are active.'
            : 'Firebase provisioned. Sign in to sync projects across sessions or switch to Local Mode.',
        null
      );

      setItems([...serverList, fbItem]);
    } catch (err) {
      setActionNotice(
        `Unable to load integration status: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }, [politeEmail, enabledApis, buildFirebaseSummary, persistenceMode, firebaseUserEmail]);

  useEffect(() => {
    void loadInitialStatus();
  }, [loadInitialStatus]);

  const handleTest = async (target: IntegrationId | 'all') => {
    setTestingId(target);
    setActionNotice(null);
    try {
      if (target === 'firebase' || target === 'all') {
        const start = Date.now();
        await testFirebaseConnection();
        const fbSummary = buildFirebaseSummary(
          persistenceMode === 'local' || firebaseUserEmail ? 'connected' : 'not_configured',
          persistenceMode === 'local'
            ? 'Local Session Storage active; Firebase network check reachable.'
            : firebaseUserEmail
              ? 'Firestore connection test succeeded.'
              : 'Firestore endpoint reachable (sign in for authenticated cloud persistence).',
          new Date().toISOString()
        );
        fbSummary.latencyMs = Date.now() - start;
        setItems((prev) => {
          const exists = prev.some((i) => i.id === 'firebase');
          return exists
            ? prev.map((i) => (i.id === 'firebase' ? fbSummary : i))
            : [...prev, fbSummary];
        });
      }

      if (target !== 'firebase') {
        const res = await fetch('/api/integrations/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target,
            modelId: selectedModel,
            politeEmail,
          }),
        });
        const data = (await res.json()) as {
          results?: IntegrationSummary[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Connection test failed.');

        const resultMap = new Map((data.results || []).map((r) => [r.id, r]));
        setItems((prev) =>
          prev.map((item) => {
            const updated = resultMap.get(item.id);
            if (!updated) return item;
            if (
              updated.id === 'openalex' ||
              updated.id === 'crossref' ||
              updated.id === 'arxiv' ||
              updated.id === 'semantic_scholar'
            ) {
              return { ...updated, enabled: enabledApis[updated.id] };
            }
            return updated;
          })
        );
        setActionNotice(
          target === 'all'
            ? 'Completed live connection verification across all integrations.'
            : `Completed live connection verification for ${resultMap.get(target)?.name || target}.`
        );
      }
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleAcademicApi = (
    apiId: keyof AcademicApiSelection,
    nextEnabled: boolean
  ) => {
    const next = { ...enabledApis, [apiId]: nextEnabled };
    onChangeEnabledApis(next);
    setItems((prev) =>
      prev.map((item) => (item.id === apiId ? { ...item, enabled: nextEnabled } : item))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            API &amp; Integrations
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Inspect live API readiness, test connections without burning generation quota, and configure models or academic discovery providers.
          </p>
        </div>

        <button
          type="button"
          disabled={testingId !== null || loading}
          onClick={() => void handleTest('all')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          {testingId === 'all' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          {testingId === 'all' ? 'Testing All Services...' : 'Test All Connections'}
        </button>
      </div>

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200">
          {actionNotice}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
          Checking configured integrations...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((item) => {
            const meta = statusMeta(item.status);
            const StatusIcon = meta.Icon;
            const isTesting = testingId === item.id || testingId === 'all';
            const isConfiguring = configuringId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.tierInfo}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${meta.textClass}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      {meta.label}
                    </span>
                  </div>

                  <div className="text-xs space-y-1.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Credential / Key:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                        {item.keyStatus}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Last Checked:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.lastCheckedAt
                          ? `${new Date(item.lastCheckedAt).toLocaleTimeString()}${
                              typeof item.latencyMs === 'number' ? ` (${item.latencyMs}ms)` : ''
                            }`
                          : 'Not tested in this view'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800">
                      {item.message}
                    </p>
                  </div>
                </div>

                {isConfiguring && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3 text-xs">
                    {item.id === 'gemini' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Default Gemini Model
                          </label>
                          <select
                            value={selectedModel}
                            onChange={(e) => {
                              const next = e.target.value as GeminiModelId;
                              const info = models.find((m) => m.id === next);
                              if (info?.tier === 'paid' && !paidConfirmed) {
                                setActionNotice(
                                  'Please check the Paid Tier confirmation box before selecting a paid Gemini model.'
                                );
                                return;
                              }
                              onChangeModel(next);
                              setActionNotice(`Default Gemini model set to ${next}.`);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                          >
                            {(models.length > 0
                              ? models
                              : [
                                  {
                                    id: 'gemini-4-hydrogen' as GeminiModelId,
                                    label: 'Gemini 4 Hydrogen (Free Tier)',
                                    tier: 'free' as const,
                                    description: '',
                                    limitsSummary: '',
                                    pricingNote: '',
                                    availableInApi: true,
                                  },
                                  {
                                    id: 'gemini-3.5-flash-lite' as GeminiModelId,
                                    label: 'Gemini 3.5 Flash-Lite (Free Tier Fallback)',
                                    tier: 'free' as const,
                                    description: '',
                                    limitsSummary: '',
                                    pricingNote: '',
                                    availableInApi: true,
                                  },
                                ]
                            ).map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label} — {m.tier === 'free' ? 'Free Tier' : 'Paid Key Required'}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="flex items-start gap-2 cursor-pointer text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={paidConfirmed}
                            onChange={(e) => setPaidConfirmed(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300 text-blue-900"
                          />
                          <span>
                            I confirm my GEMINI_API_KEY has billing enabled if I select a paid model (Neon, Carbon, or Argon).
                          </span>
                        </label>

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            How to update GEMINI_API_KEY securely:
                          </p>
                          <p>
                            Keys are kept exclusively on the server and never entered in browser forms. Create or manage a key in{' '}
                            <a
                              href="https://aistudio.google.com/apikey"
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-900 dark:text-blue-400 underline"
                            >
                              Google AI Studio API Keys
                            </a>
                            , then set <code className="font-mono">GEMINI_API_KEY</code> in{' '}
                            <span className="font-semibold">AI Studio Settings → Secrets</span> and click Test Connection.
                          </p>
                        </div>
                      </div>
                    )}

                    {(item.id === 'openalex' ||
                      item.id === 'crossref' ||
                      item.id === 'arxiv' ||
                      item.id === 'semantic_scholar') && (
                      <div className="space-y-3">
                        <label className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enabledApis[item.id]}
                            onChange={(e) =>
                              handleToggleAcademicApi(item.id as keyof AcademicApiSelection, e.target.checked)
                            }
                            className="rounded border-slate-300 text-blue-900"
                          />
                          Enable {item.name} in Research Agent discovery
                        </label>

                        {(item.id === 'openalex' || item.id === 'crossref') && (
                          <div className="flex items-center gap-2">
                            <input
                              type="email"
                              value={draftEmail}
                              onChange={(e) => setDraftEmail(e.target.value)}
                              placeholder="Polite pool email (recommended)"
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onChangePoliteEmail(draftEmail.trim());
                                setActionNotice('Saved polite-pool contact email for OpenAlex & Crossref.');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                        )}

                        {item.id === 'semantic_scholar' && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Works keyless on the shared public tier. If you hit shared rate limits, you can optionally set <code className="font-mono">SEMANTIC_SCHOLAR_API_KEY</code> in AI Studio Settings → Secrets.
                          </p>
                        )}
                      </div>
                    )}

                    {item.id === 'firebase' && (
                      <div className="space-y-2">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Storage Persistence Mode
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => onChangePersistenceMode('firebase')}
                            className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                              persistenceMode === 'firebase'
                                ? 'border-blue-900 bg-blue-50 dark:bg-blue-950/30'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <span className="font-semibold block text-slate-900 dark:text-white">
                              Cloud Firestore
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Syncs projects, sources &amp; logs across sessions.
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangePersistenceMode('local')}
                            className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                              persistenceMode === 'local'
                                ? 'border-blue-900 bg-blue-50 dark:bg-blue-950/30'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <span className="font-semibold block text-slate-900 dark:text-white">
                              Local Session Storage
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Browser-only storage; no cloud writes.
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => void handleTest(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {isTesting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      Test Connection
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfiguringId(isConfiguring ? null : item.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <Settings2 className="w-3 h-3" />
                      {isConfiguring ? 'Close' : 'Configure'}
                    </button>
                  </div>

                  <a
                    href={item.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 dark:text-blue-400 hover:underline"
                  >
                    Docs
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
