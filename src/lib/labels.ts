import type {
  ArticleLanguage,
  ArticleType,
  SearchLanguage,
  SourceRunState,
  StrictnessLevel,
} from '../../shared/types.ts';

export const ARTICLE_TYPE_LABELS: Record<ArticleType, string> = {
  journal: 'پژوهشی (ژورنالی)',
  review: 'مروری',
  conference: 'کنفرانسی',
  case_study: 'مطالعه موردی',
  preprint: 'پیش‌چاپ',
  other: 'سایر',
};

export const ARTICLE_LANGUAGE_LABELS: Record<ArticleLanguage, string> = {
  fa: 'فارسی',
  en: 'انگلیسی',
  other: 'سایر',
};

export const SEARCH_LANGUAGE_LABELS: Record<SearchLanguage, string> = {
  both: 'فارسی و انگلیسی',
  en: 'فقط انگلیسی',
  fa: 'فقط فارسی',
};

export const STRICTNESS_LABELS: Record<StrictnessLevel, { title: string; desc: string }> = {
  balanced: {
    title: 'دقیق متعادل',
    desc: 'مقالاتی که هدف اصلی آن‌ها با موضوع پژوهش هم‌راستایی معنایی واقعی دارد پذیرفته می‌شوند.',
  },
  strict: {
    title: 'سخت‌گیرانه (پیشنهادی)',
    desc: 'تنها مقالاتی که در روش تحقیق، آزمایش‌ها و نتایج مستقیماً موضوع را بررسی کرده‌اند نمایش داده می‌شوند.',
  },
  very_strict: {
    title: 'بسیار سخت‌گیرانه',
    desc: 'حداکثر دقت؛ تنها پژوهش‌های منطبق بر مسئله دقیق و روش‌شناسی درخواستی پذیرفته می‌شوند.',
  },
};

export const SOURCE_STATE_LABELS: Record<SourceRunState, string> = {
  pending: 'در انتظار',
  running: 'در حال بررسی',
  completed: 'تکمیل شده',
  warning: 'با هشدار / محدودیت',
  error: 'غیرقابل دسترس',
};

export function formatPersianDate(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function safeExternalHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
