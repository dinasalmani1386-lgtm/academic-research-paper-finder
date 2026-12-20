import type { ArticleLanguage, ArticleType, SearchSettings } from '../../shared/types.ts';

export interface RawCandidateArticle {
  title: string;
  authors: string[];
  year: number | null;
  doi: string | null;
  venue: string | null;
  sourceDomain: string;
  sourceName: string;
  articleUrl: string;
  pdfUrl: string | null;
  articleType: ArticleType;
  language: ArticleLanguage;
  abstract: string;
}

export interface ConnectorQuery {
  domain: string;
  label: string;
  englishQueries: string[];
  persianQueries: string[];
  settings: SearchSettings;
  limit: number;
}

export interface ConnectorResult {
  candidates: RawCandidateArticle[];
  warning?: string;
  methodUsed: string;
}

export function detectLanguageFromText(text: string): ArticleLanguage {
  if (!text) return 'other';
  const persianChars = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latinChars = (text.match(/[A-Za-z]/g) ?? []).length;
  if (persianChars >= 12 && persianChars >= latinChars * 0.25) return 'fa';
  if (latinChars >= 15) return 'en';
  if (persianChars > latinChars) return 'fa';
  return latinChars > 0 ? 'en' : 'other';
}

export function cleanText(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDoi(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const cleaned = doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim()
    .toLowerCase();
  if (!/^10\.\d{4,9}\/.+/.test(cleaned)) return null;
  return cleaned;
}

export function inferArticleTypeFromLabel(raw: string): ArticleType {
  const lower = raw.toLowerCase();
  if (lower.includes('review') || lower.includes('survey') || lower.includes('meta-analysis')) {
    return 'review';
  }
  if (lower.includes('case report') || lower.includes('case study') || lower.includes('case_study')) {
    return 'case_study';
  }
  if (
    lower.includes('conference') ||
    lower.includes('proceedings') ||
    lower.includes('symposium') ||
    lower.includes('workshop')
  ) {
    return 'conference';
  }
  if (lower.includes('preprint') || lower.includes('arxiv') || lower.includes('biorxiv') || lower.includes('medrxiv')) {
    return 'preprint';
  }
  if (lower.includes('journal') || lower.includes('article') || lower.includes('research')) {
    return 'journal';
  }
  return 'other';
}
