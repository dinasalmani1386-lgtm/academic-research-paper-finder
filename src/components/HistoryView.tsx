import { useState } from 'react';
import { Download, FileSpreadsheet, Trash2 } from 'lucide-react';
import { getExportUrl, type SearchHistorySummary } from '../lib/api.ts';
import { formatPersianDate, STRICTNESS_LABELS } from '../lib/labels.ts';

interface HistoryViewProps {
  searches: SearchHistorySummary[];
  onOpenSearch: (id: string) => void;
  onDeleteSearch: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onNewSearch: () => void;
}

export function HistoryView({
  searches,
  onOpenSearch,
  onDeleteSearch,
  onClearAll,
  onNewSearch,
}: HistoryViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteSearch(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async () => {
    setBusyId('all');
    try {
      await onClearAll();
      setConfirmClear(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">تاریخچه جست‌وجوها</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            تمامی جست‌وجوها و مقالات تأییدشده در پایگاه داده محلی ذخیره می‌شوند و با بستن برنامه حفظ می‌گردند.
          </p>
        </div>

        {searches.length > 0 && (
          <div className="flex items-center gap-2">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                پاک‌سازی کل تاریخچه
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs">
                <span className="text-red-800">آیا از حذف همه سوابق مطمئن هستید؟</span>
                <button
                  type="button"
                  onClick={() => void handleClear()}
                  disabled={busyId === 'all'}
                  className="rounded bg-red-700 px-2.5 py-1 font-medium text-white hover:bg-red-800"
                >
                  حذف نهایی
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded px-2 py-1 text-slate-700 hover:bg-white"
                >
                  انصراف
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {searches.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-700">هنوز سابقه‌ای در تاریخچه ثبت نشده است.</p>
          <button
            type="button"
            onClick={onNewSearch}
            className="mt-4 rounded-md bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
          >
            شروع جست‌وجوی جدید
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {searches.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50/70 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpenSearch(item.id)}
                  className="block text-right text-base font-semibold text-[#0F172A] hover:text-[#1E3A5F]"
                >
                  {item.topicTitle}
                </button>
                <p className="mt-1 line-clamp-1 text-xs text-slate-600">{item.topicDescription}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{formatPersianDate(item.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-medium text-slate-700">
                    {item.articleCount} مقاله تأییدشده
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{item.fullTextAnalyzedCount} متن کامل</span>
                  <span aria-hidden="true">·</span>
                  <span>{STRICTNESS_LABELS[item.settings.strictness].title}</span>
                  <span aria-hidden="true">·</span>
                  <span>منابع: {item.domains.join('، ')}</span>
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenSearch(item.id)}
                  className="rounded-md bg-[#1E3A5F] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#162C49]"
                >
                  باز کردن نتایج
                </button>
                <a
                  href={getExportUrl(item.id, 'xlsx')}
                  download
                  aria-label="خروجی Excel"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </a>
                <a
                  href={getExportUrl(item.id, 'csv')}
                  download
                  aria-label="خروجی CSV"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </a>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  disabled={busyId === item.id}
                  aria-label="حذف جست‌وجو"
                  className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
