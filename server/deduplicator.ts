import type { ArticleSourceRef, ResearchArticle } from '../shared/types.ts';
import type { RawCandidateArticle } from './connectors/types.ts';

function normalizePersianAndLatin(input: string): string {
  return input
    .toLowerCase()
    .replace(/\u200c/g, ' ') // ZWNJ
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(input: string): Set<string> {
  const norm = normalizePersianAndLatin(input);
  return new Set(norm.split(' ').filter((w) => w.length >= 2));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function authorOverlap(authorsA: string[], authorsB: string[]): boolean {
  if (authorsA.length === 0 || authorsB.length === 0) return false;
  const lastNamesA = new Set(
    authorsA.map((a) => normalizePersianAndLatin(a).split(' ').pop() ?? '').filter((s) => s.length >= 2)
  );
  const lastNamesB = new Set(
    authorsB.map((a) => normalizePersianAndLatin(a).split(' ').pop() ?? '').filter((s) => s.length >= 2)
  );
  for (const name of lastNamesA) {
    if (lastNamesB.has(name)) return true;
  }
  return false;
}

function areSamePaper(
  a: { doi: string | null; title: string; authors: string[]; year: number | null },
  b: { doi: string | null; title: string; authors: string[]; year: number | null }
): boolean {
  if (a.doi && b.doi && a.doi.toLowerCase() === b.doi.toLowerCase()) {
    return true;
  }

  const normA = normalizePersianAndLatin(a.title);
  const normB = normalizePersianAndLatin(b.title);
  if (normA && normB && normA === normB) {
    return true;
  }

  const sim = jaccardSimilarity(tokenSet(a.title), tokenSet(b.title));
  if (sim >= 0.9) return true;

  const yearClose =
    a.year === null || b.year === null || Math.abs(a.year - b.year) <= 1;

  if (sim >= 0.78 && yearClose && authorOverlap(a.authors, b.authors)) {
    return true;
  }

  return false;
}

export function deduplicateCandidates(candidates: RawCandidateArticle[]): {
  unique: Array<RawCandidateArticle & { mergedSources: ArticleSourceRef[] }>;
  duplicatesRemoved: number;
} {
  const unique: Array<RawCandidateArticle & { mergedSources: ArticleSourceRef[] }> = [];
  let duplicatesRemoved = 0;

  for (const item of candidates) {
    const sourceRef: ArticleSourceRef = {
      domain: item.sourceDomain,
      name: item.sourceName,
      articleUrl: item.articleUrl,
    };

    const existing = unique.find((u) => areSamePaper(u, item));
    if (!existing) {
      unique.push({ ...item, mergedSources: [sourceRef] });
      continue;
    }

    duplicatesRemoved += 1;

    if (!existing.mergedSources.some((s) => s.domain === sourceRef.domain && s.articleUrl === sourceRef.articleUrl)) {
      existing.mergedSources.push(sourceRef);
    }

    // Prefer richer metadata without guessing
    if (!existing.doi && item.doi) existing.doi = item.doi;
    if (!existing.pdfUrl && item.pdfUrl) existing.pdfUrl = item.pdfUrl;
    if (!existing.year && item.year) existing.year = item.year;
    if (existing.authors.length < item.authors.length) existing.authors = item.authors;
    if (existing.abstract.length < item.abstract.length) existing.abstract = item.abstract;
    if ((!existing.venue || existing.venue === existing.sourceDomain) && item.venue) {
      existing.venue = item.venue;
    }
  }

  return { unique, duplicatesRemoved };
}

export function deduplicateFinalArticles(articles: ResearchArticle[]): {
  unique: ResearchArticle[];
  duplicatesRemoved: number;
} {
  const unique: ResearchArticle[] = [];
  let duplicatesRemoved = 0;

  for (const article of articles) {
    const existing = unique.find((u) => areSamePaper(u, article));
    if (!existing) {
      unique.push(article);
      continue;
    }

    duplicatesRemoved += 1;

    for (const src of article.sources) {
      if (!existing.sources.some((s) => s.domain === src.domain && s.articleUrl === src.articleUrl)) {
        existing.sources.push(src);
      }
    }

    // Prefer full_text over abstract-only
    if (existing.analysisBasis !== 'full_text' && article.analysisBasis === 'full_text') {
      existing.analysisBasis = 'full_text';
      existing.extractedPages = article.extractedPages;
      existing.extractedSections = article.extractedSections;
      existing.relevanceReasonFa = article.relevanceReasonFa;
    }
    if (!existing.pdfUrl && article.pdfUrl) existing.pdfUrl = article.pdfUrl;
    if (!existing.doi && article.doi) existing.doi = article.doi;
  }

  return { unique, duplicatesRemoved };
}
