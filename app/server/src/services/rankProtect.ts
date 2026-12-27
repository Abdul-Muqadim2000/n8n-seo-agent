import { createHash } from 'node:crypto';
import {
  countryOfCode,
  creditLimitsOf,
  isRankFell,
  lookAfterNote,
  lookAfterVerdict,
  n8nSiteId,
  pageSnapshotOf,
  parseRunInput,
  RANK_DECISIONS_COLUMNS,
  RANK_LIMITS,
  rankAnswerOf,
  rankChoicesOf,
  rankDecidable,
  rankDecisionKey,
  rankDecisionsOf,
  rankFallGroups,
  rankFallItem,
  rankFallPick,
  rankHeadRowOf,
  rankHeldKeysOf,
  rankNoticeKeyOf,
  rankOpenCardKeys,
  rankRefreshedOf,
  rankRefreshWaitOf,
  rankStateView,
  rankUpdateOf,
  rankUpdateWaitWords,
  rankUrlKeyOf,
  rankWithoutFailed,
  type LookAfterCode,
  type NeedsYouItem,
  type RankChoice,
  type RankDecisionBody,
  type RankFallGroup,
  type RankHeldKeys,
  type RankProtectMode,
  type RankStateView,
  type RunInput,
} from '@seo/shared';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { OrgAccess } from '../auth/access';
import { config } from '../config';
import { db, schema } from '../db';
import type { OrgRow, RankRefreshRow, SiteRow, UserRow } from '../db/schema';
import { HttpError, notFound } from '../lib/errors';
import { deleteRows, ensureTable, invalidateSite, rows as n8nRows, siteAdmin, siteRows, upsertRow } from '../n8n/client';
import { audit } from './audit';
import { creditCheck, monthStartUtc, quoteCredits, refusalMessage, usageSince } from './billing';
import { settingsRow } from './admin/settings';
import { rankHoldKilled, rankHoldMode, rankSiteKey } from './rankHold';
import { fetchPublicText } from './verify';

// RANK PROTECTION A2 (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C2, C7, C9, C10, C11): the app's side.
// - the switch (platform admins, through the Site Admin action `rank_protect`) and "Look after this ladder" (owner / admin, rank protection on);
// - the client's decisions (seo_rank_decisions: the app is its only writer), checked against the CURRENT episode of the engine's state row;
// - "Refresh the page" = the existing on-demand page run that improves the page at its own address, after a snapshot of the live page (C11);
// - the decision cards (Needs you `rank_fall`: at most 3 a week, one per search per episode, one per site-wide incident) and the webhook
//   `rank.decision_needed`, sent once per card when it first opens (the job after the weekly site report, afterSiteTracker);
// - the suppression of the parallel advice for held searches (recommendations.ts reads rankHeldFor);
// - Look after: the same refresh with autopilot billing, within its limits (shared lookAfterVerdict), from the same job.
// Off and shadow: nothing here changes what a client sees (every reader returns null / [] unless the website is `on`); a platform admin
// reads the shadow states through GET .../data/rank-states.

type Row = Record<string, unknown>;
/** a transaction, or the pool: the queries under the decision lock run on the lock's own connection (REVIEW_VERIFY L-6) */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Q = typeof db | Tx;
const S = (v: unknown) => (v == null ? '' : String(v)).trim();
const appUrl = (path: string) => `${config.appUrl}${path}`;
const sitePage = (site: Pick<SiteRow, 'orgId' | 'id'>, page: string) => appUrl(`/o/${site.orgId}/sites/${site.id}/${page}`);

/** What the app read about one website's rank protection. `states` / `decisions`: [] unless the website is on (or `withShadow`). */
export interface RankProtectState {
  mode: RankProtectMode;
  /** the kill switch (seo_cache rp:kill); unreadable = killed */
  killed: boolean;
  /** the website's `_site` row and its ladders' rows (Look after) */
  switchRows: Row[];
  states: Row[];
  /** the decisions, without the refreshes whose run failed (review M2: a refresh that did not happen answers nothing) */
  decisions: Row[];
  /** the keyword states could not be read */
  unread: boolean;
  /** the decisions could not be read (review M6): nothing is spent, no card opens, no decision is taken on a guess */
  decisionsUnread: boolean;
  /** the switch itself could not be read, so `mode` 'off' is not known to be true */
  switchUnread?: boolean;
  /** the refreshes of this website (rank_refreshes), by decision key: the live one (planned / starting / started) */
  live: Map<string, RankRefreshRow>;
  /** the refreshes whose run failed, by decision key (the newest), for the "did not finish" line */
  failed: Map<string, { at: string; requestId: string }>;
  /** RP fix-app4: Google's update announcements (seo_google_events, newest first), for the words of an update hold; null = could not be read */
  events?: Row[] | null;
}

const OFF: RankProtectState = { mode: 'off', killed: false, switchRows: [], states: [], decisions: [], unread: false, decisionsUnread: false, live: new Map(), failed: new Map() };
const LIVE = ['planned', 'starting', 'started'];

/** The switch rows of a website (its `_site` row and its ladders' Look-after rows); null when the table could not be read. */
async function switchRowsOf(site: Pick<SiteRow, 'domain'>, fresh = false): Promise<Row[] | null> {
  return n8nRows<Row>('rankProtect', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }], max: 500, fresh }).catch(() => null);
}

/** The website's rank protection as the app reads it. A failed switch read is off (as the cadence mirror reads it). */
export async function rankProtectState(site: Pick<SiteRow, 'domain'> & { id?: string }, o: { withShadow?: boolean; fresh?: boolean } = {}): Promise<RankProtectState> {
  const sid = n8nSiteId(site.domain);
  const sw = await switchRowsOf(site, o.fresh);
  const mode = rankHoldMode(sw, sid);
  if (mode === 'off' || (mode === 'shadow' && !o.withShadow)) return { ...OFF, mode, switchRows: sw ?? [], live: new Map(), failed: new Map(), ...(sw === null ? { switchUnread: true } : {}) };
  const [states, decisions, kill, events] = await Promise.all([
    siteRows<Row>('keywordState', site.domain, { max: 2000, fresh: o.fresh }).catch(() => null),
    siteRows<Row>('rankDecisions', site.domain, { max: 2000, fresh: o.fresh }).catch(() => null),
    n8nRows<Row>('cache', { filters: [{ columnName: 'key', condition: 'eq', value: 'rp:kill' }], max: 3, fresh: o.fresh }).catch(() => null),
    // RP fix-app4: the update a hold is about, read now (the stored row says "update" until the engine's next weekly run): never "rolling out"
    // once Google's own end date has passed. Words only: no hold, card or choice depends on this read
    n8nRows<Row>('googleEvents', { sortBy: 'started_at:desc', max: 12 }).catch(() => null),
  ]);
  const decided = (decisions ?? []).filter((d) => d && !d.error);
  const claims = site.id ? await refreshClaimsOf(site as Pick<SiteRow, 'domain' | 'id'>, decided).catch(() => null) : null;
  return {
    mode,
    killed: rankHoldKilled(kill),
    switchRows: sw ?? [],
    states: (states ?? []).filter((r) => r && !r.error && (S(r.site_id) === sid || S(r.domain).toLowerCase() === site.domain.toLowerCase())),
    decisions: rankWithoutFailed(decided, claims?.failedIds),
    unread: states === null,
    decisionsUnread: decisions === null || (decisions ?? []).some((d) => d && d.error),
    live: claims?.live ?? new Map(),
    failed: claims?.failed ?? new Map(),
    events: events && !events.some((e) => e && e.error) ? events : null,
  };
}

/**
 * The website's refreshes (rank_refreshes), brought up to date (review M2, L5): a started refresh whose run failed (or was joined to another)
 * is marked `failed` and its decision row is removed from the engine's table (the app is its only writer), so the fall is undecided for the
 * app AND the cadence again; a started refresh whose decision row could not be written is written now.
 */
async function refreshClaimsOf(site: Pick<SiteRow, 'domain' | 'id'>, decisions: Row[]): Promise<{ live: Map<string, RankRefreshRow>; failed: Map<string, { at: string; requestId: string }>; failedIds: Set<string> }> {
  const R = schema.rankRefreshes;
  const rows = await db.select().from(R).where(eq(R.siteId, site.id));
  const started = rows.filter((r) => r.status === 'started' && r.runId);
  if (started.length) {
    const runs = await db.select({ id: schema.runs.id, status: schema.runs.status }).from(schema.runs).where(inArray(schema.runs.id, started.map((r) => r.runId!)));
    const dead = new Set(runs.filter((x) => x.status === 'failed' || x.status === 'joined').map((x) => x.id));
    for (const c of started.filter((r) => dead.has(r.runId!))) {
      await db.update(R).set({ status: 'failed', reason: 'run_failed', updatedAt: new Date() }).where(and(eq(R.id, c.id), eq(R.status, 'started')));
      c.status = 'failed';
      c.reason = 'run_failed';
      await deleteRows('rankDecisions', [
        { columnName: 'key', condition: 'eq', value: rankDecisionKey(c.stateKey, c.episode) },
        { columnName: 'request_id', condition: 'eq', value: c.requestId },
      ]).catch(() => false);
      invalidateSite(site.domain);
    }
  }
  const live = new Map<string, RankRefreshRow>();
  const failed = new Map<string, { at: string; requestId: string }>();
  for (const r of [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const k = rankDecisionKey(r.stateKey, r.episode);
    if (LIVE.includes(r.status)) live.set(k, r);
    if (r.status === 'failed') failed.set(k, { at: r.updatedAt.toISOString(), requestId: r.requestId });
  }
  // L5: a refresh that started but whose decision row could not be written (the engine's table refused): written on the next read
  for (const c of [...live.values()].filter((r) => r.status === 'started' && r.requestId && Date.now() - r.createdAt.getTime() < 7 * 864e5)) {
    if (decisions.some((d) => S(d.request_id) === c.requestId)) continue;
    await writeDecision(site, { stateKey: c.stateKey, episode: c.episode, choice: 'refresh', by: c.by, requestId: c.requestId, credits: c.credits, note: c.by === 'look_after' ? lookAfterNote(c.ladderId, c.url) : '' }).catch(() => undefined);
  }
  return { live, failed, failedIds: new Set(rows.filter((r) => r.status === 'failed' && r.requestId).map((r) => r.requestId)) };
}

/** the website's Look-after row of a ladder (or null) */
export const ladderRowOf = (st: Pick<RankProtectState, 'switchRows'>, ladderId: string): Row | null => st.switchRows.find((r) => S(r.ladder_id) === ladderId && !r.error) ?? null;

// ---------------------------------------------------------------------------------------------------------------------------------
// the switch and Look after (Site Admin `rank_protect`, the table's only writer)
// ---------------------------------------------------------------------------------------------------------------------------------

const adminBase = (site: Pick<SiteRow, 'domain'>) => ({ action: 'rank_protect', domain: site.domain, site_id: n8nSiteId(site.domain), request_id: `app-rank_protect-${Date.now().toString(36)}` });

/** PATCH .../rank/mode: writes the `_site` row through Site Admin, then reads the stored mode back. */
export async function setRankMode(site: SiteRow, mode: RankProtectMode, by: string, readCap?: number): Promise<{ ok: true; mode: RankProtectMode; cancelled?: number }> {
  const r = await siteAdmin({ ...adminBase(site), mode, ...(readCap !== undefined ? { read_cap: readCap } : {}), by });
  invalidateSite(site.domain);
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
  const back = await switchRowsOf(site, true);
  const stored = rankHoldMode(back, n8nSiteId(site.domain));
  if (!back || stored !== mode) throw new HttpError(502, 'The SEO engine did not keep the change. Please try again in a minute.', 'admin_failed');
  // RP fix-app3 (REVIEW_VERIFY L-3): rank protection no longer on: every refresh Look after planned on this website is cancelled at once
  const cancelled = stored !== 'on' ? (await cancelPlannedRefreshes(site.id, { reason: 'rank_protect_off' })).length : 0;
  return { ok: true, mode: stored, ...(cancelled ? { cancelled } : {}) };
}

/**
 * RP fix-app3 (REVIEW_VERIFY L-3): cancels the refreshes Look after planned and has not started (status `planned` -> `cancelled`, with the
 * reason): when rank protection is switched off (every ladder), or Look after is switched off, set to 0 a month or pauses itself (one ladder).
 * A cancelled refresh is no longer live, so it leaves the ladder's page, Rankings and Coming up at once, and lookAfterDue never starts it.
 */
export async function cancelPlannedRefreshes(siteId: string, o: { ladderId?: string; reason: 'rank_protect_off' | 'look_after_off' | 'look_after_cap' | 'look_after_paused' }): Promise<string[]> {
  const R = schema.rankRefreshes;
  const where = o.ladderId ? and(eq(R.siteId, siteId), eq(R.status, 'planned'), eq(R.ladderId, o.ladderId)) : and(eq(R.siteId, siteId), eq(R.status, 'planned'));
  const done = await db.update(R).set({ status: 'cancelled', reason: o.reason, updatedAt: new Date() }).where(where).returning({ id: R.id });
  return done.map((d) => d.id);
}

/** Look after on / off for one ladder (and its refreshes a month), through Site Admin. */
export async function writeLookAfter(site: Pick<SiteRow, 'domain'>, ladderId: string, on: boolean, by: string, cap?: number): Promise<void> {
  const r = await siteAdmin({ ...adminBase(site), ladder_id: ladderId, look_after: on, ...(cap !== undefined ? { look_after_cap: cap } : {}), by });
  invalidateSite(site.domain);
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
}

/**
 * PATCH .../ladders/:ladderId/look-after. Only while rank protection is on. Switching it ON needs the ladder's main keyword to have earned
 * its place in the top 10 (the engine's `earned` and a baseline of 10 or better): the offer never arrives on one good reading (V1 F14).
 */
export async function setLookAfter(site: SiteRow, ladderId: string, body: { on: boolean; cap?: number }, by: string, org?: OrgRow): Promise<{ ladderId: string; on: boolean; cap: number | null; since: string; cancelled?: number }> {
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on') throw new HttpError(409, 'Rank protection is not switched on for this website yet.', 'rank_protect_off');
  const ladders = await siteRows<Row>('ladders', site.domain, { max: 1000 }).catch(() => null);
  if (!ladders) throw new HttpError(503, 'We could not read your keyword ladders just now. Please try again in a minute.', 'ladders_unread');
  const mine = ladders.filter((l) => S(l.ladder_id) === ladderId);
  if (!mine.length) throw notFound('Keyword ladder not found');
  if (body.on) {
    const head = S((mine.find((l) => Number(l.rung) === 4) ?? mine[mine.length - 1])?.keyword);
    const row = rankHeadRowOf(st.states, ladderId, head);
    const b = Number(row?.baseline);
    if (!row || !(row.earned === true || /^(true|1|yes)$/i.test(S(row.earned))) || !(b > 0 && b <= 10))
      throw new HttpError(409, 'Look after is offered once the main keyword of this ladder has held a place in the top 10 (confirmed by our checks or by Google). It has not yet.', 'not_earned');
  }
  await writeLookAfter(site, ladderId, body.on, by, body.cap);
  const back = ladderRowOf({ switchRows: (await switchRowsOf(site, true)) ?? [] }, ladderId);
  const on = back ? back.look_after === true || /^(true|1|yes|on)$/i.test(S(back.look_after)) : false;
  if (on !== body.on) throw new HttpError(502, 'The SEO engine did not keep the change. Please try again in a minute.', 'admin_failed');
  const cap = Number(back?.look_after_cap);
  const capOut = S(back?.look_after_cap) !== '' && Number.isFinite(cap) ? cap : null;
  // RP fix-app3 (REVIEW_VERIFY L-3): Look after off (or 0 refreshes a month) cancels its planned refresh at once; the fall's card opens instead
  const cancelled = !on || capOut === 0 ? await cancelPlannedRefreshes(site.id, { ladderId, reason: on ? 'look_after_cap' : 'look_after_off' }) : [];
  if (cancelled.length && org) await openRankFalls(org, site, await rankProtectState(site, { fresh: true })).catch(() => 0);
  return { ladderId, on, cap: capOut, since: S(back?.look_after_since), ...(cancelled.length ? { cancelled: cancelled.length } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// reads for the screens (C10.1)
// ---------------------------------------------------------------------------------------------------------------------------------

export interface RankStatesData {
  mode: RankProtectMode;
  killed: boolean;
  /** the keyword states could not be read */
  unread: boolean;
  states: RankStateView[];
  /** what "Refresh the page" is quoted at for this website (credits), the run path's own quote; null when it could not be priced */
  refreshCredits: number | null;
  /** the ladders' Look-after rows */
  lookAfter: LookAfterEntryView[];
}

/** One ladder's Look after as the screens read it. */
export interface LookAfterEntryView {
  ladderId: string;
  on: boolean;
  cap: number | null;
  since: string;
  paused: boolean;
  /** what Look after would do about the main keyword right now (lookAfterVerdict without the page reads), e.g. `update`, `not_large`, `act` */
  now: LookAfterCode | null;
  /** a refresh Look after planned and has not started yet: it starts at `dueAt` unless someone skips it (C7.3) */
  planned: { id: string; dueAt: string; keyword: string; url: string } | null;
  /** the last planned refresh of this fall that did not run, and why (skipped, dropped: the reason code, not_started: why the start failed) */
  last: { status: 'skipped' | 'dropped' | 'not_started' | 'cancelled'; reason: string; at: string } | null;
}

const onOf = (r: Row | null | undefined) => !!r && (r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after)));
/** the ladders whose Look after is on (their cards and status say what Look after may do instead of "nothing is rewritten") */
export const lookAfterLadders = (st: { switchRows?: Row[] | null } | null | undefined): Set<string> =>
  new Set((st?.switchRows ?? []).filter((r) => !r.error && S(r.ladder_id) && S(r.ladder_id) !== '_site' && onOf(r)).map((r) => S(r.ladder_id)));

/** the Look-after entries of a website's ladders (the switch rows, the head's verdict, its planned and last refreshes) */
async function lookAfterEntries(site: Pick<SiteRow, 'id'>, st: RankProtectState): Promise<LookAfterEntryView[]> {
  const ladders = st.switchRows.filter((r) => S(r.ladder_id));
  if (!ladders.length) return [];
  const mine = site.id ? await db.select().from(schema.rankRefreshes).where(and(eq(schema.rankRefreshes.siteId, site.id), eq(schema.rankRefreshes.by, 'look_after'))).catch(() => [] as RankRefreshRow[]) : [];
  return ladders.map((r) => {
    const lid = S(r.ladder_id);
    const head = rankHeadRowOf(st.states, lid, '');
    const ep = (x: RankRefreshRow) => !!head && x.stateKey === S(head.key) && x.episode === S(head.episode);
    const plan = mine.find((x) => x.ladderId === lid && x.status === 'planned' && ep(x));
    const last = mine
      .filter((x) => x.ladderId === lid && ['skipped', 'dropped', 'not_started', 'cancelled'].includes(x.status) && ep(x))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    const on = onOf(r);
    return {
      ladderId: lid,
      on,
      cap: S(r.look_after_cap) !== '' && Number.isFinite(Number(r.look_after_cap)) ? Number(r.look_after_cap) : null,
      since: S(r.look_after_since),
      paused: S(r.updated_by) === LOOK_AFTER_PAUSED_BY && !on,
      now: on && head ? lookAfterVerdict({ ladderRow: r, row: head, decisions: st.decisions, rows: st.states, killed: st.killed, decisionsUnread: st.decisionsUnread }).code : null,
      planned: plan ? { id: plan.id, dueAt: plan.dueAt?.toISOString() ?? '', keyword: plan.keyword, url: plan.url } : null,
      last: last ? { status: last.status as 'skipped' | 'dropped' | 'not_started' | 'cancelled', reason: last.reason, at: last.updatedAt.toISOString() } : null,
    };
  });
}

/** RP fix-app4: the update that holds now, from the announcements read with the state; undefined when they could not be read or none is stored
 *  (the engine also knows past updates from its own list: an empty read says nothing), so the screens go by the dates on the row */
const updateOf = (st: Pick<RankProtectState, 'events'>, now: number) => (st.events && st.events.length ? rankUpdateOf(st.events, now) : undefined);

/** the views of a website's states: the one card gate (rankOpenCardKeys over the opened notices), failed and planned refreshes (review M3, M2, M8) */
export function rankViewsOf(st: RankProtectState, rows: readonly Row[], noticed: ReadonlySet<string>, o: { internal: boolean; now?: number; copies?: readonly PageVersionView[] }): RankStateView[] {
  const now = o.now ?? Date.now();
  const open = rankOpenCardKeys(cardRows(st), st.decisions, noticed, { killed: st.killed || st.decisionsUnread, now });
  const planned = new Map([...st.live].filter(([, c]) => c.status === 'planned').map(([k, c]) => [k, { id: c.id, dueAt: c.dueAt?.toISOString() ?? '' }]));
  const snapshots = new Map((o.copies ?? []).filter((c) => c.stored && c.requestId).map((c) => [c.requestId, { id: c.id, at: c.fetchedAt }]));
  const update = updateOf(st, now);
  return rows.map((r) => rankStateView(r, st.decisions, now, { open, failed: st.failed, planned, internal: o.internal, snapshots, ...(update !== undefined ? { update } : {}) }));
}

/** the rows that may carry a card: not while a refresh of that fall is planned or going (Look after's, or one being started) */
const cardRows = (st: Pick<RankProtectState, 'states' | 'live'>) => st.states.filter((r) => !st.live.has(rankDecisionKey(S(r.key), S(r.episode))));

/** a refresh run's input for a state row (the rank:drop card's shape: an improvement of the page at its own address) */
export function refreshInputOf(site: Pick<SiteRow, 'id' | 'country'>, row: Row, country?: string | null): RunInput | null {
  const url = S(row.target_url) || S(row.site_url);
  if (!S(row.keyword) || !rankUrlKeyOf(url)) return null;
  const parsed = parseRunInput({
    mode: 'keyword',
    siteId: site.id,
    keyword: S(row.keyword).slice(0, 120),
    ...(country || site.country ? { country: country || site.country } : {}),
    existingPageUrl: url,
    receiveReport: true,
    receiveContent: true,
  });
  return parsed.success ? parsed.data : null;
}

/** the quote of a refresh on this website, in credits (the run path's own estimate) */
export async function refreshQuote(site: SiteRow, row: Row | null): Promise<number | null> {
  try {
    const input = refreshInputOf(site, row ?? { keyword: 'page refresh', target_url: `https://${site.domain}/` });
    if (!input) return null;
    const { estimateCost } = await import('./runs');
    return quoteCredits(await estimateCost(input, site), await settingsRow());
  } catch {
    return null;
  }
}

/** GET .../data/rank-states. On: everyone with read access; shadow: the caller already checked a platform admin. */
export async function rankStatesData(site: SiteRow, o: { admin: boolean }): Promise<RankStatesData> {
  const st = await rankProtectState(site, { withShadow: o.admin });
  const notices = await noticesOf(site.id).catch(() => ({ keys: new Set<string>(), thisWeek: RANK_LIMITS.cardsPerWeek }));
  const copies = st.mode === 'off' ? [] : await listPageVersions(site).catch(() => [] as PageVersionView[]);
  const states = rankViewsOf(st, st.states, notices.keys, { internal: o.admin, copies }).sort((a, b) => Number(b.needsDecision) - Number(a.needsDecision) || a.keyword.localeCompare(b.keyword));
  const first = st.states.find((r) => isRankFell(r.state)) ?? st.states[0] ?? null;
  // review L8: the platform-wide kill switch is our team's, never a client's to read
  return { mode: st.mode, killed: o.admin ? st.killed : false, unread: st.unread, states, refreshCredits: st.mode === 'off' ? null : await refreshQuote(site, first), lookAfter: await lookAfterEntries(site, st) };
}

/** the ladder detail's `rank_states`: the views of the ladder's searches (on only; [] otherwise), with the same card gate as everywhere */
export async function ladderRankStates(site: Pick<SiteRow, 'id'>, st: RankProtectState, ladderId: string, o: { internal?: boolean } = {}): Promise<RankStateView[]> {
  if (st.mode !== 'on') return [];
  const notices = await noticesOf(site.id).catch(() => ({ keys: new Set<string>(), thisWeek: RANK_LIMITS.cardsPerWeek }));
  const copies = await listPageVersions(site).catch(() => [] as PageVersionView[]);
  return rankViewsOf(st, st.states.filter((r) => S(r.ladder_id) === ladderId), notices.keys, { internal: !!o.internal, copies });
}

/** the searches and pages whose parallel advice is held (recommendations.ts); null unless the website is on. Each search in its own market (L9).
 *  `strict`: throws when that could not be read, for a caller that acts on "nothing is held". */
export async function rankHeldFor(site: Pick<SiteRow, 'domain' | 'country'> & { id?: string }, o: { strict?: boolean } = {}): Promise<RankHeldKeys | null> {
  const st = await rankProtectState(site);
  if (o.strict && (st.switchUnread || st.unread || st.decisionsUnread)) throw new Error('rank protection could not be read');
  if (st.mode !== 'on') return null;
  return rankHeldKeysOf(st.states, (r) => countryOfCode(r.location_code as number)?.name ?? S(site.country), st.decisions);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// page snapshot (C11)
// ---------------------------------------------------------------------------------------------------------------------------------

const MAX_HTML = 1024 * 1024;

/** Reads the live page (public https only, redirects followed, at most 1 MB) and stores what it was. Never throws for a page it cannot read. */
export async function snapshotPage(
  site: Pick<SiteRow, 'id' | 'orgId'>,
  url: string,
  o: { reason: string; row?: Row | null; fetch?: typeof fetchPublicText },
): Promise<{ id: string; status: number; stored: boolean }> {
  const get = o.fetch ?? fetchPublicText;
  let status = 0;
  let html = '';
  let error = '';
  try {
    const r = await get(url, MAX_HTML);
    if (!r) error = 'not a public https address';
    else {
      status = r.status;
      html = r.text.slice(0, MAX_HTML);
    }
  } catch (err) {
    error = String((err as Error)?.message ?? err).slice(0, 200);
  }
  const snap = pageSnapshotOf(html);
  const g = o.row ?? {};
  const gscJson = Object.fromEntries(
    ['g_position', 'g_impressions', 'g_days', 'g_prev_position', 'g_prev_impressions', 'share', 'share_prev', 'site_position', 'target_position', 'baseline', 'baseline_src', 'state', 'episode']
      .filter((k) => g[k] !== undefined && g[k] !== null && g[k] !== '')
      .map((k) => [k, g[k]]),
  );
  const [row] = await db
    .insert(schema.pageVersions)
    .values({ orgId: site.orgId, siteId: site.id, url, status, title: snap.title, h1: snap.h1, metaDescription: snap.metaDescription, mainText: snap.mainText, html, gscJson, reason: o.reason.slice(0, 500), error })
    .returning({ id: schema.pageVersions.id });
  return { id: row.id, status, stored: !error && status >= 200 && status < 300 && html.length > 0 };
}

/** the daily job: snapshots older than 12 months go */
export async function purgeOldPageVersions(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - RANK_LIMITS.snapshotDays * 864e5);
  const gone = await db.delete(schema.pageVersions).where(lt(schema.pageVersions.fetchedAt, cutoff)).returning({ id: schema.pageVersions.id });
  return gone.length;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the refresh run (C9.2 / C7.2): snapshot first, then the existing page run, then the decision row
// ---------------------------------------------------------------------------------------------------------------------------------

async function writeDecision(site: Pick<SiteRow, 'domain'>, d: { stateKey: string; episode: string; choice: RankChoice; until?: string; by: string; requestId?: string; credits?: number | null; note?: string }): Promise<Row> {
  const row = {
    key: rankDecisionKey(d.stateKey, d.episode),
    site_id: n8nSiteId(site.domain),
    domain: site.domain,
    state_key: d.stateKey,
    episode: d.episode,
    choice: d.choice,
    until: d.until ?? '',
    by: d.by,
    at: new Date().toISOString(),
    request_id: d.requestId ?? '',
    credits: d.credits ?? null,
    note: (d.note ?? '').slice(0, 500),
  };
  await ensureTable('rankDecisions', RANK_DECISIONS_COLUMNS);
  await upsertRow('rankDecisions', [{ columnName: 'key', condition: 'eq', value: row.key }], row);
  invalidateSite(site.domain);
  return row;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** the ladder's market for a row (its ladder rows' country), else the website's */
async function countryFor(site: SiteRow, row: Row): Promise<string | null> {
  const lid = S(row.ladder_id);
  if (!lid) return site.country ?? null;
  const ladders = await siteRows<Row>('ladders', site.domain, { max: 1000 }).catch(() => [] as Row[]);
  return S(ladders.find((l) => S(l.ladder_id) === lid && S(l.country))?.country) || site.country || null;
}

/**
 * Serialises the decision writes of one fall (review M9): the live-refresh check and the write run under one advisory lock. The queries inside
 * run on the lock's own connection (`tx`, REVIEW_VERIFY L-6): a second pool connection is never held while the lock is.
 */
export async function underDecisionLock<T>(siteId: string, dkey: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`alaventra.rank_decision:${siteId}|${dkey}`}))`);
    return fn(tx);
  });
}

export const liveClaimOf = async (siteId: string, stateKey: string, episode: string, q: Q = db): Promise<RankRefreshRow | null> => {
  const R = schema.rankRefreshes;
  const rows = await q.select().from(R).where(and(eq(R.siteId, siteId), eq(R.stateKey, stateKey), eq(R.episode, episode)));
  return rows.find((r) => LIVE.includes(r.status)) ?? null;
};

async function setClaim(id: string, set: Partial<Pick<RankRefreshRow, 'status' | 'reason' | 'runId' | 'requestId' | 'credits'>>, from?: string, q: Q = db): Promise<boolean> {
  const R = schema.rankRefreshes;
  const done = await q
    .update(R)
    .set({ ...set, updatedAt: new Date() })
    .where(from ? and(eq(R.id, id), eq(R.status, from)) : eq(R.id, id))
    .returning({ id: R.id });
  return done.length > 0;
}

/** the code of a start that failed, for the claim's reason and the Look-after line (L7) */
const startFailCode = (err: unknown): string => {
  const e = err as { code?: string; statusCode?: number };
  if (e?.code === 'confirm_needed') return 'confirm_needed';
  if (e?.statusCode === 402 || e?.code === 'credits') return 'credits';
  if (e?.code === 'engine_refused') return 'engine_refused';
  return S(e?.code) || 'start_failed';
};

export interface RefreshStarted {
  runId: string;
  requestId: string;
  status: string;
  credits: number | null;
  snapshotId: string;
  /** the live page could be read and its copy stored (G7: never claim a copy we did not keep) */
  snapshotStored: boolean;
  replayed: boolean;
  /** the decision row was written (L5: the run started anyway; the next read writes the row) */
  decisionSaved: boolean;
  decision: Row | null;
}

/**
 * Starts the refresh of a state row's page, for the client (`by` = the user id) or Look after (`by: 'look_after'`):
 * 1. the credit check (the client's: 402 before anything is read or stored);
 * 2. the claim: one live refresh per fall (rank_refreshes, review M9); a planned Look-after refresh is promoted (`claimId`);
 * 3. the run's warnings, before the page is fetched (L11: a "Check this first" answer does not fetch and store the page twice);
 * 4. the snapshot of the live page (C11), then the run (the same path as any page run: its page plan, its credits under the company's lock,
 *    the engine's writing slots), keyed per attempt so a failed attempt is never replayed (review M2);
 * 5. the decision row, under the decision lock. A refused start removes the snapshot and releases the claim (`not_started` with its code).
 */
export async function startRefresh(
  a: OrgAccess,
  site: SiteRow,
  row: Row,
  o: { reason: string; auto: boolean; by: string; acknowledge?: string[]; req?: FastifyRequest | null; claimId?: string; note?: string },
): Promise<RefreshStarted> {
  const input = refreshInputOf(site, row, await countryFor(site, row));
  if (!input) throw new HttpError(409, 'We do not know which page of yours ranked for this search, so there is no page to refresh.', 'no_page');
  const { createRunWithMeta, estimateCost } = await import('./runs');
  // credits first, so a company that cannot pay gets the 402 before anything is read or stored (createRun checks again under the lock)
  if (!o.auto) {
    const estimated = await estimateCost(input, site);
    const c = await creditCheck(db, a.org, estimated);
    if (!c.enough) {
      const used = await usageSince(db, a.org.id, monthStartUtc());
      throw new HttpError(402, refusalMessage(c, 'This refresh', creditLimitsOf(a.org.creditLimits), used.onDemand), 'credits', undefined, { creditsNeeded: c.needed, creditsAvailable: c.available, reason: c.reason });
    }
  }
  const stateKey = S(row.key);
  const episode = S(row.episode);
  const dkey = rankDecisionKey(stateKey, episode);
  const url = String(input.mode === 'keyword' ? input.existingPageUrl : '');
  // the claim (M9): a second refresh of the same fall, or a refresh racing another decision, stops here
  let claimId = o.claimId ?? '';
  if (claimId) {
    if (!(await setClaim(claimId, { status: 'starting' }, 'planned'))) throw new HttpError(409, 'This refresh was skipped or has already started.', 'already_refreshed');
  } else {
    const claimed = await underDecisionLock(site.id, dkey, async (tx) => {
      if (await liveClaimOf(site.id, stateKey, episode, tx)) return null;
      const [c] = await tx
        .insert(schema.rankRefreshes)
        .values({ orgId: site.orgId, siteId: site.id, stateKey, episode, keyword: S(row.keyword).slice(0, 200), ladderId: S(row.ladder_id), url, by: o.by, status: 'starting' })
        .onConflictDoNothing()
        .returning({ id: schema.rankRefreshes.id });
      return c ?? null;
    });
    if (!claimed) throw new HttpError(409, 'A refresh of this page has already started for this fall. We check the result and tell you.', 'already_refreshed');
    claimId = claimed.id;
  }
  let snap: { id: string; status: number; stored: boolean } | null = null;
  let started: Awaited<ReturnType<typeof createRunWithMeta>>;
  try {
    const { runWarnings, assertConsistent } = await import('./consistency');
    const warnings = await runWarnings(a.org, site, input, { auto: o.auto, role: a.role });
    assertConsistent(warnings, o.auto ? [] : (o.acknowledge ?? []));
    snap = await snapshotPage(site, url, { reason: o.reason, row });
    started = await createRunWithMeta(a, input, {
      startedBy: o.auto ? 'auto' : 'person',
      acknowledge: o.acknowledge,
      req: o.req ?? null,
      warnings,
      idempotency: { key: `rp-${sha(`${site.id}|${o.reason}|${claimId}`).slice(0, 40)}`, hash: sha(JSON.stringify(input)) },
    });
  } catch (err) {
    if (snap) await db.delete(schema.pageVersions).where(eq(schema.pageVersions.id, snap.id)).catch(() => undefined);
    await setClaim(claimId, { status: 'not_started', reason: startFailCode(err) }).catch(() => undefined);
    throw err;
  }
  const { run, replayed } = started;
  if (run.status === 'failed') {
    await db.delete(schema.pageVersions).where(eq(schema.pageVersions.id, snap!.id)).catch(() => undefined);
    await setClaim(claimId, { status: 'failed', reason: 'engine_refused', runId: run.id, requestId: S(run.requestId) }).catch(() => undefined);
    throw new HttpError(502, run.error || 'The SEO engine did not start the refresh. Nothing was charged. Please try again in a few minutes.', 'engine_refused');
  }
  const requestId = S(run.requestId);
  const credits = run.quotedCredits ?? null;
  await setClaim(claimId, { status: 'started', runId: run.id, requestId, credits });
  await db.update(schema.pageVersions).set({ requestId }).where(eq(schema.pageVersions.id, snap!.id));
  let decision: Row | null = null;
  try {
    decision = await underDecisionLock(site.id, dkey, () => writeDecision(site, { stateKey, episode, choice: 'refresh', by: o.by, requestId, credits, note: o.note }));
  } catch {
    decision = null;
  }
  return { runId: run.id, requestId, status: run.status, credits, snapshotId: snap!.id, snapshotStored: snap!.stored, replayed, decisionSaved: !!decision, decision };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the client's decision (C9.1 - C9.3)
// ---------------------------------------------------------------------------------------------------------------------------------

export interface RankDecisionResult {
  /** the stored decision; null when nothing is stored yet ("Plan it again" is stored when its re-plan run starts, review M4) */
  decision: { key: string; choice: RankChoice; until: string; at: string; requestId: string; credits: number | null } | null;
  /** refresh: the run it started, whether the live page's copy was stored, and whether the decision row was written (L5) */
  run?: { id: string; status: string; quotedCredits: number | null; replayed: boolean; snapshotStored: boolean; decisionSaved: boolean };
  /** replan: the ladder to plan again (start it with POST .../ladders/:ladderId/replan and `rankDecision`), or null: start a new keyword
   *  ladder for this search (no ladder, or one that cannot be planned again: won or archived) */
  replan?: { ladderId: string; page: string; keyword: string } | null;
}

/** the end of a running Google update the row names: the remind choice's own date first (L3), then diagnosis_json until / reason_args */
function updateEndOf(row: Row): string {
  const iso = (v: string) => (Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : '');
  try {
    const raw = S(row.choices_json) ? (JSON.parse(S(row.choices_json)) as unknown) : [];
    const list = Array.isArray(raw) ? raw : [];
    const remind = list.find((c) => c && typeof c === 'object' && S((c as Row).choice) === 'remind') as Row | undefined;
    if (iso(S(remind?.until))) return iso(S(remind?.until));
  } catch {
    /* fall through */
  }
  try {
    const d = JSON.parse(S(row.diagnosis_json) || '{}') as Row;
    return iso(S(d.until) || S((d.reason_args as Row | undefined)?.until) || S((d.reason_args as Row | undefined)?.end));
  } catch {
    return '';
  }
}

/** "Remind me on": a bare date is that day at 09:00 UTC; the latest is the END of the 60th day (L2: the picker's last day always works). */
export function remindUntilOf(until: string | undefined, now: number): { until: string } | { bad: true } | null {
  if (!until) return null;
  const bare = /^\d{4}-\d{2}-\d{2}$/.test(until);
  const asked = Date.parse(bare ? `${until}T09:00:00.000Z` : until);
  const last = new Date(now + RANK_LIMITS.remindMaxDays * 864e5);
  last.setUTCHours(23, 59, 59, 999);
  if (!Number.isFinite(asked) || asked <= now || asked > last.getTime()) return { bad: true };
  return { until: new Date(asked).toISOString() };
}

/** whether "Plan it again" can re-plan this row's ladder (not won, not archived); null = no ladder */
async function replanTarget(a: OrgAccess & { site: SiteRow }, row: Row): Promise<{ ladderId: string; page: string; keyword: string } | null> {
  const lid = S(row.ladder_id);
  if (!lid) return null;
  const { ladderCards } = await import('./pipeline');
  const card = (await ladderCards(a.org, a.site).catch(() => [])).find((c) => c.id === lid);
  if (!card || card.status === 'won' || card.archived) return null;
  return { ladderId: lid, page: `pipeline/ladders/${lid}`, keyword: S(row.keyword) };
}

/** POST .../rank/decision (member). 409 when the episode is not the row's current one, the choice is not offered, or a refresh already started. */
export async function decide(a: OrgAccess & { site: SiteRow }, body: RankDecisionBody, o: { acknowledge?: string[]; req?: FastifyRequest | null } = {}): Promise<RankDecisionResult> {
  const { site } = a;
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on') throw new HttpError(409, 'Rank protection is not switched on for this website.', 'rank_protect_off');
  if (st.unread) throw new HttpError(503, 'We could not read your searches just now. Please try again in a minute.', 'states_unread');
  if (st.decisionsUnread) throw new HttpError(503, 'We could not read the choices already made on your searches just now. Nothing was changed. Please try again in a minute.', 'decisions_unread');
  const row = st.states.find((r) => S(r.key) === body.state_key);
  if (!row) throw notFound('Search not found');
  if (!S(row.episode) || S(row.episode) !== body.episode)
    throw new HttpError(409, 'This search has changed since the page was opened. Reload the page to see where it stands now.', 'episode_changed');
  const offered = rankDecidable(row) ? rankChoicesOf(row) : [];
  if (!offered.includes(body.choice)) throw new HttpError(409, 'That choice is not offered for this search right now.', 'choice_not_offered');
  const dkey = rankDecisionKey(body.state_key, body.episode);
  const live = st.live.get(dkey);
  if (live?.status === 'planned' && body.choice === 'refresh')
    throw new HttpError(409, 'Look after has already planned a refresh of this page. It starts by itself, or you can skip it on the ladder\'s page.', 'refresh_planned');
  if ((live && live.status !== 'planned') || rankRefreshedOf(row, st.decisions)) throw new HttpError(409, 'A refresh of this page has already started for this fall. We check the result and tell you.', 'already_refreshed');
  const wait = body.choice === 'refresh' ? rankRefreshWaitOf(row) : null;
  if (wait)
    throw new HttpError(
      409,
      wait.blocked === 'update'
        ? rankUpdateWaitWords(wait, updateOf(st, Date.now()))
        : `The page changed recently and Google is still settling on it. A refresh can be chosen${wait.until ? ` after ${wait.until.slice(0, 10)}` : ' once it has settled'}.`,
      'refresh_waits',
    );
  const now = Date.now();
  const by = a.user.id;
  const base = { stateKey: body.state_key, episode: body.episode };
  let until = '';
  if (body.choice === 'snooze') until = new Date(now + RANK_LIMITS.snoozeDays * 864e5).toISOString();
  if (body.choice === 'remind') {
    const asked = remindUntilOf(body.until, now);
    if (asked && 'bad' in asked) throw new HttpError(400, `Choose a date within the next ${RANK_LIMITS.remindMaxDays} days.`, 'bad_until');
    until = asked?.until || updateEndOf(row) || new Date(now + RANK_LIMITS.snoozeDays * 864e5).toISOString();
  }
  if (body.choice === 'refresh') {
    const r = await startRefresh(a, site, row, { reason: dkey, auto: false, by, acknowledge: o.acknowledge, req: o.req });
    await audit(o.req ?? null, site.orgId, { action: 'site.rank_decision', target: { type: 'site', id: site.id, label: site.domain }, details: { keyword: S(row.keyword), choice: 'refresh', runId: r.runId } });
    const d = r.decision ?? { key: dkey, choice: 'refresh', until: '', at: new Date().toISOString(), request_id: r.requestId, credits: r.credits };
    return { decision: view(d), run: { id: r.runId, status: r.status, quotedCredits: r.credits, replayed: r.replayed, snapshotStored: r.snapshotStored, decisionSaved: r.decisionSaved } };
  }
  // M4: "Plan it again" is stored only when its re-plan run starts (the replan route, with `rankDecision`); here it answers where to plan
  if (body.choice === 'replan') return { decision: null, replan: await replanTarget(a, row) };
  const d = await underDecisionLock(site.id, dkey, async (tx) => {
    const claim = await liveClaimOf(site.id, body.state_key, body.episode, tx);
    if (claim && claim.status !== 'planned') throw new HttpError(409, 'A refresh of this page has already started for this fall. We check the result and tell you.', 'already_refreshed');
    // the client's own answer replaces a refresh Look after planned (it never starts)
    if (claim) await setClaim(claim.id, { status: 'skipped', reason: 'client_decided' }, 'planned', tx);
    return writeDecision(site, { ...base, choice: body.choice, until, by });
  });
  await audit(o.req ?? null, site.orgId, { action: 'site.rank_decision', target: { type: 'site', id: site.id, label: site.domain }, details: { keyword: S(row.keyword), choice: body.choice, ...(until ? { until } : {}) } });
  return { decision: view(d) };
}

/**
 * "Plan it again", stored when its re-plan run started (review M4; the replan route calls this after the run was accepted): the decision of
 * the row's current episode with the run's request id. Checked like any decision (current episode, offered); a stale card stores nothing.
 */
export async function recordReplan(site: SiteRow, by: string, ref: { state_key: string; episode: string }, requestId: string): Promise<boolean> {
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on' || st.unread || st.decisionsUnread) return false;
  const row = st.states.find((r) => S(r.key) === ref.state_key);
  if (!row || S(row.episode) !== ref.episode || !rankDecidable(row) || !rankChoicesOf(row).includes('replan')) return false;
  const dkey = rankDecisionKey(ref.state_key, ref.episode);
  await underDecisionLock(site.id, dkey, async (tx) => {
    const claim = await liveClaimOf(site.id, ref.state_key, ref.episode, tx);
    if (claim && claim.status !== 'planned') return;
    if (claim) await setClaim(claim.id, { status: 'skipped', reason: 'client_decided' }, 'planned', tx);
    await writeDecision(site, { stateKey: ref.state_key, episode: ref.episode, choice: 'replan', by, requestId, note: 'replan' });
  });
  return true;
}

const view = (d: Row): NonNullable<RankDecisionResult['decision']> => ({
  key: S(d.key),
  choice: S(d.choice) as RankChoice,
  until: S(d.until),
  at: S(d.at),
  requestId: S(d.request_id),
  credits: d.credits == null ? null : Number(d.credits),
});

// ---------------------------------------------------------------------------------------------------------------------------------
// decision cards (Needs you `rank_fall`, C9.4) and the webhook (C9.6)
// ---------------------------------------------------------------------------------------------------------------------------------

export const LOOK_AFTER_PAUSED_BY = 'look_after_paused';

/** a card counts for this week's cap when it opened in the last 6 days (L1: next Monday's report, minutes earlier, is a new week) */
export const CARD_WEEK_MS = 6 * 864e5;

async function noticesOf(siteId: string): Promise<{ keys: Set<string>; thisWeek: number }> {
  const rows = await db.select({ stateKey: schema.rankFallNotices.stateKey, episode: schema.rankFallNotices.episode, createdAt: schema.rankFallNotices.createdAt }).from(schema.rankFallNotices).where(eq(schema.rankFallNotices.siteId, siteId));
  const week = Date.now() - CARD_WEEK_MS;
  return { keys: new Set(rows.map((r) => `${r.stateKey}|${r.episode}`)), thisWeek: rows.filter((r) => r.createdAt.getTime() >= week).length };
}

/** "Look after paused itself" items (C7.2): a ladder whose Look after stopped after 2 refreshes that did not bring its page back */
export function lookAfterPausedItems(st: Pick<RankProtectState, 'switchRows'>): NeedsYouItem[] {
  return st.switchRows
    .filter((r) => S(r.ladder_id) && S(r.updated_by) === LOOK_AFTER_PAUSED_BY && !onOf(r))
    .map((r) => ({
      id: `rank:look-after-paused:${S(r.ladder_id)}`,
      kind: 'rank_fall' as const,
      severity: 'warning' as const,
      title: 'Look after is paused for a keyword ladder',
      detail: `We refreshed its main page ${RANK_LIMITS.pauseAfter} times and it did not come back, or we could not tell. We stopped and ask you first: switch Look after on again, or choose what to do on the ladder's page.`,
      action: { label: 'Open the ladder', page: `pipeline/ladders/${S(r.ladder_id)}`, ladderId: S(r.ladder_id) },
      ladderId: S(r.ladder_id),
    }));
}

/**
 * The website's decision cards as the Pipeline shows them: on only; the cards the app opened (rank_fall_notices) that are still open, at
 * most 3, most impressions lost first, plus "Look after paused" items. The same gate as the Rankings and ladder screens (rankOpenCardKeys):
 * nothing while the kill switch is on or the decisions cannot be read; a fall whose refresh is planned or going has no card.
 */
export async function rankFallNeedsYou(site: SiteRow, st?: RankProtectState): Promise<NeedsYouItem[]> {
  const s = st ?? (await rankProtectState(site));
  if (s.mode !== 'on') return [];
  if (s.killed || s.decisionsUnread) return lookAfterPausedItems(s);
  const groups = rankFallGroups(cardRows(s), s.decisions);
  const notices = await noticesOf(site.id).catch(() => ({ keys: new Set<string>(), thisWeek: RANK_LIMITS.cardsPerWeek }));
  // reading: no card opens here (only the job opens cards), so every open card is one the app noticed
  const { show, more } = rankFallPick(groups, notices.keys, RANK_LIMITS.cardsPerWeek);
  const la = lookAfterLadders(s);
  return [...show.map((g, i) => rankFallItem(g, i === show.length - 1 ? more : 0, la)), ...lookAfterPausedItems(s)];
}

/** the webhook data of one card */
function fallEvent(site: SiteRow, g: RankFallGroup) {
  const item = rankFallItem(g);
  const row = g.kind === 'search' ? g.row : null;
  return {
    type: 'rank.decision_needed' as const,
    data: {
      fall: {
        title: item.title,
        detail: item.detail,
        kind: g.kind,
        keyword: row ? S(row.keyword) : null,
        keywords: g.kind === 'incident' ? g.rows.map((r) => S(r.keyword)) : [S(row?.keyword)],
        state: row ? S(row.state) : null,
        baseline: row && row.baseline != null && row.baseline !== '' ? Number(row.baseline) : null,
        position: row && row.site_position != null && row.site_position !== '' ? Number(row.site_position) : null,
        episode: g.episode,
      },
      ladder: row && S(row.ladder_id) ? { id: S(row.ladder_id) } : null,
      url: sitePage(site, item.action.page),
    },
  };
}

/**
 * Opens the new decision cards (at most 3 a week, one per search per episode, one per incident) and sends `rank.decision_needed` once per
 * card: the notice row is the "once" (unique per website, search and episode). Kill switch on, or the decisions unreadable: nothing opens.
 */
export async function openRankFalls(org: OrgRow, site: SiteRow, st: RankProtectState): Promise<number> {
  if (st.mode !== 'on' || st.killed || st.unread || st.decisionsUnread) return 0;
  const groups = rankFallGroups(cardRows(st), st.decisions);
  if (!groups.length) return 0;
  const notices = await noticesOf(site.id);
  const { fresh } = rankFallPick(groups, notices.keys, notices.thisWeek);
  if (!fresh.length) return 0;
  const inserted = await db
    .insert(schema.rankFallNotices)
    .values(fresh.map((g) => ({ orgId: site.orgId, siteId: site.id, stateKey: g.noticeKey, episode: g.episode, keyword: g.kind === 'search' ? S(g.row.keyword).slice(0, 200) : '' })))
    .onConflictDoNothing()
    .returning({ stateKey: schema.rankFallNotices.stateKey, episode: schema.rankFallNotices.episode });
  const opened = fresh.filter((g) => inserted.some((r) => `${r.stateKey}|${r.episode}` === rankNoticeKeyOf(g)));
  if (opened.length) {
    const { emit } = await import('./webhooks');
    await emit(org, site, opened.map((g) => fallEvent(site, g)));
  }
  return opened.length;
}

/** The weekly delivery's "Needs your decision" block: the open cards of every website of the company where rank protection is on. */
export async function decisionBlockFor(orgId: string): Promise<{ site: string; title: string; detail: string; url: string }[]> {
  const sites = await db.select().from(schema.sites).where(eq(schema.sites.orgId, orgId));
  const withNotices = await db.select({ siteId: schema.rankFallNotices.siteId }).from(schema.rankFallNotices).where(eq(schema.rankFallNotices.orgId, orgId));
  const ids = new Set(withNotices.map((r) => r.siteId));
  const out: { site: string; title: string; detail: string; url: string }[] = [];
  for (const site of sites.filter((s) => ids.has(s.id) && s.verifiedAt)) {
    const items = await rankFallNeedsYou(site).catch(() => [] as NeedsYouItem[]);
    for (const i of items) out.push({ site: site.domain, title: i.title, detail: i.detail, url: sitePage(site, i.action?.page ?? 'pipeline') });
  }
  return out.slice(0, 10);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Look after (C7): planned after the weekly site report, started when due (C7.3: visible and skippable before it runs)
// ---------------------------------------------------------------------------------------------------------------------------------

/** how long a Look-after refresh is shown in advance (skippable) before it starts */
export const LOOK_AFTER_PLAN_MS = 48 * 3600_000;

export interface LookAfterDeps {
  owner: (orgId: string) => Promise<UserRow | null>;
  start: typeof startRefresh;
  pause: (site: SiteRow, ladderId: string) => Promise<void>;
  /** the website's content log and Page Watch (null = could not be read): the page gate (our recent publish, the client's own edit) */
  pages: (site: SiteRow) => Promise<{ logs: Row[] | null; watch: Row[] | null }>;
  now: () => number;
}

const defaultDeps = (): LookAfterDeps => ({
  owner: async (orgId) => (await import('./companyOwner')).ownerOf(orgId),
  start: startRefresh,
  pause: async (site, ladderId) => {
    await writeLookAfter(site, ladderId, false, LOOK_AFTER_PAUSED_BY);
    await cancelPlannedRefreshes(site.id, { ladderId, reason: 'look_after_paused' });
  },
  pages: async (site) => {
    const [logs, watch] = await Promise.all([
      siteRows<Row>('contentLog', site.domain, { max: 1000, fresh: true }).catch(() => null),
      siteRows<Row>('pageWatch', site.domain, { max: 200, fresh: true }).catch(() => null),
    ]);
    return { logs, watch };
  },
  now: () => Date.now(),
});

/** the Look-after row of a ladder and its main keyword's state row */
async function lookAfterHeads(site: SiteRow, st: RankProtectState): Promise<{ lid: string; lr: Row; row: Row | null }[]> {
  const ladders = st.switchRows.filter((r) => S(r.ladder_id) && onOf(r));
  if (!ladders.length) return [];
  const ladderRows = await siteRows<Row>('ladders', site.domain, { max: 1000 }).catch(() => [] as Row[]);
  return ladders.map((lr) => {
    const lid = S(lr.ladder_id);
    const mine = ladderRows.filter((l) => S(l.ladder_id) === lid);
    const head = S((mine.find((l) => Number(l.rung) === 4) ?? mine[mine.length - 1])?.keyword);
    return { lid, lr, row: rankHeadRowOf(st.states, lid, head) };
  });
}

/**
 * For every ladder with Look after on (rank protection on, not killed): when the shared rule says so (lookAfterVerdict: D7 sure, Google not
 * thin, a large lasting fall, the engine's update / settle / incident flags, our recent publish or the client's own edit, its caps), PLAN a
 * refresh of its main page for LOOK_AFTER_PLAN_MS from now (rank_refreshes `planned`): it shows on the ladder's page with "Skip it", and
 * lookAfterDue starts it when due if the fall still stands. Pause it (and ask) after 2 refreshes that did not bring the page back. Never a
 * new page, a re-plan or a stop.
 */
export async function lookAfterTick(org: OrgRow, site: SiteRow, st: RankProtectState, log: { warn: (o: object, m: string) => void }, deps: LookAfterDeps = defaultDeps()): Promise<{ planned: string[]; paused: string[] }> {
  void org;
  const out = { planned: [] as string[], paused: [] as string[] };
  if (st.mode !== 'on' || st.killed || st.decisionsUnread) return out;
  const heads = await lookAfterHeads(site, st);
  if (!heads.length) return out;
  const pages = await deps.pages(site);
  for (const { lid, lr, row } of heads) {
    const v = lookAfterVerdict({ ladderRow: lr, row, decisions: st.decisions, rows: st.states, killed: st.killed, decisionsUnread: st.decisionsUnread, logs: pages.logs, watch: pages.watch, now: deps.now() });
    if (v.code === 'paused') {
      await deps.pause(site, lid).then(() => out.paused.push(lid)).catch((err) => log.warn({ err: String(err), ladderId: lid }, 'look after could not be paused'));
      continue;
    }
    if (v.code !== 'act' || !row) continue;
    if (st.live.has(rankDecisionKey(S(row.key), S(row.episode)))) continue;
    const [c] = await db
      .insert(schema.rankRefreshes)
      .values({ orgId: site.orgId, siteId: site.id, stateKey: S(row.key), episode: S(row.episode), keyword: S(row.keyword).slice(0, 200), ladderId: lid, url: v.target, by: 'look_after', status: 'planned', dueAt: new Date(deps.now() + LOOK_AFTER_PLAN_MS) })
      .onConflictDoNothing()
      .returning({ id: schema.rankRefreshes.id });
    if (c) out.planned.push(lid);
  }
  return out;
}

/**
 * The planned Look-after refreshes that are due (every 15 minutes, server/src/index.ts): each is started when its fall still stands and the
 * rule still says so (the same verdict, read again now); otherwise it is dropped with the verdict's code. A refresh that cannot start (a
 * warning to answer, credits, the engine) is `not_started` with its code (L7). Either way the fall's decision card opens for the client
 * (within the weekly cap), since Look after did not act.
 */
export async function lookAfterDue(log: { warn: (o: object, m: string) => void }, deps: LookAfterDeps = defaultDeps()): Promise<{ started: string[]; dropped: string[] }> {
  const R = schema.rankRefreshes;
  const out = { started: [] as string[], dropped: [] as string[] };
  const due = (await db.select().from(R).where(eq(R.status, 'planned'))).filter((c) => c.dueAt && c.dueAt.getTime() <= deps.now());
  for (const c of due) {
    const site = await db.query.sites.findFirst({ where: eq(schema.sites.id, c.siteId) });
    const org = site ? await db.query.organizations.findFirst({ where: eq(schema.organizations.id, site.orgId) }) : null;
    const drop = async (reason: string) => {
      if (await setClaim(c.id, { status: 'dropped', reason }, 'planned')) out.dropped.push(c.id);
    };
    if (!site || !org || !site.verifiedAt) {
      await drop('site');
      continue;
    }
    try {
      const st = await rankProtectState(site, { fresh: true });
      const row = st.states.find((r) => S(r.key) === c.stateKey) ?? null;
      const lr = ladderRowOf(st, c.ladderId);
      if (st.mode !== 'on') await drop('off');
      else if (!row || S(row.episode) !== c.episode) await drop('episode_changed');
      else {
        const v = lookAfterVerdict({ ladderRow: lr ?? {}, row, decisions: st.decisions, rows: st.states, killed: st.killed, decisionsUnread: st.decisionsUnread, ...(await deps.pages(site)), now: deps.now() });
        const owner = v.code === 'act' ? await deps.owner(org.id) : null;
        if (v.code !== 'act') await drop(v.code);
        else if (!owner) await drop('no_owner');
        else {
          try {
            await deps.start({ user: owner, org, role: 'owner' }, site, row, { reason: rankDecisionKey(c.stateKey, c.episode), auto: true, by: 'look_after', claimId: c.id, note: lookAfterNote(c.ladderId, c.url) });
            out.started.push(c.id);
          } catch (err) {
            log.warn({ err: String((err as Error)?.message ?? err).slice(0, 300), ladderId: c.ladderId, site: site.domain }, 'look after refresh not started');
          }
        }
      }
      if (!out.started.includes(c.id)) await openRankFalls(org, site, await rankProtectState(site, { fresh: true }));
    } catch (err) {
      log.warn({ err: String((err as Error)?.message ?? err).slice(0, 300), claim: c.id }, 'look after due check failed');
    }
  }
  return out;
}

/** "Skip it": a member skips a planned Look-after refresh before it starts; the fall's decision card opens for the client instead. */
export async function skipPlanned(a: OrgAccess & { site: SiteRow }, id: string, req?: FastifyRequest | null): Promise<{ ok: true }> {
  const R = schema.rankRefreshes;
  const [c] = await db.select().from(R).where(and(eq(R.id, id), eq(R.siteId, a.site.id)));
  if (!c) throw notFound('Planned refresh not found');
  if (c.status !== 'planned' || !(await setClaim(c.id, { status: 'skipped', reason: 'client_skipped' }, 'planned')))
    throw new HttpError(409, c.status === 'started' || c.status === 'starting' ? 'This refresh has already started.' : 'This refresh is no longer planned.', 'not_planned');
  await audit(req ?? null, a.site.orgId, { action: 'site.rank_look_after_skip', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId: c.ladderId, keyword: c.keyword } });
  await openRankFalls(a.org, a.site, await rankProtectState(a.site, { fresh: true })).catch(() => 0);
  return { ok: true };
}

/** The job after the website's weekly site report (runs.ts ingestCallback): Look after first (it plans), then the new cards and their webhook. */
export async function afterSiteTracker(org: OrgRow, site: SiteRow, log: { warn: (o: object, m: string) => void }): Promise<void> {
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on' || st.killed || st.unread || st.decisionsUnread) return;
  const la = await lookAfterTick(org, site, st, log);
  // a refresh Look after just planned has no card: read the refreshes again before cards open
  const after = la.planned.length ? await rankProtectState(site, { fresh: true }) : st;
  await openRankFalls(org, site, after);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the stored copies of pages (C11): the client can download what a page was before we refreshed it
// ---------------------------------------------------------------------------------------------------------------------------------

export interface PageVersionView {
  id: string;
  url: string;
  fetchedAt: string;
  title: string;
  /** the copy holds the page (false: it could not be read then, nothing was kept) */
  stored: boolean;
  requestId: string;
}

/** GET .../rank/page-versions (member): the website's stored copies, newest first (at most 100), optionally of one page. */
export async function listPageVersions(site: Pick<SiteRow, 'id'>, o: { url?: string } = {}): Promise<PageVersionView[]> {
  const V = schema.pageVersions;
  const rows = await db
    .select({ id: V.id, url: V.url, fetchedAt: V.fetchedAt, title: V.title, status: V.status, error: V.error, requestId: V.requestId, size: sql<number>`length(${V.html})` })
    .from(V)
    .where(eq(V.siteId, site.id))
    .orderBy(desc(V.fetchedAt))
    .limit(500);
  const key = o.url ? rankUrlKeyOf(o.url) : '';
  return rows
    .filter((r) => !key || rankUrlKeyOf(r.url) === key)
    .slice(0, 100)
    .map((r) => ({ id: r.id, url: r.url, fetchedAt: r.fetchedAt.toISOString(), title: r.title, stored: !r.error && r.status >= 200 && r.status < 300 && Number(r.size) > 0, requestId: r.requestId }));
}

/** One stored copy (the website's own only), for the download. 404 when it is not this website's or holds nothing. */
export async function pageVersionFile(site: Pick<SiteRow, 'id' | 'domain'>, id: string): Promise<{ html: string; filename: string }> {
  const V = schema.pageVersions;
  const [r] = await db.select().from(V).where(and(eq(V.id, id), eq(V.siteId, site.id)));
  if (!r) throw notFound('Page copy not found');
  if (!r.html || r.error || r.status < 200 || r.status >= 300) throw new HttpError(404, 'We could not read the page at that time, so no copy of it was kept.', 'no_copy');
  const path = rankUrlKeyOf(r.url).replace(/^[^/]*/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'home';
  return { html: r.html, filename: `${site.domain}-${path}-${r.fetchedAt.toISOString().slice(0, 10)}.html` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// helpers for other services
// ---------------------------------------------------------------------------------------------------------------------------------

/** the decision rows of the current episodes, answered or not, for tests and the ladder log */
export const openAnswerOf = (row: Row, decisions: Row[]) => rankAnswerOf(row, decisions);
export { rankDecisionsOf, rankSiteKey };
/** a website of the company (for the platform admin's mode route) */
export async function siteOfOrg(orgId: string, siteId: string): Promise<SiteRow | null> {
  return (await db.query.sites.findFirst({ where: and(eq(schema.sites.id, siteId), eq(schema.sites.orgId, orgId)) })) ?? null;
}
