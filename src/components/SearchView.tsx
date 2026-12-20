import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ArticleType,
  SearchLanguage,
  SearchLogEntry,
  SearchRecord,
  SourceRunStatus,
  StrictnessLevel,
} from '../../shared/types.ts';
import {
  runStreamingSearch,
  validateDomainInput,
  type SourceWithConnector,
} from '../lib/api.ts';
import {
  ARTICLE_TYPE_LABELS,
  SEARCH_LANGUAGE_LABELS,
  SOURCE_STATE_LABELS,
  STRICTNESS_LABELS,
} from '../lib/labels.ts';

interface SearchViewProps {
  sources: SourceWithConnector[];
  defaultSettings: AppSettings;
  onSearchComplete: (record: SearchRecord) => void;
}

const ALL_ARTICLE_TYPES: ArticleType[] = [
  'journal',
  'review',
  'conference',
  'case_study',
  'preprint',
];

export function SearchView({ sources, defaultSettings, onSearchComplete }: SearchViewProps) {
  const [selectedDomains, setSelectedDomains] = useState<string[]>([]);
  const [customDomain, setCustomDomain] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);
  const [validatingDomain, setValidatingDomain] = useState(false);

  const [topicTitle, setTopicTitle] = useState('');
  const [topicDescription, setTopicDescription] = useState('');

  const [language, setLanguage] = useState<SearchLanguage>(defaultSettings.defaultLanguage);
  const [yearFrom, setYearFrom] = useState<string>('');
  const [yearTo, setYearTo] = useState<string>('');
  const [articleTypes, setArticleTypes] = useState<ArticleType[]>([
    'journal',
    'review',
    'conference',
    'case_study',
    'preprint',
  ]);
  const [strictness, setStrictness] = useState<StrictnessLevel>(defaultSettings.defaultStrictness);
  const [maxCandidatesPerSource, setMaxCandidatesPerSource] = useState<number>(
    defaultSettings.defaultMaxCandidatesPerSource
  );
  const [tryFullTextPdf, setTryFullTextPdf] = useState<boolean>(
    defaultSettings.defaultTryFullTextPdf
  );

  // Live run state
  const [isRunning, setIsRunning] = useState(false);
  const [currentStage, setCurrentStage] = useState('');
  const [expandedConcepts, setExpandedConcepts] = useState<string[]>([]);
  const [sourceStatuses, setSourceStatuses] = useState<SourceRunStatus[]>([]);
  const [logs, setLogs] = useState<SearchLogEntry[]>([]);
  const [runError, setRunError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSelectedDomains(sources.filter((s) => s.enabled).map((s) => s.domain));
  }, [sources]);

  useEffect(() => {
    setLanguage(defaultSettings.defaultLanguage);
    setStrictness(defaultSettings.defaultStrictness);
    setMaxCandidatesPerSource(defaultSettings.defaultMaxCandidatesPerSource);
    setTryFullTextPdf(defaultSettings.defaultTryFullTextPdf);
  }, [defaultSettings]);

  const toggleDomain = (domain: string) => {
    setSelectedDomains((prev) =>
      prev.includes(domain) ? prev.filter((d) => d !== domain) : [...prev, domain]
    );
  };

  const handleAddCustomDomain = async () => {
    const raw = customDomain.trim();
    if (!raw) return;
    setDomainError(null);
    setValidatingDomain(true);
    try {
      const check = await validateDomainInput(raw);
      if (!check.valid || !check.domain) {
        setDomainError(check.error || 'دامنه واردشده معتبر نیست.');
        return;
      }
      if (!selectedDomains.includes(check.domain)) {
        setSelectedDomains((prev) => [...prev, check.domain!]);
      }
      setCustomDomain('');
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'خطا در اعتبارسنجی دامنه.');
    } finally {
      setValidatingDomain(false);
    }
  };

  const toggleArticleType = (type: ArticleType) => {
    setArticleTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleLoadSample = () => {
    setTopicTitle('Application of Deep Learning in Medical Image Processing');
    setTopicDescription(
      'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.'
    );
  };

  const handleCancelRun = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
    setCurrentStage('جست‌وجو توسط کاربر متوقف شد.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunError(null);

    if (selectedDomains.length === 0) {
      setRunError('لطفاً حداقل یک دامنه علمی معتبر برای جست‌وجو انتخاب یا اضافه کنید.');
      return;
    }
    if (topicTitle.trim().length < 3) {
      setRunError('لطفاً عنوان موضوع پژوهش را وارد کنید.');
      return;
    }
    if (topicDescription.trim().length < 10) {
      setRunError('لطفاً توضیحات تکمیلی دقیقی درباره موضوع پژوهش بنویسید تا تحلیل معنایی با دقت بالا انجام شود.');
      return;
    }

    const parsedFrom = yearFrom.trim() ? Number(yearFrom.trim()) : null;
    const parsedTo = yearTo.trim() ? Number(yearTo.trim()) : null;
    if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
      setRunError('سال شروع نباید از سال پایان بزرگ‌تر باشد.');
      return;
    }

    setIsRunning(true);
    setCurrentStage('در حال آماده‌سازی درخواست جست‌وجو...');
    setExpandedConcepts([]);
    setSourceStatuses([]);
    setLogs([]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await runStreamingSearch(
        {
          topicTitle: topicTitle.trim(),
          topicDescription: topicDescription.trim(),
          domains: selectedDomains,
          settings: {
            language,
            yearFrom: parsedFrom && Number.isFinite(parsedFrom) ? parsedFrom : null,
            yearTo: parsedTo && Number.isFinite(parsedTo) ? parsedTo : null,
            articleTypes,
            strictness,
            maxCandidatesPerSource,
            tryFullTextPdf,
          },
        },
        {
          onStage: (msg) => setCurrentStage(msg),
          onConcepts: (concepts) => setExpandedConcepts(concepts),
          onSource: (status) => {
            setSourceStatuses((prev) => {
              const idx = prev.findIndex((s) => s.domain === status.domain);
              if (idx === -1) return [...prev, status];
              const next = [...prev];
              next[idx] = status;
              return next;
            });
          },
          onLog: (entry) => setLogs((prev) => [...prev.slice(-39), entry]),
          onError: (msg) => {
            setRunError(msg);
            setIsRunning(false);
          },
          onDone: (record) => {
            setIsRunning(false);
            onSearchComplete(record);
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setRunError(err instanceof Error ? err.message : 'خطا در اجرای جست‌وجو.');
      }
      setIsRunning(false);
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-10">
      <div className="mb-8 border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-[#0F172A]">جست‌وجوی هوشمند مقالات علمی</h1>
        <p className="mt-2 text-sm text-slate-600">
          در هر نوبت یک موضوع پژوهش تعریف کنید تا تمام منابع علمی انتخاب‌شده با تحلیل معنایی دقیق بررسی شوند.
        </p>
      </div>

      {runError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <p>{runError}</p>
        </div>
      )}

      {!isRunning ? (
        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Step 1: Sources */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">۱. معرفی منابع علمی</h2>
                <p className="mt-1 text-xs text-slate-500">
                  تنها نام دامنه کافی است؛ نیازی به وارد کردن آدرس پیچیده مقالات نیست.
                </p>
              </div>
              <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                {selectedDomains.length} منبع انتخاب‌شده
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sources.map((src) => {
                const checked = selectedDomains.includes(src.domain);
                return (
                  <label
                    key={src.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors ${
                      checked
                        ? 'border-[#1E3A5F] bg-[#1E3A5F]/[0.04]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDomain(src.domain)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-[#0F172A]">{src.label}</span>
                      <span className="block truncate font-mono text-xs text-slate-500" dir="ltr">
                        {src.domain}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Ad-hoc custom domains added in current session */}
            {selectedDomains.filter((d) => !sources.some((s) => s.domain === d)).length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-700">
                <span className="text-slate-500">دامنه‌های اضافه‌شده برای این جست‌وجو:</span>
                {selectedDomains
                  .filter((d) => !sources.some((s) => s.domain === d))
                  .map((domain) => (
                    <span
                      key={domain}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono"
                      dir="ltr"
                    >
                      {domain}
                      <button
                        type="button"
                        onClick={() => toggleDomain(domain)}
                        aria-label={`حذف ${domain}`}
                        className="text-slate-500 hover:text-red-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddCustomDomain();
                  }
                }}
                placeholder="مثال: nature.com یا mdpi.com"
                dir="ltr"
                className="flex-1 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-left font-mono text-sm text-[#0F172A] placeholder:text-right placeholder:font-sans placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleAddCustomDomain()}
                disabled={validatingDomain || !customDomain.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {validatingDomain ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                افزودن دامنه
              </button>
            </div>
            {domainError && <p className="mt-2 text-xs text-red-700">{domainError}</p>}
          </section>

          {/* Step 2: Single Research Topic */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">۲. معرفی موضوع پژوهش</h2>
                <p className="mt-1 text-xs text-slate-500">
                  موضوع را به فارسی یا انگلیسی وارد کنید؛ سامانه مقایسه معنایی دوزبانه انجام می‌دهد.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                درج موضوع نمونه
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="topic-title" className="mb-1.5 block text-sm font-medium text-slate-800">
                  عنوان موضوع پژوهش
                </label>
                <input
                  id="topic-title"
                  type="text"
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="مثال: Application of Deep Learning in Medical Image Processing"
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="topic-desc" className="mb-1.5 block text-sm font-medium text-slate-800">
                  توضیحات تکمیلی و محدوده علمی
                </label>
                <textarea
                  id="topic-desc"
                  required
                  rows={4}
                  value={topicDescription}
                  onChange={(e) => setTopicDescription(e.target.value)}
                  placeholder="به‌طور دقیق مشخص کنید مقالات مرتبط باید چه مسئله، روش تحقیق یا کاربردی را پوشش دهند تا موارد ظاهراً مشابه ولی نامرتبط حذف شوند."
                  className="w-full resize-y rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-7 text-[#0F172A] placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Step 3: Search Settings */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="mb-5 text-base font-semibold text-[#0F172A]">۳. تنظیمات و فیلترهای جست‌وجو</h2>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-800">زبان مقالات</label>
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
                  {(['both', 'en', 'fa'] as SearchLanguage[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setLanguage(opt)}
                      className={`flex-1 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                        language === opt
                          ? 'bg-white text-[#1E3A5F] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {SEARCH_LANGUAGE_LABELS[opt]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-800">
                  بازه سال انتشار (میلادی — اختیاری)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={1950}
                    max={2030}
                    value={yearFrom}
                    onChange={(e) => setYearFrom(e.target.value)}
                    placeholder="از سال (مثلاً 2020)"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1950}
                    max={2030}
                    value={yearTo}
                    onChange={(e) => setYearTo(e.target.value)}
                    placeholder="تا سال (مثلاً 2026)"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums placeholder:text-slate-400 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-800">نوع مقالات مجاز</label>
                <div className="flex flex-wrap gap-2">
                  {ALL_ARTICLE_TYPES.map((type) => {
                    const active = articleTypes.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleArticleType(type)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {ARTICLE_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-800">
                  سخت‌گیری تحلیل معنایی محتوا
                </label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(['balanced', 'strict', 'very_strict'] as StrictnessLevel[]).map((level) => {
                    const info = STRICTNESS_LABELS[level];
                    const active = strictness === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setStrictness(level)}
                        className={`rounded-md border p-3.5 text-right transition-colors ${
                          active
                            ? 'border-[#1E3A5F] bg-[#1E3A5F]/[0.04]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <p className={`text-sm font-semibold ${active ? 'text-[#1E3A5F]' : 'text-[#0F172A]'}`}>
                          {info.title}
                        </p>
                        <p className="mt-1.5 text-xs leading-6 text-slate-600">{info.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center md:col-span-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={tryFullTextPdf}
                    onChange={(e) => setTryFullTextPdf(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
                  />
                  دریافت و تحلیل متن کامل فایل‌های PDF رایگان (در صورت دسترسی آزاد)
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-600">
                  سقف نامزدها از هر منبع:
                  <select
                    value={maxCandidatesPerSource}
                    onChange={(e) => setMaxCandidatesPerSource(Number(e.target.value))}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums focus:border-[#1E3A5F] focus:outline-none"
                  >
                    <option value={6}>۶</option>
                    <option value={10}>۱۰</option>
                    <option value={14}>۱۴</option>
                    <option value={18}>۱۸</option>
                  </select>
                </label>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              اگر مقاله‌ای ارتباط علمی واقعی نداشته باشد، برای پر کردن فهرست نمایش داده نمی‌شود.
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-7 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              شروع جست‌وجو و تحلیل محتوا
            </button>
          </div>
        </form>
      ) : (
        /* Live Progress Panel */
        <section className="space-y-6 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">{currentStage}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{topicTitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelRun}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              توقف جست‌وجو
            </button>
          </div>

          {expandedConcepts.length > 0 && (
            <div className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">مفاهیم هم‌ارز شناسایی‌شده: </span>
              <span>{expandedConcepts.join(' · ')}</span>
            </div>
          )}

          {/* Per-source live table */}
          <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
            {sourceStatuses.map((status) => (
              <div
                key={status.domain}
                className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {status.state === 'completed' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    )}
                    {status.state === 'running' && (
                      <Loader2 className="h-4 w-4 animate-spin text-[#1E3A5F]" aria-hidden="true" />
                    )}
                    {status.state === 'error' && (
                      <AlertCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
                    )}
                    {status.state === 'warning' && (
                      <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    )}
                    <span className="text-sm font-medium text-[#0F172A]">{status.label}</span>
                    <span className="font-mono text-xs text-slate-400" dir="ltr">
                      {status.domain}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{status.message}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500 tabular-nums">
                  <span>{SOURCE_STATE_LABELS[status.state]}</span>
                  {status.fetchedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>استخراج‌شده: {status.fetchedCount}</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Execution log */}
          {logs.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-600">گزارش اجرای مراحل</h3>
              <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-700">
                {logs.map((entry, idx) => (
                  <p
                    key={idx}
                    className={
                      entry.level === 'error'
                        ? 'text-red-700'
                        : entry.level === 'warning'
                          ? 'text-amber-800'
                          : 'text-slate-700'
                    }
                  >
                    {entry.source ? `[${entry.source}] ` : ''}
                    {entry.message}
                  </p>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
