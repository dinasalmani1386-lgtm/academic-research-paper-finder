import { readBodyWithLimit, safeFetch, sanitizePublicUrl } from '../security.ts';
import {
  cleanText,
  detectLanguageFromText,
  inferArticleTypeFromLabel,
  normalizeDoi,
  type ConnectorQuery,
  type ConnectorResult,
  type RawCandidateArticle,
} from './types.ts';

interface CrossrefItem {
  DOI?: string;
  title?: string[];
  abstract?: string;
  author?: Array<{ given?: string; family?: string; name?: string }>;
  issued?: { 'date-parts'?: number[][] };
  'container-title'?: string[];
  URL?: string;
  type?: string;
  link?: Array<{ URL?: string; 'content-type'?: string }>;
  language?: string;
}

export async function fetchFromCrossref(query: ConnectorQuery): Promise<ConnectorResult> {
  const searchTerms = query.englishQueries.length > 0 ? query.englishQueries : query.persianQueries;
  if (searchTerms.length === 0) {
    return { candidates: [], methodUsed: 'Crossref REST API' };
  }

  const maxResults = Math.min(Math.max(query.limit, 6), 20);
  const filters: string[] = [];
  if (query.settings.yearFrom) filters.push(`from-pub-date:${query.settings.yearFrom}`);
  if (query.settings.yearTo) filters.push(`until-pub-date:${query.settings.yearTo}`);

  const params = new URLSearchParams({
    query: searchTerms[0],
    rows: String(maxResults),
    mailto: 'research-tool@example.edu',
  });
  if (filters.length > 0) params.set('filter', filters.join(','));

  const url = `https://api.crossref.org/works?${params.toString()}`;
  const { response } = await safeFetch(url, { timeoutMs: 14000 });
  if (!response.ok) {
    throw new Error(`خطا در دریافت داده از Crossref (کد ${response.status})`);
  }

  const bytes = await readBodyWithLimit(response, 4 * 1024 * 1024);
  const json = JSON.parse(new TextDecoder('utf-8').decode(bytes)) as {
    message?: { items?: CrossrefItem[] };
  };

  const items = json.message?.items ?? [];
  const candidates: RawCandidateArticle[] = [];

  for (const item of items) {
    const title = cleanText(item.title?.[0]);
    if (!title) continue;

    const doi = normalizeDoi(item.DOI);
    const abstract = cleanText(item.abstract);
    const year = item.issued?.['date-parts']?.[0]?.[0] ?? null;
    if (query.settings.yearFrom && year && year < query.settings.yearFrom) continue;
    if (query.settings.yearTo && year && year > query.settings.yearTo) continue;

    const authors = (item.author ?? [])
      .map((a) => cleanText(a.name ?? [a.given, a.family].filter(Boolean).join(' ')))
      .filter(Boolean);

    const articleUrl = sanitizePublicUrl(item.URL ?? (doi ? `https://doi.org/${doi}` : null));
    if (!articleUrl) continue;

    const pdfLink = (item.link ?? []).find(
      (l) => l['content-type']?.includes('pdf') || (l.URL && /\.pdf(\?|$)/i.test(l.URL))
    );
    const pdfUrl = sanitizePublicUrl(pdfLink?.URL);

    candidates.push({
      title,
      authors,
      year,
      doi,
      venue: cleanText(item['container-title']?.[0]) || query.domain,
      sourceDomain: query.domain,
      sourceName: query.label,
      articleUrl,
      pdfUrl,
      articleType: inferArticleTypeFromLabel(item.type ?? ''),
      language: item.language === 'fa' ? 'fa' : detectLanguageFromText(`${title} ${abstract}`),
      abstract,
    });
  }

  return {
    candidates,
    warning: `اطلاعات جایگزین از طریق Crossref API برای دامنه ${query.domain} بازیابی شد.`,
    methodUsed: 'Crossref REST API (Fallback)',
  };
}
