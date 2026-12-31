import crypto from 'crypto';
import type {
  AcademicApiSelection,
  ContentDepth,
  IntegrationSummary,
  SourceApi,
} from '../src/types/research.ts';

export interface DiscoveredPaper {
  id: string;
  title: string;
  authors: string[];
  publicationDate: string;
  year: number;
  doi: string;
  url: string;
  sourceApi: Exclude<SourceApi, 'uploaded_pdf'>;
  contentDepth: ContentDepth;
  abstract: string;
  venue: string;
  citationCount: number;
  doiVerified: boolean;
  doiVerificationNote: string;
}

export interface DoiCheckOutcome {
  doi: string;
  crossrefFound: boolean;
  titleMatch: boolean;
  resolvedTitle: string;
  resolvedUrl: string;
  note: string;
}

function getPoliteEmail(overrideEmail?: string): string {
  const email = (overrideEmail || process.env.CONTACT_EMAIL || '').trim();
  return email;
}

function buildUserAgent(politeEmail?: string): string {
  const email = getPoliteEmail(politeEmail);
  return email
    ? `ResearchFlowAI/1.0 (mailto:${email})`
    : 'ResearchFlowAI/1.0 (academic-research-assistant)';
}

function makeSourceId(prefix: string, seed: string): string {
  const hash = crypto.createHash('sha1').update(seed).digest('hex').slice(0, 14);
  return `${prefix}_${hash}`;
}

export function cleanDoi(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined
): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 5000) {
        words[pos] = word;
      }
    }
  }
  return words
    .filter((w) => typeof w === 'string' && w.length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 15000);
}

function stripXmlTags(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 15000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOpenAlex(
  query: string,
  limit = 10,
  politeEmail?: string
): Promise<DiscoveredPaper[]> {
  const email = getPoliteEmail(politeEmail);
  const mailtoParam = email ? `&mailto=${encodeURIComponent(email)}` : '';
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(
    query
  )}&per-page=${Math.min(Math.max(limit, 1), 25)}&select=id,doi,title,publication_year,publication_date,authorships,primary_location,cited_by_count,abstract_inverted_index,open_access${mailtoParam}`;

  interface OpenAlexWork {
    id?: string;
    doi?: string | null;
    title?: string | null;
    publication_year?: number | null;
    publication_date?: string | null;
    authorships?: Array<{ author?: { display_name?: string } }>;
    primary_location?: {
      landing_page_url?: string | null;
      source?: { display_name?: string | null } | null;
    } | null;
    open_access?: { oa_url?: string | null } | null;
    cited_by_count?: number | null;
    abstract_inverted_index?: Record<string, number[]> | null;
  }

  const data = await fetchJsonWithTimeout<{ results?: OpenAlexWork[] }>(url, {
    'User-Agent': buildUserAgent(politeEmail),
    Accept: 'application/json',
  });

  const works = Array.isArray(data.results) ? data.results : [];
  const results: DiscoveredPaper[] = [];

  for (const w of works) {
    const title = (w.title || '').trim();
    if (!title) continue;
    const doi = cleanDoi(w.doi);
    const abstract = reconstructOpenAlexAbstract(w.abstract_inverted_index);
    const authors = (w.authorships || [])
      .map((a) => a.author?.display_name?.trim() || '')
      .filter(Boolean)
      .slice(0, 35);
    const year = typeof w.publication_year === 'number' ? w.publication_year : 0;
    const pubDate = w.publication_date || (year ? String(year) : 'Unknown');
    const resolvedUrl =
      w.open_access?.oa_url ||
      w.primary_location?.landing_page_url ||
      (doi ? `https://doi.org/${doi}` : w.id || '');

    results.push({
      id: makeSourceId('oa', doi || w.id || title),
      title: title.slice(0, 580),
      authors,
      publicationDate: pubDate.slice(0, 38),
      year,
      doi: doi.slice(0, 190),
      url: (resolvedUrl || '').slice(0, 780),
      sourceApi: 'openalex',
      contentDepth: abstract ? 'abstract_available' : 'metadata_only',
      abstract,
      venue: (w.primary_location?.source?.display_name || '').slice(0, 280),
      citationCount: typeof w.cited_by_count === 'number' ? w.cited_by_count : 0,
      doiVerified: false,
      doiVerificationNote: doi ? 'Pending Crossref DOI check' : 'No DOI assigned',
    });
  }

  return results;
}

export async function searchCrossref(
  query: string,
  limit = 8,
  politeEmail?: string
): Promise<DiscoveredPaper[]> {
  const email = getPoliteEmail(politeEmail);
  const mailtoParam = email ? `&mailto=${encodeURIComponent(email)}` : '';
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(
    query
  )}&rows=${Math.min(Math.max(limit, 1), 20)}${mailtoParam}`;

  interface CrossrefItem {
    DOI?: string;
    URL?: string;
    title?: string[];
    author?: Array<{ given?: string; family?: string; name?: string }>;
    abstract?: string;
    'container-title'?: string[];
    'is-referenced-by-count'?: number;
    published?: { 'date-parts'?: number[][] };
    issued?: { 'date-parts'?: number[][] };
  }

  const data = await fetchJsonWithTimeout<{ message?: { items?: CrossrefItem[] } }>(
    url,
    {
      'User-Agent': buildUserAgent(politeEmail),
      Accept: 'application/json',
    }
  );

  const items = Array.isArray(data.message?.items) ? data.message!.items! : [];
  const results: DiscoveredPaper[] = [];

  for (const item of items) {
    const title = (item.title?.[0] || '').trim();
    if (!title) continue;
    const doi = cleanDoi(item.DOI);
    const abstract = item.abstract ? stripXmlTags(item.abstract).slice(0, 15000) : '';
    const authors = (item.author || [])
      .map((a) => {
        if (a.name) return a.name.trim();
        return [a.given, a.family].filter(Boolean).join(' ').trim();
      })
      .filter(Boolean)
      .slice(0, 35);

    const dateParts =
      item.published?.['date-parts']?.[0] || item.issued?.['date-parts']?.[0] || [];
    const year = typeof dateParts[0] === 'number' ? dateParts[0] : 0;
    const pubDate =
      dateParts.length > 0
        ? dateParts.map((n) => String(n).padStart(2, '0')).join('-')
        : 'Unknown';

    results.push({
      id: makeSourceId('cr', doi || title),
      title: title.slice(0, 580),
      authors,
      publicationDate: pubDate.slice(0, 38),
      year,
      doi: doi.slice(0, 190),
      url: (item.URL || (doi ? `https://doi.org/${doi}` : '')).slice(0, 780),
      sourceApi: 'crossref',
      contentDepth: abstract ? 'abstract_available' : 'metadata_only',
      abstract,
      venue: (item['container-title']?.[0] || '').slice(0, 280),
      citationCount:
        typeof item['is-referenced-by-count'] === 'number'
          ? item['is-referenced-by-count']
          : 0,
      doiVerified: Boolean(doi),
      doiVerificationNote: doi
        ? 'Metadata returned directly by Crossref REST API'
        : 'No DOI assigned',
    });
  }

  return results;
}

export async function searchArxiv(
  query: string,
  limit = 8,
  politeEmail?: string
): Promise<DiscoveredPaper[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
    query
  )}&start=0&max_results=${Math.min(Math.max(limit, 1), 20)}`;

  const xml = await fetchTextWithTimeout(url, {
    'User-Agent': buildUserAgent(politeEmail),
    Accept: 'application/atom+xml, text/xml',
  });

  const entryMatches = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const results: DiscoveredPaper[] = [];

  for (const entry of entryMatches) {
    const rawId = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() || '';
    const rawTitle = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
    const rawSummary = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || '';
    const published = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim() || '';
    const rawDoi = entry.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/)?.[1]?.trim() || '';

    const title = stripXmlTags(rawTitle);
    if (!title) continue;
    const abstract = stripXmlTags(rawSummary).slice(0, 15000);
    const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];
    const authors = authorMatches
      .map((m) => stripXmlTags(m[1] || ''))
      .filter(Boolean)
      .slice(0, 35);

    const yearMatch = published.match(/^(\d{4})/);
    const year = yearMatch ? Number(yearMatch[1]) : 0;
    const pubDate = published ? published.slice(0, 10) : 'Unknown';
    const doi = cleanDoi(rawDoi);

    results.push({
      id: makeSourceId('ax', rawId || doi || title),
      title: title.slice(0, 580),
      authors,
      publicationDate: pubDate.slice(0, 38),
      year,
      doi: doi.slice(0, 190),
      url: rawId.slice(0, 780),
      sourceApi: 'arxiv',
      contentDepth: abstract ? 'abstract_available' : 'metadata_only',
      abstract,
      venue: 'arXiv Preprint',
      citationCount: 0,
      doiVerified: false,
      doiVerificationNote: doi
        ? 'Pending Crossref DOI check'
        : 'arXiv preprint (no Crossref DOI)',
    });
  }

  return results;
}

export async function searchSemanticScholar(
  query: string,
  limit = 6,
  politeEmail?: string
): Promise<DiscoveredPaper[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 15);
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(
    query
  )}&limit=${safeLimit}&fields=paperId,title,abstract,authors,year,publicationDate,venue,citationCount,externalIds,url,openAccessPdf`;

  const headers: Record<string, string> = {
    'User-Agent': buildUserAgent(politeEmail),
    Accept: 'application/json',
  };
  const s2Key = (process.env.SEMANTIC_SCHOLAR_API_KEY || '').trim();
  if (s2Key) {
    headers['x-api-key'] = s2Key;
  }

  interface S2Paper {
    paperId?: string;
    title?: string | null;
    abstract?: string | null;
    authors?: Array<{ name?: string | null }>;
    year?: number | null;
    publicationDate?: string | null;
    venue?: string | null;
    citationCount?: number | null;
    externalIds?: { DOI?: string; ArXiv?: string } | null;
    url?: string | null;
    openAccessPdf?: { url?: string | null } | null;
  }

  const data = await fetchJsonWithTimeout<{ data?: S2Paper[] }>(url, headers);
  const items = Array.isArray(data.data) ? data.data : [];
  const results: DiscoveredPaper[] = [];

  for (const item of items) {
    const title = (item.title || '').trim();
    if (!title) continue;
    const doi = cleanDoi(item.externalIds?.DOI);
    const abstract = (item.abstract || '').replace(/\s+/g, ' ').trim().slice(0, 15000);
    const authors = (item.authors || [])
      .map((a) => (a.name || '').trim())
      .filter(Boolean)
      .slice(0, 35);
    const year = typeof item.year === 'number' ? item.year : 0;
    const pubDate = item.publicationDate || (year ? String(year) : 'Unknown');
    const resolvedUrl =
      item.openAccessPdf?.url ||
      item.url ||
      (doi ? `https://doi.org/${doi}` : '');

    results.push({
      id: makeSourceId('s2', doi || item.paperId || title),
      title: title.slice(0, 580),
      authors,
      publicationDate: pubDate.slice(0, 38),
      year,
      doi: doi.slice(0, 190),
      url: resolvedUrl.slice(0, 780),
      sourceApi: 'semantic_scholar',
      contentDepth: abstract ? 'abstract_available' : 'metadata_only',
      abstract,
      venue: (item.venue || '').slice(0, 280),
      citationCount: typeof item.citationCount === 'number' ? item.citationCount : 0,
      doiVerified: false,
      doiVerificationNote: doi
        ? 'Pending Crossref DOI check'
        : 'Semantic Scholar record (no DOI listed)',
    });
  }

  return results;
}

export function deduplicatePapers(papers: DiscoveredPaper[]): DiscoveredPaper[] {
  const byDoi = new Map<string, DiscoveredPaper>();
  const byTitle = new Map<string, DiscoveredPaper>();
  const output: DiscoveredPaper[] = [];

  const pickBetter = (a: DiscoveredPaper, b: DiscoveredPaper): DiscoveredPaper => {
    const score = (p: DiscoveredPaper) =>
      (p.abstract.length > 0 ? 10 : 0) +
      (p.doiVerified ? 4 : 0) +
      (p.doi ? 2 : 0) +
      (p.citationCount > 0 ? 1 : 0) +
      Math.min(p.abstract.length / 500, 3);
    const winner = score(b) > score(a) ? { ...b } : { ...a };
    const loser = winner === b ? a : b;
    if (!winner.abstract && loser.abstract) {
      winner.abstract = loser.abstract;
      winner.contentDepth = loser.contentDepth;
    }
    if (!winner.doi && loser.doi) winner.doi = loser.doi;
    if (!winner.url && loser.url) winner.url = loser.url;
    if (loser.citationCount > winner.citationCount) {
      winner.citationCount = loser.citationCount;
    }
    if (loser.doiVerified && !winner.doiVerified) {
      winner.doiVerified = true;
      winner.doiVerificationNote = loser.doiVerificationNote;
    }
    return winner;
  };

  for (const paper of papers) {
    const doiKey = cleanDoi(paper.doi).toLowerCase();
    const titleKey = normalizeTitleKey(paper.title);
    if (!titleKey) continue;

    const existing =
      (doiKey ? byDoi.get(doiKey) : undefined) || byTitle.get(titleKey);

    if (!existing) {
      const copy = { ...paper };
      output.push(copy);
      if (doiKey) byDoi.set(doiKey, copy);
      byTitle.set(titleKey, copy);
    } else {
      const merged = pickBetter(existing, paper);
      const idx = output.indexOf(existing);
      if (idx !== -1) output[idx] = merged;
      if (doiKey) byDoi.set(doiKey, merged);
      byTitle.set(titleKey, merged);
    }
  }

  return output;
}

export async function verifyDoiWithCrossref(
  rawDoi: string,
  expectedTitle: string,
  politeEmail?: string
): Promise<DoiCheckOutcome> {
  const doi = cleanDoi(rawDoi);
  if (!doi) {
    return {
      doi: '',
      crossrefFound: false,
      titleMatch: false,
      resolvedTitle: '',
      resolvedUrl: '',
      note: 'No DOI provided for this source.',
    };
  }

  const email = getPoliteEmail(politeEmail);
  const mailtoParam = email ? `?mailto=${encodeURIComponent(email)}` : '';
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}${mailtoParam}`;

  try {
    interface CrossrefSingle {
      message?: {
        title?: string[];
        URL?: string;
        DOI?: string;
      };
    }
    const data = await fetchJsonWithTimeout<CrossrefSingle>(url, {
      'User-Agent': buildUserAgent(politeEmail),
      Accept: 'application/json',
    });

    const resolvedTitle = (data.message?.title?.[0] || '').trim();
    const resolvedUrl = data.message?.URL || `https://doi.org/${doi}`;

    const expectedWords = new Set(
      normalizeTitleKey(expectedTitle)
        .split(' ')
        .filter((w) => w.length > 2)
    );
    const resolvedWords = new Set(
      normalizeTitleKey(resolvedTitle)
        .split(' ')
        .filter((w) => w.length > 2)
    );

    let overlap = 0;
    for (const w of expectedWords) {
      if (resolvedWords.has(w)) overlap++;
    }
    const unionSize = Math.max(expectedWords.size, resolvedWords.size, 1);
    const titleMatch = overlap / unionSize >= 0.45;

    return {
      doi,
      crossrefFound: true,
      titleMatch,
      resolvedTitle,
      resolvedUrl,
      note: titleMatch
        ? 'DOI resolves in Crossref and matches paper title.'
        : `DOI resolves in Crossref, but resolved title ("${resolvedTitle}") differs from cited title.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      doi,
      crossrefFound: false,
      titleMatch: false,
      resolvedTitle: '',
      resolvedUrl: '',
      note: `Crossref lookup failed (${message}).`,
    };
  }
}

export async function discoverAcademicLiterature(params: {
  queries: string[];
  includeArxiv: boolean;
  politeEmail?: string;
  enabledApis?: AcademicApiSelection;
  targetSourceCount?: number;
}): Promise<{
  papers: DiscoveredPaper[];
  apiDiagnostics: string[];
}> {
  const diagnostics: string[] = [];
  const collected: DiscoveredPaper[] = [];
  const apis: AcademicApiSelection = {
    openalex: params.enabledApis?.openalex ?? true,
    crossref: params.enabledApis?.crossref ?? true,
    arxiv: params.enabledApis?.arxiv ?? params.includeArxiv,
    semantic_scholar: params.enabledApis?.semantic_scholar ?? false,
  };
  const useArxiv = apis.arxiv && params.includeArxiv;
  const targetCount = Math.min(Math.max(params.targetSourceCount ?? 15, 5), 25);

  for (const query of params.queries.slice(0, 3)) {
    const [oaRes, crRes, axRes, s2Res] = await Promise.allSettled([
      apis.openalex ? searchOpenAlex(query, 8, params.politeEmail) : Promise.resolve(null),
      apis.crossref ? searchCrossref(query, 6, params.politeEmail) : Promise.resolve(null),
      useArxiv ? searchArxiv(query, 6, params.politeEmail) : Promise.resolve(null),
      apis.semantic_scholar
        ? searchSemanticScholar(query, 6, params.politeEmail)
        : Promise.resolve(null),
    ]);

    if (apis.openalex) {
      if (oaRes.status === 'fulfilled' && oaRes.value) {
        collected.push(...oaRes.value);
        diagnostics.push(`OpenAlex ("${query}"): ${oaRes.value.length} records`);
      } else if (oaRes.status === 'rejected') {
        diagnostics.push(
          `OpenAlex ("${query}") failed: ${oaRes.reason instanceof Error ? oaRes.reason.message : String(oaRes.reason)}`
        );
      }
    }

    if (apis.crossref) {
      if (crRes.status === 'fulfilled' && crRes.value) {
        collected.push(...crRes.value);
        diagnostics.push(`Crossref ("${query}"): ${crRes.value.length} records`);
      } else if (crRes.status === 'rejected') {
        diagnostics.push(
          `Crossref ("${query}") failed: ${crRes.reason instanceof Error ? crRes.reason.message : String(crRes.reason)}`
        );
      }
    }

    if (useArxiv) {
      if (axRes.status === 'fulfilled' && axRes.value) {
        collected.push(...axRes.value);
        diagnostics.push(`arXiv ("${query}"): ${axRes.value.length} records`);
      } else if (axRes.status === 'rejected') {
        diagnostics.push(
          `arXiv ("${query}") failed: ${axRes.reason instanceof Error ? axRes.reason.message : String(axRes.reason)}`
        );
      }
    }

    if (apis.semantic_scholar) {
      if (s2Res.status === 'fulfilled' && s2Res.value) {
        collected.push(...s2Res.value);
        diagnostics.push(`Semantic Scholar ("${query}"): ${s2Res.value.length} records`);
      } else if (s2Res.status === 'rejected') {
        diagnostics.push(
          `Semantic Scholar ("${query}") failed: ${s2Res.reason instanceof Error ? s2Res.reason.message : String(s2Res.reason)}`
        );
      }
    }
  }

  const deduped = deduplicatePapers(collected);
  deduped.sort((a, b) => {
    const depthScore = (d: ContentDepth) =>
      d === 'abstract_available' ? 2 : d === 'full_text_uploaded' ? 3 : 1;
    const diff = depthScore(b.contentDepth) - depthScore(a.contentDepth);
    if (diff !== 0) return diff;
    return b.citationCount - a.citationCount;
  });

  return {
    papers: deduped.slice(0, targetCount),
    apiDiagnostics: diagnostics,
  };
}

export async function testAcademicApiConnection(
  apiId: 'openalex' | 'crossref' | 'arxiv' | 'semantic_scholar',
  politeEmail?: string
): Promise<IntegrationSummary> {
  const startedAt = Date.now();
  const checkedAt = new Date().toISOString();
  const email = getPoliteEmail(politeEmail);

  const meta: Record<
    'openalex' | 'crossref' | 'arxiv' | 'semantic_scholar',
    {
      name: string;
      keyStatus: string;
      tierInfo: string;
      docsUrl: string;
    }
  > = {
    openalex: {
      name: 'OpenAlex API',
      keyStatus: email ? `Keyless Polite Pool (${email})` : 'Keyless Public Pool',
      tierInfo: 'Free · 100,000 req/day polite pool (no API key required)',
      docsUrl: 'https://docs.openalex.org/',
    },
    crossref: {
      name: 'Crossref REST API',
      keyStatus: email ? `Keyless Polite Pool (${email})` : 'Keyless Public Pool',
      tierInfo: 'Free · Public & Polite Pool (no API key required)',
      docsUrl: 'https://api.crossref.org/swagger-ui/index.html',
    },
    arxiv: {
      name: 'arXiv Atom API',
      keyStatus: 'Keyless Public Endpoint',
      tierInfo: 'Free · Open access preprints (~1 req/3s recommended)',
      docsUrl: 'https://info.arxiv.org/help/api/index.html',
    },
    semantic_scholar: {
      name: 'Semantic Scholar Graph API',
      keyStatus: process.env.SEMANTIC_SCHOLAR_API_KEY
        ? 'API Key Configured (Server Secret)'
        : 'Keyless Unauthenticated Tier',
      tierInfo: 'Free · Public shared quota (optional API key raises rate limit)',
      docsUrl: 'https://www.semanticscholar.org/product/api',
    },
  };

  try {
    let count = 0;
    if (apiId === 'openalex') {
      const res = await searchOpenAlex('machine learning', 1, politeEmail);
      count = res.length;
    } else if (apiId === 'crossref') {
      const res = await searchCrossref('machine learning', 1, politeEmail);
      count = res.length;
    } else if (apiId === 'arxiv') {
      const res = await searchArxiv('transformer', 1, politeEmail);
      count = res.length;
    } else {
      const res = await searchSemanticScholar('transformer', 1, politeEmail);
      count = res.length;
    }

    return {
      id: apiId,
      name: meta[apiId].name,
      category: 'academic',
      status: 'connected',
      keyStatus: meta[apiId].keyStatus,
      tierInfo: meta[apiId].tierInfo,
      freeTierAvailable: true,
      docsUrl: meta[apiId].docsUrl,
      lastCheckedAt: checkedAt,
      latencyMs: Date.now() - startedAt,
      message: `Live check succeeded (${count} sample record returned).`,
      enabled: true,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isRateLimited = rawMsg.includes('429');
    const isAuthError = rawMsg.includes('401') || rawMsg.includes('403');
    return {
      id: apiId,
      name: meta[apiId].name,
      category: 'academic',
      status: isRateLimited
        ? 'rate_limited'
        : isAuthError
          ? 'invalid_credentials'
          : 'service_unavailable',
      keyStatus: meta[apiId].keyStatus,
      tierInfo: meta[apiId].tierInfo,
      freeTierAvailable: true,
      docsUrl: meta[apiId].docsUrl,
      lastCheckedAt: checkedAt,
      latencyMs: Date.now() - startedAt,
      message: isRateLimited
        ? 'Upstream API returned HTTP 429 rate limit. Try again shortly or add a polite email / key.'
        : `Connection check failed: ${rawMsg}`,
      enabled: apiId !== 'semantic_scholar',
    };
  }
}
