import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import type { SearchRecord } from '../../shared/types.ts';
import { getExportUrl } from '../lib/api.ts';
import {
  ARTICLE_LANGUAGE_LABELS,
  ARTICLE_TYPE_LABELS,
  SOURCE_STATE_LABELS,
  STRICTNESS_LABELS,
  formatPersianDate,
  safeExternalHref,
} from '../lib/labels.ts';

interface ResultsViewProps {
  record: SearchRecord;
  onBack: () => void;
  onNewSearch: () => void;
}

type BasisFilter = 'all' | 'full_text' | 'abstract';

export function ResultsView({ record, onBack, onNewSearch }: ResultsViewProps) {
  const [basisFilter, setBasisFilter] = useState<BasisFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showRunDetails, setShowRunDetails] = useState(false);

  const visibleArticles = record.articles.filter((article) => {
    if (basisFilter === 'all') return true;
    return article.analysisBasis === basisFilter;
  });

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      {/* Breadcrumb & Primary Exports */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#1E3A5F]"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            بازگشت به تاریخچه
          </button>
          <h1 className="text-balance text-2xl font-bold text-[#0F172A]">{record.topicTitle}</h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-7 text-slate-600">
            {record.topicDescription}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{formatPersianDate(record.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>سطح تحلیل: {STRICTNESS_LABELS[record.settings.strictness].title}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{record.domains.length} منبع علمی</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <a
            href={getExportUrl(record.id, 'xlsx')}
            download
            className={`inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#162C49] ${
              record.articles.length === 0 ? 'pointer-events-none opacity-45' : ''
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            خروجی Excel
          </a>
          <a
            href={getExportUrl(record.id, 'csv')}
            download
            className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 ${
              record.articles.length === 0 ? 'pointer-events-none opacity-45' : ''
            }`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            خروجی CSV
          </a>
        </div>
      </div>

      {/* Quiet Summary Counts */}
      <div className="mb-6 grid grid-cols-2 divide-x divide-x-reverse divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4">
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">مقالات تأییدشده</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#0F172A]">
            {record.articles.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">بررسی با متن کامل</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
            {record.fullTextAnalyzedCount}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">حذف‌شده (نامرتبط)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-700">
            {record.rejectedCount}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">تکراری ادغام‌شده</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-700">
            {record.duplicatesRemoved}
          </p>
        </div>
      </div>

      {/* Filter Bar & Report Toggle */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setBasisFilter('all')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              basisFilter === 'all' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
            }`}
          >
            همه نتایج ({record.articles.length})
          </button>
          <button
            type="button"
            onClick={() => setBasisFilter('full_text')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              basisFilter === 'full_text' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
            }`}
          >
            متن کامل ({record.fullTextAnalyzedCount})
          </button>
          <button
            type="button"
            onClick={() => setBasisFilter('abstract')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              basisFilter === 'abstract' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
            }`}
          >
            فقط چکیده ({record.abstractOnlyCount})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowRunDetails((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#1E3A5F]"
        >
          وضعیت منابع و گزارش اجرا
          {showRunDetails ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Expandable Source Run Summary */}
      {showRunDetails && (
        <section className="mb-6 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-[#0F172A]">وضعیت منابع علمی در این اجرا</h2>
          <div className="divide-y divide-slate-100">
            {record.sourceStatuses.map((st) => (
              <div
                key={st.domain}
                className="flex flex-col justify-between gap-2 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-medium text-slate-900">{st.label}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="font-mono text-slate-500" dir="ltr">
                    {st.domain}
                  </span>
                  <p className="mt-0.5 text-slate-600">{st.message}</p>
                </div>
                <div className="shrink-0 tabular-nums text-slate-500">
                  <span
                    className={
                      st.state === 'error'
                        ? 'text-red-700'
                        : st.state === 'warning'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }
                  >
                    {SOURCE_STATE_LABELS[st.state]}
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span>تأییدشده: {st.acceptedCount}</span>
                </div>
              </div>
            ))}
          </div>

          {record.expandedConcepts.length > 0 && (
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <strong className="font-medium text-slate-800">مفاهیم علمی هم‌ارز: </strong>
              {record.expandedConcepts.join(' · ')}
            </p>
          )}
        </section>
      )}

      {/* Results List */}
      {visibleArticles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <AlertCircle className="mx-auto mb-3 h-7 w-7 text-slate-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#0F172A]">
            {record.articles.length === 0
              ? 'هیچ مقاله مرتبطی با معیارهای سخت‌گیرانه تأیید نشد'
              : 'مقاله‌ای در این دسته وجود ندارد'}
          </h2>
          <p className="mx-auto mt-2 max-w-[54ch] text-sm leading-7 text-slate-600">
            {record.articles.length === 0
              ? 'بر اساس سیاست دقت محتوایی، هیچ مقاله نامرتبطی برای افزایش تعداد نتایج نمایش داده نشده است. می‌توانید توضیحات پژوهش را دقیق‌تر کنید، بازه سال را گسترش دهید یا منابع بیشتری را فعال کنید.'
              : 'فیلتر نمایش را تغییر دهید تا سایر مقالات تأییدشده نمایش داده شوند.'}
          </p>
          {record.articles.length === 0 && (
            <button
              type="button"
              onClick={onNewSearch}
              className="mt-5 rounded-md bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
            >
              اجرای جست‌وجوی جدید
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {visibleArticles.map((article, index) => {
            const isExpanded = expandedId === article.id;
            const articleHref = safeExternalHref(article.articleUrl);
            const pdfHref = safeExternalHref(article.pdfUrl);

            return (
              <article key={article.id} className="p-6 transition-colors hover:bg-slate-50/50">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1">
                    {/* Quiet unboxed metadata line */}
                    <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums text-slate-400">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span
                        className={
                          article.analysisBasis === 'full_text'
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-amber-700'
                        }
                      >
                        {article.analysisBasis === 'full_text'
                          ? 'بررسی‌شده بر اساس متن کامل'
                          : 'بررسی‌شده بر اساس چکیده'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ARTICLE_TYPE_LABELS[article.articleType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ARTICLE_LANGUAGE_LABELS[article.language]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{article.year ?? 'سال نامشخص'}</span>
                    </p>

                    <h2
                      className="mt-2 text-lg font-semibold leading-8 text-[#0F172A]"
                      dir={article.language === 'en' ? 'ltr' : 'rtl'}
                      style={{ textAlign: article.language === 'en' ? 'left' : 'right' }}
                    >
                      {articleHref ? (
                        <a
                          href={articleHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#1E3A5F] hover:underline"
                        >
                          {article.title}
                        </a>
                      ) : (
                        article.title
                      )}
                    </h2>

                    <p className="mt-1.5 text-sm text-slate-600">
                      {article.authors.length > 0 ? article.authors.slice(0, 6).join('، ') : 'نویسندگان ثبت نشده‌اند'}
                      {article.authors.length > 6 ? ' و همکاران' : ''}
                    </p>

                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>
                        منبع:{' '}
                        <strong className="font-medium text-slate-700">
                          {article.sources.map((s) => s.name).join('، ')}
                        </strong>
                      </span>
                      {article.venue && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{article.venue}</span>
                        </>
                      )}
                      {article.doi && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono" dir="ltr">
                            DOI: {article.doi}
                          </span>
                        </>
                      )}
                    </p>

                    {/* Qualitative content justification (no percentages) */}
                    <p className="mt-3 text-sm leading-7 text-slate-700">
                      <span className="font-medium text-[#1E3A5F]">جمع‌بندی محتوایی: </span>
                      {article.relevanceReasonFa}
                    </p>

                    {article.extractedSections.length > 0 && article.analysisBasis === 'full_text' && (
                      <p className="mt-1.5 text-xs text-slate-500">
                        بخش‌های بررسی‌شده: {article.extractedSections.join('، ')}
                        {article.extractedPages ? ` (${article.extractedPages} صفحه)` : ''}
                      </p>
                    )}
                  </div>

                  {/* Clean Actions */}
                  <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                    {articleHref && (
                      <a
                        href={articleHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        صفحه مقاله
                      </a>
                    )}
                    {pdfHref ? (
                      <a
                        href={pdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        دریافت PDF
                      </a>
                    ) : (
                      <span className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-400">
                        PDF رایگان موجود نیست
                      </span>
                    )}
                    {article.abstract && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : article.id)}
                        className="inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-slate-600 hover:text-[#1E3A5F]"
                      >
                        {isExpanded ? 'بستن چکیده' : 'مطالعه چکیده'}
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && article.abstract && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <p className="mb-1.5 text-xs font-semibold text-slate-600">چکیده مقاله</p>
                    <p
                      className="text-sm leading-7 text-slate-700"
                      dir={article.language === 'en' ? 'ltr' : 'rtl'}
                      style={{ textAlign: article.language === 'en' ? 'left' : 'right' }}
                    >
                      {article.abstract}
                    </p>
                    {article.sources.length > 1 && (
                      <div className="mt-3 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">یافت‌شده در چند منبع: </span>
                        {article.sources.map((src, sIdx) => {
                          const sUrl = safeExternalHref(src.articleUrl);
                          return (
                            <span key={`${src.domain}-${sIdx}`}>
                              {sIdx > 0 && ' · '}
                              {sUrl ? (
                                <a
                                  href={sUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#1E3A5F] hover:underline"
                                >
                                  {src.name}
                                </a>
                              ) : (
                                src.name
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
