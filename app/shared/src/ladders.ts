import type { LadderLeftOutPage, LadderOverlap, LadderPageState, LadderStatus, PageSearchConsole, RankPoint } from './data';
import { LRU } from './ladder-rules';
import { readingsOf } from './rank-move';
import { isRankFell } from './rank-decisions';

// Keyword ladders on the Pipeline page (PIPELINE_FEATURE_SPEC.md): when two keywords are the same search (rule R1, one search one
// page, §5.4) and which state a ladder is in (§6.2-6.4). Pure functions: the server builds the ladder cards with them, the tool
// forms warn with them.

// ---------- overlap ----------
// Same word rules as the ladder research (n8n/seo-agent/v5/code/Ladder_Pool.js): lower case, one-letter words and stop words out,
// a light stem. Place names stay in: "erp dubai" and "erp abu dhabi" are different searches.
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'near', 'me', 'vs', 'is', 'are', 'what', 'how', 'best', 'top', 'your', 'my']);
const stem = (t: string) =>
  t
    .replace(/ies$/, 'y')
    .replace(/(ing|ed|es|s)$/, '')
    .replace(/[^a-z0-9]/g, '');

/** The words that make a search: "E-invoicing in the UAE" -> ["invoic", "uae"]. */
export function keywordTokens(s: string): string[] {
  const out: string[] = [];
  for (const t of String(s || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)) {
    if (t.length <= 1 || STOP.has(t)) continue;
    const w = stem(t);
    if (w && !out.includes(w)) out.push(w);
  }
  return out;
}

/** Share of words two keyword token lists have in common (Jaccard), 0 when either is empty. */
function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const sb = new Set(b);
  const common = a.filter((t) => sb.has(t)).length;
  return common / (a.length + b.length - common);
}

export const OVERLAP_MIN = 0.75;

/** Two keywords are the same search when their words are the same, or at least 75% the same. */
export function keywordsOverlap(a: string, b: string): boolean {
  return similarity(keywordTokens(a), keywordTokens(b)) >= OVERLAP_MIN;
}

/** For each ladder: the other ladders it overlaps, with its own keywords (main or page) that overlap any keyword of the other one. */
export function ladderOverlaps(ladders: { id: string; head: string; keywords: string[] }[]): Map<string, LadderOverlap[]> {
  const words = ladders.map((l) => {
    const seen = new Set<string>();
    return [l.head, ...l.keywords]
      .filter((k) => String(k || '').trim())
      .map((k) => ({ keyword: k, tokens: keywordTokens(k) }))
      .filter((k) => {
        const sig = [...k.tokens].sort().join(' ');
        if (!sig || seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
  });
  const out = new Map<string, LadderOverlap[]>(ladders.map((l) => [l.id, []]));
  ladders.forEach((a, i) =>
    ladders.forEach((b, j) => {
      if (i === j || a.id === b.id) return;
      const shared = words[i].filter((x) => words[j].some((y) => similarity(x.tokens, y.tokens) >= OVERLAP_MIN)).map((x) => x.keyword);
      if (shared.length) out.get(a.id)!.push({ ladderId: b.id, head: b.head, keywords: shared });
    }),
  );
  return out;
}

// ---------- status ----------

const WEEK = 7 * 864e5;
/** checks that ran (-1 = the check failed: check again, not "does not rank"), oldest first */
const valid = (h: RankPoint[]) => h.filter((p) => p.position >= 0).sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));

/** Won: the main keyword in the top 3 in each of the last 4 checks. */
export function isWon(headHistory: RankPoint[]): boolean {
  const last = valid(headHistory).slice(-4);
  return last.length === 4 && last.every((p) => p.position >= 1 && p.position <= 3);
}

/** Whether a page moved up within the last `weeks` weeks: its latest position against the one at the start of that window. */
export function improvedWithin(history: RankPoint[], weeks: number, now = Date.now()): boolean {
  const h = valid(history);
  if (h.length < 2) return false;
  const since = new Date(now - weeks * WEEK).toISOString();
  const before = h.filter((p) => p.checkedAt <= since);
  const base = before.length ? before[before.length - 1] : h[0];
  const latest = h[h.length - 1];
  if (latest === base || latest.position <= 0) return false;
  return base.position === 0 || latest.position < base.position;
}

export interface StatusPage {
  state: LadderPageState;
  writtenAt: string | null;
  publishedAt: string | null;
  history: RankPoint[];
  /** R111: the written draft did not pass the quality check */
  needsFix?: boolean;
  /** CR23-L: the page's keyword, rung and (stopped / set aside / failed) reason, for the "no pages left" line */
  keyword?: string;
  rung?: number;
  reason?: string;
}

// ---------- CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): what is left of a ladder ----------
// ONE rule with the engine (LRU.ladderState, v5/code/_ladder_rules.js): the Content Cadence reports such a ladder, the Rank Tracker says so,
// and the app shows "No pages left" with its ways forward instead of "Every page is written".

const ROW_STATUS: Record<LadderPageState, string> = { planned: 'planned', gated: 'planned', writing: 'writing', waiting: 'written', published: 'published', merged: 'merged', set_aside: 'set_aside', stopped: 'stopped', failed: 'failed' };

/** What is left of a ladder, from its pages as the app shows them (the engine's rule, on the app's states). Pure. */
export function ladderLeft(pages: readonly Pick<StatusPage, 'state' | 'keyword' | 'rung' | 'reason'>[], won = false) {
  return LRU.ladderState(pages.map((p, i) => ({ keyword: p.keyword || `page ${i + 1}`, rung: p.rung ?? 0, status: ROW_STATUS[p.state] ?? 'planned', reason: p.reason ?? '' })), { won });
}

/** The pages left out of a ladder (stopped by our check, set aside, failed), each with its reason in the client's words. Pure. */
export function leftOutPages(pages: readonly Pick<StatusPage, 'state' | 'keyword' | 'rung' | 'reason'>[]): LadderLeftOutPage[] {
  const st = ladderLeft(pages);
  return (['stopped', 'set_aside', 'failed'] as const).flatMap((kind) => st.closed[kind].map((c) => ({ keyword: c.keyword, kind, reason: c.reason })));
}

const listWords = (k: readonly string[]) => (k.length <= 1 ? k.join('') : `${k.slice(0, -1).join(', ')} and ${k[k.length - 1]}`);
/** "3 planned pages were left out ("a": our check advised against it; "b" and "c": not the right searches for this ladder)". Pure. */
export function leftOutText(list: readonly LadderLeftOutPage[]): string {
  if (!list.length) return '';
  const part = (kind: LadderLeftOutPage['kind']) => {
    const k = list.filter((x) => x.kind === kind).map((x) => `"${x.keyword}"`);
    if (!k.length) return '';
    const one = k.length === 1;
    const why = kind === 'stopped' ? `our check advised against ${one ? 'it' : 'them'}` : kind === 'failed' ? `${one ? 'its' : 'their'} writing stopped without a result` : `not the right ${one ? 'search' : 'searches'} for this ladder`;
    return `${listWords(k)}: ${why}`;
  };
  const parts = (['stopped', 'set_aside', 'failed'] as const).map(part).filter(Boolean);
  return `${plural(list.length, 'planned page')} ${list.length === 1 ? 'was' : 'were'} left out (${parts.join('; ')})`;
}

/** Stuck: pages are live, the first went live 8+ weeks ago, and none of them moved up over the last 8 weeks. */
export function isStuck(pages: StatusPage[], now = Date.now()): boolean {
  const live = pages.filter((p) => p.state === 'published');
  const dates = live.map((p) => p.publishedAt || p.writtenAt).filter((d): d is string => !!d && !Number.isNaN(Date.parse(d)));
  if (!live.length || !dates.length) return false;
  const first = Math.min(...dates.map((d) => Date.parse(d)));
  if (now - first < 8 * WEEK) return false;
  return !live.some((p) => improvedWithin(p.history, 8, now));
}

export const daysSince = (iso: string | null | undefined, now = Date.now()) => (iso && !Number.isNaN(Date.parse(iso)) ? Math.max(0, Math.floor((now - Date.parse(iso)) / 864e5)) : 0);

export interface LadderStatusInput {
  /** the ladder's row in seo_ladder_settings ('' or undefined: no row, i.e. active) */
  settingsStatus?: string;
  /** beyond the website's limit of active ladders (by priority) */
  queued?: boolean;
  pages: StatusPage[];
  headHistory: RankPoint[];
  /** pages of the whole website written and not published yet */
  siteWaiting: number;
  /** the pile-up guard: no new pages while this many wait */
  maxWaiting: number;
  now?: number;
  /** TR28-B (H6): the main keyword's newest check of any kind (an unreadable one, one taken before its page went live), so "not checked yet"
   *  is said only when it never was (headReadingWords) */
  headLast?: HeadCheck | null;
  /** LT-TR-B1: the main keyword's checks, oldest first, each marked when taken before its page went live (noPositionReason reads them) */
  headChecks?: RankPoint[] | null;
  /** rank protection (2026-12-15, CONTRACTS C10.2): the main keyword's state row (seo_keyword_state), passed only when rank protection is on */
  headRank?: { state?: unknown; baseline?: unknown; site_position?: unknown } | null;
  /** the client decided this fall (seo_rank_decisions, current episode, the cadence's rule rankHoldDecidedOf: "ask me later" is no decision):
   *  the status stays `fell`, the line says so */
  headRankDecided?: boolean;
  /** "ask me later" (snooze / remind) runs until this date: the ladder keeps waiting and the line says until when (review M1) */
  headRankWaitUntil?: string | null;
  /** Look after is on for this ladder (it may plan a refresh of the main page; SEO review M9) */
  headLookAfter?: boolean;
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** RANK PROTECTION C1.4: a won ladder whose main keyword is not in the top 3 in its last two readings (display only). */
export const WON_SLIPPED_NOTE = 'Not in the top 3 in the last two checks';

/** The ladder's status and one plain line about it (rules in the LadderStatus doc comment, shared/src/data.ts). */
export function ladderStatus(i: LadderStatusInput): { status: LadderStatus; statusText: string } {
  const now = i.now ?? Date.now();
  const st = String(i.settingsStatus || '');
  const total = i.pages.length;
  const live = i.pages.filter((p) => p.state === 'published').length;
  const waiting = i.pages.filter((p) => p.state === 'waiting');
  const written = i.pages.filter((p) => p.state === 'waiting' || p.state === 'writing' || p.state === 'published').length;
  const toWrite = i.pages.some((p) => p.state === 'planned' || p.state === 'gated');
  const head = valid(i.headHistory).pop()?.position ?? null;

  if (st === 'paused' || st === 'archived')
    return { status: 'paused', statusText: st === 'archived' ? 'Archived: no new pages are written and it cannot be resumed here; positions are still checked every week. Start a new keyword ladder for this search, or contact us if it should come back.' : 'Paused: no new pages are written; positions are still checked every week.' };
  // RANK PROTECTION C10.2 (2026-12-15): the main keyword's confirmed fall (the engine's state slipping / lost) is shown as `fell`, before won:
  // display only (never stored in seo_ladder_settings); a won ladder that fell can be planned again (routes/ladders.ts replan)
  if (i.headRank && isRankFell(i.headRank.state)) {
    const b = Number(i.headRank.baseline);
    const p = Number(i.headRank.site_position);
    const was = Number.isFinite(b) && b > 0 ? ` It was about #${Math.round(b)}` : '';
    const now = String(i.headRank.state).toLowerCase() === 'lost' || !(p > 0) ? (was ? `${was} and is no longer found.` : ' It is no longer found.') : was ? `${was} and is now about #${Math.round(p)}.` : ` It is now about #${Math.round(p)}.`;
    const waitAt = !i.headRankDecided && i.headRankWaitUntil && Number.isFinite(Date.parse(i.headRankWaitUntil)) ? dayText(i.headRankWaitUntil) : '';
    const tail = i.headRankDecided
      ? ' You have chosen what to do; positions are still checked every week.'
      : waitAt
        ? ` You asked us to ask again on ${waitAt}. Until you choose what to do, no page of this ladder is written.`
        : i.headLookAfter
          ? ' Look after is on: it may plan a refresh of the main page, shown on this ladder\'s page 2 days before it starts so you can skip it.'
          : ' Nothing is rewritten until you choose what to do on this ladder\'s page.';
    return { status: 'fell', statusText: `Fell: the main keyword dropped in Google.${now}${tail}` };
  }
  // RANK PROTECTION C1.4 (2026-12-15): the engine checks a won ladder every 28 days (Tracker_Plan LIMITS.won_every_days), not every week; a
  // won ladder whose main keyword is out of the top 3 in its last two readings says so (display only: the status stays won)
  if (st === 'won' || isWon(i.headHistory)) {
    const lastTwo = readingsOf(i.headHistory).slice(-2);
    const slipped = lastTwo.length === 2 && lastTwo.every((p) => !(p.position >= 1 && p.position <= 3));
    return { status: 'won', statusText: `Won: the main keyword has been in the top 3 for 4 checks in a row. No more pages; positions are checked every 4 weeks.${slipped ? ` ${WON_SLIPPED_NOTE}.` : ''}` };
  }
  if (st === 'queued' || i.queued) return { status: 'queued', statusText: 'Queued: it starts when a ladder ahead of it is won, fully written or paused.' };

  const oldest = Math.max(0, ...waiting.map((p) => daysSince(p.writtenAt, now)));
  // R111: a written page whose draft did not pass the quality check is not "waiting to be published" - it needs a fix and a new run
  const fixing = waiting.filter((p) => p.needsFix);
  if (waiting.length && oldest >= 7 && fixing.length)
    return {
      status: 'needs_you',
      statusText: fixing.length === waiting.length
        ? `${plural(fixing.length, 'page')} written ${fixing.length === 1 ? 'needs' : 'need'} your edits before ${fixing.length === 1 ? 'it' : 'they'} can be published: the draft did not pass the quality check, so finish it by hand (each bracket its report lists) and publish it.`
        : `${plural(fixing.length, 'page')} written ${fixing.length === 1 ? 'needs' : 'need'} your edits by hand (the draft did not pass the quality check) and ${waiting.length - fixing.length} ${waiting.length - fixing.length === 1 ? 'is' : 'are'} waiting to be published.`,
    };
  if (waiting.length && oldest >= 7)
    return {
      status: 'needs_you',
      statusText: `${plural(waiting.length, 'page')} ${waiting.length === 1 ? 'is' : 'are'} waiting to be published (the oldest for ${oldest} days): nothing ranks before ${waiting.length === 1 ? 'it is' : 'they are'} live.`,
    };
  if (i.maxWaiting > 0 && i.siteWaiting >= i.maxWaiting && (waiting.length || toWrite))
    return { status: 'needs_you', statusText: `${plural(i.siteWaiting, 'page')} of this website wait to be published: publish them so the ladder can continue.` };
  // CR23-L: nothing planned or on its way while pages were left out: the ladder cannot climb further on its own plan (never "climbing" with
  // "Every page is written"); its page offers the ways forward
  const left = ladderLeft(i.pages);
  const headWords = headReadingWords(head, i.headLast, i.headChecks);
  if (left.exhausted)
    return {
      status: 'no_pages_left',
      statusText: `${live ? `${live} of ${plural(total, 'page')} live` : `None of the ${plural(total, 'page')} is live`} and nothing is left to write: ${leftOutText(leftOutPages(i.pages))}. The main keyword is ${headWords}. Choose a way forward: add supporting pages, improve the main page, plan the ladder again, or stop here.`,
    };
  if (st === 'stuck' || isStuck(i.pages, now))
    return { status: 'stuck', statusText: 'No live page has moved up in 8 weeks: links from other sites, a refresh of the best page or more internal links help.' };
  if (!written) return { status: 'planning', statusText: `Planned: ${plural(total, 'page')}, none written yet.` };
  if (!live) return { status: 'writing', statusText: `${written} of ${plural(total, 'page')} written, none live yet.` };
  // CR23-L: every page live and none left out: said as such (the weekly check follows it; 8 weeks without a move is "stuck", with what to change)
  if (!left.open.length && !left.waiting.length && !left.left_out && left.live.length === total)
    return { status: 'climbing', statusText: `All ${plural(total, 'page')} live; the main keyword is ${headWords}. We check it every week; if no page moves up for 8 weeks, we say what to change.` };
  return {
    status: 'climbing',
    statusText: `${live} of ${plural(total, 'page')} live; the main keyword is ${headWords}.`,
  };
}

// ---------- how the main keyword is checked, and what Search Console says (prod 2026-11-10, devaicon.com) ----------
// The client saw "Not in the top 50" while Google showed them the page on page one. Our reading was right (one neutral desktop check in the
// ladder's country), but it counted a check taken before the page existed, hid Search Console's page figures and never said how we check.

const isoMs = (v: unknown): number => (typeof v === 'string' && v && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : NaN);

/** The history with every reading taken before the page went live marked (kept for the chart; never counted). Pure. */
export function markBeforePublish(history: RankPoint[], publishedAt: string | null | undefined): RankPoint[] {
  const at = isoMs(publishedAt);
  if (Number.isNaN(at)) return history;
  return history.map((h) => (isoMs(h.checkedAt) < at ? { ...h, beforePublish: true } : h));
}

/** The readings that count: a check that worked (0 = not in the top 50) and was taken while the page was live. */
export const countedReadings = (history: RankPoint[]): RankPoint[] => history.filter((h) => h.position >= 0 && !h.beforePublish);

/** Latest, previous and best position from the readings that count (null when none). */
export function countedPositions(history: RankPoint[]): { latest: number | null; previous: number | null; best: number | null } {
  const ok = countedReadings(history);
  const pos = ok.filter((h) => h.position > 0).map((h) => h.position);
  return { latest: ok.length ? ok[ok.length - 1].position : null, previous: ok.length > 1 ? ok[ok.length - 2].position : null, best: pos.length ? Math.min(...pos) : null };
}

/** Google's own address in each market the app offers (the rank check reads Google as searched from that country). */
export const GOOGLE_DOMAINS: Record<string, string> = {
  US: 'google.com', GB: 'google.co.uk', CA: 'google.ca', AU: 'google.com.au', NZ: 'google.co.nz', IE: 'google.ie', PK: 'google.com.pk',
  IN: 'google.co.in', AE: 'google.ae', SA: 'google.com.sa', SG: 'google.com.sg', ZA: 'google.co.za', DE: 'google.de', FR: 'google.fr',
  ES: 'google.es', IT: 'google.it', NL: 'google.nl', BR: 'google.com.br', MX: 'google.com.mx',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "8 Nov 2026" (UTC; the same text on the server and in every browser) */
export const dayText = (iso: string): string => {
  const ms = isoMs(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const oneDecimal = (x: number) => String(Math.round(x * 10) / 10);

/**
 * The note beside the main keyword's position. How we check (Google in the ladder's country, desktop, not signed in, the day), that a
 * person's own searches are personalised, a last check from before the page went live, and, when Search Console shows the page near the
 * top while our check found it nowhere in the top 50, both in one sentence. '' when it was never checked. Pure.
 */
export function rankCheckNote(i: {
  head: string;
  /** the ladder's market: its name and ISO code (empty: not known) */
  country: string;
  iso: string;
  /** the readings of the main keyword (desktop), oldest first, each marked when taken before the page went live */
  history: RankPoint[];
  /** the main page's live date ('' / null: not live, or not a page of this ladder) */
  publishedAt?: string | null;
  /** the main page's own Search Console figures */
  gsc?: PageSearchConsole | null;
}): string {
  const worked = i.history.filter((h) => h.position >= 0);
  const counted = countedReadings(i.history);
  const last = counted[counted.length - 1] ?? null;
  const domain = GOOGLE_DOMAINS[String(i.iso || '').toUpperCase()] ?? '';
  const where = i.country ? `Google ${i.country}${domain ? ` (${domain})` : ''}` : 'Google';
  if (!last) {
    // LT-TR-B1: checks taken since the page went live that could not read Google's results are the reason, not the older pre-launch check
    // (review: also when EVERY check was unreadable, so the note and the ladder's status always say the same thing)
    const why = noPositionReason(i.history);
    if (why?.kind === 'unreadable')
      return `Our ${why.unread.length === 1 ? 'check' : 'checks'} since the page went live (${why.unread.map((h) => dayText(h.checkedAt)).join(', ')}) could not read Google's results for this search, so there is no position yet; the next weekly check on ${where}, desktop, not signed in, tries again.`;
    if (!worked.length) return '';
    const before = worked[worked.length - 1];
    return `Our last check, on ${dayText(before.checkedAt)}, was taken before the page went live${i.publishedAt ? ` on ${dayText(i.publishedAt)}` : ''}, so it does not count; the next weekly check on ${where}, desktop, not signed in, is the first one that does.`;
  }
  const how = `We check ${where}, desktop, not signed in; last checked ${dayText(last.checkedAt)}. Your own searches are personalised (your place, your history, your account), so they can show something else.`;
  const g = i.gsc;
  if (last.position === 0 && g && g.impressions > 0 && g.position != null && g.position > 0 && g.position <= 10)
    return `Search Console shows this page at an average position of ${oneDecimal(g.position)} (${g.impressions} ${g.impressions === 1 ? 'time' : 'times'} shown, every search and place, last 28 days), while our check of "${i.head}" did not find it in the top 50, because Search Console counts every search and place where Google showed the page and our check reads this one search in one place. ${how}`;
  return how;
}

// ---------- "see what Google showed" (prod 2026-11-11, devaicon.com) ----------
// The client kept seeing "Not in the top 50" while their own Google showed the blog post on page one. A fresh neutral reading (DataForSEO,
// Pakistan and Lahore, desktop and mobile, 100 results) put the page at #59 to #64 for "ai in industrial automation": our reading was right,
// but the client could neither see what our check saw nor open the same search themselves. The ladder now shows the top 10 of the latest
// check with the site's place, and a link to the same search in the ladder's market.

/**
 * A link that opens one search on Google as our check reads it: the market's own Google address, the market as the country (gl) and the
 * language, with personalised results asked off (pws=0; Google may still use the place a search is made from, so a private window is the
 * closest match). '' without a keyword. Pure.
 */
export function googleSearchLink(keyword: string, iso?: string | null, language?: string | null): string {
  const q = String(keyword || '').trim();
  if (!q) return '';
  const cc = String(iso || '').trim().toUpperCase();
  const host = GOOGLE_DOMAINS[cc] ?? 'google.com';
  const hl = String(language || '').trim().toLowerCase() || 'en';
  const params = [`q=${encodeURIComponent(q).replace(/%20/g, '+')}`, `hl=${encodeURIComponent(hl)}`, ...(/^[A-Z]{2}$/.test(cc) ? [`gl=${cc.toLowerCase()}`] : []), 'pws=0'];
  return `https://www.${host}/search?${params.join('&')}`;
}

/** One result of a stored check, as the client reads it: the site (the address when Google gave it) and the title. */
export interface GoogleResultLine {
  position: number;
  site: string;
  url: string;
  title: string;
  ours: boolean;
}

const hostKey = (u: string) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');

/**
 * The top results of the latest check, each with its site and whether it is this website (a subdomain counts). Results Google showed
 * behind a redirect link carry only their site (`host`), never a guessed address. Pure.
 */
export function googleResultLines(top: readonly { position: number; url: string; title: string; host?: string }[], domain: string, max = 10): GoogleResultLine[] {
  const our = hostKey(domain);
  return top
    .map((t) => {
      const site = hostKey(t.host || t.url);
      return { position: Number(t.position) || 0, site, url: t.url || '', title: String(t.title || ''), ours: !!our && !!site && (site === our || site.endsWith(`.${our}`)) };
    })
    .filter((t) => t.position > 0 && t.site)
    .sort((a, b) => a.position - b.position)
    .slice(0, max);
}

/**
 * The plain line under that list: where this website was in the check (desktop, and the phone reading when one was bought). Pure.
 * `position` 0 = not in the results we read (`depth`, 50 for the weekly check), -1 = the check could not tell, null = never checked.
 */
export function googleReadingLine(i: { position: number | null; depth?: number; mobile?: { position: number } | null }): string {
  const depth = i.depth && i.depth > 0 ? i.depth : 50;
  const at = (p: number | null) => (p == null ? 'not checked yet' : p > 0 ? `#${p}` : p === 0 ? `not in the top ${depth}` : 'could not be told');
  const phone = i.mobile && i.mobile.position >= 0 ? `; on a phone ${at(i.mobile.position)}` : '';
  return `Your website in this check: ${at(i.position)} on a computer${phone}.`;
}

/** A host-agnostic page key: no scheme, no www., no query or fragment, no trailing slash. */
const pageKey = (u: string) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

/**
 * One page's own Search Console figures (the page inventory's 28-day row), its addresses added up (its live address and the address it
 * moved to or from); position averaged over the impressions. null when none of the addresses was measured. Pure.
 */
export function pageSearchConsole(urls: readonly string[], rows: readonly { url?: unknown; impressions?: unknown; clicks?: unknown; position?: unknown; measured_at?: unknown }[]): PageSearchConsole | null {
  const keys = new Set(urls.map(pageKey).filter(Boolean));
  if (!keys.size) return null;
  const seen = new Set<string>();
  let impressions = 0, clicks = 0, weighted = 0, measuredAt = '';
  const used: string[] = [];
  for (const r of rows) {
    const u = String(r.url ?? '');
    const k = pageKey(u);
    const at = String(r.measured_at ?? '');
    if (!keys.has(k) || seen.has(k) || !at) continue;
    seen.add(k);
    used.push(u);
    const imp = Math.max(0, Number(r.impressions) || 0);
    const pos = Number(r.position) || 0;
    impressions += imp;
    clicks += Math.max(0, Number(r.clicks) || 0);
    if (imp > 0 && pos > 0) weighted += imp * pos;
    if (at > measuredAt) measuredAt = at;
  }
  if (!used.length) return null;
  return { impressions, clicks, position: impressions > 0 && weighted > 0 ? Math.round((weighted / impressions) * 10) / 10 : null, measuredAt, urls: used };
}

// ---------- TR28-B (tester report 2026-11-28, H6): the main keyword's reading, in words, one rule ----------
// devaicon.com: the Pipeline said the main keyword was "not checked yet" while it had been checked four times (two checks before its page went
// live, two whose results could not be read), and Rankings showed the pre-launch "not in the top 50". Both screens now read the ladder pages
// of buildLadders (counted readings only) and say why there is no position.

/** One check of a keyword: its position (-1: the results could not be read) and whether it was taken before the page went live. */
export interface HeadCheck {
  position: number;
  beforePublish?: boolean;
}

/** The newest check in a history, of any kind (null: never checked). Pure. */
export const lastCheck = (history: readonly RankPoint[]): HeadCheck | null =>
  history.length ? [...history].sort((a, b) => a.checkedAt.localeCompare(b.checkedAt))[history.length - 1] : null;

/** "at #7" / "not in the top 50 yet" / why there is no position yet, from the counted position and the newest check (or, better, the whole
 *  history: noPositionReason). Pure. */
export function headReadingWords(head: number | null, last?: HeadCheck | null, history?: readonly RankPoint[] | null): string {
  if (head != null) return head > 0 ? `at #${head}` : 'not in the top 50 yet';
  if (history) return noPositionReason(history)?.words ?? 'not checked yet';
  if (!last) return 'not checked yet';
  if (last.position < 0) return 'not known yet: the last check could not read Google\'s results for it, and the next check tries again';
  return 'not known yet: it was only checked before its page went live';
}

/** TR28-B (L1): what a ladder page's step is called, one rule for every screen and card: the head term's own page (rung 4) is "Main page",
 *  never "Rung 4"; a supporting page is "Rung 1" to "Rung 3" (the plan's levels: a short plan starts at rung 2). Pure. */
export const ladderStepName = (rung: number): string => (Number(rung) >= 4 ? 'Main page' : `Rung ${Number(rung) || 1}`);

// ---------- LT-TR-B1 (launch test 2026-12-01): why a page has no position, one rule for Rankings, the ladder page and the ladder status ----------
// devaicon.com, "agentic ai development in uae": checked 6 and 8 Nov (before its page went live on 13 Nov 09:30), 13 Nov 01:13 (also before),
// then 20 and 27 Nov (Google's results could not be read). Rankings showed a bare "-", the ladder's status said the last check could not read
// Google's results, the note under the main keyword said its last check came before the page went live and the next one would be the first
// to count, and the hero said "Not checked yet". One reading of the whole history now.

export type NoPositionKind = 'never' | 'unreadable' | 'before_live';

export interface NoPositionReason {
  kind: NoPositionKind;
  /** lower case, to follow "the main keyword is" / "Google position" ("not known yet: ...") */
  words: string;
  /** the checks taken since the page went live whose results could not be read (oldest first; 'unreadable' only) */
  unread: RankPoint[];
}

/**
 * Why a keyword has no counted position (null: it has one). The checks taken while the page was live decide: when there are some, none of them
 * read Google's results; when every check came before the page went live, none counts yet; no check at all is "not checked yet". The history
 * is the one the screens show, each check taken before the page went live marked (markBeforePublish). Pure.
 */
export function noPositionReason(history: readonly RankPoint[] | null | undefined): NoPositionReason | null {
  const all = [...(history ?? [])].sort((a, b) => a.checkedAt.localeCompare(b.checkedAt));
  if (countedReadings(all).length) return null;
  if (!all.length) return { kind: 'never', words: 'not checked yet', unread: [] };
  const since = all.filter((h) => !h.beforePublish);
  if (since.length)
    return {
      kind: 'unreadable',
      words: `not known yet: ${since.length === 1 ? 'the last check' : `the last ${since.length} checks`} could not read Google's results for it, and the next weekly check tries again`,
      unread: since,
    };
  return { kind: 'before_live', words: 'not known yet: it was only checked before its page went live', unread: [] };
}
