import { extractText } from 'unpdf';
import { readBodyWithLimit, safeFetch, sanitizePublicUrl } from './security.ts';

export interface ExtractedPdfContent {
  success: boolean;
  fullTextExcerpt: string;
  pageCount: number | null;
  detectedSections: string[];
  error?: string;
}

const MAX_PDF_BYTES = 14 * 1024 * 1024;
const MAX_EXCERPT_CHARS = 14000;

interface SectionRule {
  labelFa: string;
  regex: RegExp;
}

const SECTION_RULES: SectionRule[] = [
  { labelFa: 'چکیده', regex: /\b(abstract)\b|چکیده/i },
  { labelFa: 'روش تحقیق و متدولوژی', regex: /\b(methodology|methods|materials and methods|proposed method|approach|architecture|model design)\b|روش\s*تحقیق|روش‌شناسی|متدولوژی|روش\s*پیشنهادی/i },
  { labelFa: 'آزمایش‌ها و پیاده‌سازی', regex: /\b(experiments?|experimental setup|implementation|dataset|evaluation)\b|آزمایش‌ها|پیاده‌سازی|ارزیابی|مجموعه\s*داده/i },
  { labelFa: 'نتایج', regex: /\b(results|findings|performance)\b|نتایج|یافته‌ها/i },
  { labelFa: 'بحث و تحلیل', regex: /\b(discussion|analysis|ablation)\b|بحث\s*و\s*بررسی|تحلیل/i },
  { labelFa: 'نتیجه‌گیری', regex: /\b(conclusions?|concluding remarks)\b|نتیجه‌گیری|جمع‌بندی/i },
];

function extractFocusedPaperExcerpt(fullText: string): { excerpt: string; sections: string[] } {
  const normalized = fullText.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) {
    return { excerpt: '', sections: [] };
  }

  const detectedSections: string[] = [];
  const lowerSample = normalized.slice(0, 60000);
  for (const rule of SECTION_RULES) {
    if (rule.regex.test(lowerSample)) {
      detectedSections.push(rule.labelFa);
    }
  }

  if (normalized.length <= MAX_EXCERPT_CHARS) {
    return { excerpt: normalized, sections: detectedSections };
  }

  // Balanced section-aware sampling across the entire paper:
  // Beginning (title/abstract/intro), middle-early (methodology), middle-late (experiments/results), end (conclusion before references)
  const refIdx = normalized.search(/\n\s*(references|bibliography|مراجع|منابع)\s*\n/i);
  const body = refIdx > normalized.length * 0.45 ? normalized.slice(0, refIdx) : normalized;
  const len = body.length;

  const take = (start: number, size: number) => body.slice(Math.max(0, start), Math.min(len, start + size)).trim();

  const parts: string[] = [
    '[بخش ابتدایی / چکیده و مقدمه]\n' + take(0, 2600),
    '[بخش میانی اول / روش تحقیق و ساختار مدل]\n' + take(Math.floor(len * 0.25), 3800),
    '[بخش میانی دوم / آزمایش‌ها و نتایج]\n' + take(Math.floor(len * 0.56), 4000),
    '[بخش پایانی / بحث و نتیجه‌گیری]\n' + take(Math.max(0, len - 3200), 3200),
  ];

  return {
    excerpt: parts.join('\n\n---\n\n').slice(0, MAX_EXCERPT_CHARS),
    sections: detectedSections,
  };
}

export async function downloadAndExtractPdf(rawPdfUrl: string | null): Promise<ExtractedPdfContent> {
  const safeUrl = sanitizePublicUrl(rawPdfUrl);
  if (!safeUrl) {
    return {
      success: false,
      fullTextExcerpt: '',
      pageCount: null,
      detectedSections: [],
      error: 'لینک PDF مستقیم و معتبر در دسترس نیست.',
    };
  }

  try {
    const { response } = await safeFetch(safeUrl, {
      timeoutMs: 13000,
      headers: { Accept: 'application/pdf,*/*;q=0.8' },
    });

    if (!response.ok) {
      return {
        success: false,
        fullTextExcerpt: '',
        pageCount: null,
        detectedSections: [],
        error: `دریافت PDF ناموفق بود (کد ${response.status}).`,
      };
    }

    const bytes = await readBodyWithLimit(response, MAX_PDF_BYTES);
    if (bytes.byteLength < 512) {
      return {
        success: false,
        fullTextExcerpt: '',
        pageCount: null,
        detectedSections: [],
        error: 'فایل دریافتی بسیار کوچک یا خراب است.',
      };
    }

    // Verify real PDF magic header (%PDF-) to avoid parsing HTML paywall/CAPTCHA pages
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 8));
    if (!header.includes('%PDF-')) {
      return {
        success: false,
        fullTextExcerpt: '',
        pageCount: null,
        detectedSections: [],
        error: 'پیوند دریافتی به فایل PDF مستقیم اشاره نمی‌کند (احتمالاً صفحه اشتراک یا احراز هویت).',
      };
    }

    const result = await extractText(bytes, { mergePages: true });
    const rawText = Array.isArray(result.text) ? result.text.join('\n\n') : String(result.text ?? '');
    const cleaned = rawText.replace(/\s+/g, ' ').trim();

    if (cleaned.length < 250) {
      return {
        success: false,
        fullTextExcerpt: '',
        pageCount: result.totalPages ?? null,
        detectedSections: [],
        error: 'متن قابل استخراجی در فایل PDF یافت نشد (احتمالاً اسکن‌شده است).',
      };
    }

    const { excerpt, sections } = extractFocusedPaperExcerpt(rawText);
    return {
      success: true,
      fullTextExcerpt: excerpt,
      pageCount: result.totalPages ?? null,
      detectedSections: sections,
    };
  } catch (err) {
    return {
      success: false,
      fullTextExcerpt: '',
      pageCount: null,
      detectedSections: [],
      error: err instanceof Error ? err.message : 'خطا در دانلود یا استخراج متن PDF.',
    };
  }
}
