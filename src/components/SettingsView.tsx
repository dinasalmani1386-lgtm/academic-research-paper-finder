import { useState } from 'react';
import { Check } from 'lucide-react';
import type { AppSettings, SearchLanguage, StrictnessLevel } from '../../shared/types.ts';
import { SEARCH_LANGUAGE_LABELS, STRICTNESS_LABELS } from '../lib/labels.ts';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export function SettingsView({ settings, onSaveSettings }: SettingsViewProps) {
  const [defaultLanguage, setDefaultLanguage] = useState<SearchLanguage>(settings.defaultLanguage);
  const [defaultStrictness, setDefaultStrictness] = useState<StrictnessLevel>(
    settings.defaultStrictness
  );
  const [defaultMaxCandidatesPerSource, setDefaultMaxCandidatesPerSource] = useState<number>(
    settings.defaultMaxCandidatesPerSource
  );
  const [defaultTryFullTextPdf, setDefaultTryFullTextPdf] = useState<boolean>(
    settings.defaultTryFullTextPdf
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        defaultLanguage,
        defaultStrictness,
        defaultMaxCandidatesPerSource,
        defaultTryFullTextPdf,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[900px] px-6 py-10">
      <div className="mb-8 border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-[#0F172A]">تنظیمات پیش‌فرض</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          مقادیر پیش‌فرض فرم جست‌وجو و نحوه تحلیل اسناد علمی را تنظیم کنید.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 rounded-lg border border-slate-200 bg-white p-6">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-800">
            زبان پیش‌فرض مقالات
          </label>
          <div className="flex max-w-md items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['both', 'en', 'fa'] as SearchLanguage[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setDefaultLanguage(opt)}
                className={`flex-1 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  defaultLanguage === opt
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
            سطح سخت‌گیری پیش‌فرض تحلیل معنایی
          </label>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(['balanced', 'strict', 'very_strict'] as StrictnessLevel[]).map((level) => {
              const active = defaultStrictness === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDefaultStrictness(level)}
                  className={`rounded-md border p-3.5 text-right transition-colors ${
                    active
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/[0.04]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <p className={`text-sm font-semibold ${active ? 'text-[#1E3A5F]' : 'text-[#0F172A]'}`}>
                    {STRICTNESS_LABELS[level].title}
                  </p>
                  <p className="mt-1 text-xs leading-6 text-slate-600">
                    {STRICTNESS_LABELS[level].desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={defaultTryFullTextPdf}
              onChange={(e) => setDefaultTryFullTextPdf(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
            />
            تلاش پیش‌فرض برای دریافت و تحلیل متن کامل PDFهای رایگان
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            سقف نامزدها در هر منبع:
            <select
              value={defaultMaxCandidatesPerSource}
              onChange={(e) => setDefaultMaxCandidatesPerSource(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-[#1E3A5F] focus:outline-none"
            >
              <option value={6}>۶</option>
              <option value={10}>۱۰</option>
              <option value={14}>۱۴</option>
              <option value={18}>۱۸</option>
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-5">
          <div className="text-xs text-emerald-700">
            {savedNotice && (
              <span className="inline-flex items-center gap-1">
                <Check className="h-4 w-4" aria-hidden="true" />
                تنظیمات با موفقیت ذخیره شد.
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-[#1E3A5F] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-50"
          >
            {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
          </button>
        </div>
      </form>

      {/* Honest Architecture & Access Note */}
      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6 text-sm leading-7 text-slate-600">
        <h2 className="mb-2.5 text-base font-semibold text-[#0F172A]">درباره منابع و محدودیت‌های دسترسی</h2>
        <p>
          این سامانه برای دریافت فراداده و فایل‌های PDF آزاد منحصراً از رابط‌های عمومی و رایگان علمی
          (arXiv Atom API، NCBI PubMed E-utilities، Europe PMC REST API، OpenAlex و Crossref) استفاده
          می‌کند و هیچ محدودیت احراز هویت یا CAPTCHA را دور نمی‌زند.
        </p>
        <p className="mt-2.5">
          برای ناشران اشتراکی مانند IEEE Xplore، Springer و ScienceDirect، اطلاعات و چکیده از نمایه‌های
          آزاد علمی بازیابی می‌شوند؛ در صورتی که نسخه متن‌باز (Open Access) یا فایل PDF رایگان در دسترس
          نباشد، تحلیل بر اساس چکیده انجام شده و لینک صفحه اصلی مقاله در اختیار شما قرار می‌گیرد.
        </p>
      </section>
    </div>
  );
}
