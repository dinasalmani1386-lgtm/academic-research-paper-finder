import { XMLParser } from 'fast-xml-parser';
import { readBodyWithLimit, safeFetch, sanitizePublicUrl } from '../security.ts';
import {
  cleanText,
  detectLanguageFromText,
  normalizeDoi,
  type ConnectorQuery,
  type ConnectorResult,
  type RawCandidateArticle,
} from './types.ts';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

function buildArxivSearchQuery(queryText: string): string {
  const terms = queryText
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 6);
  if (terms.length === 0) return 'all:machine';
  return terms.map((t) => `all:${t}`).join('+AND+');
}

export async function fetchFromArxiv(query: ConnectorQuery): Promise<ConnectorResult> {
  const searchTerms = query.englishQueries.length > 0 ? query.englishQueries : query.persianQueries;
  if (searchTerms.length === 0) {
    return { candidates: [], warning: 'عبارت جست‌وجوی معتبری برای arXiv یافت نشد.', methodUsed: 'arXiv Atom API' };
  }

  const maxResults = Math.min(Math.max(query.limit, 6), 25);
  const perQuery = Math.max(5, Math.ceil(maxResults / Math.min(searchTerms.length, 2)));
  const candidates: RawCandidateArticle[] = [];
  const seenIds = new Set<string>();

  for (const rawQuery of searchTerms.slice(0, 2)) {
    const encoded = buildArxivSearchQuery(rawQuery);
    const url = `https://export.arxiv.org/api/query?search_query=${encoded}&start=0&max_results=${perQuery}&sortBy=relevance&sortOrder=descending`;

    const { response } = await safeFetch(url, { timeoutMs: 14000 });
    if (!response.ok) {
      throw new Error(`پاسخ ناموفق از arXiv API (کد ${response.status})`);
    }
    const bytes = await readBodyWithLimit(response, 4 * 1024 * 1024);
    const xml = new TextDecoder('utf-8').decode(bytes);
    const parsed = xmlParser.parse(xml) as {
      feed?: { entry?: Record<string, unknown> | Array<Record<string, unknown>> };
    };

    const rawEntries = parsed.feed?.entry;
    if (!rawEntries) continue;
    const entries = Array.isArray(rawEntries) ? rawEntries : [rawEntries];

    for (const entry of entries) {
      const idStr = cleanText(String(entry.id ?? ''));
      if (!idStr || seenIds.has(idStr)) continue;
      seenIds.add(idStr);

      const title = cleanText(String(entry.title ?? ''));
      const abstract = cleanText(String(entry.summary ?? ''));
      if (!title || !abstract) continue;

      const published = cleanText(String(entry.published ?? ''));
      const yearMatch = published.match(/^(\d{4})/);
      const year = yearMatch ? Number(yearMatch[1]) : null;

      if (query.settings.yearFrom && year && year < query.settings.yearFrom) continue;
      if (query.settings.yearTo && year && year > query.settings.yearTo) continue;

      const rawAuthors = entry.author;
      const authorList = Array.isArray(rawAuthors) ? rawAuthors : rawAuthors ? [rawAuthors] : [];
      const authors = authorList
        .map((a) => cleanText(String((a as Record<string, unknown>)?.name ?? '')))
        .filter(Boolean);

      const links = Array.isArray(entry.link) ? entry.link : entry.link ? [entry.link] : [];
      let pdfUrl: string | null = null;
      for (const link of links) {
        const l = link as Record<string, string>;
        if (l['@_title'] === 'pdf' || l['@_type'] === 'application/pdf') {
          pdfUrl = sanitizePublicUrl(l['@_href']);
          break;
        }
      }
      if (!pdfUrl && /arxiv\.org\/abs\//i.test(idStr)) {
        const pdfCandidate = idStr.replace('/abs/', '/pdf/') + '.pdf';
        pdfUrl = sanitizePublicUrl(pdfCandidate.replace(/^http:/i, 'https:'));
      }

      const doiRaw = entry['arxiv:doi'] ? String(entry['arxiv:doi']) : null;
      const articleUrl = sanitizePublicUrl(idStr.replace(/^http:/i, 'https:')) ?? idStr;

      candidates.push({
        title,
        authors,
        year,
        doi: normalizeDoi(doiRaw),
        venue: 'arXiv Preprint',
        sourceDomain: 'arxiv.org',
        sourceName: 'arXiv',
        articleUrl,
        pdfUrl,
        articleType: 'preprint',
        language: detectLanguageFromText(`${title} ${abstract}`),
        abstract,
      });
    }
  }

  return {
    candidates: candidates.slice(0, maxResults),
    methodUsed: 'arXiv Public Atom API',
  };
}
