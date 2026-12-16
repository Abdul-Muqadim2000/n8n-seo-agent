// RANK PROTECTION A2 (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C7, C9, C10, C11): the app's own rules over the
// engine's keyword states. Pure (no I/O), shared by the server (Needs you, the decision route, Look after, suppression, the ladder status)
// and the web (A3 reads the same views).
//
// The engine writes seo_keyword_state (state, diagnosis, diagnosis_sure, choices_json, tier, incident, episode ...); the app writes only
// seo_rank_decisions (one row per search and fall episode). Nothing here computes a state: the app reads the engine's.

import { LRU } from './ladder-rules';
import { cycleNorm } from './cycles';
import { RANK_CHOICES, RANK_HELD_STATES, type KeywordStateRow, type RankChoice, type RankDecisionRow } from './rank-protect';
import { RST } from './rank-state';

type Row = Record<string, unknown>;
const S = (v: unknown) => (v == null ? '' : String(v)).trim();
const N = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const B = (v: unknown) => v === true || /^(true|1|yes)$/i.test(S(v));
const ms = (v: unknown) => {
  const t = Date.parse(S(v));
  return Number.isFinite(t) ? t : NaN;
};
const DAY = 864e5;

/** the states of a confirmed fall (the engine's RST.FELL): the only ones a decision card or the display status `fell` follows */
export const RANK_FELL_STATES: readonly string[] = RST.FELL;
export const isRankFell = (state: unknown): boolean => RANK_FELL_STATES.includes(S(state).toLowerCase());
export const isRankHeld = (state: unknown): boolean => (RANK_HELD_STATES as readonly string[]).includes(S(state).toLowerCase());

/** Contract limits (R3 section 3, V1 F14 / F23), one place */
export const RANK_LIMITS = {
  /** decision cards a website gets in a week (R3 rule 4) */
  cardsPerWeek: 3,
  /** "Remind me in 2 weeks" */
  snoozeDays: 14,
  /** the longest a reminder may wait */
  remindMaxDays: 60,
  /** Look after: refreshes a month for one ladder when its row has no cap */
  lookAfterCapDefault: 1,
  /** Look after: automatic actions on one page in `perPageDays` (cant_tell counts) */
  lookAfterPerPage: 2,
  perPageDays: 183,
  /** Look after pauses after this many automatic actions that did not bring the page back (not_back or cant_tell) */
  pauseAfter: 2,
  /** page snapshots are kept this long (C11) */
  snapshotDays: 365,
} as const;

/** decision choices that answer the card for the whole episode; snooze / remind answer it until `until` only */
const ANSWERS = new Set<RankChoice>(['leave', 'refresh', 'replan', 'stop']);
const WAITS = new Set<RankChoice>(['snooze', 'remind']);

/** seo_rank_decisions key: '<state key>|<episode>' */
export const rankDecisionKey = (stateKey: string, episode: string) => `${S(stateKey)}|${S(episode)}`;

const choiceList = (row: Row): Row[] => {
  try {
    const raw = S(row.choices_json) ? JSON.parse(S(row.choices_json)) : null;
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray(raw.choices) ? raw.choices : [];
    return (list as unknown[]).map((c) => (c && typeof c === 'object' ? (c as Row) : { choice: S(c) }));
  } catch {
    return [];
  }
};
const idOf = (c: Row) => S(c.choice ?? c.id ?? c.kind).toLowerCase();

/**
 * The choices a client may decide on for a row, in the engine's order. The engine writes `choices_json` on every row (RST.choices objects,
 * or plain ids): what it holds is the answer, an empty list too (nothing is offered, e.g. a `watch` row). Only a row with no such column at
 * all (an older engine) asks the kit's own RST.choices; there is no fixed set (review M5: a fallback must never offer a paid refresh the
 * engine did not). `fix` (a step on the website: D1 / D1b / D2) is a site task, never a decision here.
 */
export function rankChoicesOf(row: Pick<KeywordStateRow, 'choices_json' | 'diagnosis'> | Row): RankChoice[] {
  const r = row as Row;
  const keep = (list: Row[]) => [...new Set(list.map(idOf).filter((c): c is RankChoice => (RANK_CHOICES as readonly string[]).includes(c)))];
  if (r.choices_json !== undefined) return r.choices_json === null ? [] : keep(choiceList(r));
  try {
    return keep(RST.choices(r, null) as unknown as Row[]);
  } catch {
    return [];
  }
}

/**
 * Whether the client may decide on this row at all (review M5): an earned search in a confirmed fall that is not a measurement problem of
 * ours, or a watch row whose page has a problem to fix first (the engine offers "remind me" there). The card's tier is not asked: a client
 * may change an answer already given in the same fall.
 */
export function rankDecidable(row: Row): boolean {
  if (!row || row.error || !S(row.key) || !S(row.episode) || !B(row.earned)) return false;
  const d = S(row.diagnosis).toUpperCase();
  if (d === 'D0') return false;
  if (isRankFell(row.state)) return true;
  return S(row.state).toLowerCase() === 'watch' && (d === 'D1' || d === 'D1B' || d === 'D2');
}

/** A refresh the engine offers but that must wait (the page is still settling after a change, or a Google update is rolling out): its reason and date. */
export function rankRefreshWaitOf(row: Row): { blocked: 'settle' | 'update'; until: string } | null {
  const c = choiceList(row).find((x) => idOf(x) === 'refresh');
  const b = S(c?.blocked);
  return b === 'settle' || b === 'update' ? { blocked: b, until: S(c?.until) } : null;
}

/** The choice the engine marked as suggested (only when its diagnosis is sure), or null. */
export function rankSuggestedOf(row: Row): RankChoice | null {
  if (S(row.diagnosis_sure).toLowerCase() !== 'sure') return null;
  const hit = choiceList(row).find((c) => c.suggested === true);
  const id = hit ? idOf(hit) : '';
  return (RANK_CHOICES as readonly string[]).includes(id) ? (id as RankChoice) : null;
}

/** The decisions of the row's CURRENT episode, newest first (a decision of an earlier fall never answers this one). */
export function rankDecisionsOf(row: Pick<KeywordStateRow, 'key' | 'episode'> | Row, decisions: readonly (RankDecisionRow | Row)[]): Row[] {
  const key = S((row as Row).key);
  const ep = S((row as Row).episode);
  if (!key || !ep) return [];
  return (decisions as Row[]).filter((d) => d && !d.error && S(d.state_key) === key && S(d.episode) === ep).sort((a, b) => S(b.at).localeCompare(S(a.at)));
}

/**
 * The decision that answers the row's card now, or null: leave / refresh / replan / stop for the whole episode, snooze / remind until their
 * `until` (after it the card is back, as the same card).
 */
export function rankAnswerOf(row: Row, decisions: readonly Row[], now = Date.now()): Row | null {
  for (const d of rankDecisionsOf(row, decisions)) {
    const c = S(d.choice).toLowerCase() as RankChoice;
    if (ANSWERS.has(c)) return d;
    if (WAITS.has(c) && ms(d.until) > now) return d;
  }
  return null;
}

/** A refresh of this episode already started (its run's request id is on the decision row). Pass decisions without failed refreshes
 *  (rankWithoutFailed): a refresh whose run failed never answers the fall (review M2). */
export const rankRefreshedOf = (row: Row, decisions: readonly Row[]): Row | null =>
  rankDecisionsOf(row, decisions).find((d) => S(d.choice).toLowerCase() === 'refresh' && S(d.request_id)) ?? null;

/** The decisions without the refreshes whose run failed (by request id): such a refresh did not happen, so it answers nothing (review M2). */
export const rankWithoutFailed = (decisions: readonly Row[], failedRequestIds: ReadonlySet<string> | null | undefined): Row[] =>
  failedRequestIds?.size ? decisions.filter((d) => !(S(d.choice).toLowerCase() === 'refresh' && S(d.request_id) && failedRequestIds.has(S(d.request_id)))) : [...decisions];

/**
 * The hold's rule, one for the app and the engine (review M1; Cadence_Plan.js rpDecided, server rankHold.ts): the client decided this fall
 * when a decision of its CURRENT episode is anything but "ask me later" (snooze / remind). A snoozed fall keeps its ladder waiting.
 */
export function rankHoldDecidedOf(row: Row, decisions: readonly Row[]): boolean {
  return rankDecisionsOf(row, decisions).some((d) => !WAITS.has(S(d.choice).toLowerCase() as RankChoice));
}

/** "Ask me later" still running for this fall (snooze / remind whose date is ahead, and no real decision since): its choice and date. */
export function rankWaitOf(row: Row, decisions: readonly Row[], now = Date.now()): { choice: 'snooze' | 'remind'; until: string } | null {
  if (rankHoldDecidedOf(row, decisions)) return null;
  const d = rankDecisionsOf(row, decisions)[0];
  const c = S(d?.choice).toLowerCase();
  return d && (c === 'snooze' || c === 'remind') && ms(d.until) > now ? { choice: c, until: S(d.until) } : null;
}

/** A row the app may ask about: earned, a confirmed fall, tier 2 (the engine's card tier), not a measurement problem of ours. */
export function rankFallCandidate(row: Row): boolean {
  if (!row || row.error || !S(row.key) || !S(row.episode)) return false;
  if (!B(row.earned)) return false;
  if (!isRankFell(row.state)) return false;
  if (N(row.tier) !== 2) return false;
  return S(row.diagnosis).toUpperCase() !== 'D0';
}

/** impressions lost in the market (Google's previous window minus the current one), the order of the cards (most lost first) */
export const rankImpressionsLost = (row: Row): number => Math.max(0, (N(row.g_prev_impressions) ?? 0) - (N(row.g_impressions) ?? 0));

/** One decision card: a search, or a site-wide incident (C5.12: one card for the searches that fell together). */
export type RankFallGroup =
  | { kind: 'search'; noticeKey: string; episode: string; row: Row; lost: number }
  | { kind: 'incident'; noticeKey: string; episode: string; incident: string; rows: Row[]; lost: number };

/** the notice key of a group (one per search per episode; an incident is its own key) */
export const rankNoticeKeyOf = (g: Pick<RankFallGroup, 'noticeKey' | 'episode'>) => `${g.noticeKey}|${g.episode}`;

/**
 * The cards the website's rows ask for, most impressions lost first: every candidate row with no answer in its episode; the rows of one
 * incident are one card (shown while any of its rows is still open).
 */
export function rankFallGroups(rows: readonly Row[], decisions: readonly Row[], now = Date.now()): RankFallGroup[] {
  const open = rows.filter((r) => rankFallCandidate(r) && !rankAnswerOf(r, decisions, now));
  const out: RankFallGroup[] = [];
  const incidents = new Map<string, Row[]>();
  for (const r of open) {
    const inc = S(r.incident);
    if (inc) incidents.set(inc, [...(incidents.get(inc) ?? []), r]);
    else out.push({ kind: 'search', noticeKey: S(r.key), episode: S(r.episode), row: r, lost: rankImpressionsLost(r) });
  }
  for (const [incident, list] of incidents) {
    // one search alone under an incident mark is a card of its own (an incident is several searches)
    if (list.length === 1) out.push({ kind: 'search', noticeKey: S(list[0]!.key), episode: S(list[0]!.episode), row: list[0]!, lost: rankImpressionsLost(list[0]!) });
    else out.push({ kind: 'incident', noticeKey: `incident:${incident}`, episode: incident, incident, rows: list, lost: list.reduce((t, r) => t + rankImpressionsLost(r), 0) });
  }
  return out.sort((a, b) => b.lost - a.lost || a.noticeKey.localeCompare(b.noticeKey));
}

/**
 * The weekly cap (R3 rule 4, CONTRACTS C9.4): the cards already shown stay (until answered); new ones open only while fewer than
 * `cardsPerWeek` opened in the last 7 days. `noticed`: notice keys (rankNoticeKeyOf) already shown; `openedThisWeek`: how many opened in
 * the last 7 days. Returns the cards to show (at most `cardsPerWeek`), the new ones among them, and how many more wait.
 */
export function rankFallPick(groups: readonly RankFallGroup[], noticed: ReadonlySet<string>, openedThisWeek: number): { show: RankFallGroup[]; fresh: RankFallGroup[]; more: number } {
  const known = groups.filter((g) => noticed.has(rankNoticeKeyOf(g)));
  let room = Math.max(0, RANK_LIMITS.cardsPerWeek - openedThisWeek);
  const fresh: RankFallGroup[] = [];
  for (const g of groups) {
    if (noticed.has(rankNoticeKeyOf(g))) continue;
    if (room <= 0) break;
    fresh.push(g);
    room--;
  }
  const all = groups.filter((g) => known.includes(g) || fresh.includes(g));
  const show = all.slice(0, RANK_LIMITS.cardsPerWeek);
  return { show, fresh: fresh.filter((g) => show.includes(g)), more: groups.length - show.length };
}

/**
 * The searches whose decision card is open, the ONE gate every screen uses (review M3: Needs you, Rankings, the ladder page): only cards the
 * job opened (`noticed`: rank_fall_notices keys), at most `cardsPerWeek` shown, a site-wide incident as one card for its searches, nothing
 * while the kill switch is on (G5: no new cards). The rest show their chip and "How we know" only.
 */
export function rankOpenCardKeys(rows: readonly Row[], decisions: readonly Row[], noticed: ReadonlySet<string>, o: { killed: boolean; now?: number }): Set<string> {
  if (o.killed) return new Set();
  const { show } = rankFallPick(rankFallGroups(rows, decisions, o.now ?? Date.now()), noticed, RANK_LIMITS.cardsPerWeek);
  return new Set(show.flatMap((g) => (g.kind === 'incident' ? g.rows.map((r) => S(r.key)) : [S(g.row.key)])));
}

const pos = (v: unknown) => {
  const n = N(v);
  return n != null && n > 0 ? Math.round(n) : null;
};

/** "How we know", one line (V1 F18): our clean checks, and Google's own figures only when they are not thin. */
export function rankHowWeKnow(row: Row): string {
  let basis: Row = {};
  try {
    basis = S(row.basis_json) ? (JSON.parse(S(row.basis_json)) as Row) : {};
  } catch {
    basis = {};
  }
  const clean = N(basis.clean_n) ?? 0;
  const checks = clean > 0 ? `${clean} of our checks of Google's results` : 'Our checks of Google\'s results';
  const thin = S(row.hold_reason) === 'thin' || (N(row.g_days) ?? 0) < 5;
  const g = pos(row.g_position);
  if (!thin && g)
    return `${checks} and Google's own figures agree (about #${g} in Search Console over the last 2 weeks${N(row.g_impressions) != null ? `, ${Math.round(N(row.g_impressions)!)} impressions` : ''}).`;
  // RP fix-app3 (REVIEW_VERIFY M-2): a fall that is confirmed (slipping / lost) never reads as "not confirmed": our checks confirmed it, and
  // Google's own figures are too few to add to that
  if (isRankFell(row.state))
    return `${clean > 0 ? `Confirmed by ${clean} of our checks` : 'Confirmed by our checks'}; Google shows this search too rarely for its own figures to add to that.`;
  return `${clean > 0 ? `Seen in ${clean} of our checks` : 'Seen in our checks'}; Google has too few searches for this to confirm.`;
}

/**
 * RP fix-app3 (REVIEW_SEO M8): Google shows this search too rarely in its market for Look after to act on it by itself (the kit's
 * RST.lookAfterMay needs Google's figure not thin). The engine's own reason `google_thin` (on the state, or on its refresh choice) first; until
 * the engine says so for every earned search, the state's Google figure: basis_json.g_thin, else fewer than 4 impressions or 3 days in the
 * last 2 weeks (the kit's CONFIG.thin).
 */
export function rankGoogleThin(row: Row): boolean {
  let basis: Row = {};
  try {
    basis = S(row.basis_json) ? ((JSON.parse(S(row.basis_json)) as Row) ?? {}) : {};
  } catch {
    basis = {};
  }
  const refresh = choiceList(row).find((c) => idOf(c) === 'refresh');
  if ([S(row.look_after_why), S(basis.look_after_why), S(refresh?.look_after_why)].includes('google_thin')) return true;
  const flag = basis.g_thin;
  if (flag === true || flag === 'true') return true;
  if (flag === false || flag === 'false') return false;
  const imp = N(row.g_impressions);
  return imp == null || imp < 4 || (N(row.g_days) ?? 0) < 3;
}

/** The card's title: `"<keyword>" fell from about #B to about #N`, or no longer found (never "gone": we cannot prove absence). */
export function rankFallTitle(row: Row): string {
  const kw = S(row.keyword);
  const b = pos(row.baseline);
  const now = pos(row.site_position);
  if (S(row.state).toLowerCase() === 'lost' || !now) return b ? `"${kw}" is no longer found on Google (it was about #${b})` : `"${kw}" is no longer found on Google`;
  return b ? `"${kw}" fell from about #${b} to about #${now}` : `"${kw}" fell to about #${now}`;
}

const NOTHING_REWRITTEN = 'Nothing on your page is rewritten until you choose what to do.';
/** on a ladder with Look after on, the card says what Look after may do instead (SEO review M9) */
const LOOK_AFTER_MAY = 'Look after is on for this ladder: it may plan a refresh of this page, shown 2 days before it starts so you can skip it.';
/** RP fix-app3 (REVIEW_SEO M8): Look after is on, but Google shows this search too rarely for it to act by itself */
const LOOK_AFTER_THIN = 'Look after is on for this ladder, but Google shows this search too rarely for it to refresh the page by itself, so nothing on your page is rewritten until you choose what to do.';
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The Needs-you item of one card (kind `rank_fall`). `more`: cards waiting behind the weekly cap (said on the last card). */
export function rankFallItem(g: RankFallGroup, more = 0, lookAfterLadders?: ReadonlySet<string>): {
  id: string;
  kind: 'rank_fall';
  severity: 'warning';
  title: string;
  detail: string;
  action: { label: string; page: string; ladderId?: string };
  ladderId?: string;
} {
  const tail = more > 0 ? ` ${more} more ${more === 1 ? 'search needs' : 'searches need'} a decision; ${more === 1 ? 'it is' : 'they are'} shown once you have decided on these.` : '';
  if (g.kind === 'incident') {
    const kws = g.rows.map((r) => `"${S(r.keyword)}"`);
    return {
      id: `rank:fall:${g.noticeKey}`,
      kind: 'rank_fall',
      severity: 'warning',
      title: `${g.rows.length} searches fell in the same 2 weeks`,
      detail: `They fell together, so they are shown as one item: ${list(kws.slice(0, 5))}${kws.length > 5 ? ` and ${kws.length - 5} more` : ''}. ${NOTHING_REWRITTEN}${tail}`,
      action: { label: 'See the searches', page: 'rankings' },
    };
  }
  const lid = S(g.row.ladder_id);
  return {
    id: `rank:fall:${g.noticeKey}`,
    kind: 'rank_fall',
    severity: 'warning',
    title: rankFallTitle(g.row),
    detail: `${rankHowWeKnow(g.row)} ${lid && lookAfterLadders?.has(lid) ? (rankGoogleThin(g.row) ? LOOK_AFTER_THIN : LOOK_AFTER_MAY) : NOTHING_REWRITTEN}${tail}`,
    action: lid ? { label: 'Choose what to do', page: `pipeline/ladders/${lid}`, ladderId: lid } : { label: 'Choose what to do', page: 'rankings' },
    ...(lid ? { ladderId: lid } : {}),
  };
}

// ---------- suppression of the parallel advice (C9.5) ----------

export interface RankHeldKeys {
  /** the held searches (keyword, market) */
  searches: { keyword: string; market: string }[];
  /** the held pages (urlKey of target / holder / site page) */
  urls: Set<string>;
  /** the ladders with a search in a confirmed fall the client has not answered (their next-rung steps wait too, as the cadence holds them) */
  ladders: Set<string>;
}

/** urlKey: no scheme, no www., host lower-cased, no query / fragment / trailing slash ('' without a scheme); the engine's RST.urlKey */
export function rankUrlKeyOf(url: unknown): string {
  const m = S(url).match(/^https?:\/\/([^/?#]+)([^?#]*)/i);
  if (!m) return '';
  const host = m[1]!.toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, '');
  return (host + m[2]!.replace(/\/+$/, '')).slice(0, 300);
}

/**
 * The searches and pages whose parallel advice is held: every row in watch / slipping / lost / recovering / parked. `market`: the website's
 * market, or a function giving a row's own market (review L9: a search measured in another market than the website's is matched there).
 * The ladders: the cadence's rule (rankHoldDecidedOf, review M1): a snoozed fall still holds its ladder.
 */
export function rankHeldKeysOf(rows: readonly Row[], market: string | ((row: Row) => string), decisions: readonly Row[] = [], now = Date.now()): RankHeldKeys {
  void now;
  const held = rows.filter((r) => r && !r.error && isRankHeld(r.state));
  const urls = new Set<string>();
  for (const r of held) for (const u of [r.target_url, r.holder_url, r.site_url]) if (rankUrlKeyOf(u)) urls.add(rankUrlKeyOf(u));
  const ladders = new Set(held.filter((r) => S(r.ladder_id) && isRankFell(r.state) && !rankHoldDecidedOf(r, decisions)).map((r) => S(r.ladder_id)));
  const mk = typeof market === 'function' ? market : () => market;
  return { searches: held.map((r) => ({ keyword: S(r.keyword), market: mk(r) })), urls, ladders };
}

/** Is this advice (a search and / or a page) held? Same search = LRU.sameSearch in the website's market, or the same normalised words. */
export function rankSuppressed(held: RankHeldKeys | null | undefined, item: { keyword?: unknown; url?: unknown; ladderId?: unknown }): boolean {
  if (!held) return false;
  if (S(item.ladderId) && held.ladders.has(S(item.ladderId))) return true;
  const u = rankUrlKeyOf(item.url);
  if (u && held.urls.has(u)) return true;
  const kw = S(item.keyword);
  if (!kw) return false;
  return held.searches.some((s) => cycleNorm(s.keyword) === cycleNorm(kw) || LRU.sameSearch(kw, s.keyword, s.market));
}

// ---------- the ladder's display status `fell` (C10.2) ----------

/** The head row of a ladder (its main keyword's state row): rung 4, else the row of the head keyword. */
export function rankHeadRowOf(rows: readonly Row[] | null | undefined, ladderId: string, head: string): Row | null {
  if (!rows?.length || !ladderId) return null;
  const mine = rows.filter((r) => r && !r.error && S(r.ladder_id) === ladderId);
  return mine.find((r) => N(r.rung) === 4) ?? mine.find((r) => cycleNorm(S(r.keyword)) === cycleNorm(head)) ?? null;
}

// ---------- Look after this ladder (C7) ----------

export type LookAfterCode =
  | 'act'
  | 'off'
  | 'killed'
  | 'not_fallen'
  | 'decided'
  | 'not_sure'
  | 'not_competitor'
  | 'thin'
  | 'held'
  | 'not_large'
  | 'no_page'
  | 'month_cap'
  | 'page_cap'
  | 'paused'
  /** a Google update is rolling out or announced (the engine's refresh choice is blocked, or its Look-after flag says so) */
  | 'update'
  /** the page changed recently (ours, or the engine's settle period): Google is still reading it */
  | 'settle'
  /** several searches fell together: the client is asked */
  | 'incident'
  /** the page was changed by someone else since we last wrote it (Page Watch): we never overwrite the client's own edit */
  | 'client_edit'
  /** the decisions, the content log or the Page Watch could not be read: nothing is done on a guess */
  | 'unread';

/** a Look-after decision's note names its ladder and page (the decision row has no columns for them) */
export const lookAfterNote = (ladderId: string, url: string) => `look_after ladder=${S(ladderId)} page=${S(url)}`;
export function lookAfterNoteOf(note: unknown): { ladderId: string; url: string } | null {
  const m = S(note).match(/^look_after ladder=(\S*) page=(\S*)/);
  return m ? { ladderId: m[1]!, url: m[2]! } : null;
}

/** What became of an action (by its run's request id): the state row's own outcome, or an outcome in its events. '' = not known yet. */
export function rankOutcomeOf(requestId: string, rows: readonly Row[]): string {
  const id = S(requestId);
  if (!id) return '';
  for (const r of rows) {
    if (!r || r.error) continue;
    if (S(r.action_ref) === id && S(r.outcome)) return S(r.outcome).toLowerCase();
    let ev: unknown = [];
    try {
      ev = JSON.parse(S(r.events_json) || '[]');
    } catch {
      ev = [];
    }
    if (Array.isArray(ev))
      for (const e of ev)
        if (e && typeof e === 'object' && [(e as Row).ref, (e as Row).action_ref, (e as Row).request_id].some((x) => S(x) === id) && S((e as Row).outcome)) return S((e as Row).outcome).toLowerCase();
  }
  return '';
}

const FAILED_OUTCOMES = new Set(['not_back', 'cant_tell']);

/** The Look-after actions of one ladder (decision rows by `look_after`, newest first). */
export function lookAfterActionsOf(ladderId: string, decisions: readonly Row[]): Row[] {
  return decisions
    .filter((d) => d && !d.error && S(d.by) === 'look_after' && lookAfterNoteOf(d.note)?.ladderId === ladderId)
    .sort((a, b) => S(b.at).localeCompare(S(a.at)));
}

/** Look after pauses itself after `pauseAfter` actions since it was switched on that did not bring the page back (not_back or cant_tell). */
export function lookAfterShouldPause(ladderRow: Row, decisions: readonly Row[], rows: readonly Row[]): boolean {
  return lookAfterCountOf({ ...ladderRow, look_after: true }, decisions, rows, '').misses >= RANK_LIMITS.pauseAfter;
}

/** What the app counts for the kit's Look-after rule (RST.lookAfterMay): its switch, cap, uses this month, uses on the page in 6 months, misses. */
export function lookAfterCountOf(ladderRow: Row, decisions: readonly Row[], rows: readonly Row[], target: string, now = Date.now()) {
  const since = ms(ladderRow.look_after_since);
  const acts = lookAfterActionsOf(S(ladderRow.ladder_id), decisions);
  const month = new Date(now).toISOString().slice(0, 7);
  const page = rankUrlKeyOf(target);
  return {
    on: B(ladderRow.look_after),
    cap: N(ladderRow.look_after_cap) ?? RANK_LIMITS.lookAfterCapDefault,
    used_month: acts.filter((d) => S(d.at).slice(0, 7) === month).length,
    used_page_6m: page
      ? decisions.filter((d) => d && !d.error && S(d.by) === 'look_after' && rankUrlKeyOf(lookAfterNoteOf(d.note)?.url) === page && now - ms(d.at) < RANK_LIMITS.perPageDays * DAY).length
      : 0,
    misses: acts.filter((d) => (!Number.isFinite(since) || ms(d.at) >= since) && FAILED_OUTCOMES.has(rankOutcomeOf(S(d.request_id), rows))).length,
  };
}

const KIT_WHY: Record<string, LookAfterCode> = {
  off: 'off',
  paused: 'paused',
  not_fallen: 'not_fallen',
  google_thin: 'thin',
  not_large: 'not_large',
  update: 'update',
  settle: 'settle',
  incident: 'incident',
  cause_not_sure: 'not_sure',
  cap_month: 'month_cap',
  cap_page: 'page_cap',
};

/** Look after leaves a page alone this long after it was published (by us) or changed (by anyone): Google is still reading it. */
export const LOOK_AFTER_QUIET_DAYS = 60;

/**
 * The page side of Look after (SEO review H4 and its client-edit gate): `settle` when we published this page in the last
 * LOOK_AFTER_QUIET_DAYS days (content log); `client_edit` when Page Watch saw the page change (title, description, main heading, canonical)
 * after our last publish of it, or in the last LOOK_AFTER_QUIET_DAYS days when we never wrote it: someone else edits that page and Look
 * after never overwrites their work; `unread` when either table could not be read; '' when nothing holds it. Page Watch does not read the
 * body text, so an edit of the body alone is not seen here (the refresh brief keeps every true fact of the live page).
 */
export function lookAfterPageGate(target: string, o: { logs: readonly Row[] | null | undefined; watch: readonly Row[] | null | undefined; now?: number }): '' | 'settle' | 'client_edit' | 'unread' {
  if (!o.logs || !o.watch) return 'unread';
  const now = o.now ?? Date.now();
  const key = rankUrlKeyOf(target);
  if (!key) return '';
  const quiet = LOOK_AFTER_QUIET_DAYS * DAY;
  const ours = o.logs
    .filter((l) => l && !l.error && [l.published_url, l.existing_page_url].some((u) => rankUrlKeyOf(u) === key))
    .map((l) => ms(l.published_at))
    .filter(Number.isFinite);
  const lastOurs = ours.length ? Math.max(...ours) : NaN;
  if (Number.isFinite(lastOurs) && now - lastOurs < quiet) return 'settle';
  const changed = o.watch.filter((w) => w && !w.error && rankUrlKeyOf(w.url) === key).map((w) => ms(w.last_change_at)).filter(Number.isFinite);
  const lastChange = changed.length ? Math.max(...changed) : NaN;
  if (Number.isFinite(lastChange) && (Number.isFinite(lastOurs) ? lastChange > lastOurs + DAY : now - lastChange < quiet)) return 'client_edit';
  return '';
}

/** the engine's own Look-after flag on its refresh choice: why it would not act ('' when it would, or when it did not say) */
const engineLookAfterWhy = (row: Row): string => {
  const c = choiceList(row).find((x) => idOf(x) === 'refresh');
  return c && c.look_after === false ? S(c.look_after_why) : '';
};

/**
 * Whether Look after refreshes this ladder's main page now (CONTRACTS C7.2, V1 F13 / F14). The rule is the kit's (RST.lookAfterMay: a
 * confirmed fall, D7 competitor gain and sure, Google's figures not thin, a large lasting fall, no update / settling page / site-wide
 * incident, at most `look_after_cap` a month and 2 a page in 6 months, paused after 2 that did not work); the app adds what only it knows:
 * the kill switch, an earned search, a decision already made in this episode, any other hold reason, and a page address to refresh.
 * The update and settle periods are the ENGINE's (SEO review H4, review M7): the stored refresh choice's `blocked` (the same wait the
 * client's Refresh button honours) and its Look-after flag (computed with the engine's freeze, settle and incident), then the page gate
 * (lookAfterPageGate: our recent publish, the client's own edit). A refresh the engine did not offer is never done. Fails closed when the
 * decisions (`decisionsUnread`), the content log or the Page Watch could not be read (review M6).
 */
export function lookAfterVerdict(o: {
  ladderRow: Row;
  row: Row | null;
  decisions: readonly Row[];
  rows: readonly Row[];
  killed: boolean;
  now?: number;
  decisionsUnread?: boolean;
  /** the website's content log and Page Watch rows (null = could not be read); absent = not asked (the page gate is skipped) */
  logs?: readonly Row[] | null;
  watch?: readonly Row[] | null;
}): { code: LookAfterCode; target: string } {
  const now = o.now ?? Date.now();
  const r = o.row;
  const target = r ? S(r.target_url) || S(r.site_url) : '';
  const out = (code: LookAfterCode) => ({ code, target });
  const count = lookAfterCountOf(o.ladderRow, o.decisions, o.rows, target, now);
  if (!count.on) return out('off');
  if (o.killed) return out('killed');
  if (o.decisionsUnread) return out('unread');
  if (count.misses >= RANK_LIMITS.pauseAfter) return out('paused');
  if (!r || !B(r.earned) || !isRankFell(r.state)) return out('not_fallen');
  if (rankDecisionsOf(r, o.decisions).length) return out('decided');
  const may = RST.lookAfterMay(r, count, { now });
  if (!may.ok) {
    if (may.why === 'cause_not_sure') return out(S(r.diagnosis_sure).toLowerCase() !== 'sure' ? 'not_sure' : 'not_competitor');
    return out(KIT_WHY[may.why] ?? 'held');
  }
  if (!rankChoicesOf(r).includes('refresh')) return out('not_competitor');
  const wait = rankRefreshWaitOf(r);
  if (wait) return out(wait.blocked);
  // the engine's flag, for what only the engine knows (an announced update, a settling page, an incident); the caps and the switch are counted here
  const ew = engineLookAfterWhy(r);
  if (ew && !['off', 'paused', 'cap_month', 'cap_page'].includes(ew)) return out(KIT_WHY[ew] ?? 'held');
  if (S(r.incident)) return out('incident');
  if (S(r.hold_reason)) return out(S(r.hold_reason) === 'thin' ? 'thin' : S(r.hold_reason) === 'update' ? 'update' : 'held');
  if (!rankUrlKeyOf(target)) return out('no_page');
  if ('logs' in o || 'watch' in o) {
    const gate = lookAfterPageGate(target, { logs: o.logs, watch: o.watch, now });
    if (gate) return out(gate);
  }
  return out('act');
}

// ---------- the page snapshot (C11) ----------

const decode = (s: string) =>
  s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)));
const textOf = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Title, main heading, meta description and the main text of a page (bounded), for the snapshot taken before a refresh we run. */
export function pageSnapshotOf(html: string): { title: string; h1: string; metaDescription: string; mainText: string } {
  const h = String(html ?? '');
  const title = textOf(h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').slice(0, 300);
  const h1 = textOf(h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').slice(0, 300);
  const metaTag = h.match(/<meta\s[^>]*name\s*=\s*["']description["'][^>]*>/i)?.[0] ?? '';
  const metaDescription = decode(metaTag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? metaTag.match(/content\s*=\s*'([^']*)'/i)?.[1] ?? '').trim().slice(0, 500);
  const cleaned = h.replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const main = cleaned.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? cleaned.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? cleaned;
  const mainText = textOf(main.replace(/<(nav|header|footer|aside)[^>]*>[\s\S]*?<\/\1>/gi, ' ')).slice(0, 100_000);
  return { title, h1, metaDescription, mainText };
}

// ---------- the view the app serves (C10.1) ----------

/** One keyword state as the app serves it (GET .../data/rank-states, ladder detail `rank_states`). */
export interface RankStateView {
  key: string;
  keyword: string;
  locationCode: number | null;
  ladderId: string;
  rung: number | null;
  state: string;
  stateSince: string;
  holdReason: string;
  episode: string;
  earned: boolean;
  displaced: boolean;
  baseline: number | null;
  baselineSrc: string;
  sitePosition: number | null;
  targetPosition: number | null;
  targetUrl: string;
  holderUrl: string;
  siteUrl: string;
  google: { position: number | null; impressions: number | null; days: number | null; prevPosition: number | null; prevImpressions: number | null };
  diagnosis: string;
  diagnosisSure: string;
  /** the dates behind the diagnosis (diagnosis_json.reason_args): our own publish (D3o), the Google update's start and end (D5), the first bad day;
   *  RP fix-app2 (REVIEW_SEO M7): the engine's own word on the update on the day it judged (rolling: no end yet; ended: its end is past), null
   *  when the engine did not say (rows from before the fix); RP fix-app4: D7's `depth`, how far down our checks before the fall were read (20:
   *  the competitor pages are new to the results, `sure`; 10: only the top 10 was stored then, `likely`), null when the engine did not say */
  cause: { publishedAt: string; updateStart: string; updateEnd: string; firstBadAt: string; updateRolling?: boolean | null; updateEnded?: boolean | null; depth?: number | null };
  /** the choices the client may make now (the engine's, or the fixed set) and the one suggested (only when the diagnosis is sure) */
  choices: RankChoice[];
  suggested: RankChoice | null;
  /** a refresh that is offered but must wait (the page is settling, or a Google update is rolling out), and until when; null = it may start */
  refreshWait: { blocked: 'settle' | 'update'; until: string } | null;
  /** the engine's verdict on whether "Look after" would refresh this page (RST.choices' look_after flag on the refresh choice), when it said */
  lookAfterWhy: string;
  incident: string;
  tier: number | null;
  action: string;
  actionAt: string;
  outcome: string;
  outcomeAt: string;
  /** the engine's last events (newest first) and the basis of its figures, as stored */
  events: unknown[];
  basis: Record<string, unknown>;
  /** "How we know", one line */
  howWeKnow: string;
  /** the decision of the current episode (newest), if any */
  decision: { choice: string; until: string; by: string; at: string; requestId: string; credits: number | null } | null;
  /** a decision card is open for it: a card the job opened (one per search or incident, at most 3 a week, none while killed), unanswered */
  needsDecision: boolean;
  /** "ask me later" still running for this fall (snooze / remind): the ladder keeps waiting until the client decides; null otherwise */
  waitUntil: string | null;
  /** the last refresh of this fall did not finish (its run failed): nothing was rewritten, the choices are open again */
  refreshFailed: { at: string; requestId: string } | null;
  /** a Look-after refresh planned for this page and not started yet (skippable until `dueAt`), or null */
  planned: { id: string; dueAt: string } | null;
  /** the stored copy of the page taken before the refresh of this fall (download: GET .../rank/page-versions/:id), when one was kept */
  snapshot: { id: string; at: string } | null;
  /** RP fix-app3 (REVIEW_SEO M8): Google shows this search too rarely in its market for Look after to act on it by itself (rankGoogleThin);
   *  absent from an older server */
  googleThin?: boolean;
  /** RP fix-app4: the Google update the holds are about, read from Google's announcements when the view was built (rankUpdateOf): rolling out,
   *  ended (rankings still settling after it) or announced; null = read, and no update holds now; absent = not read (older server, read
   *  failed): the screens then go by the dates the engine stored (`cause`, `refreshWait.until`) */
  update?: RankUpdateInfo | null;
  updatedAt: string;
}

/** RP fix-app4: a Google update as the screens word it (never "rolling out" once its end date has passed) */
export interface RankUpdateInfo {
  title: string;
  /** 'YYYY-MM-DD' */
  start: string;
  /** 'YYYY-MM-DD', '' while it has no end */
  end: string;
  status: 'rolling' | 'ended' | 'announced';
  /** refreshes wait until this day (its end + the kit's freeze.actions_after days), '' while rolling out */
  untilActions: string;
  /** a fall is judged again from this day (its end + the kit's freeze.verdicts_after days), '' while rolling out */
  untilVerdicts: string;
}

/**
 * RP fix-app4: the Google update that holds rank protection now, by the engine's own rule (RST.freeze over seo_google_events rows: actions and
 * verdicts held from its start to a few days after its end, RST.CONFIG.freeze; an announced one within 7 days), or null when none holds. Pure.
 */
export function rankUpdateOf(events: readonly Row[] | null | undefined, now: number | string = Date.now()): RankUpdateInfo | null {
  const f = RST.freeze((events ?? []).filter((e) => e && !e.error), typeof now === 'number' ? new Date(now).toISOString() : now);
  const e = f.event;
  if (!e) return null;
  const today = (typeof now === 'number' ? new Date(now).toISOString() : S(now)).slice(0, 10);
  const status: RankUpdateInfo['status'] = e.start > today ? 'announced' : !e.end || e.status === 'rolling_out' || e.end > today ? 'rolling' : 'ended';
  return { title: S(e.title), start: S(e.start), end: S(e.end), status, untilActions: S(f.until_actions), untilVerdicts: S(f.until_verdicts) };
}

/** What the server adds to a view: the card gate (rankOpenCardKeys), the failed and planned refreshes, and whether the reader is our team. */
export interface RankViewContext {
  /** the state keys whose card is open (rankOpenCardKeys); absent = every unanswered fall (tests, older callers) */
  open?: ReadonlySet<string>;
  /** the refreshes of this website whose run failed (state key|episode -> when and its request id) */
  failed?: ReadonlyMap<string, { at: string; requestId: string }>;
  /** Look-after refreshes planned and not started (state key|episode -> id and due time) */
  planned?: ReadonlyMap<string, { id: string; dueAt: string }>;
  /** a platform admin reads the engine's raw fields (tier, basis, raw events); a client reads them mapped (review L8) */
  internal?: boolean;
  /** the stored page copies of this website by the refresh run's request id (only copies that hold the page) */
  snapshots?: ReadonlyMap<string, { id: string; at: string }>;
  /** RP fix-app4: the update that holds now (rankUpdateOf over the website's read of Google's announcements); undefined = not read */
  update?: RankUpdateInfo | null;
}

/** the event fields a client reads (review L8): the kinds and words the screens map, never a person's id or an engine-only field */
const EVENT_KEYS = ['at', 'kind', 'from', 'to', 'why', 'choice', 'outcome'] as const;
const clientEvent = (e: unknown): Record<string, unknown> | null => {
  if (!e || typeof e !== 'object') return null;
  const x = e as Row;
  const out: Record<string, unknown> = Object.fromEntries(EVENT_KEYS.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));
  if (x.by !== undefined) out.by = S(x.by) === 'look_after' ? 'look_after' : 'client';
  return out;
};

const parseJson = <T,>(v: unknown, fallback: T): T => {
  try {
    return S(v) ? (JSON.parse(S(v)) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** the dates of the diagnosis, as the engine stored them (SEO review M7 / M9: the screens date what they say, never "is rolling out" after it ended) */
const causeOf = (row: Row): RankStateView['cause'] => {
  const ra = (parseJson<Row>(row.diagnosis_json, {}) as Row | null)?.reason_args;
  const a = ra && typeof ra === 'object' ? (ra as Row) : {};
  const day = (v: unknown) => (Number.isFinite(ms(v)) ? S(v) : '');
  const flag = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : null);
  const depth = N(a.depth);
  return { publishedAt: day(a.published_at), updateStart: day(a.start), updateEnd: day(a.end), firstBadAt: day(a.first_bad_at), updateRolling: flag(a.rolling), updateEnded: flag(a.ended), depth: depth != null && depth > 0 ? depth : null };
};

// ---------- the words of an update hold (RP fix-app4: never "rolling out" after Google's own end date) ----------

const dayText10 = (iso: string) => S(iso).slice(0, 10);

/**
 * Whether the update a hold is about is over by now: the fresh read of Google's announcements when there is one (null = read, none holds any
 * more: it is over), else the dates the engine stored with the row (the D5 cause's `ended` / end date, or a refresh wait that carries a date,
 * which the engine sets only after an update ended). Pure.
 */
export function rankUpdateOver(
  v: { update?: RankUpdateInfo | null; cause?: Partial<RankStateView['cause']> | null; refreshWait?: RankStateView['refreshWait'] },
  now = Date.now(),
): boolean {
  if (v.update !== undefined) return v.update === null || v.update.status === 'ended';
  const c = v.cause ?? {};
  if (c.updateEnded === true) return true;
  if (c.updateEnd && Number.isFinite(ms(c.updateEnd)) && ms(c.updateEnd) <= now) return true;
  return !!(v.refreshWait && v.refreshWait.blocked === 'update' && v.refreshWait.until);
}

/** A refresh held for a Google update, in words (the decision card and the route's 409 say the same). */
export function rankUpdateWaitWords(
  wait: { until: string },
  update: RankUpdateInfo | null | undefined,
  fmt: (iso: string) => string = dayText10,
  now = Date.now(),
): string {
  if (rankUpdateOver({ update, refreshWait: { blocked: 'update', until: wait.until } }, now)) {
    const until = update?.untilActions || S(wait.until);
    const end = update?.end ? ` on ${fmt(update.end)}` : '';
    return `Google's update ended${end}, and rankings are still settling after it, so a refresh now could not be judged. You can choose it ${until && ms(until) > now ? `after ${fmt(until)}` : 'after our next weekly check'}.`;
  }
  if (update?.status === 'announced')
    return `Google has announced an update for ${fmt(update.start)}, so a refresh now could not be judged. You can choose it once the update has ended.`;
  return `Google is rolling out an update, so a refresh now could not be judged. You can choose it ${wait.until ? `after ${fmt(wait.until)}` : 'once the update ends'}.`;
}

/** The hold line of a search held for a Google update (hold reason `update`): rolling out, ended and settling, or announced. `fell`: a confirmed fall. */
export function rankUpdateHoldWords(
  v: { update?: RankUpdateInfo | null; cause?: Partial<RankStateView['cause']> | null; refreshWait?: RankStateView['refreshWait'] },
  fell: boolean,
  fmt: (iso: string) => string = dayText10,
  now = Date.now(),
): string {
  const after = fell ? 'before anything is done to the page' : 'before we call it a fall';
  if (rankUpdateOver(v, now)) {
    const end = v.update?.end || S(v.cause?.updateEnd);
    const until = v.update?.untilVerdicts ?? '';
    return `Google's update ${end ? `ended on ${fmt(end)}` : 'has ended'}. Rankings settle for a week or two after an update, so we wait ${after}${until && ms(until) > now ? ` and look again on ${fmt(until)}` : ''}.`;
  }
  if (v.update?.status === 'announced') return `Google has announced an update for ${fmt(v.update.start)}. We wait until it has ended ${after}.`;
  return fell ? 'A Google update is rolling out. We wait for it to end before anything is done to the page.' : 'A Google update is rolling out. We wait for it to end before we call it a fall.';
}

export function rankStateView(row: Row, decisions: readonly Row[], now = Date.now(), ctx: RankViewContext = {}): RankStateView {
  const d = rankDecisionsOf(row, decisions)[0] ?? null;
  const ev = parseJson<unknown>(row.events_json, []);
  const basis = parseJson<unknown>(row.basis_json, {});
  const internal = ctx.internal !== false;
  const dkey = rankDecisionKey(S(row.key), S(row.episode));
  const failed = ctx.failed?.get(dkey) ?? null;
  const wait = rankWaitOf(row, decisions, now);
  const open = ctx.open ? ctx.open.has(S(row.key)) : rankFallCandidate(row);
  return {
    key: S(row.key),
    keyword: S(row.keyword),
    locationCode: N(row.location_code),
    ladderId: S(row.ladder_id),
    rung: N(row.rung),
    state: S(row.state),
    stateSince: S(row.state_since),
    holdReason: S(row.hold_reason),
    episode: S(row.episode),
    earned: B(row.earned),
    displaced: B(row.displaced),
    baseline: N(row.baseline),
    baselineSrc: S(row.baseline_src),
    sitePosition: N(row.site_position),
    targetPosition: N(row.target_position),
    targetUrl: S(row.target_url),
    holderUrl: S(row.holder_url),
    siteUrl: S(row.site_url),
    google: { position: N(row.g_position), impressions: N(row.g_impressions), days: N(row.g_days), prevPosition: N(row.g_prev_position), prevImpressions: N(row.g_prev_impressions) },
    diagnosis: S(row.diagnosis),
    diagnosisSure: S(row.diagnosis_sure),
    cause: causeOf(row),
    choices: rankChoicesOf(row),
    suggested: rankSuggestedOf(row),
    refreshWait: rankRefreshWaitOf(row),
    lookAfterWhy: S(choiceList(row).find((c) => idOf(c) === 'refresh')?.look_after_why),
    incident: internal ? S(row.incident) : S(row.incident).replace(/^.*:/, ''),
    tier: internal ? N(row.tier) : null,
    action: S(row.action),
    actionAt: S(row.action_at),
    outcome: S(row.outcome),
    outcomeAt: S(row.outcome_at),
    events: Array.isArray(ev) ? (internal ? ev.slice(0, 20) : ev.slice(0, 20).map(clientEvent).filter((x) => x !== null)) : [],
    basis: internal && basis && typeof basis === 'object' && !Array.isArray(basis) ? (basis as Record<string, unknown>) : {},
    howWeKnow: rankHowWeKnow(row),
    decision: d ? { choice: S(d.choice), until: S(d.until), by: S(d.by) === 'look_after' ? 'look_after' : S(d.by) ? 'client' : '', at: S(d.at), requestId: S(d.request_id), credits: N(d.credits) } : null,
    needsDecision: open && !rankAnswerOf(row, decisions, now) && !ctx.planned?.has(dkey),
    waitUntil: wait ? wait.until : null,
    refreshFailed: failed && !d ? failed : failed && d && S(d.at) <= failed.at ? failed : null,
    planned: ctx.planned?.get(dkey) ?? null,
    snapshot: d && S(d.choice).toLowerCase() === 'refresh' && S(d.request_id) ? (ctx.snapshots?.get(S(d.request_id)) ?? null) : null,
    googleThin: rankGoogleThin(row),
    ...(ctx.update !== undefined ? { update: ctx.update } : {}),
    updatedAt: S(row.updated_at),
  };
}
