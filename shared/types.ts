export type ArticleLanguage = 'fa' | 'en' | 'other';
export type SearchLanguage = 'fa' | 'en' | 'both';
export type ArticleType = 'journal' | 'review' | 'conference' | 'case_study' | 'preprint' | 'other';
export type StrictnessLevel = 'balanced' | 'strict' | 'very_strict';
export type AnalysisBasis = 'full_text' | 'abstract';

export interface AcademicSource {
  id: string;
  domain: string;
  label: string;
  enabled: boolean;
  connectorType: 'arxiv' | 'pubmed' | 'europepmc' | 'openalex' | 'auto';
  note?: string;
  createdAt: string;
}

export interface SearchSettings {
  language: SearchLanguage;
  yearFrom: number | null;
  yearTo: number | null;
  articleTypes: ArticleType[];
  strictness: StrictnessLevel;
  maxCandidatesPerSource: number;
  tryFullTextPdf: boolean;
}

export interface SearchRequest {
  topicTitle: string;
  topicDescription: string;
  domains: string[];
  settings: SearchSettings;
}

export interface ArticleSourceRef {
  domain: string;
  name: string;
  articleUrl: string;
}

export interface ResearchArticle {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  doi: string | null;
  venue: string | null;
  sources: ArticleSourceRef[];
  articleUrl: string;
  pdfUrl: string | null;
  articleType: ArticleType;
  language: ArticleLanguage;
  abstract: string;
  analysisBasis: AnalysisBasis;
  extractedPages: number | null;
  extractedSections: string[];
  relevanceReasonFa: string;
  keyConcepts: string[];
  foundAt: string;
}

export type SourceRunState = 'pending' | 'running' | 'completed' | 'warning' | 'error';

export interface SourceRunStatus {
  domain: string;
  label: string;
  state: SourceRunState;
  stage: string;
  message: string;
  fetchedCount: number;
  acceptedCount: number;
  fullTextCount: number;
  error?: string;
}

export interface SearchLogEntry {
  timestamp: string;
  level: 'info' | 'warning' | 'error';
  source?: string;
  message: string;
}

export interface SearchRecord {
  id: string;
  topicTitle: string;
  topicDescription: string;
  domains: string[];
  settings: SearchSettings;
  createdAt: string;
  finishedAt: string;
  sourceStatuses: SourceRunStatus[];
  articles: ResearchArticle[];
  evaluatedCount: number;
  rejectedCount: number;
  duplicatesRemoved: number;
  fullTextAnalyzedCount: number;
  abstractOnlyCount: number;
  logs: SearchLogEntry[];
  expandedConcepts: string[];
}

export interface AppSettings {
  defaultStrictness: StrictnessLevel;
  defaultMaxCandidatesPerSource: number;
  defaultTryFullTextPdf: boolean;
  defaultLanguage: SearchLanguage;
}

export interface EvaluationCase {
  id: string;
  scenario: string;
  topicTitle: string;
  topicDescription: string;
  paperTitle: string;
  paperText: string;
  paperLanguage: ArticleLanguage;
  basis: AnalysisBasis;
  expectedRelevant: boolean;
}

export interface EvaluationCaseResult extends EvaluationCase {
  predictedRelevant: boolean;
  outcome: 'TP' | 'FP' | 'TN' | 'FN';
  reasonFa: string;
}

export interface EvaluationReport {
  id: string;
  ranAt: string;
  strictness: StrictnessLevel;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  cases: EvaluationCaseResult[];
}
