import net from 'node:net';

const PRIVATE_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
  /^metadata\.google\.internal$/i,
];

const BLOCKED_IPV4_PREFIXES = [
  '0.',
  '10.',
  '127.',
  '169.254.',
  '192.168.',
  '100.64.',
];

function isPrivateIpAddress(host: string): boolean {
  const cleaned = host.replace(/^\[|\]$/g, '').toLowerCase();
  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 0) return false;

  if (ipVersion === 4) {
    if (BLOCKED_IPV4_PREFIXES.some((prefix) => cleaned.startsWith(prefix))) {
      return true;
    }
    const octets = cleaned.split('.').map(Number);
    if (octets.length === 4 && octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) {
      return true;
    }
    return false;
  }

  // IPv6 loopback, unique local, link-local, mapped IPv4
  if (
    cleaned === '::1' ||
    cleaned === '::' ||
    cleaned.startsWith('fc') ||
    cleaned.startsWith('fd') ||
    cleaned.startsWith('fe80:') ||
    cleaned.includes('::ffff:')
  ) {
    return true;
  }

  return false;
}

export function normalizeDomain(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!hostname || hostname.length > 253) return null;
    if (net.isIP(hostname) !== 0) return null;
    if (PRIVATE_HOSTNAME_PATTERNS.some((pattern) => pattern.test(hostname))) return null;
    // Must contain at least one dot and valid domain labels
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(hostname)) {
      return null;
    }
    return hostname;
  } catch {
    return null;
  }
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (PRIVATE_HOSTNAME_PATTERNS.some((pattern) => pattern.test(host))) return false;
    if (isPrivateIpAddress(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function sanitizePublicUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  return isSafeExternalUrl(trimmed) ? trimmed : null;
}

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export interface SafeFetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export async function safeFetch(
  initialUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ response: Response; finalUrl: string }> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxRedirects = options.maxRedirects ?? 4;
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (!isSafeExternalUrl(currentUrl)) {
      throw new Error('نشانی اینترنتی خارج از محدوده مجاز یا ناامن است.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'PazhouheshYarAcademicFinder/1.0 (Academic Research Tool; mailto:research@example.edu)',
          Accept: '*/*',
          ...(options.headers ?? {}),
        },
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`تغییر مسیر نامعتبر از ${currentUrl}`);
        }
        const nextUrl = new URL(location, currentUrl).toString();
        if (!isSafeExternalUrl(nextUrl)) {
          throw new Error('تغییر مسیر به نشانی غیرمجاز متوقف شد.');
        }
        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: currentUrl };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('تعداد تغییر مسیرهای پی‌درپی بیش از حد مجاز بود.');
}

export async function readBodyWithLimit(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error('حجم فایل دریافتی بیش از سقف مجاز است.');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error('حجم فایل دریافتی بیش از سقف مجاز است.');
    }
    return buf;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('حجم فایل دریافتی بیش از سقف مجاز است.');
      }
      chunks.push(value);
    }
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
