/**
 * Launch gaps 2026-12-16 (A2, SURVEY_A section 9): every alert says what to do about it. One plain sentence per kind of alert, and the
 * guide that walks through it where one exists. Derived in the app from what the alert row already stores (its subject, its message id,
 * its kind and its source); the engine writes no new column.
 *
 * Where the kind comes from:
 *  - the daily page watch (`_page_watch.js`): the subject starts with the change's label ("Noindex added: example.com/pricing"); the label
 *    is updated on every run, so it is read first. Rows whose subject does not match fall back to the code in the message id
 *    (`watch:<site>:<code>:<page hash>:<day>`, the code of the day the alert opened).
 *  - Search Console e-mails (`Classify_Notification.js`) and the monthly check-in (`Alert_From_Checkin.js`): the row's `kind`.
 *  - the journalist request watch: source `expert_request`.
 *  - webhooks: a change of the page watch callback carries its `code`; a page that dropped out of Google is `index_dropped`.
 * Anything else gets a safe, general line: never a made-up step.
 *
 * `closes` says how the alert ends, which decides the buttons on the Alerts page:
 *  - 'watch': the daily page watch reads the page again every morning and closes the alert by itself when the problem is gone.
 *  - 'you': nothing re-checks it; the person marks it as fixed (Search Console e-mails, check-ins, robots.txt rule and title changes).
 *  - 'none': good news recorded as a notice; nothing to do.
 */

import type { GuideId } from './guides';

export type AlertCloses = 'watch' | 'you' | 'none';

export interface AlertFix {
  /** the kind of alert the line was chosen for ('' = not recognised, the general line) */
  code: string;
  /** one sentence, the step to take */
  text: string;
  /** the "Show me how" guide, when one fits */
  guide: GuideId | null;
  closes: AlertCloses;
  /** false for the general line, so a channel message can leave it out */
  known: boolean;
}

interface FixRow {
  text: string;
  guide?: GuideId;
  closes: AlertCloses;
}

const NOTHING: FixRow = { text: 'Nothing to do. This is good news, kept for the record.', closes: 'none' };

/** The step per kind of alert. Keys: the page watch's codes, Search Console's kinds, the check-in's kinds and a few of our own. */
export const ALERT_FIXES: Readonly<Record<string, FixRow>> = {
  // ---- the daily page watch (codes of _page_watch.js CODES) ----
  page_gone: { text: 'Bring the page back, or add a permanent (301) redirect from this address to the page that replaced it.', guide: 'index-fix-not-found', closes: 'watch' },
  page_error: { text: 'Your server answers this page with an error. Ask whoever runs your hosting to check the server logs for this address.', guide: 'index-fix-server-error', closes: 'watch' },
  noindex_added: { text: 'Remove the noindex setting from this page in your website editor or SEO plugin, unless you want the page out of Google.', guide: 'index-remove-noindex', closes: 'watch' },
  robots_blocked: { text: 'Remove the robots.txt rule that blocks this page, so Google can read it again.', guide: 'index-robots-blocked', closes: 'watch' },
  page_redirects: { text: 'If the move is final, make the redirect permanent (301) and point it at the page that replaced this one. If it is not, remove the redirect.', guide: 'index-fix-redirect-error', closes: 'watch' },
  page_redirect_bad: { text: 'Point the redirect at a page that opens and can be in Google, or remove the redirect and bring the page back.', guide: 'index-fix-redirect-error', closes: 'watch' },
  canonical_moved: { text: 'If this page should be found on its own, change its canonical tag back to its own address. Leave it only if the other page is the main version on purpose.', guide: 'index-canonical-sitemap', closes: 'watch' },
  canonical_removed: { text: 'Put the canonical tag back on the page, pointing at its own address.', guide: 'index-canonical-sitemap', closes: 'watch' },
  robots_missing: { text: 'Put a plain robots.txt file back at the root of your website. A file that disappears is often a sign that the last change to the website went wrong.', closes: 'watch' },
  robots_unreachable: { text: 'Your robots.txt does not answer. Google can slow down or pause crawling the whole website while it fails, so ask whoever runs your hosting to make it answer again.', guide: 'index-fix-server-error', closes: 'watch' },
  robots_html: { text: 'Your robots.txt address shows a web page instead of a plain text file. Put a plain robots.txt file at that address.', closes: 'watch' },
  robots_changed: { text: 'Read the new robots.txt rules. If they block pages that should be in Google, remove those rules. If the change was on purpose, mark this alert as fixed.', guide: 'index-robots-blocked', closes: 'you' },
  title_changed: { text: 'If nobody changed the title on purpose, put the old one back: a new title can move the page in search for a few weeks. If it was on purpose, mark this alert as fixed.', closes: 'you' },
  move_undone: { text: 'If the old address should still send visitors to the new page, put the permanent (301) redirect back. If you moved the page back on purpose, mark this alert as fixed.', guide: 'index-fix-redirect-error', closes: 'you' },
  page_moved: NOTHING,
  page_locale: NOTHING,
  page_back: NOTHING,
  noindex_removed: NOTHING,
  canonical_fixed: NOTHING,
  robots_back: NOTHING,
  recheck: NOTHING,
  // ---- Search Console e-mails and the monthly check-in (Classify_Notification.js, Alert_From_Checkin.js) ----
  manual_action: { text: 'Open Manual actions in Search Console, fix every page it names across the whole website, then press Request review. Mark this alert as fixed once Google lifts it.', guide: 'search-console-manual-action', closes: 'you' },
  security: { text: 'Open Security issues in Search Console, clean the website (remove the harmful content, update the CMS and plugins, change passwords), then request a review. Mark this alert as fixed once Google clears it.', guide: 'search-console-security-issue', closes: 'you' },
  coverage: { text: 'Open the Pages report in Search Console to see which pages Google left out and why. The Indexing page here lists the same pages with a step for each.', guide: 'index-coverage', closes: 'you' },
  cwv: { text: 'Open Core Web Vitals in Search Console to see which group of pages is slow, then ask whoever builds your website to fix the slowest group first.', closes: 'you' },
  rich_results: { text: 'Open the report the e-mail names in Search Console, fix the structured data on the pages it lists, then press Validate fix.', closes: 'you' },
  sitemap: { text: 'Open Sitemaps in Search Console, read the error on your sitemap, fix it and submit the sitemap again.', guide: 'index-submit-sitemap', closes: 'you' },
  crawl: { text: 'Open the report the e-mail names in Search Console, fix the pages it lists, then press Validate fix.', closes: 'you' },
  access: { text: 'Check that this change of users in Search Console was expected. If someone you do not know was added, remove them.', closes: 'you' },
  // ---- ours ----
  expert_request: { text: 'Read the request and answer before its deadline if you can help: a quote with your name and website can earn a link.', closes: 'you' },
  index_dropped: { text: 'Open the Indexing page: each page that left Google shows why and the step that brings it back.', guide: 'index-coverage', closes: 'watch' },
};

/** The line for an alert we do not recognise: safe whatever the alert is. */
export const GENERIC_ALERT_FIX = 'Read what changed and, if it was not on purpose, fix it on your website. Mark the alert as fixed once it is done.';

/** The page watch's labels (the start of an alert's subject), lower case, to their code. One per code in `_page_watch.js` CODES. */
const LABEL_TO_CODE: Readonly<Record<string, string>> = {
  'page gone': 'page_gone',
  'server error': 'page_error',
  'noindex added': 'noindex_added',
  'blocked by robots.txt': 'robots_blocked',
  'page now redirects': 'page_redirects',
  'redirects to a page that does not work': 'page_redirect_bad',
  'page moved': 'page_moved',
  'language or country redirect': 'page_locale',
  'redirect removed': 'move_undone',
  'canonical moved': 'canonical_moved',
  'canonical removed': 'canonical_removed',
  'canonical points at the page itself': 'canonical_fixed',
  'robots.txt changed': 'robots_changed',
  'robots.txt missing': 'robots_missing',
  'robots.txt unreachable': 'robots_unreachable',
  'robots.txt is a web page': 'robots_html',
  'robots.txt is back': 'robots_back',
  'title changed': 'title_changed',
  'page answers again': 'page_back',
  'noindex gone': 'noindex_removed',
};

/** The fields of an alert the rule reads (ConsoleAlert has them; a webhook alert has `code`). */
export interface AlertFixInput {
  source?: string | null;
  kind?: string | null;
  subject?: string | null;
  /** the stored message id */
  id?: string | null;
  /** a page watch change's own code (webhook payloads) */
  code?: string | null;
}

const low = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** The kind of an alert ('' when it cannot be told). */
export function alertCode(a: AlertFixInput): string {
  const code = low(a.code);
  if (code && ALERT_FIXES[code]) return code;
  const source = low(a.source);
  const kind = low(a.kind);
  if (source === 'expert_request' || kind === 'expert_request') return 'expert_request';
  if (source === 'page_watch' || kind === 'page_watch' || /^watch:/.test(low(a.id))) {
    const subject = low(a.subject);
    if (subject.startsWith('fixed:')) return 'recheck';
    const label = subject.split(':')[0]!.trim();
    if (LABEL_TO_CODE[label]) return LABEL_TO_CODE[label]!;
    const m = low(a.id).match(/^watch:.+:([a-z_]+):[0-9a-f]{8}:\d{4}-\d\d-\d\d$/);
    if (m && ALERT_FIXES[m[1]!]) return m[1]!;
    return '';
  }
  return ALERT_FIXES[kind] ? kind : '';
}

/** What to do about one alert: always a sentence (the general one when the kind is not known). */
export function alertFix(a: AlertFixInput): AlertFix {
  const code = alertCode(a);
  const row = code ? ALERT_FIXES[code] : undefined;
  if (!row) return { code: '', text: GENERIC_ALERT_FIX, guide: null, closes: 'you', known: false };
  return { code, text: row.text, guide: row.guide ?? null, closes: row.closes, known: true };
}

/**
 * True when the daily page watch closes this alert by itself (so the app offers "I fixed it", not "Mark as fixed").
 * REVIEW_APP M6 (2026-12-16): a page watch alert whose code this table does not know (a new engine code, a relabelled one) used to fall
 * to the generic `closes: 'you'`, so "Mark as fixed" resolved a row the watch owns and the watch stopped following it. A page watch row
 * now closes by the watch unless its code is one of the watch's explicit person-closed codes (robots_changed, title_changed, move_undone).
 */
export const alertClosesItself = (a: AlertFixInput): boolean => {
  if (!(low(a.source) === 'page_watch' || low(a.kind) === 'page_watch' || /^watch:/.test(low(a.id)))) return false;
  const f = alertFix(a);
  return f.known ? f.closes === 'watch' : true;
};

// ---- how long an alert has been open ----

/** An alert of this severity open this long is called out on the Alerts page. */
export const OLD_ALERT_DAYS = 7;
const URGENT = ['critical', 'high', 'serious'];

/** Whole days since the alert was first seen (null without a readable date). */
export function alertAgeDays(receivedAt: string | null | undefined, now: Date = new Date()): number | null {
  const t = Date.parse(String(receivedAt ?? ''));
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 864e5));
}

/** "open for 16 days" (null under a day, or without a date). */
export function alertAgeLabel(receivedAt: string | null | undefined, now: Date = new Date()): string | null {
  const d = alertAgeDays(receivedAt, now);
  if (d == null || d < 1) return null;
  return `open for ${d} ${d === 1 ? 'day' : 'days'}`;
}

/** A critical or high alert open for a week or more: the page says so in the alert's own colour. */
export function alertIsOld(a: { severity?: string | null; receivedAt?: string | null }, now: Date = new Date()): boolean {
  const d = alertAgeDays(a.receivedAt, now);
  return d != null && d >= OLD_ALERT_DAYS && URGENT.includes(low(a.severity));
}
