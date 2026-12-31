import { Fragment, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileDown,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { generateResearchPaperPdf } from '../lib/pdfExport';
import type {
  AppPage,
  CitationStyle,
  PersistenceMode,
  ResearchProject,
  StructuredPaper,
  UserProfile,
} from '../types/research';

interface PaperEditorViewProps {
  project: ResearchProject | null;
  onSaveEdits: (paper: StructuredPaper) => Promise<void>;
  onApproveFinal: () => Promise<void>;
  onReopenApproved: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

const PAPER_SECTIONS: {
  key: keyof Pick<
    StructuredPaper,
    | 'abstract'
    | 'introduction'
    | 'literatureReview'
    | 'researchGap'
    | 'researchQuestions'
    | 'methodology'
    | 'results'
    | 'discussion'
    | 'conclusion'
  >;
  number: number;
  label: string;
  rows: number;
}[] = [
  { key: 'abstract', number: 1, label: 'Abstract', rows: 5 },
  { key: 'introduction', number: 3, label: 'Introduction', rows: 7 },
  { key: 'literatureReview', number: 4, label: 'Literature Review / Related Work', rows: 8 },
  { key: 'researchGap', number: 5, label: 'Problem Statement and Research Gap', rows: 5 },
  { key: 'researchQuestions', number: 6, label: 'Research Objectives and Questions', rows: 4 },
  { key: 'methodology', number: 7, label: 'Proposed Methodology', rows: 7 },
  { key: 'results', number: 8, label: 'Results', rows: 5 },
  { key: 'discussion', number: 9, label: 'Discussion', rows: 6 },
  { key: 'conclusion', number: 10, label: 'Conclusion and Future Scope', rows: 5 },
];

function normalizePaper(paper: StructuredPaper): StructuredPaper {
  return {
    ...paper,
    title: paper.title || '',
    abstract: paper.abstract || '',
    keywords: Array.isArray(paper.keywords) ? paper.keywords : [],
    introduction: paper.introduction || '',
    literatureReview: paper.literatureReview || '',
    researchGap: paper.researchGap || '',
    researchQuestions: paper.researchQuestions || '',
    methodology: paper.methodology || '',
    results: paper.results || '',
    discussion: paper.discussion || '',
    conclusion: paper.conclusion || '',
    references: Array.isArray(paper.references) ? paper.references : [],
  };
}

export function PaperEditorView({
  project,
  onSaveEdits,
  onApproveFinal,
  onReopenApproved,
  onNavigate,
}: PaperEditorViewProps) {
  const [draft, setDraft] = useState<StructuredPaper | null>(() =>
    project?.paper ? normalizePaper(project.paper) : null
  );
  const [keywordsText, setKeywordsText] = useState(
    Array.isArray(project?.paper?.keywords) ? project.paper.keywords.join(', ') : ''
  );
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(project?.paper ? normalizePaper(project.paper) : null);
    setKeywordsText(
      Array.isArray(project?.paper?.keywords) ? project.paper.keywords.join(', ') : ''
    );
  }, [project?.id, project?.paper]);

  if (!project || !draft) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        No generated manuscript available yet. Run the Multi-Agent Workflow to draft the structured 12-section paper.
      </div>
    );
  }

  const isLocked = project.status === 'approved' && project.userApproved;

  const handleSave = async () => {
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      const updatedPaper: StructuredPaper = {
        ...draft,
        keywords: keywordsText
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
      };
      await onSaveEdits(updatedPaper);
      setSavedNotice('Manuscript edits saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    setError(null);
    setApproving(true);
    try {
      await handleSave();
      await onApproveFinal();
      setSavedNotice('Final manuscript approved by researcher and ready for PDF export.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Research Paper Editor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Review every section, edit phrasing directly, and explicitly approve before marking final.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isLocked ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Draft Edits'}
              </button>
              <button
                type="button"
                disabled={approving}
                onClick={() => void handleApprove()}
                className="rf-approve-button inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {approving ? 'Approving...' : 'Approve Final Paper'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void onReopenApproved()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              Reopen for Editing
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('pdf-export')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {isLocked && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            This manuscript has been approved as final. Click &quot;Reopen for Editing&quot; to make further revisions.
          </span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {savedNotice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6 items-start">
        <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 lg:sticky lg:top-20">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
            Document outline
          </h2>
          <nav
            aria-label="Manuscript sections"
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
          >
            <button
              type="button"
              onClick={() =>
                document.getElementById('paper-section-title')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className="shrink-0 text-left px-2.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Title
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('paper-section-keywords')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className="shrink-0 text-left px-2.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              2. Keywords
            </button>
            {PAPER_SECTIONS.map((section) => (
              <button
                key={section.key}
                type="button"
                onClick={() =>
                  document
                    .getElementById(`paper-section-${section.key}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="shrink-0 text-left px-2.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {section.number}. {section.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                document.getElementById('paper-section-references')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className="shrink-0 text-left px-2.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              11. References
            </button>
          </nav>
        </aside>

        <div className="space-y-4 min-w-0">
          <div
            id="paper-section-title"
            className="scroll-mt-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <label
                htmlFor="paper-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Manuscript Title
              </label>
              <input
                id="paper-title"
                type="text"
                disabled={isLocked}
                value={draft.title}
                onChange={(e) =>
                  setDraft((current) =>
                    current ? { ...current, title: e.target.value } : current
                  )
                }
                className="w-full px-3.5 py-2.5 font-serif text-lg font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-70"
              />
            </div>
          </div>

          <div className="space-y-4">
            {PAPER_SECTIONS.map((sec) => {
              const isMethod = sec.key === 'methodology';
              const isResults = sec.key === 'results';

              return (
                <Fragment key={sec.key}>
                  <div
                    id={`paper-section-${sec.key}`}
                    className="scroll-mt-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`paper-field-${sec.key}`}
                        className="text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        {sec.number}.{' '}
                        {isMethod && draft.methodologyType === 'actual'
                          ? 'Methodology'
                          : sec.label}
                      </label>
                      {isMethod && (
                        <span className="text-xs font-medium text-blue-900 dark:text-blue-400">
                          {draft.methodologyType === 'actual'
                            ? 'Actual Study Protocol'
                            : 'Proposed Methodology (Not Yet Executed)'}
                        </span>
                      )}
                      {isResults && !project.hasEmpiricalData && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                          No Empirical Data Provided — Do Not Add Unverified Numbers
                        </span>
                      )}
                    </div>

                    <textarea
                      id={`paper-field-${sec.key}`}
                      rows={sec.rows}
                      disabled={isLocked}
                      value={draft[sec.key]}
                      onChange={(e) =>
                        setDraft((current) =>
                          current
                            ? { ...current, [sec.key]: e.target.value }
                            : current
                        )
                      }
                      className="w-full px-4 py-3 font-serif text-sm leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-900 disabled:opacity-75"
                    />
                  </div>
                  {sec.key === 'abstract' && (
                    <div
                      id="paper-section-keywords"
                      className="scroll-mt-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2.5"
                    >
                      <label
                        htmlFor="paper-keywords"
                        className="block text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        2. Keywords (comma-separated)
                      </label>
                      <input
                        id="paper-keywords"
                        type="text"
                        disabled={isLocked}
                        value={keywordsText}
                        onChange={(e) => setKeywordsText(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-70"
                      />
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>

          <div
            id="paper-section-references"
            className="scroll-mt-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              11. References ({draft.references.length}) — {project.citationStyle}
            </h2>
            {draft.references.length === 0 ? (
              <p className="text-xs text-slate-500">No references attached.</p>
            ) : (
              <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                {draft.references.map((ref) => (
                  <li
                    key={ref.sourceId}
                    className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <textarea
                      id={`paper-reference-${ref.sourceId}`}
                      aria-label={`Citation ${ref.refNumber}`}
                      rows={2}
                      disabled={isLocked}
                      value={ref.formattedCitation}
                      onChange={(e) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                references: current.references.map((item) =>
                                  item.sourceId === ref.sourceId
                                    ? { ...item, formattedCitation: e.target.value }
                                    : item
                                ),
                              }
                            : current
                        )
                      }
                      className="w-full px-3 py-2 font-serif text-xs leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-75"
                    />
                    <div className="flex items-center gap-3 shrink-0 font-sans">
                      <span
                        className={
                          ref.doiVerified
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-amber-700 dark:text-amber-400 font-medium'
                        }
                      >
                        {ref.doi
                          ? ref.doiVerified
                            ? 'Crossref Verified'
                            : 'DOI Unverified'
                          : 'No DOI'}
                      </span>
                      {ref.url && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-900 dark:text-blue-400 hover:underline"
                        >
                          Link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface VerificationReportViewProps {
  project: ResearchProject | null;
  onNavigate: (page: AppPage) => void;
}

export function VerificationReportView({
  project,
  onNavigate,
}: VerificationReportViewProps) {
  if (!project || !project.verificationReport) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        No verification report generated yet. Run the workflow to audit Crossref DOIs and claim grounding.
      </div>
    );
  }

  const rep = project.verificationReport;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Verification Report
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Source-based citation audit: Crossref DOI resolution combined with claim-to-abstract verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('paper-editor')}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white cursor-pointer shrink-0"
        >
          Open Paper Editor
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Audit Verdict</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 capitalize">
            {rep.overallStatus.replace('_', ' ')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Crossref DOIs Verified</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {rep.doiVerifiedCount} / {rep.doiCheckedCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Unsupported Claims</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {rep.unsupportedClaims.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Citation Mismatches</p>
          <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {rep.citationMismatches.length}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Verification Summary
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {rep.summary}
        </p>
      </div>

      {/* Unsupported Claims */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Flagged Unsupported Claims ({rep.unsupportedClaims.length})
        </h2>
        {rep.unsupportedClaims.length === 0 ? (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            No unsupported claims flagged against the retrieved source abstracts.
          </p>
        ) : (
          <div className="space-y-3">
            {rep.unsupportedClaims.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between font-semibold text-amber-900 dark:text-amber-300">
                  <span>Section: {item.section}</span>
                  <span className="uppercase">{item.severity} severity</span>
                </div>
                <p className="text-slate-900 dark:text-white font-medium">
                  &quot;{item.claim}&quot;
                </p>
                <p className="text-slate-600 dark:text-slate-400">{item.reason}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Citation Mismatches */}
      {rep.citationMismatches.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Citation-to-Source Mismatches ({rep.citationMismatches.length})
          </h2>
          {rep.citationMismatches.map((m, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/30 text-xs space-y-1"
            >
              <p className="font-semibold text-red-900 dark:text-red-300">
                {m.section} — {m.citationText}
              </p>
              <p className="text-slate-700 dark:text-slate-300">{m.issue}</p>
            </div>
          ))}
        </div>
      )}

      {/* Crossref DOI Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Crossref DOI Resolution Audit
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">DOI</th>
                <th className="py-3 px-4">Crossref</th>
                <th className="py-3 px-4">Title Match</th>
                <th className="py-3 px-6">Verification Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rep.doiResults.map((d) => (
                <tr key={d.sourceId}>
                  <td className="py-3 px-6 font-mono text-slate-800 dark:text-slate-200">
                    {d.doi}
                  </td>
                  <td className="py-3 px-4">
                    {d.crossrefFound ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Resolved
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Not Found
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {d.titleMatch ? 'Exact / High Match' : 'Mismatch / Check'}
                  </td>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">
                    {d.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Completeness Checklist */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Document Completeness Checklist
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {rep.completenessChecks.map((c, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800"
            >
              {c.present ? (
                <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{c.section}</p>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{c.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface PdfExportViewProps {
  project: ResearchProject | null;
  profile: UserProfile | null;
  onNavigate: (page: AppPage) => void;
}

export function PdfExportView({ project, profile, onNavigate }: PdfExportViewProps) {
  const [authorName, setAuthorName] = useState(profile?.displayName || 'Principal Researcher');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [includeVerificationAppendix, setIncludeVerificationAppendix] = useState(true);

  if (!project || !project.paper) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        No manuscript available to export yet.
      </div>
    );
  }

  const paper = normalizePaper(project.paper);
  const previewSections = [
    { number: 1, heading: 'Abstract', content: paper.abstract },
    {
      number: 2,
      heading: 'Keywords',
      content: Array.isArray(paper.keywords) ? paper.keywords.join(', ') : '',
    },
    { number: 3, heading: 'Introduction', content: paper.introduction },
    {
      number: 4,
      heading: 'Literature Review / Related Work',
      content: paper.literatureReview,
    },
    {
      number: 5,
      heading: 'Problem Statement and Research Gap',
      content: paper.researchGap,
    },
    {
      number: 6,
      heading: 'Research Objectives and Questions',
      content: paper.researchQuestions,
    },
    {
      number: 7,
      heading:
        paper.methodologyType === 'actual'
          ? 'Methodology (Actual Study Protocol)'
          : 'Proposed Methodology',
      content: paper.methodology,
    },
    { number: 8, heading: 'Results', content: paper.results },
    { number: 9, heading: 'Discussion', content: paper.discussion },
    {
      number: 10,
      heading: 'Conclusion and Future Scope',
      content: paper.conclusion,
    },
  ];

  const handleDownload = () => {
    generateResearchPaperPdf({ ...project, paper }, {
      authorName,
      institution,
      includeTitlePage,
      includeVerificationAppendix,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            PDF Export
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Generate a formatted academic PDF with title page, typography, page numbers, and references.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white cursor-pointer shrink-0"
        >
          <FileDown className="w-4 h-4" />
          Download Final PDF
        </button>
      </div>

      {!project.userApproved && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            This manuscript has not been approved by you yet. Exporting now will label the PDF as &quot;DRAFT — UNAPPROVED&quot;.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('paper-editor')}
            className="px-3 py-1.5 rounded-md bg-amber-900 text-white font-semibold cursor-pointer"
          >
            Review &amp; Approve in Editor
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Export Options */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            PDF Formatting Options
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Author Name
            </label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Institution / Affiliation
            </label>
            <input
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Optional university or lab"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeTitlePage}
              onChange={(e) => setIncludeTitlePage(e.target.checked)}
              className="rounded border-slate-300 text-blue-900"
            />
            Include Dedicated Title Page
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeVerificationAppendix}
              onChange={(e) => setIncludeVerificationAppendix(e.target.checked)}
              className="rounded border-slate-300 text-blue-900"
            />
            Append Source Verification Summary
          </label>
        </div>

        {/* Manuscript Print Preview */}
        <div className="lg:col-span-8 bg-white text-slate-900 border border-slate-200 rounded-xl p-10 font-serif space-y-6">
          <div className="border-b border-slate-200 pb-6">
            <p className="font-sans text-[11px] font-semibold text-blue-900 tracking-wide mb-2">
              {project.domain.toUpperCase()} · {project.citationStyle}
            </p>
            <h2 className="text-2xl font-bold leading-tight mb-3">{paper.title}</h2>
            <p className="font-sans text-xs text-slate-600">
              {authorName}
              {institution ? ` — ${institution}` : ''}
            </p>
          </div>

          {previewSections.map((section) => (
            <div key={section.number}>
              <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
                {section.number}. {section.heading}
              </h3>
              <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                {section.content}
              </p>
            </div>
          ))}

          <div>
            <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-slate-800 mb-2">
              11. References ({paper.references.length})
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {paper.references.map((r) => (
                <li key={r.sourceId}>{r.formattedCitation}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SettingsViewProps {
  profile: UserProfile | null;
  emailVerified: boolean;
  persistenceMode?: PersistenceMode;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    institution: string;
    defaultCitationStyle: CitationStyle;
    politeEmail: string;
  }) => Promise<void>;
}

export function SettingsView({
  profile,
  emailVerified,
  persistenceMode = 'firebase',
  darkMode,
  onToggleDarkMode,
  onSaveProfile,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [defaultCitationStyle, setDefaultCitationStyle] = useState<CitationStyle>(
    profile?.defaultCitationStyle || 'APA'
  );
  const [politeEmail, setPoliteEmail] = useState(profile?.politeEmail || profile?.email || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setInstitution(profile.institution || '');
      setDefaultCitationStyle(profile.defaultCitationStyle || 'APA');
      setPoliteEmail(profile.politeEmail || profile.email || '');
    }
  }, [profile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (persistenceMode === 'firebase' && !emailVerified) {
      setError('Please verify your email address before saving profile settings to Firestore.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        displayName,
        institution,
        defaultCitationStyle,
        politeEmail,
      });
      setNotice('Researcher preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure your researcher identity for PDF exports, default citation standard, and polite-pool contact email for OpenAlex &amp; Crossref.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Researcher Name
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Institution / Department
          </label>
          <input
            type="text"
            maxLength={200}
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder="Department of Computer Science"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Default Citation Style
          </label>
          <select
            value={defaultCitationStyle}
            onChange={(e) => setDefaultCitationStyle(e.target.value as CitationStyle)}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="APA">APA</option>
            <option value="IEEE">IEEE</option>
            <option value="MLA">MLA</option>
            <option value="Chicago">Chicago</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            OpenAlex / Crossref Polite Pool Email
          </label>
          <input
            type="email"
            maxLength={254}
            value={politeEmail}
            onChange={(e) => setPoliteEmail(e.target.value)}
            placeholder="Optional email sent in polite User-Agent headers"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Switch to {darkMode ? 'Light' : 'Dark'} Mode
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
