import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicSource,
  AppSettings,
  EvaluationReport,
  SearchRecord,
} from '../shared/types.ts';

interface DatabaseSchema {
  sources: AcademicSource[];
  searches: SearchRecord[];
  settings: AppSettings;
  evaluations: EvaluationReport[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'research_store.json');

// Verify path stays strictly inside DATA_DIR
if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database file path.');
}

const DEFAULT_SOURCES: AcademicSource[] = [
  {
    id: 'src-arxiv',
    domain: 'arxiv.org',
    label: 'arXiv',
    enabled: true,
    connectorType: 'arxiv',
    note: 'دسترسی آزاد و مستقیم به مقالات و فایل‌های PDF علوم رایانه، هوش مصنوعی، فیزیک و ریاضیات.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-pubmed',
    domain: 'pubmed.ncbi.nlm.nih.gov',
    label: 'PubMed',
    enabled: true,
    connectorType: 'pubmed',
    note: 'پایگاه معتبر علوم پزشکی و زیست‌پزشکی؛ PDFهای آزاد از طریق PubMed Central دریافت می‌شوند.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-europepmc',
    domain: 'europepmc.org',
    label: 'Europe PMC',
    enabled: true,
    connectorType: 'europepmc',
    note: 'مخزن مقالات علمی با دسترسی آزاد و لینک مستقیم PDF برای مقالات Open Access.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-ieee',
    domain: 'ieeexplore.ieee.org',
    label: 'IEEE Xplore',
    enabled: true,
    connectorType: 'openalex',
    note: 'جست‌وجو از طریق نمایه آزاد OpenAlex با پیشوند DOI ناشر IEEE؛ فایل PDF اغلب نیازمند اشتراک دانشگاهی است.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-springer',
    domain: 'springer.com',
    label: 'Springer',
    enabled: true,
    connectorType: 'openalex',
    note: 'جست‌وجو از طریق نمایه آزاد OpenAlex با پیشوند DOI ناشر Springer.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-sciencedirect',
    domain: 'sciencedirect.com',
    label: 'ScienceDirect',
    enabled: false,
    connectorType: 'openalex',
    note: 'جست‌وجوی فراداده مقالات Elsevier از طریق نمایه آزاد OpenAlex؛ متن کامل اکثراً اشتراکی است.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'src-sid',
    domain: 'sid.ir',
    label: 'SID (مقالات فارسی)',
    enabled: false,
    connectorType: 'openalex',
    note: 'جست‌وجوی مقالات فارسی نمایه‌شده در پایگاه‌های آزاد علمی.',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const DEFAULT_SETTINGS: AppSettings = {
  defaultStrictness: 'strict',
  defaultMaxCandidatesPerSource: 10,
  defaultTryFullTextPdf: true,
  defaultLanguage: 'both',
};

function createInitialDb(): DatabaseSchema {
  return {
    sources: DEFAULT_SOURCES,
    searches: [],
    settings: DEFAULT_SETTINGS,
    evaluations: [],
  };
}

let dbCache: DatabaseSchema | null = null;

function ensureDbLoaded(): DatabaseSchema {
  if (dbCache) return dbCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    persistDb(initial);
    dbCache = initial;
    return dbCache;
  }
  try {
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(content) as Partial<DatabaseSchema>;
    dbCache = {
      sources: Array.isArray(parsed.sources) && parsed.sources.length > 0 ? parsed.sources : DEFAULT_SOURCES,
      searches: Array.isArray(parsed.searches) ? parsed.searches : [],
      settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : DEFAULT_SETTINGS,
      evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
    };
    return dbCache;
  } catch {
    const initial = createInitialDb();
    persistDb(initial);
    dbCache = initial;
    return dbCache;
  }
}

function persistDb(data: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `research_store.${Date.now()}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp file path.');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function getSources(): AcademicSource[] {
  return [...ensureDbLoaded().sources];
}

export function addSource(source: AcademicSource): AcademicSource {
  const db = ensureDbLoaded();
  db.sources.push(source);
  persistDb(db);
  return source;
}

export function updateSource(id: string, patch: Partial<Pick<AcademicSource, 'label' | 'enabled' | 'note'>>): AcademicSource | null {
  const db = ensureDbLoaded();
  const idx = db.sources.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  db.sources[idx] = { ...db.sources[idx], ...patch };
  persistDb(db);
  return db.sources[idx];
}

export function deleteSource(id: string): boolean {
  const db = ensureDbLoaded();
  const prevLen = db.sources.length;
  db.sources = db.sources.filter((s) => s.id !== id);
  if (db.sources.length === prevLen) return false;
  persistDb(db);
  return true;
}

export function getSearches(): SearchRecord[] {
  return [...ensureDbLoaded().searches].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getSearchById(id: string): SearchRecord | null {
  return ensureDbLoaded().searches.find((s) => s.id === id) ?? null;
}

export function saveSearch(record: SearchRecord): SearchRecord {
  const db = ensureDbLoaded();
  db.searches = [record, ...db.searches.filter((s) => s.id !== record.id)];
  persistDb(db);
  return record;
}

export function deleteSearch(id: string): boolean {
  const db = ensureDbLoaded();
  const prevLen = db.searches.length;
  db.searches = db.searches.filter((s) => s.id !== id);
  if (db.searches.length === prevLen) return false;
  persistDb(db);
  return true;
}

export function clearAllSearches(): void {
  const db = ensureDbLoaded();
  db.searches = [];
  persistDb(db);
}

export function getSettings(): AppSettings {
  return { ...ensureDbLoaded().settings };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const db = ensureDbLoaded();
  db.settings = { ...db.settings, ...patch };
  persistDb(db);
  return { ...db.settings };
}

export function getEvaluations(): EvaluationReport[] {
  return [...ensureDbLoaded().evaluations].sort(
    (a, b) => new Date(b.ranAt).getTime() - new Date(a.ranAt).getTime()
  );
}

export function saveEvaluation(report: EvaluationReport): EvaluationReport {
  const db = ensureDbLoaded();
  db.evaluations = [report, ...db.evaluations.slice(0, 19)];
  persistDb(db);
  return report;
}
