// Small formatting helpers used by the server (e-mails, titles) and the client (tiles, tables).

export function compactNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(abs >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
  if (abs >= 1e6) return (n / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (abs >= 1e4) return (n / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return Math.round(n).toLocaleString('en-US');
}

export function formatNumber(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return '-';
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** `value` is already a percentage (0-100) unless `ratio` is true (0-1). */
export function formatPercent(value: number | null | undefined, digits = 1, ratio = false): string {
  if (value == null || !Number.isFinite(value)) return '-';
  const v = ratio ? value * 100 : value;
  return v.toFixed(digits).replace(/\.0+$/, '') + '%';
}

export function formatUsd(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return '-';
  return '$' + n.toFixed(digits);
}

/** Relative change in percent, null when there is no base. */
export function pctChange(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function titleCase(s: string): string {
  // TR28-H (L2): an acronym keeps its capitals ("ai_answer" -> "AI Answer", never "Ai Answer")
  return keepAcronyms(s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
}

/** Position for display: 0 = not in the top 50, negative = failed check, null = never checked. */
export function formatPosition(p: number | null | undefined): string {
  if (p == null) return '-';
  if (p < 0) return 'check failed';
  if (p === 0) return '>50';
  return Number.isInteger(p) ? String(p) : p.toFixed(1);
}

export function splitList(s: string | null | undefined): string[] {
  return String(s ?? '')
    .split(/\s*,\s*|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function safeJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    const v = JSON.parse(s);
    return (v ?? fallback) as T;
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// TR28-H (tester report 2026-11-28, M1 / M3 / L2): the one pluralisation, casing, relative-time and key-label rule. Every screen and
// every server sentence that says a count, a time "ago" or the name of a stored field builds it here, so "1 days ago", "page(s)",
// "Ai Answer" and a raw key like "needsOk" cannot reach a client.

/** Words that are always written in capitals in client copy. */
const ACRONYMS = ['AI', 'SEO', 'URL', 'URLs', 'FAQ', 'GA4', 'KD', 'API', 'CMS', 'PDF', 'CSV', 'HTML', 'DNS', 'SMTP', 'IMAP', 'SSO', 'UAE', 'CTA', 'E-E-A-T', 'NAP', 'GBP', 'JSON', 'XML'];
const ACRONYM_RE = new RegExp(`\\b(${ACRONYMS.map((a) => a.replace(/[-]/g, '\\-')).join('|')})\\b`, 'gi');

/** "Ai answer" -> "AI answer", "Seo report" -> "SEO report": the acronym list above, whole words only, any case in. */
export function keepAcronyms(s: string): string {
  return String(s ?? '').replace(ACRONYM_RE, (w) => ACRONYMS.find((a) => a.toLowerCase() === w.toLowerCase()) ?? w);
}

/** "1 page", "3 pages", "1,204 pages": the count and the noun in the right number. Never "page(s)". */
export function plural(n: number, one: string, many = `${one}s`): string {
  const num = Number.isFinite(n) ? (Number.isInteger(n) ? n.toLocaleString('en-US') : String(n)) : '0';
  return `${num} ${n === 1 ? one : many}`;
}

/** Only the noun in the right number: pluralWord(1, 'page') -> "page", pluralWord(2, 'page') -> "pages". */
export function pluralWord(n: number, one: string, many = `${one}s`): string {
  return n === 1 ? one : many;
}

/** "the first rule" -> "The first rule": sentence case, acronyms kept. */
export function sentenceCase(s: string): string {
  const t = String(s ?? '').trim();
  return keepAcronyms(t.charAt(0).toUpperCase() + t.slice(1));
}

/** Labels for stored keys that no rule can make readable (summary figures, form fields, engine fields). */
export const KEY_LABELS: Record<string, string> = {
  needsOk: 'Waiting for your OK',
  automatic: 'Written automatically',
  level: 'Autopilot level',
  cycle: 'Weekly run',
  cycleDate: 'Weekly run',
  waitingForKeyword: 'Waiting for a keyword',
  qa: 'Quality check',
  eeatScore: 'E-E-A-T score',
  aiOverviews: 'AI Overviews',
  aiSessions: 'AI sessions',
  url: 'Address',
  contentRequestId: 'Page',
  confirmMismatch: 'Confirmed the address',
  requestId: 'Request',
  siteId: 'Website',
  csvKind: 'Export',
  readFailed: 'Could not read the website',
};

/** Keys that identify a record for us, or carry a provider cost, and say nothing to a client: never shown as a row or a figure. */
const INTERNAL_KEY = /(^|_)(id|ids|key|hash|token)$|[a-z](Id|Ids|Key|Hash|Token)$|^(request_id|site_id|run_ledger|runLedger|lineage|ledger_key|cycle_key|trigger|stage|mode)$|^est_|_usd$|Usd$|^(retryOf|retriedAs|retryClaimed|freeResearch|freeRecheck|holdAck|clearEmptyTitles|clientEdited)$/;

/** True for a stored key that is ours alone (an id, a key, a ledger, a provider cost): screens leave such a row out. */
export function isInternalKey(key: string): boolean {
  return INTERNAL_KEY.test(String(key ?? ''));
}

/** A stored key in words: "needsOk" -> "Waiting for your OK", "readFailed" -> "Could not read the website", "ai_target" -> "AI target". */
export function keyLabel(key: string): string {
  const k = String(key ?? '');
  if (KEY_LABELS[k]) return KEY_LABELS[k];
  const words = k
    .replace(/[_.:-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return sentenceCase(words);
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-27T01:20:00.000Z" -> "27 Nov 2026" (UTC day, so the server and the browser say the same); anything else unchanged. */
export function readableDate(v: string): string {
  const s = String(v ?? '').trim();
  if (!ISO_TIME.test(s)) return s;
  const t = Date.parse(s.length === 10 ? `${s}T00:00:00Z` : s);
  if (!Number.isFinite(t)) return s;
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** A stored value in words: yes / no, a date for an ISO timestamp, a list joined, "-" for nothing. */
export function valueLabel(v: unknown): string {
  if (v == null || v === '') return '-';
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (typeof v === 'number') return Number.isFinite(v) ? v.toLocaleString('en-US') : '-';
  if (Array.isArray(v)) return v.map((x) => valueLabel(x)).join(', ') || '-';
  if (typeof v === 'object') return '-';
  return readableDate(String(v));
}

/** Local calendar day number (days since 1970 in the local zone of the Date getters). */
const dayNo = (t: number) => {
  const d = new Date(t);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
};

/**
 * "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", "2 months ago" (and "in 3 days" for the future). Minutes and
 * hours are counted down, never rounded up; days are calendar days, so a time shown under "Yesterday" always reads "yesterday", never
 * "2 days ago" (M3).
 */
export function timeAgo(when: string | number | Date | null | undefined, now: number = Date.now()): string {
  if (when == null || when === '') return '-';
  const t = when instanceof Date ? when.getTime() : typeof when === 'number' ? when : Date.parse(String(when));
  if (!Number.isFinite(t)) return '-';
  const diff = now - t;
  const future = diff < 0;
  const abs = Math.abs(diff);
  const say = (n: number, unit: string) => (future ? `in ${plural(n, unit)}` : `${plural(n, unit)} ago`);
  if (abs < 45e3) return future ? 'in a moment' : 'just now';
  if (abs < 36e5) return say(Math.max(1, Math.floor(abs / 6e4)), 'minute');
  const days = Math.abs(dayNo(now) - dayNo(t));
  if (days === 0) return say(Math.floor(abs / 36e5), 'hour');
  if (days === 1) return future ? 'tomorrow' : 'yesterday';
  if (days < 30) return say(days, 'day');
  if (days < 365) return say(Math.floor(days / 30), 'month');
  return say(Math.floor(days / 365), 'year');
}

/** A whole number of days in words: 0 "today", 1 "yesterday", else "4 days ago" (never "1 days ago"). */
export function daysAgo(days: number): string {
  const d = Math.max(0, Math.floor(Number(days) || 0));
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${plural(d, 'day')} ago`;
}

/**
 * TR28-A (tester report 2026-11-28, L6): THE percent change every screen, report and alert shows: computed from the two totals (never the
 * engine's whole-number delta, which made one change read +139.8% on the Overview and +140.0% on Search & traffic) and rounded once, to one
 * decimal. Null when there is no base to compare with.
 */
export function changePct(current: number | null | undefined, previous: number | null | undefined): number | null {
  const v = pctChange(current, previous);
  return v == null ? null : Math.round(v * 10) / 10;
}
