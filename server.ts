import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import { resolveConnectorName } from './server/connectors/index.ts';
import { BENCHMARK_EVALUATION_CASES, runQualityEvaluation } from './server/evaluator.ts';
import { generateCsvString, generateExcelBuffer } from './server/exportManager.ts';
import { executeResearchSearch } from './server/searchOrchestrator.ts';
import { normalizeDomain } from './server/security.ts';
import { getConfiguredModelName, isGeminiApiKeyConfigured } from './server/semanticEngine.ts';
import {
  addSource,
  clearAllSearches,
  deleteSearch,
  deleteSource,
  getEvaluations,
  getSearchById,
  getSearches,
  getSettings,
  getSources,
  saveEvaluation,
  updateSettings,
  updateSource,
} from './server/storage.ts';

function loadEnvFiles(): void {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateDirs = Array.from(new Set([currentDir, process.cwd()]));
  const fileNames = ['.env', '.env.local'];

  for (const dir of candidateDirs) {
    for (const fileName of fileNames) {
      const envPath = path.resolve(dir, fileName);
      if (!fs.existsSync(envPath)) continue;
      try {
        // Strip UTF-8 BOM (often added by Windows Notepad) so GEMINI_API_KEY is parsed cleanly
        const raw = fs.readFileSync(envPath, 'utf-8').replace(/^\uFEFF/, '');
        const parsed = dotenv.parse(raw);
        for (const [rawKey, rawValue] of Object.entries(parsed)) {
          const key = rawKey.replace(/^\uFEFF/, '').trim();
          if (!key) continue;
          // Preserve real environment variables injected by hosting platforms or shell
          if (process.env[key] === undefined || process.env[key]?.trim() === '') {
            process.env[key] = rawValue.trim();
          }
        }
      } catch {
        // Ignore unreadable env file
      }
    }
  }
}

loadEnvFiles();

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check (never exposes any secret values)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: isGeminiApiKeyConfigured(),
    model: getConfiguredModelName(),
  });
});

// Sources CRUD
app.get('/api/sources', (_req, res) => {
  const sources = getSources().map((s) => ({
    ...s,
    connectorLabel: resolveConnectorName(s.domain),
  }));
  res.json({ sources });
});

const addSourceSchema = z.object({
  domain: z.string().min(3).max(255),
  label: z.string().min(1).max(100).optional(),
  note: z.string().max(400).optional(),
});

app.post('/api/sources', (req, res) => {
  const parsed = addSourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'اطلاعات دامنه نامعتبر است.' });
    return;
  }

  const normalized = normalizeDomain(parsed.data.domain);
  if (!normalized) {
    res.status(400).json({ error: 'لطفاً یک دامنه علمی معتبر مانند arxiv.org یا springer.com وارد کنید.' });
    return;
  }

  const existing = getSources().find((s) => s.domain.toLowerCase() === normalized);
  if (existing) {
    res.status(409).json({ error: 'این دامنه قبلاً در فهرست منابع ثبت شده است.' });
    return;
  }

  const created = addSource({
    id: `src-${randomUUID()}`,
    domain: normalized,
    label: parsed.data.label?.trim() || normalized,
    enabled: true,
    connectorType: 'auto',
    note: parsed.data.note?.trim() || `منبع سفارشی متصل‌شده از طریق ${resolveConnectorName(normalized)}.`,
    createdAt: new Date().toISOString(),
  });

  res.status(201).json({ source: created });
});

const updateSourceSchema = z.object({
  label: z.string().min(1).max(100).optional(),
  enabled: z.boolean().optional(),
  note: z.string().max(400).optional(),
});

app.patch('/api/sources/:id', (req, res) => {
  const parsed = updateSourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'مقادیر ارسالی نامعتبر است.' });
    return;
  }
  const updated = updateSource(req.params.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'منبع موردنظر یافت نشد.' });
    return;
  }
  res.json({ source: updated });
});

app.delete('/api/sources/:id', (req, res) => {
  const ok = deleteSource(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'منبع موردنظر یافت نشد.' });
    return;
  }
  res.json({ deleted: true });
});

// Domain validation endpoint
app.post('/api/sources/validate', (req, res) => {
  const raw = typeof req.body?.domain === 'string' ? req.body.domain : '';
  const normalized = normalizeDomain(raw);
  if (!normalized) {
    res.json({ valid: false, error: 'فرمت دامنه معتبر نیست (مثال: arxiv.org).' });
    return;
  }
  res.json({
    valid: true,
    domain: normalized,
    connector: resolveConnectorName(normalized),
  });
});

// Settings
app.get('/api/settings', (_req, res) => {
  res.json({ settings: getSettings() });
});

const settingsSchema = z.object({
  defaultStrictness: z.enum(['balanced', 'strict', 'very_strict']).optional(),
  defaultMaxCandidatesPerSource: z.number().int().min(5).max(20).optional(),
  defaultTryFullTextPdf: z.boolean().optional(),
  defaultLanguage: z.enum(['fa', 'en', 'both']).optional(),
});

app.patch('/api/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تنظیمات واردشده نامعتبر است.' });
    return;
  }
  res.json({ settings: updateSettings(parsed.data) });
});

// Search History
app.get('/api/searches', (_req, res) => {
  const list = getSearches().map((s) => ({
    id: s.id,
    topicTitle: s.topicTitle,
    topicDescription: s.topicDescription,
    domains: s.domains,
    settings: s.settings,
    createdAt: s.createdAt,
    finishedAt: s.finishedAt,
    articleCount: s.articles.length,
    fullTextAnalyzedCount: s.fullTextAnalyzedCount,
    abstractOnlyCount: s.abstractOnlyCount,
    rejectedCount: s.rejectedCount,
    duplicatesRemoved: s.duplicatesRemoved,
  }));
  res.json({ searches: list });
});

app.get('/api/searches/:id', (req, res) => {
  const found = getSearchById(req.params.id);
  if (!found) {
    res.status(404).json({ error: 'سابقه جست‌وجو یافت نشد.' });
    return;
  }
  res.json({ search: found });
});

app.delete('/api/searches/:id', (req, res) => {
  const ok = deleteSearch(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'سابقه جست‌وجو یافت نشد.' });
    return;
  }
  res.json({ deleted: true });
});

app.delete('/api/searches', (_req, res) => {
  clearAllSearches();
  res.json({ cleared: true });
});

// Streaming Search Execution (SSE)
const searchRequestSchema = z.object({
  topicTitle: z.string().min(3, 'عنوان پژوهش باید حداقل ۳ نویسه باشد.').max(300),
  topicDescription: z.string().min(10, 'توضیحات تکمیلی موضوع پژوهش الزامی است.').max(2000),
  domains: z.array(z.string().min(3).max(255)).min(1, 'حداقل یک منبع علمی انتخاب کنید.').max(12),
  settings: z.object({
    language: z.enum(['fa', 'en', 'both']),
    yearFrom: z.number().int().min(1950).max(2030).nullable(),
    yearTo: z.number().int().min(1950).max(2030).nullable(),
    articleTypes: z.array(z.enum(['journal', 'review', 'conference', 'case_study', 'preprint', 'other'])),
    strictness: z.enum(['balanced', 'strict', 'very_strict']),
    maxCandidatesPerSource: z.number().int().min(5).max(20),
    tryFullTextPdf: z.boolean(),
  }),
});

app.post('/api/search/stream', async (req, res) => {
  const parsed = searchRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'ورودی جست‌وجو معتبر نیست.';
    res.status(400).json({ error: firstIssue });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const safeWrite = (chunk: string) => {
    if (clientClosed || res.writableEnded || res.destroyed) return;
    try {
      res.write(chunk);
    } catch {
      clientClosed = true;
    }
  };

  const sendEvent = (payload: unknown) => {
    safeWrite(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // Send immediate comment and periodic keepalives so proxies never drop idle streams
  safeWrite(': stream-opened\n\n');
  const heartbeat = setInterval(() => {
    safeWrite(': keepalive\n\n');
  }, 5000);

  try {
    await executeResearchSearch(parsed.data, sendEvent);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'خطای داخلی در اجرای جست‌وجو رخ داد.';
    sendEvent({ type: 'error', message });
  } finally {
    clearInterval(heartbeat);
    if (!clientClosed && !res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
});

// Export XLSX & CSV
app.get('/api/searches/:id/export/:format', async (req, res) => {
  const record = getSearchById(req.params.id);
  if (!record) {
    res.status(404).json({ error: 'سابقه جست‌وجو یافت نشد.' });
    return;
  }

  const format = req.params.format.toLowerCase();
  const safeBaseName = `pazhouhesh-${record.id.slice(0, 8)}`;

  try {
    if (format === 'xlsx') {
      const buffer = await generateExcelBuffer(record);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}.xlsx"`);
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = generateCsvString(record);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}.csv"`);
      res.send(csv);
      return;
    }

    res.status(400).json({ error: 'قالب خروجی پشتیبانی نمی‌شود. فقط xlsx یا csv مجاز است.' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطا در تولید فایل خروجی.' });
  }
});

// Quality Evaluation Lab (Precision / Recall / F1)
app.get('/api/evaluations', (_req, res) => {
  res.json({
    benchmarkCases: BENCHMARK_EVALUATION_CASES,
    reports: getEvaluations(),
  });
});

const runEvalSchema = z.object({
  strictness: z.enum(['balanced', 'strict', 'very_strict']).default('strict'),
});

app.post('/api/evaluations/run', async (req, res) => {
  const parsed = runEvalSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'تنظیم سطح سخت‌گیری نامعتبر است.' });
    return;
  }
  try {
    const report = await runQualityEvaluation(parsed.data.strictness);
    saveEvaluation(report);
    res.json({ report });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در اجرای ارزیابی کیفیت جست‌وجو.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const PORT = Number(process.env.PORT ?? 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // HMR is disabled in this environment; keep all @vite/client exports working
    // without attempting a dead WebSocket connection on port 24678.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const patched = transformed.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in middleware mode */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const keyState = isGeminiApiKeyConfigured()
      ? `configured (model: ${getConfiguredModelName()})`
      : 'MISSING (set GEMINI_API_KEY in .env or environment variables)';
    console.log(`Academic Research Finder server listening on http://localhost:${PORT}`);
    console.log(`Gemini API key status: ${keyState}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
