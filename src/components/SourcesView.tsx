import { useState } from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import type { SourceWithConnector } from '../lib/api.ts';

interface SourcesViewProps {
  sources: SourceWithConnector[];
  onAddSource: (payload: { domain: string; label?: string; note?: string }) => Promise<void>;
  onToggleSource: (id: string, enabled: boolean) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
}

export function SourcesView({
  sources,
  onAddSource,
  onToggleSource,
  onDeleteSource,
}: SourcesViewProps) {
  const [domain, setDomain] = useState('');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!domain.trim()) {
      setError('لطفاً نام دامنه علمی را وارد کنید.');
      return;
    }
    setSaving(true);
    try {
      await onAddSource({
        domain: domain.trim(),
        label: label.trim() || undefined,
        note: note.trim() || undefined,
      });
      setDomain('');
      setLabel('');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'افزودن منبع ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-10">
      <div className="mb-8 border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-[#0F172A]">مدیریت منابع علمی</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          فهرست پایگاه‌ها و ناشران علمی پیش‌فرض را مدیریت کنید یا دامنه‌های جدیدی به معماری جست‌وجو بیفزایید.
        </p>
      </div>

      {/* Add Source Form */}
      <form
        onSubmit={handleSubmit}
        className="mb-8 rounded-lg border border-slate-200 bg-white p-6"
      >
        <h2 className="mb-4 text-base font-semibold text-[#0F172A]">افزودن منبع علمی جدید</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="new-domain" className="mb-1 block text-xs font-medium text-slate-700">
              دامنه سایت (الزامی)
            </label>
            <input
              id="new-domain"
              type="text"
              dir="ltr"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="nature.com"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-left font-mono text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-label" className="mb-1 block text-xs font-medium text-slate-700">
              نام نمایشی
            </label>
            <input
              id="new-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nature"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-note" className="mb-1 block text-xs font-medium text-slate-700">
              یادداشت اختیاری
            </label>
            <input
              id="new-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="توضیح درباره نوع دسترسی"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-red-700">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-5 py-2 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? 'در حال ثبت...' : 'ثبت منبع'}
          </button>
        </div>
      </form>

      {/* Sources Table */}
      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {sources.map((src) => (
          <div
            key={src.id}
            className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-sm font-semibold text-[#0F172A]">{src.label}</span>
                <span className="font-mono text-xs text-slate-500" dir="ltr">
                  {src.domain}
                </span>
                {src.connectorLabel && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="text-xs text-slate-500">{src.connectorLabel}</span>
                  </>
                )}
              </div>
              {src.note && <p className="mt-1.5 text-xs leading-6 text-slate-600">{src.note}</p>}
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={src.enabled}
                  onChange={(e) => void onToggleSource(src.id, e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
                />
                {src.enabled ? 'فعال پیش‌فرض' : 'غیرفعال'}
              </label>

              <button
                type="button"
                onClick={() => void onDeleteSource(src.id)}
                aria-label={`حذف ${src.domain}`}
                className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
