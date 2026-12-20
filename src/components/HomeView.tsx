import { useState } from 'react';
import { ArrowLeft, BookOpen, Database, FileCheck2, Search } from 'lucide-react';
import type { SearchHistorySummary } from '../lib/api.ts';
import { formatPersianDate } from '../lib/labels.ts';
import type { AppPage } from './TopNav.tsx';

interface HomeViewProps {
  enabledSourceCount: number;
  recentSearches: SearchHistorySummary[];
  onNavigate: (page: AppPage) => void;
  onOpenSearch: (id: string) => void;
}

const WORKFLOW_STEPS = [
  {
    num: '۰۱',
    title: 'تعریف منابع علمی',
    description:
      'کافی است دامنه پایگاه‌های معتبر مانند arxiv.org، pubmed.ncbi.nlm.nih.gov یا springer.com را وارد یا فعال کنید.',
  },
  {
    num: '۰۲',
    title: 'استخراج متن کامل PDF',
    description:
      'در صورت دسترسی آزاد، فایل PDF دریافت شده و بخش‌های روش تحقیق، آزمایش‌ها و نتایج بررسی می‌شوند؛ در غیر این صورت چکیده تحلیل می‌شود.',
  },
  {
    num: '۰۳',
    title: 'تحلیل معنایی دوزبانه',
    description:
      'مقالات صرفاً بر اساس شباهت واژگان عنوان پذیرفته نمی‌شوند؛ ارتباط واقعی محتوا با موضوع فارسی یا انگلیسی شما راستی‌آزمایی می‌شود.',
  },
  {
    num: '۰۴',
    title: 'حذف تکراری‌ها و خروجی',
    description:
      'رکوردهای مشترک بین چند منبع با DOI و عنوان نرمال‌سازی‌شده ادغام می‌شوند و خروجی استاندارد Excel و CSV در دسترس است.',
  },
];

export function HomeView({
  enabledSourceCount,
  recentSearches,
  onNavigate,
  onOpenSearch,
}: HomeViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      {/* Split Editorial Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="mb-3 text-sm font-medium text-[#1E3A5F]">
            سامانه بازیابی معنایی و راستی‌آزمایی مقالات علمی
          </p>
          <h1 className="text-balance text-[clamp(2rem,3.4vw,2.75rem)] font-bold leading-[1.3] text-[#0F172A]">
            دقت محتوایی در پژوهش، نه انبوهی از نتایج نامرتبط
          </h1>
          <p className="mt-5 max-w-[54ch] text-base leading-[1.85] text-slate-600">
            پژوهش‌یار مقالات را از پایگاه‌های علمی معتبر دریافت می‌کند، در صورت دسترسی رایگان متن کامل
            فایل PDF را می‌خواند و تنها مقالاتی را نمایش می‌دهد که محتوای واقعی آن‌ها با موضوع پژوهش شما
            ارتباط معنادار داشته باشد.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              شروع جست‌وجوی جدید
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
            >
              مشاهده تاریخچه
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 lg:col-span-6">
          {!imgFailed ? (
            <img
              src="/src/assets/images/academic_library_hero_1797775721378.jpg"
              alt="میز مطالعه پژوهشگاه با نشریات علمی و نور طبیعی صبحگاهی"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-8 text-center lg:h-full">
              <BookOpen className="mb-3 h-10 w-10 text-[#1E3A5F]" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">میز مطالعه هوشمند پژوهش‌یار</p>
            </div>
          )}
        </div>
      </section>

      {/* Quiet Summary Strip */}
      <section className="mt-12 grid grid-cols-1 divide-y divide-slate-200 border-y border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
        <button
          type="button"
          onClick={() => onNavigate('sources')}
          className="flex items-center justify-between px-6 py-5 text-right transition-colors hover:bg-slate-50"
        >
          <div>
            <p className="text-xs text-slate-500">منابع علمی فعال</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#0F172A]">
              {enabledSourceCount}
            </p>
          </div>
          <Database className="h-5 w-5 text-slate-400" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="flex items-center justify-between px-6 py-5 text-right transition-colors hover:bg-slate-50"
        >
          <div>
            <p className="text-xs text-slate-500">جست‌وجوهای ذخیره‌شده</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#0F172A]">
              {recentSearches.length}
            </p>
          </div>
          <BookOpen className="h-5 w-5 text-slate-400" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('evaluation')}
          className="flex items-center justify-between px-6 py-5 text-right transition-colors hover:bg-slate-50"
        >
          <div>
            <p className="text-xs text-slate-500">آزمایشگاه ارزیابی کیفیت</p>
            <p className="mt-1 text-sm font-semibold text-[#1E3A5F]">
              سنجش Precision، Recall و F1
            </p>
          </div>
          <FileCheck2 className="h-5 w-5 text-slate-400" aria-hidden="true" />
        </button>
      </section>

      {/* Methodology Overview */}
      <section className="mt-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <h2 className="text-xl font-bold text-[#0F172A]">روند تحلیل و گزینش مقالات</h2>
          <p className="text-sm text-slate-500">
            بدون نمایش درصدهای ساختگی — گزینش کاملاً کیفی و معنایی
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((step) => (
            <article key={step.num} className="flex flex-col">
              <span className="font-mono text-sm font-medium tabular-nums text-[#1E3A5F]">
                {step.num}.
              </span>
              <h3 className="mt-2 text-base font-semibold text-[#0F172A]">{step.title}</h3>
              <p className="mt-2 text-sm leading-[1.8] text-slate-600">{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Recent Searches List */}
      <section className="mt-16">
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-[#0F172A]">آخرین جست‌وجوها</h2>
          {recentSearches.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#1E3A5F] hover:underline"
            >
              مشاهده همه
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {recentSearches.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <p className="text-sm text-slate-600">هنوز جست‌وجویی ثبت نشده است.</p>
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162C49]"
            >
              اجرای اولین جست‌وجو
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {recentSearches.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenSearch(item.id)}
                    className="block truncate text-right text-sm font-semibold text-[#0F172A] hover:text-[#1E3A5F]"
                  >
                    {item.topicTitle}
                  </button>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{formatPersianDate(item.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.articleCount} مقاله مرتبط تأییدشده</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.domains.length} منبع بررسی‌شده</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSearch(item.id)}
                  className="shrink-0 self-start rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 sm:self-center"
                >
                  باز کردن نتایج
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
