import { ArrowRight, BookOpen, CheckCircle2, FileCheck2, Search, ShieldCheck } from 'lucide-react';

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterWorkspace: () => void;
  onOpenAuth: () => void;
}

const AGENTS_OVERVIEW = [
  {
    num: '01',
    name: 'Manager Agent',
    role: 'Decomposes your research question into search directives, assigns downstream tasks, and enforces revision cycles when verification flags issues.',
  },
  {
    num: '02',
    name: 'Research Agent',
    role: 'Queries OpenAlex, Crossref, and arXiv in real time, deduplicates records, and distinguishes abstracts from metadata-only entries or uploaded PDFs.',
  },
  {
    num: '03',
    name: 'Literature Review Agent',
    role: 'Synthesizes verified studies into thematic clusters, compares methodologies, and explicitly notes whether only abstracts or full PDFs were analyzed.',
  },
  {
    num: '04',
    name: 'Gap Analysis Agent',
    role: 'Maps methodological limitations across retrieved studies to surface evidence-backed research gaps and falsifiable research questions.',
  },
  {
    num: '05',
    name: 'Writing Agent',
    role: 'Drafts a structured 12-section manuscript adhering to APA, IEEE, MLA, or Chicago conventions without fabricating data or experimental results.',
  },
  {
    num: '06',
    name: 'Verification Agent',
    role: 'Cross-checks DOIs against Crossref, audits claim-to-source alignment beyond DOI validity alone, and verifies completeness before final approval.',
  },
];

export function LandingPage({
  isAuthenticated,
  onEnterWorkspace,
  onOpenAuth,
}: LandingPageProps) {
  const handlePrimaryAction = () => {
    if (isAuthenticated) {
      onEnterWorkspace();
    } else {
      onOpenAuth();
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            ResearchFlow AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#workflow"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#agents"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Six Agents
            </a>
            <a
              href="#integrity"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Verification
            </a>
            <a
              href="#sources"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Academic APIs
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-900 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
          <div className="rf-morning-copy-surface mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300 mb-5">
              Multi-Agent Academic Research
            </p>
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.05] [text-wrap:balance] mb-6">
              Research. Refined.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mb-8">
              Move from verified literature discovery to a citation-audited manuscript with six specialized AI agents. ResearchFlow grounds your work in scholarly sources and keeps you in control of every draft.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-blue-900 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Research
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#workflow"
                className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Explore Workflow
              </a>
            </div>
            <div className="pt-8 mt-10 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>OpenAlex Discovery</span>
              <span aria-hidden="true">·</span>
              <span>Crossref DOI Verification</span>
              <span aria-hidden="true">·</span>
              <span>arXiv Preprints</span>
              <span aria-hidden="true">·</span>
              <span>Multimodal PDF Upload</span>
            </div>
          </div>
        </section>

        {/* Workflow Mechanism */}
        <section
          id="workflow"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"
        >
          <div className="max-w-6xl mx-auto px-6 py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance] mb-3">
                Supervised multi-agent execution with automated revision loops
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Each stage streams live progress and writes structured outputs into your private workspace. If the Verification Agent detects unsupported claims or citation mismatches, the Manager Agent routes the draft back for revision before requesting your final sign-off.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-slate-50 dark:bg-slate-900">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                  Stage 01
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Plan &amp; Discover
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Manager defines search queries; Research Agent retrieves and deduplicates real papers.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                  Stage 02
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Synthesize &amp; Map Gaps
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Literature Review clusters themes; Gap Analysis links limitations to research questions.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                  Stage 03
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Draft &amp; Verify
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Writing Agent composes all 12 sections; Verification audits DOIs and claim grounding.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                  Stage 04
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Review &amp; Export PDF
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Edit any section directly, approve the final manuscript, and export a formatted PDF.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Six Specialized Agents */}
        <section id="agents" className="max-w-6xl mx-auto px-6 py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Six Specialized Agents
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                Distinct system instructions, structured JSON handoffs, and bounded retries per stage.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {AGENTS_OVERVIEW.map((agent) => (
              <div
                key={agent.num}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
              >
                <div className="text-xs font-mono text-blue-900 dark:text-blue-400 mb-2 tabular-nums">
                  {agent.num}.
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                  {agent.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {agent.role}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Academic Integrity & Verification */}
        <section
          id="integrity"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"
        >
          <div className="max-w-6xl mx-auto px-6 py-16">
            <div className="max-w-3xl">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance] mb-4">
                Built-in safeguards against fabricated findings and hollow citations
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                Academic credibility depends on knowing what was actually read and what remains unverified. ResearchFlow AI enforces strict epistemic boundaries across every generated section.
              </p>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-blue-900 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Abstract vs. Full-Text Transparency
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                      Every source is tagged as Metadata Only, Abstract Available, or Full Text Uploaded so the review never claims full-paper analysis from an abstract alone.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-5 h-5 text-blue-900 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Claim Grounding Beyond DOI Validity
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                      Crossref confirms whether a DOI resolves and matches its title; the Verification Agent then checks whether the cited abstract actually supports the manuscript claim.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-blue-900 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Zero Invented Results &amp; Mandatory Researcher Approval
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                      When no empirical dataset is supplied, methodology is labeled Proposed and the Results section explicitly declares pending collection. Final status requires your approval.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Academic APIs */}
        <section id="sources" className="max-w-6xl mx-auto px-6 py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-white dark:bg-slate-900">
              <Search className="w-5 h-5 text-blue-900 dark:text-blue-400 mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                OpenAlex
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Open scholarly catalog supplying titles, authorship, publication dates, citation counts, open-access URLs, and reconstructed abstracts.
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-white dark:bg-slate-900">
              <FileCheck2 className="w-5 h-5 text-blue-900 dark:text-blue-400 mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                Crossref
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Authoritative DOI registration agency queried both during literature discovery and during post-draft DOI resolution and title matching.
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 bg-white dark:bg-slate-900">
              <BookOpen className="w-5 h-5 text-blue-900 dark:text-blue-400 mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                arXiv &amp; Uploaded PDFs
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Open-access STEM preprints combined with direct PDF uploads parsed via multimodal document analysis for full-text grounding.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>ResearchFlow AI — Structured Multi-Agent Literature &amp; Manuscript Workspace</span>
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="text-blue-900 dark:text-blue-400 font-medium hover:underline cursor-pointer"
          >
            {isAuthenticated ? 'Return to Dashboard' : 'Sign In to Save Projects'}
          </button>
        </div>
      </footer>
    </div>
  );
}
