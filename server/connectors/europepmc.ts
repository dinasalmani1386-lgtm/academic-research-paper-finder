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

interface EuropePmcItem {
  id?: string;
  source?: string;
  pmid?: string;
  pmcid?: string;
  doi?: string;
  title?: string;
  authorString?: string;
  journalTitle?: string;
  pubYear?: string;
  abstractText?: string;
  pubType?: string;
  isOpenAccess?: string;
  language?: string;
}

export async function fetchFromEuropePmc(query: ConnectorQuery): Promise<ConnectorResult> {
  const searchTerms = query.englishQueries.length > 0 ? query.englishQueries : query.persianQueries;
  if (searchTerms.length === 0) {
    return { candidates: [], warning: 'عبارت جست‌وجوی معتبری برای Europe PMC یافت نشد.', methodUsed: 'Europe PMC API' };
  }

  const maxResults = Math.min(Math.max(query.limit, 6), 25);
  let term = searchTerms[0];
  if (query.settings.yearFrom || query.settings.yearTo) {
    const from = query.settings.yearFrom ?? 1950;
    const to = query.settings.yearTo ?? new Date().getFullYear() + 1;
    term = `(${term}) AND (PUB_YEAR:[${from} TO ${to}])`;
  }

  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(term)}&format=json&resultType=core&pageSize=${maxResults}`;
  const { response } = await safeFetch(url, { timeoutMs: 14000 });
  if (!response.ok) {
    throw new Error(`خطا در اتصال به Europe PMC (کد ${response.status})`);
  }

  const bytes = await readBodyWithLimit(response, 4 * 1024 * 1024);
  const data = JSON.parse(new TextDecoder('utf-8').decode(bytes)) as {
    resultList?: { result?: EuropePmcItem[] };
  };

  const items = data.resultList?.result ?? [];
  const candidates: RawCandidateArticle[] = [];

  for (const item of items) {
    const title = cleanText(item.title);
    const abstract = cleanText(item.abstractText);
    if (!title) continue;

    const year = item.pubYear && /^\d{4}$/.test(item.pubYear) ? Number(item.pubYear) : null;
    if (query.settings.yearFrom && year && year < query.settings.yearFrom) continue;
    if (query.settings.yearTo && year && year > query.settings.yearTo) continue;

    const authors = (item.authorString ?? '')
      .split(',')
      .map((a) => cleanText(a).replace(/\.$/, ''))
      .filter(Boolean);

    const doi = normalizeDoi(item.doi);
    const articleUrl =
      sanitizePublicUrl(
        item.pmcid
          ? `https://europepmc.org/article/PMC/${encodeURIComponent(item.pmcid)}`
          : item.pmid
            ? `https://europepmc.org/article/MED/${encodeURIComponent(item.pmid)}`
            : doi
              ? `https://doi.org/${doi}`
              : null
      ) ?? 'https://europepmc.org/';

    const pdfUrl =
      item.pmcid && item.isOpenAccess === 'Y'
        ? sanitizePublicUrl(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${encodeURIComponent(item.pmcid)}&blobtype=pdf`)
        : null;

    candidates.push({
      title,
      authors,
      year,
      doi,
      venue: cleanText(item.journalTitle) || 'Europe PMC',
      sourceDomain: 'europepmc.org',
      sourceName: 'Europe PMC',
      articleUrl,
      pdfUrl,
      articleType: inferArticleTypeFromLabel(item.pubType ?? 'journal'),
      language: item.language === 'fas' || item.language === 'per' ? 'fa' : detectLanguageFromText(`${title} ${abstract}`),
      abstract,
    });
  }

  return {
    candidates,
    methodUsed: 'Europe PMC REST API',
  };
}
