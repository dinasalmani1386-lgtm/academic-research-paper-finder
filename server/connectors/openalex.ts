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

interface OpenAlexWork {
  id?: string;
  doi?: string;
  title?: string;
  publication_year?: number;
  language?: string;
  type?: string;
  authorships?: Array<{ author?: { display_name?: string } }>;
  abstract_inverted_index?: Record<string, number[]>;
  primary_location?: {
    landing_page_url?: string;
    pdf_url?: string;
    source?: { display_name?: string; host_organization_name?: string };
  };
  best_oa_location?: {
    landing_page_url?: string;
    pdf_url?: string;
  };
  open_access?: {
    is_oa?: boolean;
    oa_url?: string;
  };
}

function reconstructAbstract(index: Record<string, number[]> | undefined): string {
  if (!index) return '';
  const pairs: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      pairs.push([pos, word]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  return cleanText(pairs.map((p) => p[1]).join(' '));
}

// Known OpenAlex host/source filters or prefix hints for major publishers
const PUBLISHER_FILTERS: Record<string, { label: string; filter?: string; doiPrefix?: string; note?: string }> = {
  'ieeexplore.ieee.org': {
    label: 'IEEE Xplore',
    doiPrefix: '10.1109',
    note: 'دریافت فراداده و چکیده از طریق نمایه آزاد OpenAlex برای ناشر IEEE (دسترسی مستقیم PDF معمولاً نیازمند اشتراک دانشگاهی است).',
  },
  'springer.com': {
    label: 'Springer',
    doiPrefix: '10.1007',
    note: 'دریافت فراداده و چکیده از طریق نمایه آزاد OpenAlex برای ناشر Springer.',
  },
  'link.springer.com': {
    label: 'Springer Link',
    doiPrefix: '10.1007',
  },
  'sciencedirect.com': {
    label: 'ScienceDirect (Elsevier)',
    doiPrefix: '10.1016',
    note: 'دریافت فراداده و چکیده از طریق نمایه آزاد OpenAlex برای ناشر Elsevier / ScienceDirect.',
  },
  'acm.org': {
    label: 'ACM Digital Library',
    doiPrefix: '10.1145',
  },
  'dl.acm.org': {
    label: 'ACM Digital Library',
    doiPrefix: '10.1145',
  },
  'wiley.com': {
    label: 'Wiley Online Library',
    doiPrefix: '10.1002',
  },
  'onlinelibrary.wiley.com': {
    label: 'Wiley Online Library',
    doiPrefix: '10.1002',
  },
  'nature.com': {
    label: 'Nature',
    doiPrefix: '10.1038',
  },
  'mdpi.com': {
    label: 'MDPI (Open Access)',
    doiPrefix: '10.3390',
  },
  'frontiersin.org': {
    label: 'Frontiers (Open Access)',
    doiPrefix: '10.3389',
  },
  'plos.org': {
    label: 'PLOS (Open Access)',
    doiPrefix: '10.1371',
  },
  'sid.ir': {
    label: 'SID (مرکز اطلاعات علمی جهاد دانشگاهی)',
    filter: 'language:fa',
    note: 'جست‌وجوی مقالات فارسی نمایه‌شده در پایگاه‌های آزاد علمی (پوشش مستقیم تمام رکوردهای SID بدون API عمومی محدود است).',
  },
  'civilica.com': {
    label: 'Civilica (سیویلیکا)',
    filter: 'language:fa',
    note: 'جست‌وجوی مقالات فارسی نمایه‌شده در پایگاه‌های آزاد علمی برای پوشش موضوعی مشابه.',
  },
  'magiran.com': {
    label: 'Magiran (مگیران)',
    filter: 'language:fa',
  },
};

export function getPublisherInfo(domain: string) {
  const lower = domain.toLowerCase();
  if (PUBLISHER_FILTERS[lower]) return PUBLISHER_FILTERS[lower];
  for (const [key, value] of Object.entries(PUBLISHER_FILTERS)) {
    if (lower.endsWith(`.${key}`)) return value;
  }
  return null;
}

export async function fetchFromOpenAlex(query: ConnectorQuery): Promise<ConnectorResult> {
  const pubInfo = getPublisherInfo(query.domain);
  const usePersian = query.settings.language === 'fa' || pubInfo?.filter === 'language:fa';
  const searchPool = usePersian && query.persianQueries.length > 0
    ? query.persianQueries
    : query.englishQueries.length > 0
      ? query.englishQueries
      : query.persianQueries;

  if (searchPool.length === 0) {
    return { candidates: [], warning: 'عبارت جست‌وجویی برای ارسال به OpenAlex موجود نیست.', methodUsed: 'OpenAlex API' };
  }

  const maxResults = Math.min(Math.max(query.limit, 6), 25);
  const filters: string[] = [];

  if (query.settings.yearFrom && query.settings.yearTo) {
    filters.push(`publication_year:${query.settings.yearFrom}-${query.settings.yearTo}`);
  } else if (query.settings.yearFrom) {
    filters.push(`from_publication_date:${query.settings.yearFrom}-01-01`);
  } else if (query.settings.yearTo) {
    filters.push(`to_publication_date:${query.settings.yearTo}-12-31`);
  }

  if (pubInfo?.doiPrefix) {
    filters.push(`doi_starts_with:${pubInfo.doiPrefix}`);
  } else if (pubInfo?.filter) {
    filters.push(pubInfo.filter);
  } else if (query.settings.language === 'fa') {
    filters.push('language:fa');
  } else if (query.settings.language === 'en') {
    filters.push('language:en');
  }

  // Filter strictly by landing page URL host for unknown custom domains when OpenAlex supports it
  let searchText = searchPool[0];
  let warning = pubInfo?.note;

  const isKnownDomain = Boolean(pubInfo);
  if (!isKnownDomain) {
    // Use site/domain hint in search without inventing unsupported filter syntax
    warning = `برای دامنه «${query.domain}» رابط عمومی مستقیمی تعریف نشده؛ نتایج مرتبط از طریق نمایه آزاد OpenAlex بررسی شدند.`;
  }

  const runRequest = async (filterList: string[], text: string): Promise<OpenAlexWork[]> => {
    const params = new URLSearchParams({
      search: text,
      'per-page': String(maxResults),
      mailto: 'research-tool@example.edu',
    });
    if (filterList.length > 0) {
      params.set('filter', filterList.join(','));
    }
    const url = `https://api.openalex.org/works?${params.toString()}`;
    const { response } = await safeFetch(url, { timeoutMs: 14000 });
    if (!response.ok) {
      throw new Error(`خطا در دریافت داده از OpenAlex (کد ${response.status})`);
    }
    const bytes = await readBodyWithLimit(response, 6 * 1024 * 1024);
    const json = JSON.parse(new TextDecoder('utf-8').decode(bytes)) as { results?: OpenAlexWork[] };
    return json.results ?? [];
  };

  let works = await runRequest(filters, searchText);

  // If custom domain had doi_starts_with or strict language filter and yielded zero, do one clean fallback without prefix if appropriate for Persian repos
  if (works.length === 0 && pubInfo?.filter === 'language:fa' && query.englishQueries.length > 0) {
    searchText = query.englishQueries[0];
    works = await runRequest(filters, searchText);
  }

  const candidates: RawCandidateArticle[] = [];
  for (const work of works) {
    const title = cleanText(work.title);
    if (!title) continue;

    const abstract = reconstructAbstract(work.abstract_inverted_index);
    const doi = normalizeDoi(work.doi);
    const year = typeof work.publication_year === 'number' ? work.publication_year : null;

    if (query.settings.yearFrom && year && year < query.settings.yearFrom) continue;
    if (query.settings.yearTo && year && year > query.settings.yearTo) continue;

    const authors = (work.authorships ?? [])
      .map((a) => cleanText(a.author?.display_name))
      .filter(Boolean);

    const rawLanding =
      work.primary_location?.landing_page_url ??
      work.best_oa_location?.landing_page_url ??
      (doi ? `https://doi.org/${doi}` : work.id ?? null);

    const articleUrl = sanitizePublicUrl(rawLanding);
    if (!articleUrl) continue;

    const rawPdf =
      work.best_oa_location?.pdf_url ??
      work.primary_location?.pdf_url ??
      (work.open_access?.oa_url && /\.pdf(\?|$)/i.test(work.open_access.oa_url)
        ? work.open_access.oa_url
        : null);

    const pdfUrl = sanitizePublicUrl(rawPdf);
    const venue = cleanText(
      work.primary_location?.source?.display_name ??
        work.primary_location?.source?.host_organization_name ??
        pubInfo?.label ??
        query.domain
    );

    const typeRaw = work.type ?? '';
    const articleType = inferArticleTypeFromLabel(
      typeRaw === 'proceedings-article'
        ? 'conference'
        : typeRaw === 'review'
          ? 'review'
          : typeRaw === 'preprint'
            ? 'preprint'
            : `${typeRaw} ${venue}`
    );

    const detectedLang =
      work.language === 'fa'
        ? 'fa'
        : work.language === 'en'
          ? 'en'
          : detectLanguageFromText(`${title} ${abstract}`);

    candidates.push({
      title,
      authors,
      year,
      doi,
      venue: venue || query.domain,
      sourceDomain: query.domain,
      sourceName: pubInfo?.label ?? query.label,
      articleUrl,
      pdfUrl,
      articleType,
      language: detectedLang,
      abstract,
    });
  }

  return {
    candidates: candidates.slice(0, maxResults),
    warning,
    methodUsed: pubInfo?.doiPrefix
      ? `OpenAlex Free Index (${pubInfo.doiPrefix})`
      : 'OpenAlex Free Index',
  };
}
