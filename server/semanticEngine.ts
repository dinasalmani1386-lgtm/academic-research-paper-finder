import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisBasis,
  ArticleLanguage,
  ArticleType,
  SearchLanguage,
  StrictnessLevel,
} from '../shared/types.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

const DEFAULT_SEMANTIC_MODEL = 'gemini-3.5-flash-lite';

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'YOUR_ACTUAL_GEMINI_API_KEY',
  'YOUR_API_KEY',
  'REPLACE_ME',
]);

function readCleanApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? '';
  const cleaned = raw
    .replace(/[\uFEFF\u200B\u200C\u200D]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();

  if (!cleaned || PLACEHOLDER_KEYS.has(cleaned.toUpperCase())) {
    return null;
  }
  return cleaned;
}

export function isGeminiApiKeyConfigured(): boolean {
  return readCleanApiKey() !== null;
}

export function getConfiguredModelName(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured || DEFAULT_SEMANTIC_MODEL;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = readCleanApiKey();
  if (!apiKey) {
    throw new Error(
      'کلید GEMINI_API_KEY تنظیم نشده یا هنوز مقدار نمونه است. روی سیستم شخصی، یک فایل .env (یا .env.local) کنار package.json بسازید، مقدار واقعی کلید را قرار دهید و سرور را دوباره اجرا کنید.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 30000,
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function parseJsonResponse<T>(rawText: string | undefined, emptyErrorMsg: string): T {
  const trimmed = rawText?.trim();
  if (!trimmed) {
    throw new Error(emptyErrorMsg);
  }
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(withoutFences) as T;
}

function formatGeminiError(err: unknown): Error {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const causeMsg =
    err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
  const combined = `${rawMessage} ${causeMsg}`.trim();
  const lower = combined.toLowerCase();
  const status = (err as { status?: number })?.status;

  if (lower.includes('location is not supported') || lower.includes('user location')) {
    return new Error(
      'دسترسی به Gemini API از موقعیت جغرافیایی فعلی امکان‌پذیر نیست. در اجرای محلی، از فعال بودن VPN/پروکسی برای ترمینال (Node.js) مطمئن شوید و دوباره تلاش کنید.'
    );
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('und_err') ||
    lower.includes('network')
  ) {
    return new Error(
      'اتصال شبکه به سرورهای Google Gemini برقرار نشد. اینترنت و تنظیمات VPN/پروکسی سیستم (به‌ویژه عبور ترافیک ترمینال/Node.js) را بررسی کنید.'
    );
  }
  if (status === 429 || rawMessage.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return new Error(
      'سهمیه روزانه یا لحظه‌ای سرویس تحلیل معنایی تکمیل شده است (خطای 429). لطفاً کمی بعد دوباره تلاش کنید یا از کلیدی با سهمیه بیشتر استفاده کنید.'
    );
  }
  if (status === 404 || lower.includes('not found') || lower.includes('model')) {
    if (status === 404 || lower.includes('model not found') || lower.includes('not supported')) {
      return new Error(
        `مدل تنظیم‌شده (${getConfiguredModelName()}) برای این کلید در دسترس نیست (خطای 404). می‌توانید متغیر GEMINI_MODEL را در فایل .env تنظیم کنید.`
      );
    }
  }
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    lower.includes('api key')
  ) {
    return new Error(
      'کلید GEMINI_API_KEY نامعتبر است یا مجوز دسترسی ندارد. مقدار واقعی کلید را در فایل .env (کنار package.json) بررسی کرده، پس از ذخیره سرور را مجدداً اجرا کنید و در صورت محدودیت منطقه‌ای از فعال بودن VPN/پروکسی ترمینال مطمئن شوید.'
    );
  }
  if (lower.includes('timeout') || lower.includes('abort')) {
    return new Error('زمان پاسخ‌دهی سرویس تحلیل معنایی به پایان رسید. لطفاً دوباره تلاش کنید.');
  }
  return new Error(`خطا در سرویس تحلیل معنایی: ${rawMessage}`);
}

export interface ExpandedQueryPlan {
  englishQueries: string[];
  persianQueries: string[];
  coreConcepts: string[];
  requiredFocusSummary: string;
}

export async function expandResearchQuery(
  topicTitle: string,
  topicDescription: string,
  searchLanguage: SearchLanguage
): Promise<ExpandedQueryPlan> {
  const ai = getGeminiClient();

  const prompt = [
    `Topic title: ${topicTitle}`,
    `Detailed description: ${topicDescription}`,
    `Target paper language: ${searchLanguage}`,
    '',
    'Generate precise academic search queries and semantic concept synonyms for retrieving peer-reviewed papers.',
    'Rules:',
    '- Provide 2 to 3 concise, high-precision English academic query strings (without boolean clutter or quotes).',
    '- Provide 1 to 2 concise Persian academic query strings.',
    '- Provide 5 to 8 related core technical concepts/synonyms (e.g., if Deep Learning, include Deep Neural Networks, Convolutional Neural Networks).',
    '- Write a 1-sentence core requirement summary describing what a paper MUST genuinely study to be accepted.',
  ].join('\n');

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: getConfiguredModelName(),
      input: prompt,
      system_instruction:
        'You are an academic information retrieval specialist fluent in both Persian and English. Output strictly valid JSON matching the requested schema.',
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          englishQueries: {
            type: 'array',
            items: { type: 'string' },
          },
          persianQueries: {
            type: 'array',
            items: { type: 'string' },
          },
          coreConcepts: {
            type: 'array',
            items: { type: 'string' },
          },
          requiredFocusSummary: {
            type: 'string',
          },
        },
        required: ['englishQueries', 'persianQueries', 'coreConcepts', 'requiredFocusSummary'],
      },
    },
    });
  } catch (err) {
    throw formatGeminiError(err);
  }

  const parsed = parseJsonResponse<ExpandedQueryPlan>(
    interaction.output_text,
    'پاسخ خالی از سرویس تحلیل موضوع دریافت شد.'
  );
  return {
    englishQueries: (parsed.englishQueries ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3),
    persianQueries: (parsed.persianQueries ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 2),
    coreConcepts: (parsed.coreConcepts ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 8),
    requiredFocusSummary: String(parsed.requiredFocusSummary ?? '').trim(),
  };
}

export interface PaperRelevanceInput {
  id: string;
  title: string;
  content: string;
  basis: AnalysisBasis;
  detectedLanguage: ArticleLanguage;
  venue?: string | null;
}

export interface PaperRelevanceVerdict {
  id: string;
  accepted: boolean;
  detectedLanguage: ArticleLanguage;
  articleType: ArticleType;
  keyConcepts: string[];
  reasonFa: string;
}

function getStrictnessDirective(strictness: StrictnessLevel): string {
  switch (strictness) {
    case 'very_strict':
      return 'EXTREMELY STRICT: Accept ONLY if the paper directly and primarily investigates the EXACT research problem and methodology described in the user topic. Reject tangentially related, adjacent domain, generic background, or survey papers that only touch one aspect.';
    case 'strict':
      return 'STRICT (High Precision First): Accept ONLY if the paper\'s core methodology, experiments, and results genuinely address the user\'s research topic. Reject any paper that merely mentions keywords in its introduction, motivation, related work, or future work.';
    case 'balanced':
      return 'BALANCED STRICT: Accept papers whose primary research objective meaningfully aligns with the user\'s topic (including valid synonym/conceptual equivalents). Still reject keyword-only matches, intro-only mentions, or unrelated domains.';
  }
}

export async function evaluatePaperBatch(params: {
  topicTitle: string;
  topicDescription: string;
  requiredFocusSummary: string;
  coreConcepts: string[];
  strictness: StrictnessLevel;
  papers: PaperRelevanceInput[];
}): Promise<PaperRelevanceVerdict[]> {
  if (params.papers.length === 0) return [];
  const ai = getGeminiClient();

  const paperBlocks = params.papers
    .map((p, idx) => {
      const clipped = p.content.slice(0, p.basis === 'full_text' ? 5200 : 1800);
      return [
        `### PAPER ${idx + 1} (id: "${p.id}")`,
        `Analysis basis: ${p.basis === 'full_text' ? 'FULL_TEXT_SECTIONS' : 'ABSTRACT_ONLY'}`,
        `Title: ${p.title}`,
        `Venue: ${p.venue ?? 'Unknown'}`,
        `Content:\n${clipped}`,
      ].join('\n');
    })
    .join('\n\n====================\n\n');

  const prompt = [
    `USER RESEARCH TOPIC TITLE: ${params.topicTitle}`,
    `USER RESEARCH DESCRIPTION: ${params.topicDescription}`,
    `CORE FOCUS SUMMARY: ${params.requiredFocusSummary}`,
    `RELATED CONCEPTS (synonyms allowed only when truly central): ${params.coreConcepts.join(', ')}`,
    '',
    `POLICY: ${getStrictnessDirective(params.strictness)}`,
    '',
    'CROSS-LINGUAL RULE: Compare Persian and English topics/papers purely by scientific meaning.',
    'ANTI-FALSE-POSITIVE RULE: Never accept a paper just to fill results. Returning accepted=false for ALL papers is completely correct when none genuinely match.',
    'When evaluating FULL_TEXT_SECTIONS, verify that the Methodology, Experiments, and Results sections genuinely address the topic — ignore passing mentions in Introduction or Related Work.',
    'For every paper, write a concise 1–2 sentence Persian explanation (reasonFa) grounded strictly in the paper text explaining why its actual content matches (or does not match). Do NOT include any percentages or numeric scores in reasonFa.',
    '',
    paperBlocks,
  ].join('\n');

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: getConfiguredModelName(),
      input: prompt,
      system_instruction:
        'You are a rigorous university professor and peer reviewer evaluating academic papers for genuine semantic relevance. Precision matters far more than recall. Never include percentage scores. Output strictly JSON.',
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            accepted: { type: 'boolean' },
            detectedLanguage: { type: 'string', enum: ['fa', 'en', 'other'] },
            articleType: {
              type: 'string',
              enum: ['journal', 'review', 'conference', 'case_study', 'preprint', 'other'],
            },
            keyConcepts: {
              type: 'array',
              items: { type: 'string' },
            },
            reasonFa: { type: 'string' },
          },
          required: ['id', 'accepted', 'detectedLanguage', 'articleType', 'keyConcepts', 'reasonFa'],
        },
      },
    },
    });
  } catch (err) {
    throw formatGeminiError(err);
  }

  const parsed = parseJsonResponse<PaperRelevanceVerdict[]>(
    interaction.output_text,
    'پاسخ خالی از ماژول تحلیل محتوای معنایی دریافت شد.'
  );
  const byId = new Map<string, PaperRelevanceVerdict>();
  for (const item of parsed) {
    byId.set(item.id, item);
  }

  return params.papers.map((paper) => {
    const found = byId.get(paper.id);
    if (found) {
      // Strip any accidental percentage numbers from Persian rationale
      const cleanReason = String(found.reasonFa ?? '')
        .replace(/\d+(\.\d+)?\s*[%٪]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        ...found,
        keyConcepts: (found.keyConcepts ?? []).slice(0, 5),
        reasonFa: cleanReason || (found.accepted ? 'محتوای اصلی مقاله با موضوع پژوهش هم‌راستایی معنایی دارد.' : 'تمرکز علمی مقاله با موضوع درخواستی هم‌خوانی کافی ندارد.'),
      };
    }
    return {
      id: paper.id,
      accepted: false,
      detectedLanguage: paper.detectedLanguage,
      articleType: 'other',
      keyConcepts: [],
      reasonFa: 'ارزیابی دقیق این رکورد در پاسخ تحلیلی بازگردانده نشد و با سیاست سخت‌گیرانه حذف گردید.',
    };
  });
}

// Fast lexical/concept ranker purely for pre-ordering candidate pool before full-text fetch & semantic verification
export function rankCandidatesByConceptOverlap(
  title: string,
  abstract: string,
  terms: string[]
): number {
  const haystack = `${title} ${title} ${abstract}`.toLowerCase();
  const titleLower = title.toLowerCase();
  let weight = 0;

  for (const phrase of terms) {
    const words = phrase
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    for (const word of words) {
      if (titleLower.includes(word)) weight += 2.2;
      else if (haystack.includes(word)) weight += 1.0;
    }
  }
  return weight;
}
