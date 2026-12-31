import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AcademicApiSelection,
  ContentDepth,
  ResearchProject,
  ResearchSource,
} from '../types/research';

function contentDepthLabel(depth: ContentDepth): {
  label: string;
  className: string;
} {
  switch (depth) {
    case 'full_text_uploaded':
      return { label: 'Full Text Uploaded', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'abstract_available':
      return { label: 'Abstract Only', className: 'text-blue-900 dark:text-blue-400' };
    default:
      return { label: 'Metadata Only', className: 'text-amber-700 dark:text-amber-400' };
  }
}

interface SourcesLibraryViewProps {
  project: ResearchProject | null;
  sources: ResearchSource[];
  politeEmail?: string;
  enabledApis?: AcademicApiSelection;
  onAddSources: (sources: ResearchSource[]) => Promise<void>;
  onToggleInclude: (sourceId: string, included: boolean) => Promise<void>;
  onVerifySingleDoi: (source: ResearchSource) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
  onUploadPdf: (file: File) => Promise<void>;
}

export function SourcesLibraryView({
  project,
  sources,
  politeEmail,
  enabledApis,
  onAddSources,
  onToggleInclude,
  onVerifySingleDoi,
  onDeleteSource,
  onUploadPdf,
}: SourcesLibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [includeArxiv, setIncludeArxiv] = useState(true);
  const [searching, setSearching] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [apiFilter, setApiFilter] = useState<'all' | ResearchSource['sourceApi']>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!project) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        Select or create a research project to manage its academic sources library.
      </div>
    );
  }

  const handleManualSearch = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch('/api/sources/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery.trim(),
          includeArxiv,
          enabledApis: enabledApis
            ? { ...enabledApis, arxiv: includeArxiv && enabledApis.arxiv }
            : undefined,
          politeEmail,
        }),
      });
      const data = (await res.json()) as {
        papers?: Omit<ResearchSource, 'projectId' | 'ownerId' | 'includedInPaper'>[];
        apiDiagnostics?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Academic search failed');

      const existingIds = new Set(sources.map((s) => s.id));
      const newRecords: ResearchSource[] = (data.papers || [])
        .filter((p) => !existingIds.has(p.id))
        .map((p) => ({
          ...p,
          projectId: project.id,
          ownerId: project.ownerId,
          includedInPaper: true,
        }));

      if (newRecords.length > 0) {
        await onAddSources(newRecords);
        setMessage(
          `Added ${newRecords.length} new verified records. (${(data.apiDiagnostics || []).join(' · ')})`
        );
      } else {
        setMessage('No additional unique records found beyond what is already in your library.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

  const handlePdfInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);
    setUploadingPdf(true);
    try {
      await onUploadPdf(file);
      setMessage(`Parsed and added "${file.name}" as a full-text uploaded source.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  };

  const handleVerifyDoi = async (src: ResearchSource) => {
    setVerifyingId(src.id);
    setError(null);
    try {
      await onVerifySingleDoi(src);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifyingId(null);
    }
  };

  const localQuery = searchQuery.trim().toLowerCase();
  const filteredSources = sources.filter((source) => {
    const matchesApi = apiFilter === 'all' || source.sourceApi === apiFilter;
    const searchableText = [
      source.title,
      source.authors.join(' '),
      source.venue || '',
      source.doi,
      source.abstract,
      source.extractedNotes || '',
    ]
      .join(' ')
      .toLowerCase();
    return matchesApi && (!localQuery || searchableText.includes(localQuery));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Research Sources Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Only real records returned by OpenAlex, Crossref, arXiv, Semantic Scholar, or your uploaded PDFs are shown here.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-900 hover:bg-blue-800 text-white transition-colors cursor-pointer shrink-0">
          {uploadingPdf ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          {uploadingPdf ? 'Extracting PDF...' : 'Upload Research PDF'}
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={uploadingPdf}
            onChange={handlePdfInput}
            className="hidden"
          />
        </label>
      </div>

      {/* Live Academic API Search Bar */}
      <form
        onSubmit={handleManualSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search OpenAlex, Crossref, and arXiv directly to add more papers..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-900"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-2 cursor-pointer">
          <input
            type="checkbox"
            checked={includeArxiv}
            onChange={(e) => setIncludeArxiv(e.target.checked)}
            className="rounded border-slate-300 text-blue-900"
          />
          Include arXiv
        </label>
        <button
          type="submit"
          disabled={searching}
          className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-50 cursor-pointer shrink-0"
        >
          {searching ? 'Querying APIs...' : 'Search Academic APIs'}
        </button>
      </form>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
          {(['all', 'openalex', 'crossref', 'arxiv', 'semantic_scholar', 'uploaded_pdf'] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setApiFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  apiFilter === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab === 'all'
                  ? `All (${sources.length})`
                  : tab === 'uploaded_pdf'
                    ? 'Uploaded PDFs'
                    : tab === 'semantic_scholar'
                      ? 'Semantic Scholar'
                      : tab.toUpperCase()}
              </button>
            )
          )}
        </div>
      </div>

      {/* Sources List */}
      {filteredSources.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <FileText className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No sources in this view yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Run the Research Agent workflow, search APIs above, or upload a PDF.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSources.map((src) => {
            const depth = contentDepthLabel(src.contentDepth);
            const isExpanded = expandedId === src.id;
            return (
              <div
                key={src.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono uppercase">{src.sourceApi}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${depth.className}`}>
                        {depth.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{src.year || src.publicationDate}</span>
                      {typeof src.citationCount === 'number' && src.citationCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{src.citationCount} citations</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {src.title}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {src.authors.length > 0
                        ? src.authors.slice(0, 6).join(', ') +
                          (src.authors.length > 6 ? ' et al.' : '')
                        : 'Authors not listed in API metadata'}
                      {src.venue ? ` · ${src.venue}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      {src.doi && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300">
                          {src.doiVerified ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          DOI: {src.doi}
                        </span>
                      )}
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-900 dark:text-blue-400 hover:underline"
                        >
                          Source Record
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={src.includedInPaper}
                        onChange={(e) => void onToggleInclude(src.id, e.target.checked)}
                        className="rounded border-slate-300 text-blue-900"
                      />
                      Cite in Paper
                    </label>

                    {src.doi && (
                      <button
                        type="button"
                        disabled={verifyingId === src.id}
                        onClick={() => void handleVerifyDoi(src)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {verifyingId === src.id ? 'Checking...' : 'Verify DOI'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : src.id)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {isExpanded ? 'Hide Details' : 'Inspect Abstract'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteSource(src.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove source"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <p>
                      <span className="font-semibold">DOI Status: </span>
                      {src.doiVerificationNote || 'Not checked yet'}
                    </p>
                    <div>
                      <span className="font-semibold block mb-1">
                        {src.contentDepth === 'metadata_only'
                          ? 'Abstract Status:'
                          : 'Retrieved Abstract:'}
                      </span>
                      <p className="text-slate-600 dark:text-slate-400">
                        {src.abstract ||
                          'Only bibliographic metadata was returned by the upstream API (no abstract provided).'}
                      </p>
                    </div>
                    {src.extractedNotes && (
                      <div>
                        <span className="font-semibold block mb-1">
                          Extracted Full-Text PDF Notes:
                        </span>
                        <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                          {src.extractedNotes}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface LiteratureReviewViewProps {
  project: ResearchProject | null;
  sources: ResearchSource[];
}

export function LiteratureReviewView({ project, sources }: LiteratureReviewViewProps) {
  if (!project || !project.literatureReview) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        No literature review synthesis generated for the active project yet. Run the Multi-Agent Workflow to synthesize retrieved sources.
      </div>
    );
  }

  const review = project.literatureReview;
  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Literature Review Synthesis
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Thematic synthesis and methodological comparison grounded strictly in retrieved abstracts and uploaded PDFs.
        </p>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Synthesis Overview
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {review.overview}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Thematic Clusters ({review.themes.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {review.themes.map((theme, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {idx + 1}. {theme.themeTitle}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {theme.synthesis}
              </p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                Linked studies:{' '}
                {theme.sourceIds
                  .map((id) => sourceMap.get(id)?.title || id)
                  .join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Methodological Comparison
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {review.methodologicalComparison}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Individual Study Matrix ({review.studySummaries.length})
        </h2>
        <div className="space-y-3">
          {review.studySummaries.map((study) => {
            const depth = contentDepthLabel(study.contentBasis);
            const src = sourceMap.get(study.sourceId);
            return (
              <div
                key={study.sourceId}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {study.title}
                  </h3>
                  <span className={`text-xs font-medium ${depth.className}`}>
                    Basis: {depth.label}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {study.summary}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                      Methodology
                    </span>
                    <p className="text-slate-600 dark:text-slate-400">{study.methodology}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                      Key Findings
                    </span>
                    <p className="text-slate-600 dark:text-slate-400">{study.keyFindings}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                      Observed Limitations
                    </span>
                    <p className="text-slate-600 dark:text-slate-400">{study.limitations}</p>
                  </div>
                </div>
                {src?.url && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-900 dark:text-blue-400 hover:underline"
                  >
                    Inspect Original Source
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface GapAnalysisViewProps {
  project: ResearchProject | null;
  sources: ResearchSource[];
}

export function GapAnalysisView({ project, sources }: GapAnalysisViewProps) {
  if (!project || !project.gapAnalysis) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-600 dark:text-slate-400">
        No gap analysis generated for the active project yet. Run the Multi-Agent Workflow to identify research gaps.
      </div>
    );
  }

  const analysis = project.gapAnalysis;
  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Research Gap Analysis
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Evidence-backed limitations and candidate research questions anchored to retrieved literature.
        </p>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
          Cross-Literature Assessment
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {analysis.summary}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Identified Research Gaps ({analysis.gaps.length})
        </h2>
        <div className="space-y-4">
          {analysis.gaps.map((gap) => (
            <div
              key={gap.gapId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {gap.gapId}: {gap.title}
                </h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {gap.supportingSourceIds.length} supporting source(s)
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {gap.description}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold">Observed Limitations: </span>
                {gap.limitationsObserved}
              </p>
              {gap.supportingSourceIds.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <span className="font-semibold block">Supporting Evidence:</span>
                  {gap.supportingSourceIds.map((id) => {
                    const src = sourceMap.get(id);
                    return (
                      <div key={id} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          {src ? `${src.title} (${src.year || 'n.d.'})` : id}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Formulated Research Questions ({analysis.researchQuestions.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {analysis.researchQuestions.map((rq) => (
            <div
              key={rq.questionId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-mono text-blue-900 dark:text-blue-400">
                <span>{rq.questionId}</span>
                <span>Addresses {rq.linkedGapId}</span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                {rq.question}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {rq.rationale}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
