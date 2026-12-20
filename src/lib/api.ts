import type {
  AcademicSource,
  AppSettings,
  EvaluationCase,
  EvaluationReport,
  SearchLogEntry,
  SearchRecord,
  SearchRequest,
  SourceRunStatus,
  StrictnessLevel,
} from '../../shared/types.ts';

export interface SourceWithConnector extends AcademicSource {
  connectorLabel?: string;
}

export interface SearchHistorySummary {
  id: string;
  topicTitle: string;
  topicDescription: string;
  domains: string[];
  settings: SearchRecord['settings'];
  createdAt: string;
  finishedAt: string;
  articleCount: number;
  fullTextAnalyzedCount: number;
  abstractOnlyCount: number;
  rejectedCount: number;
  duplicatesRemoved: number;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `خطا در ارتباط با سرور (کد ${res.status})`);
  }
  return data;
}

export async function fetchSources(): Promise<SourceWithConnector[]> {
  const res = await fetch('/api/sources');
  const data = await parseJsonOrThrow<{ sources: SourceWithConnector[] }>(res);
  return data.sources;
}

export async function createSource(payload: {
  domain: string;
  label?: string;
  note?: string;
}): Promise<AcademicSource> {
  const res = await fetch('/api/sources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ source: AcademicSource }>(res);
  return data.source;
}

export async function patchSource(
  id: string,
  patch: Partial<Pick<AcademicSource, 'label' | 'enabled' | 'note'>>
): Promise<AcademicSource> {
  const res = await fetch(`/api/sources/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonOrThrow<{ source: AcademicSource }>(res);
  return data.source;
}

export async function removeSource(id: string): Promise<void> {
  const res = await fetch(`/api/sources/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow<{ deleted: boolean }>(res);
}

export async function validateDomainInput(domain: string): Promise<{
  valid: boolean;
  domain?: string;
  connector?: string;
  error?: string;
}> {
  const res = await fetch('/api/sources/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ domain }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch('/api/settings');
  const data = await parseJsonOrThrow<{ settings: AppSettings }>(res);
  return data.settings;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonOrThrow<{ settings: AppSettings }>(res);
  return data.settings;
}

export async function fetchSearchHistory(): Promise<SearchHistorySummary[]> {
  const res = await fetch('/api/searches');
  const data = await parseJsonOrThrow<{ searches: SearchHistorySummary[] }>(res);
  return data.searches;
}

export async function fetchSearchRecord(id: string): Promise<SearchRecord> {
  const res = await fetch(`/api/searches/${encodeURIComponent(id)}`);
  const data = await parseJsonOrThrow<{ search: SearchRecord }>(res);
  return data.search;
}

export async function removeSearchRecord(id: string): Promise<void> {
  const res = await fetch(`/api/searches/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJsonOrThrow<{ deleted: boolean }>(res);
}

export async function clearSearchHistory(): Promise<void> {
  const res = await fetch('/api/searches', { method: 'DELETE' });
  await parseJsonOrThrow<{ cleared: boolean }>(res);
}

export type StreamCallbacks = {
  onStage?: (message: string) => void;
  onConcepts?: (concepts: string[]) => void;
  onSource?: (status: SourceRunStatus) => void;
  onLog?: (entry: SearchLogEntry) => void;
  onDone?: (record: SearchRecord) => void;
  onError?: (message: string) => void;
};

export async function runStreamingSearch(
  request: SearchRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch('/api/search/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `خطا در شروع جست‌وجو (کد ${res.status})`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('پاسخ جریانی از سرور دریافت نشد.');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let receivedTerminalEvent = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Normalize CRLF so chunk splits work identically across proxies
      buffer = buffer.replace(/\r\n/g, '\n');

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() ?? '';

      for (const chunk of chunks) {
        const lines = chunk.split('\n');
        for (const rawLine of lines) {
          const line = rawLine.trim();
          // Skip empty lines and SSE keepalive comments (e.g. ": keepalive")
          if (!line || line.startsWith(':')) continue;
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const evt = JSON.parse(jsonStr) as
              | { type: 'stage'; message: string }
              | { type: 'concepts'; concepts: string[] }
              | { type: 'source'; status: SourceRunStatus }
              | { type: 'log'; entry: SearchLogEntry }
              | { type: 'done'; record: SearchRecord }
              | { type: 'error'; message: string };

            if (evt.type === 'stage') callbacks.onStage?.(evt.message);
            else if (evt.type === 'concepts') callbacks.onConcepts?.(evt.concepts);
            else if (evt.type === 'source') callbacks.onSource?.(evt.status);
            else if (evt.type === 'log') callbacks.onLog?.(evt.entry);
            else if (evt.type === 'done') {
              receivedTerminalEvent = true;
              callbacks.onDone?.(evt.record);
            } else if (evt.type === 'error') {
              receivedTerminalEvent = true;
              callbacks.onError?.(evt.message);
            }
          } catch {
            // Ignore malformed partial SSE frame
          }
        }
      }
    }

    if (!receivedTerminalEvent) {
      callbacks.onError?.(
        'ارتباط دریافت نتایج پیش از پایان جست‌وجو قطع شد. لطفاً مجدداً تلاش کنید یا تعداد منابع/نامزدها را کاهش دهید.'
      );
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw err;
    }
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('input stream') || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('load failed')) {
      callbacks.onError?.(
        'جریان دریافت اطلاعات از سرور قطع شد. لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.'
      );
      return;
    }
    throw err;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore release errors
    }
  }
}

export async function fetchEvaluations(): Promise<{
  benchmarkCases: EvaluationCase[];
  reports: EvaluationReport[];
}> {
  const res = await fetch('/api/evaluations');
  return parseJsonOrThrow(res);
}

export async function triggerEvaluationRun(strictness: StrictnessLevel): Promise<EvaluationReport> {
  const res = await fetch('/api/evaluations/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ strictness }),
  });
  const data = await parseJsonOrThrow<{ report: EvaluationReport }>(res);
  return data.report;
}

export function getExportUrl(searchId: string, format: 'xlsx' | 'csv'): string {
  return `/api/searches/${encodeURIComponent(searchId)}/export/${format}`;
}
