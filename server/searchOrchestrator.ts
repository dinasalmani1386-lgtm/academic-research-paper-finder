import { randomUUID } from 'node:crypto';
import type {
  ResearchArticle,
  SearchLogEntry,
  SearchRecord,
  SearchRequest,
  SourceRunStatus,
} from '../shared/types.ts';
import { resolveConnectorName, searchAcademicSource } from './connectors/index.ts';
import type { RawCandidateArticle } from './connectors/types.ts';
import { deduplicateCandidates, deduplicateFinalArticles } from './deduplicator.ts';
import { downloadAndExtractPdf } from './pdfExtractor.ts';
import { normalizeDomain } from './security.ts';
import {
  evaluatePaperBatch,
  expandResearchQuery,
  rankCandidatesByConceptOverlap,
} from './semanticEngine.ts';
import { getSources, saveSearch } from './storage.ts';

export type SearchStreamEvent =
  | { type: 'stage'; message: string }
  | { type: 'concepts'; concepts: string[] }
  | { type: 'source'; status: SourceRunStatus }
  | { type: 'log'; entry: SearchLogEntry }
  | { type: 'done'; record: SearchRecord }
  | { type: 'error'; message: string };

export async function executeResearchSearch(
  request: SearchRequest,
  emit: (event: SearchStreamEvent) => void
): Promise<SearchRecord> {
  const startedAt = new Date().toISOString();
  const logs: SearchLogEntry[] = [];

  const log = (level: SearchLogEntry['level'], message: string, source?: string) => {
    const entry: SearchLogEntry = { timestamp: new Date().toISOString(), level, source, message };
    logs.push(entry);
    emit({ type: 'log', entry });
  };

  // 1. Validate & normalize domains
  const validDomains: string[] = [];
  const seenDomains = new Set<string>();
  for (const raw of request.domains) {
    const normalized = normalizeDomain(raw);
    if (!normalized) {
      log('warning', `دامنه نامعتبر «${raw}» نادیده گرفته شد.`);
      continue;
    }
    if (!seenDomains.has(normalized)) {
      seenDomains.add(normalized);
      validDomains.push(normalized);
    }
  }

  if (validDomains.length === 0) {
    throw new Error('هیچ دامنه علمی معتبری برای جست‌وجو وارد نشده است. لطفاً دامنه‌ها را بررسی کنید.');
  }

  const storedSources = getSources();
  const labelForDomain = (domain: string) =>
    storedSources.find((s) => s.domain.toLowerCase() === domain.toLowerCase())?.label ?? domain;

  const sourceStatuses: SourceRunStatus[] = validDomains.map((domain) => ({
    domain,
    label: labelForDomain(domain),
    state: 'pending',
    stage: 'در صف بررسی',
    message: `منتظر اتصال از طریق ${resolveConnectorName(domain)}`,
    fetchedCount: 0,
    acceptedCount: 0,
    fullTextCount: 0,
  }));

  for (const status of sourceStatuses) {
    emit({ type: 'source', status });
  }

  const updateSourceStatus = (domain: string, patch: Partial<SourceRunStatus>) => {
    const target = sourceStatuses.find((s) => s.domain === domain);
    if (!target) return;
    Object.assign(target, patch);
    emit({ type: 'source', status: { ...target } });
  };

  // 2. Semantic query expansion (cross-lingual Persian + English)
  emit({ type: 'stage', message: 'در حال تحلیل معنایی موضوع پژوهش و استخراج مفاهیم معادل...' });
  log('info', `تحلیل موضوع پژوهش آغاز شد: ${request.topicTitle}`);

  const queryPlan = await expandResearchQuery(
    request.topicTitle,
    request.topicDescription,
    request.settings.language
  );

  emit({ type: 'concepts', concepts: queryPlan.coreConcepts });
  log('info', `عبارات علمی کلیدی آماده شد: ${queryPlan.englishQueries.join(' | ')}`);

  // 3. Connect to each source sequentially/grouped with fault isolation
  const rawCandidates: RawCandidateArticle[] = [];
  let accessibleSources = 0;

  for (const domain of validDomains) {
    const label = labelForDomain(domain);
    updateSourceStatus(domain, {
      state: 'running',
      stage: 'در حال اتصال',
      message: `در حال اتصال به ${label}...`,
    });

    try {
      const result = await searchAcademicSource({
        domain,
        label,
        englishQueries: queryPlan.englishQueries,
        persianQueries: queryPlan.persianQueries,
        settings: request.settings,
        limit: Math.min(Math.max(request.settings.maxCandidatesPerSource, 5), 20),
      });

      accessibleSources += 1;

      if (result.warning) {
        log('warning', result.warning, label);
      }

      // Apply language and article type filters cleanly where metadata exists
      const filtered = result.candidates.filter((c) => {
        if (request.settings.language !== 'both' && c.language !== 'other' && c.language !== request.settings.language) {
          return false;
        }
        if (
          request.settings.articleTypes.length > 0 &&
          c.articleType !== 'other' &&
          !request.settings.articleTypes.includes(c.articleType)
        ) {
          // Keep candidates whose metadata type is uncertain; semantic pass verifies properly
          return false;
        }
        return true;
      });

      rawCandidates.push(...filtered);
      log('info', `${filtered.length} مقاله نامزد از ${label} (${result.methodUsed}) دریافت شد.`, label);

      updateSourceStatus(domain, {
        state: result.warning && filtered.length === 0 ? 'warning' : 'running',
        stage: 'استخراج اولیه کامل شد',
        message: `${filtered.length} مقاله اولیه استخراج شد (در انتظار تحلیل محتوایی).`,
        fetchedCount: filtered.length,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'خطای دسترسی به منبع علمی.';
      log('error', `عدم دسترسی به ${label}: ${errMsg}`, label);
      updateSourceStatus(domain, {
        state: 'error',
        stage: 'غیرقابل دسترس',
        message: errMsg,
        error: errMsg,
      });
    }
  }

  if (accessibleSources === 0) {
    throw new Error('هیچ‌یک از منابع علمی معرفی‌شده در حال حاضر قابل دسترسی نبودند. اتصال اینترنت یا دامنه‌های واردشده را بررسی کنید.');
  }

  // 4. Pre-deduplicate candidates to avoid downloading the same PDF twice
  emit({ type: 'stage', message: 'در حال حذف مقالات تکراری پیش از دریافت PDF...' });
  const preDedup = deduplicateCandidates(rawCandidates);
  if (preDedup.duplicatesRemoved > 0) {
    log('info', `${preDedup.duplicatesRemoved} رکورد تکراری پیش از دانلود فایل‌ها ادغام شد.`);
  }

  // Rank candidates by lexical concept overlap and cap total deep analysis count for crisp latency
  const conceptTerms = [
    request.topicTitle,
    ...queryPlan.englishQueries,
    ...queryPlan.persianQueries,
    ...queryPlan.coreConcepts,
  ];
  const rankedCandidates = [...preDedup.unique]
    .sort((a, b) => {
      const scoreA = rankCandidatesByConceptOverlap(a.title, a.abstract, conceptTerms) + (a.pdfUrl ? 0.5 : 0);
      const scoreB = rankCandidatesByConceptOverlap(b.title, b.abstract, conceptTerms) + (b.pdfUrl ? 0.5 : 0);
      return scoreB - scoreA;
    })
    .filter((c) => Boolean(c.abstract || c.pdfUrl))
    .slice(0, Math.min(preDedup.unique.length, 32));

  // 5. Fetch PDFs & extract section-aware full text where freely accessible
  interface PreparedCandidate {
    tempId: string;
    raw: (typeof rankedCandidates)[number];
    analysisBasis: 'full_text' | 'abstract';
    contentForAnalysis: string;
    extractedPages: number | null;
    extractedSections: string[];
  }

  const prepared: PreparedCandidate[] = [];
  if (request.settings.tryFullTextPdf && rankedCandidates.some((c) => c.pdfUrl)) {
    emit({ type: 'stage', message: 'در حال دریافت فایل‌های PDF رایگان و استخراج بخش‌های اصلی مقالات...' });
  }

  // Controlled concurrency of 3 for polite PDF fetching
  const pdfBatchSize = 3;
  for (let i = 0; i < rankedCandidates.length; i += pdfBatchSize) {
    const slice = rankedCandidates.slice(i, i + pdfBatchSize);
    const results = await Promise.all(
      slice.map(async (raw, offset) => {
        const tempId = `cand-${i + offset + 1}`;
        let analysisBasis: 'full_text' | 'abstract' = 'abstract';
        let contentForAnalysis = raw.abstract;
        let extractedPages: number | null = null;
        let extractedSections: string[] = raw.abstract ? ['چکیده'] : [];

        if (request.settings.tryFullTextPdf && raw.pdfUrl) {
          updateSourceStatus(raw.sourceDomain, {
            state: 'running',
            stage: 'در حال دریافت و خواندن PDF',
            message: `در حال بررسی متن کامل: ${raw.title.slice(0, 48)}...`,
          });

          const pdfResult = await downloadAndExtractPdf(raw.pdfUrl);
          if (pdfResult.success && pdfResult.fullTextExcerpt) {
            analysisBasis = 'full_text';
            contentForAnalysis = pdfResult.fullTextExcerpt;
            extractedPages = pdfResult.pageCount;
            extractedSections = pdfResult.detectedSections.length > 0 ? pdfResult.detectedSections : ['متن کامل'];
            log('info', `متن کامل مقاله (${pdfResult.pageCount ?? 'نامشخص'} صفحه) استخراج شد: ${raw.title.slice(0, 60)}`, raw.sourceName);
          } else if (pdfResult.error) {
            log('warning', `عدم دسترسی به PDF «${raw.title.slice(0, 45)}»: ${pdfResult.error} — بررسی بر اساس چکیده انجام می‌شود.`, raw.sourceName);
          }
        }

        return {
          tempId,
          raw,
          analysisBasis,
          contentForAnalysis,
          extractedPages,
          extractedSections,
        };
      })
    );

    prepared.push(...results.filter((item) => item.contentForAnalysis.trim().length > 30));
  }

  // 6. Strict semantic content verification in small focused batches
  emit({ type: 'stage', message: 'در حال تحلیل معنایی محتوای مقالات و حذف موارد نامرتبط...' });
  const acceptedArticles: ResearchArticle[] = [];
  let rejectedCount = 0;

  const evalBatchSize = 8;
  for (let i = 0; i < prepared.length; i += evalBatchSize) {
    const batch = prepared.slice(i, i + evalBatchSize);
    const verdicts = await evaluatePaperBatch({
      topicTitle: request.topicTitle,
      topicDescription: request.topicDescription,
      requiredFocusSummary: queryPlan.requiredFocusSummary,
      coreConcepts: queryPlan.coreConcepts,
      strictness: request.settings.strictness,
      papers: batch.map((item) => ({
        id: item.tempId,
        title: item.raw.title,
        content: item.contentForAnalysis,
        basis: item.analysisBasis,
        detectedLanguage: item.raw.language,
        venue: item.raw.venue,
      })),
    });

    const verdictById = new Map(verdicts.map((v) => [v.id, v]));
    for (const item of batch) {
      const verdict = verdictById.get(item.tempId);
      if (!verdict || !verdict.accepted) {
        rejectedCount += 1;
        continue;
      }

      // Apply strict language check again after model detection
      if (
        request.settings.language !== 'both' &&
        verdict.detectedLanguage !== 'other' &&
        verdict.detectedLanguage !== request.settings.language
      ) {
        rejectedCount += 1;
        continue;
      }

      acceptedArticles.push({
        id: randomUUID(),
        title: item.raw.title,
        authors: item.raw.authors,
        year: item.raw.year,
        doi: item.raw.doi,
        venue: item.raw.venue,
        sources: item.raw.mergedSources,
        articleUrl: item.raw.articleUrl,
        pdfUrl: item.raw.pdfUrl,
        articleType: item.raw.articleType !== 'other' ? item.raw.articleType : verdict.articleType,
        language: verdict.detectedLanguage !== 'other' ? verdict.detectedLanguage : item.raw.language,
        abstract: item.raw.abstract,
        analysisBasis: item.analysisBasis,
        extractedPages: item.extractedPages,
        extractedSections: item.extractedSections,
        relevanceReasonFa: verdict.reasonFa,
        keyConcepts: verdict.keyConcepts,
        foundAt: new Date().toISOString(),
      });
    }
  }

  // 7. Final deduplication merging sources for accepted articles
  emit({ type: 'stage', message: 'در حال نهایی‌سازی نتایج و ادغام رکوردهای چندمنبعی...' });
  const finalDedup = deduplicateFinalArticles(acceptedArticles);
  const totalDuplicates = preDedup.duplicatesRemoved + finalDedup.duplicatesRemoved;

  // Sort: full-text analyzed papers first, then newest publication year
  const sortedArticles = [...finalDedup.unique].sort((a, b) => {
    if (a.analysisBasis !== b.analysisBasis) {
      return a.analysisBasis === 'full_text' ? -1 : 1;
    }
    return (b.year ?? 0) - (a.year ?? 0);
  });

  // Update final per-source stats
  for (const status of sourceStatuses) {
    if (status.state === 'error') continue;
    const acceptedForDomain = sortedArticles.filter((a) =>
      a.sources.some((s) => s.domain.toLowerCase() === status.domain.toLowerCase())
    );
    const fullTextForDomain = acceptedForDomain.filter((a) => a.analysisBasis === 'full_text').length;

    updateSourceStatus(status.domain, {
      state: acceptedForDomain.length > 0 ? 'completed' : status.fetchedCount > 0 ? 'completed' : 'warning',
      stage: 'تکمیل شد',
      message:
        acceptedForDomain.length > 0
          ? `${acceptedForDomain.length} مقاله کاملاً مرتبط تأیید شد.`
          : status.fetchedCount > 0
            ? 'هیچ‌یک از مقالات این منبع پس از تحلیل سخت‌گیرانه تأیید نشدند.'
            : 'مقاله‌ای در این منبع یافت نشد.',
      acceptedCount: acceptedForDomain.length,
      fullTextCount: fullTextForDomain,
    });
  }

  const fullTextAnalyzedCount = sortedArticles.filter((a) => a.analysisBasis === 'full_text').length;
  const abstractOnlyCount = sortedArticles.filter((a) => a.analysisBasis === 'abstract').length;

  log(
    'info',
    `پایان جست‌وجو: ${sortedArticles.length} مقاله مرتبط تأیید شد، ${rejectedCount} مقاله نامرتبط حذف شد و ${totalDuplicates} مورد تکراری ادغام گردید.`
  );

  const record: SearchRecord = {
    id: randomUUID(),
    topicTitle: request.topicTitle,
    topicDescription: request.topicDescription,
    domains: validDomains,
    settings: request.settings,
    createdAt: startedAt,
    finishedAt: new Date().toISOString(),
    sourceStatuses,
    articles: sortedArticles,
    evaluatedCount: prepared.length,
    rejectedCount,
    duplicatesRemoved: totalDuplicates,
    fullTextAnalyzedCount,
    abstractOnlyCount,
    logs,
    expandedConcepts: queryPlan.coreConcepts,
  };

  saveSearch(record);
  emit({ type: 'done', record });
  return record;
}
