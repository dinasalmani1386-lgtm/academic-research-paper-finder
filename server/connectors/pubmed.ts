import { XMLParser } from 'fast-xml-parser';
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

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

function extractTextNode(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(extractTextNode).join(' ');
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('#text' in obj) return extractTextNode(obj['#text']);
    return Object.values(obj).map(extractTextNode).join(' ');
  }
  return '';
}

export async function fetchFromPubMed(query: ConnectorQuery): Promise<ConnectorResult> {
  const searchTerms = query.englishQueries.length > 0 ? query.englishQueries : query.persianQueries;
  if (searchTerms.length === 0) {
    return { candidates: [], warning: 'عبارت جست‌وجوی معتبری برای PubMed یافت نشد.', methodUsed: 'NCBI E-utilities' };
  }

  const maxResults = Math.min(Math.max(query.limit, 6), 25);
  const term = searchTerms[0];
  let dateClause = '';
  if (query.settings.yearFrom || query.settings.yearTo) {
    const from = query.settings.yearFrom ?? 1950;
    const to = query.settings.yearTo ?? new Date().getFullYear() + 1;
    dateClause = ` AND (${from}[PDAT]:${to}[PDAT])`;
  }

  const esearchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${maxResults}&sort=relevance&term=${encodeURIComponent(term + dateClause)}`;
  const { response: searchRes } = await safeFetch(esearchUrl, { timeoutMs: 14000 });
  if (!searchRes.ok) {
    throw new Error(`خطا در اتصال به PubMed (کد ${searchRes.status})`);
  }

  const searchBytes = await readBodyWithLimit(searchRes, 2 * 1024 * 1024);
  const searchJson = JSON.parse(new TextDecoder('utf-8').decode(searchBytes)) as {
    esearchresult?: { idlist?: string[] };
  };
  const pmids = searchJson.esearchresult?.idlist ?? [];
  if (pmids.length === 0) {
    return { candidates: [], methodUsed: 'NCBI PubMed E-utilities' };
  }

  const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${pmids.join(',')}`;
  const { response: fetchRes } = await safeFetch(efetchUrl, { timeoutMs: 16000 });
  if (!fetchRes.ok) {
    throw new Error(`خطا در دریافت اطلاعات مقالات از PubMed (کد ${fetchRes.status})`);
  }

  const xmlBytes = await readBodyWithLimit(fetchRes, 6 * 1024 * 1024);
  const xml = new TextDecoder('utf-8').decode(xmlBytes);
  const parsed = xmlParser.parse(xml) as {
    PubmedArticleSet?: { PubmedArticle?: Record<string, unknown> | Array<Record<string, unknown>> };
  };

  const rawArticles = parsed.PubmedArticleSet?.PubmedArticle;
  if (!rawArticles) return { candidates: [], methodUsed: 'NCBI PubMed E-utilities' };
  const articleNodes = Array.isArray(rawArticles) ? rawArticles : [rawArticles];

  const candidates: RawCandidateArticle[] = [];

  for (const node of articleNodes) {
    const medline = node.MedlineCitation as Record<string, unknown> | undefined;
    const article = medline?.Article as Record<string, unknown> | undefined;
    if (!article) continue;

    const pmid = cleanText(extractTextNode(medline?.PMID));
    const title = cleanText(extractTextNode(article.ArticleTitle));
    const abstractObj = article.Abstract as Record<string, unknown> | undefined;
    const abstract = cleanText(extractTextNode(abstractObj?.AbstractText));
    if (!title || !pmid) continue;

    const journal = article.Journal as Record<string, unknown> | undefined;
    const journalTitle = cleanText(extractTextNode(journal?.Title)) || 'PubMed';
    const journalIssue = journal?.JournalIssue as Record<string, unknown> | undefined;
    const pubDate = journalIssue?.PubDate as Record<string, unknown> | undefined;
    const yearStr = cleanText(extractTextNode(pubDate?.Year || pubDate?.MedlineDate));
    const yearMatch = yearStr.match(/(\d{4})/);
    const year = yearMatch ? Number(yearMatch[1]) : null;

    if (query.settings.yearFrom && year && year < query.settings.yearFrom) continue;
    if (query.settings.yearTo && year && year > query.settings.yearTo) continue;

    const authorListObj = article.AuthorList as Record<string, unknown> | undefined;
    const rawAuthors = authorListObj?.Author;
    const authorArr = Array.isArray(rawAuthors) ? rawAuthors : rawAuthors ? [rawAuthors] : [];
    const authors = authorArr
      .map((a) => {
        const ao = a as Record<string, unknown>;
        const fore = cleanText(extractTextNode(ao.ForeName));
        const last = cleanText(extractTextNode(ao.LastName));
        const collective = cleanText(extractTextNode(ao.CollectiveName));
        return collective || [fore, last].filter(Boolean).join(' ');
      })
      .filter(Boolean);

    const pubmedData = node.PubmedData as Record<string, unknown> | undefined;
    const idListObj = pubmedData?.ArticleIdList as Record<string, unknown> | undefined;
    const rawIds = idListObj?.ArticleId;
    const idArr = Array.isArray(rawIds) ? rawIds : rawIds ? [rawIds] : [];
    let doi: string | null = null;
    let pmcId: string | null = null;

    for (const idItem of idArr) {
      const io = idItem as Record<string, unknown>;
      const type = String(io['@_IdType'] ?? '').toLowerCase();
      const value = cleanText(extractTextNode(io));
      if (type === 'doi') doi = normalizeDoi(value);
      if (type === 'pmc') pmcId = value;
    }

    const pubTypeList = article.PublicationTypeList as Record<string, unknown> | undefined;
    const pubTypeText = extractTextNode(pubTypeList?.PublicationType);
    const articleType = inferArticleTypeFromLabel(pubTypeText || 'journal');

    const pdfUrl = pmcId
      ? sanitizePublicUrl(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${encodeURIComponent(pmcId)}&blobtype=pdf`)
      : null;

    candidates.push({
      title,
      authors,
      year,
      doi,
      venue: journalTitle,
      sourceDomain: 'pubmed.ncbi.nlm.nih.gov',
      sourceName: 'PubMed',
      articleUrl: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid)}/`,
      pdfUrl,
      articleType,
      language: detectLanguageFromText(`${title} ${abstract}`),
      abstract,
    });
  }

  return {
    candidates: candidates.slice(0, maxResults),
    methodUsed: 'NCBI PubMed E-utilities API',
  };
}
