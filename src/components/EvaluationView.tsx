import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Play, XCircle } from 'lucide-react';
import type { EvaluationCase, EvaluationReport, StrictnessLevel } from '../../shared/types.ts';
import { STRICTNESS_LABELS, formatPersianDate } from '../lib/labels.ts';

interface EvaluationViewProps {
  benchmarkCases: EvaluationCase[];
  reports: EvaluationReport[];
  onRunEvaluation: (strictness: StrictnessLevel) => Promise<void>;
}

const OUTCOME_LABELS: Record<'TP' | 'FP' | 'TN' | 'FN', { text: string; className: string }> = {
  TP: { text: 'تشخیص درست مرتبط (TP)', className: 'text-emerald-700' },
  TN: { text: 'حذف درست نامرتبط (TN)', className: 'text-emerald-700' },
  FP: { text: 'خطای پذیرش نامرتبط (FP)', className: 'text-red-700' },
  FN: { text: 'خطای حذف مرتبط (FN)', className: 'text-amber-700' },
};

export function EvaluationView({
  benchmarkCases,
  reports,
  onRunEvaluation,
}: EvaluationViewProps) {
  const [strictness, setStrictness] = useState<StrictnessLevel>('strict');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latestReport = reports[0] ?? null;

  const handleRun = async () => {
    setError(null);
    setRunning(true);
    try {
      await onRunEvaluation(strictness);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'اجرای ارزیابی با خطا مواجه شد.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">آزمایشگاه ارزیابی دقت جست‌وجو</h1>
          <p className="mt-1.5 max-w-[68ch] text-sm leading-7 text-slate-600">
            برای سنجش واقعی کیفیت موتور تحلیل معنایی (و نه ادعای بدون پشتوانه)، می‌توانید مجموعه
            سناریوهای برچسب‌گذاری‌شده شامل موارد مرتبط مستقیم، واژگان هم‌معنی، ذكر صرف در مقدمه و مقایسه
            بین‌زبانی فارسی-انگلیسی را اجرا کرده و معیارهای Precision، Recall و F1 را محاسبه کنید.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <select
            value={strictness}
            onChange={(e) => setStrictness(e.target.value as StrictnessLevel)}
            aria-label="سطح سخت‌گیری ارزیابی"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
          >
            <option value="balanced">{STRICTNESS_LABELS.balanced.title}</option>
            <option value="strict">{STRICTNESS_LABELS.strict.title}</option>
            <option value="very_strict">{STRICTNESS_LABELS.very_strict.title}</option>
          </select>

          <button
            type="button"
            onClick={() => void handleRun()}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            {running ? 'در حال ارزیابی...' : 'اجرای آزمون ارزیابی'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Latest Report Metrics */}
      {latestReport ? (
        <section className="mb-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              آخرین گزارش ارزیابی: {formatPersianDate(latestReport.ranAt)} · سطح:{' '}
              {STRICTNESS_LABELS[latestReport.strictness].title}
            </span>
            <span className="tabular-nums">
              TP: {latestReport.tp} · TN: {latestReport.tn} · FP: {latestReport.fp} · FN:{' '}
              {latestReport.fn}
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
            <div className="px-6 py-5">
              <p className="text-xs text-slate-500">دقت (Precision — اولویت اصلی)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
                {(latestReport.precision * 100).toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">سهم مقالات پذیرفته‌شده که واقعاً مرتبط بودند</p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs text-slate-500">بازخوانی (Recall)</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
                {(latestReport.recall * 100).toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">سهم مقالات مرتبط واقعی که شناسایی شدند</p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs text-slate-500">معیار ترکیبی F1</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0F172A]">
                {(latestReport.f1 * 100).toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">میانگین همساز دقت و بازخوانی</p>
            </div>
          </div>

          {/* Case-by-case table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">سناریو</th>
                  <th className="px-4 py-3 font-semibold">عنوان مقاله آزمون</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">برچسب واقعی</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">تصمیم سیستم</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">نتیجه</th>
                  <th className="px-4 py-3 font-semibold">توضیح تحلیلی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {latestReport.cases.map((c) => {
                  const outcome = OUTCOME_LABELS[c.outcome];
                  const isCorrect = c.outcome === 'TP' || c.outcome === 'TN';
                  return (
                    <tr key={c.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-800 whitespace-nowrap">
                        {c.scenario}
                      </td>
                      <td className="px-4 py-3.5 text-xs leading-6 text-slate-700" dir={c.paperLanguage === 'en' ? 'ltr' : 'rtl'}>
                        {c.paperTitle}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        {c.expectedRelevant ? 'مرتبط' : 'نامرتبط'}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        {c.predictedRelevant ? 'پذیرفته' : 'ردشده'}
                      </td>
                      <td className={`px-4 py-3.5 text-xs font-medium whitespace-nowrap ${outcome.className}`}>
                        <span className="inline-flex items-center gap-1">
                          {isCorrect ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {outcome.text}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs leading-6 text-slate-600">{c.reasonFa}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="mb-8 rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            هنوز آزمون ارزیابی اجرا نشده است. برای محاسبه Precision، Recall و F1 واقعی دکمه «اجرای آزمون ارزیابی» را بزنید.
          </p>
        </div>
      )}

      {/* Benchmark Reference List */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-[#0F172A]">
          مجموعه سناریوهای آزمون ({benchmarkCases.length} مورد برچسب‌گذاری‌شده)
        </h2>
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {benchmarkCases.map((c, idx) => (
            <div key={c.id} className="px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  {idx + 1}. {c.scenario}
                </span>
                <span className={c.expectedRelevant ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                  انتظار: {c.expectedRelevant ? 'باید پذیرفته شود' : 'باید رد شود'}
                </span>
              </div>
              <p className="mt-1 text-slate-600">موضوع: {c.topicTitle}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
