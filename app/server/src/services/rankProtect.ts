import { createHash } from 'node:crypto';
import {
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
  rankDecisionKey,
  rankDecisionsOf,
  rankFallGroups,
  rankFallItem,
  rankFallPick,
  rankHeadRowOf,
  rankHeldKeysOf,
  rankNoticeKeyOf,
  rankRefreshedOf,
  rankRefreshWaitOf,
  rankStateView,
  rankUrlKeyOf,
  type NeedsYouItem,
  type RankChoice,
  type RankDecisionBody,
  type RankFallGroup,
  type RankHeldKeys,
  type RankProtectMode,
  type RankStateView,
  type RunInput,
} from '@seo/shared';
import { and, eq, lt } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { OrgAccess } from '../auth/access';
import { config } from '../config';
import { db, schema } from '../db';
import type { OrgRow, SiteRow, UserRow } from '../db/schema';
import { HttpError, notFound } from '../lib/errors';
import { ensureTable, invalidateSite, rows as n8nRows, siteAdmin, siteRows, upsertRow } from '../n8n/client';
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
  decisions: Row[];
  /** the keyword states could not be read */
  unread: boolean;
}

const OFF: RankProtectState = { mode: 'off', killed: false, switchRows: [], states: [], decisions: [], unread: false };

/** The switch rows of a website (its `_site` row and its ladders' Look-after rows); null when the table could not be read. */
async function switchRowsOf(site: Pick<SiteRow, 'domain'>, fresh = false): Promise<Row[] | null> {
  return n8nRows<Row>('rankProtect', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }], max: 500, fresh }).catch(() => null);
}

/** The website's rank protection as the app reads it. A failed switch read is off (as the cadence mirror reads it). */
export async function rankProtectState(site: Pick<SiteRow, 'domain'>, o: { withShadow?: boolean; fresh?: boolean } = {}): Promise<RankProtectState> {
  const sid = n8nSiteId(site.domain);
  const sw = await switchRowsOf(site, o.fresh);
  const mode = rankHoldMode(sw, sid);
  if (mode === 'off' || (mode === 'shadow' && !o.withShadow)) return { ...OFF, mode, switchRows: sw ?? [] };
  const [states, decisions, kill] = await Promise.all([
    siteRows<Row>('keywordState', site.domain, { max: 2000, fresh: o.fresh }).catch(() => null),
    siteRows<Row>('rankDecisions', site.domain, { max: 2000, fresh: o.fresh }).catch(() => [] as Row[]),
    n8nRows<Row>('cache', { filters: [{ columnName: 'key', condition: 'eq', value: 'rp:kill' }], max: 3, fresh: o.fresh }).catch(() => null),
  ]);
  return {
    mode,
    killed: rankHoldKilled(kill),
    switchRows: sw ?? [],
    states: (states ?? []).filter((r) => r && !r.error && (S(r.site_id) === sid || S(r.domain).toLowerCase() === site.domain.toLowerCase())),
    decisions: decisions.filter((d) => d && !d.error),
    unread: states === null,
  };
}

/** the website's Look-after row of a ladder (or null) */
export const ladderRowOf = (st: Pick<RankProtectState, 'switchRows'>, ladderId: string): Row | null => st.switchRows.find((r) => S(r.ladder_id) === ladderId && !r.error) ?? null;

// ---------------------------------------------------------------------------------------------------------------------------------
// the switch and Look after (Site Admin `rank_protect`, the table's only writer)
// ---------------------------------------------------------------------------------------------------------------------------------

const adminBase = (site: Pick<SiteRow, 'domain'>) => ({ action: 'rank_protect', domain: site.domain, site_id: n8nSiteId(site.domain), request_id: `app-rank_protect-${Date.now().toString(36)}` });

/** PATCH .../rank/mode: writes the `_site` row through Site Admin, then reads the stored mode back. */
export async function setRankMode(site: SiteRow, mode: RankProtectMode, by: string, readCap?: number): Promise<{ ok: true; mode: RankProtectMode }> {
  const r = await siteAdmin({ ...adminBase(site), mode, ...(readCap !== undefined ? { read_cap: readCap } : {}), by });
  invalidateSite(site.domain);
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not save the change.', 'admin_failed');
  const back = await switchRowsOf(site, true);
  const stored = rankHoldMode(back, n8nSiteId(site.domain));
  if (!back || stored !== mode) throw new HttpError(502, 'The SEO engine did not keep the change. Please try again in a minute.', 'admin_failed');
  return { ok: true, mode: stored };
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
export async function setLookAfter(site: SiteRow, ladderId: string, body: { on: boolean; cap?: number }, by: string): Promise<{ ladderId: string; on: boolean; cap: number | null; since: string }> {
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
  return { ladderId, on, cap: S(back?.look_after_cap) !== '' && Number.isFinite(cap) ? cap : null, since: S(back?.look_after_since) };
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
  lookAfter: { ladderId: string; on: boolean; cap: number | null; since: string; paused: boolean }[];
}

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
  const now = Date.now();
  const states = st.states.map((r) => rankStateView(r, st.decisions, now)).sort((a, b) => Number(b.needsDecision) - Number(a.needsDecision) || a.keyword.localeCompare(b.keyword));
  const first = st.states.find((r) => isRankFell(r.state)) ?? st.states[0] ?? null;
  const lookAfter = st.switchRows
    .filter((r) => S(r.ladder_id))
    .map((r) => ({
      ladderId: S(r.ladder_id),
      on: r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after)),
      cap: S(r.look_after_cap) !== '' && Number.isFinite(Number(r.look_after_cap)) ? Number(r.look_after_cap) : null,
      since: S(r.look_after_since),
      paused: S(r.updated_by) === LOOK_AFTER_PAUSED_BY && !(r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after))),
    }));
  return { mode: st.mode, killed: st.killed, unread: st.unread, states, refreshCredits: st.mode === 'off' ? null : await refreshQuote(site, first), lookAfter };
}

/** the ladder detail's `rank_states`: the views of the ladder's searches (on only; [] otherwise) */
export function ladderRankStates(st: Pick<RankProtectState, 'mode' | 'states' | 'decisions'>, ladderId: string): RankStateView[] {
  if (st.mode !== 'on') return [];
  const now = Date.now();
  return st.states.filter((r) => S(r.ladder_id) === ladderId).map((r) => rankStateView(r, st.decisions, now));
}

/** the searches and pages whose parallel advice is held (recommendations.ts); null unless the website is on */
export async function rankHeldFor(site: Pick<SiteRow, 'domain' | 'country'>): Promise<RankHeldKeys | null> {
  const st = await rankProtectState(site);
  if (st.mode !== 'on') return null;
  return rankHeldKeysOf(st.states, S(site.country), st.decisions);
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
): Promise<{ id: string; status: number }> {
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
  return { id: row.id, status };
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

export interface RefreshStarted {
  runId: string;
  requestId: string;
  status: string;
  credits: number | null;
  snapshotId: string;
  replayed: boolean;
}

/**
 * Starts the refresh of a state row's page: the credit check, the snapshot of the live page, then the run (the same path as any page run:
 * its warnings, its page plan, its credits under the company's lock, the engine's writing slots). A refused start removes the snapshot.
 */
export async function startRefresh(
  a: OrgAccess,
  site: SiteRow,
  row: Row,
  o: { reason: string; auto: boolean; acknowledge?: string[]; req?: FastifyRequest | null },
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
  const snap = await snapshotPage(site, String(input.mode === 'keyword' ? input.existingPageUrl : ''), { reason: o.reason, row });
  const key = `rp-${sha(`${site.id}|${o.reason}`).slice(0, 40)}`;
  let started: Awaited<ReturnType<typeof createRunWithMeta>>;
  try {
    started = await createRunWithMeta(a, input, {
      startedBy: o.auto ? 'auto' : 'person',
      acknowledge: o.acknowledge,
      req: o.req ?? null,
      idempotency: { key, hash: sha(JSON.stringify(input)) },
    });
  } catch (err) {
    await db.delete(schema.pageVersions).where(eq(schema.pageVersions.id, snap.id)).catch(() => undefined);
    throw err;
  }
  const { run, replayed } = started;
  if (run.status === 'failed') {
    await db.delete(schema.pageVersions).where(eq(schema.pageVersions.id, snap.id)).catch(() => undefined);
    throw new HttpError(502, run.error || 'The SEO engine did not start the refresh. Nothing was charged. Please try again in a few minutes.', 'engine_refused');
  }
  const requestId = S(run.requestId);
  await db.update(schema.pageVersions).set({ requestId }).where(eq(schema.pageVersions.id, snap.id));
  return { runId: run.id, requestId, status: run.status, credits: run.quotedCredits ?? null, snapshotId: snap.id, replayed };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the client's decision (C9.1 - C9.3)
// ---------------------------------------------------------------------------------------------------------------------------------

export interface RankDecisionResult {
  decision: { key: string; choice: RankChoice; until: string; at: string; requestId: string; credits: number | null };
  /** refresh: the run it started */
  run?: { id: string; status: string; quotedCredits: number | null; replayed: boolean };
  /** replan: where the client plans the ladder again (Ways forward on the ladder's page); no engine write */
  replan?: { ladderId: string; page: string; keyword: string } | null;
}

/** the end of a running Google update the row names (diagnosis_json until / reason_args.until), else '' */
function updateEndOf(row: Row): string {
  try {
    const d = JSON.parse(S(row.diagnosis_json) || '{}') as Row;
    const until = S(d.until) || S((d.reason_args as Row | undefined)?.until) || S((d.reason_args as Row | undefined)?.end);
    return Number.isFinite(Date.parse(until)) ? new Date(Date.parse(until)).toISOString() : '';
  } catch {
    return '';
  }
}

/** POST .../rank/decision (member). 409 when the episode is not the row's current one, the choice is not offered, or a refresh already started. */
export async function decide(a: OrgAccess & { site: SiteRow }, body: RankDecisionBody, o: { acknowledge?: string[]; req?: FastifyRequest | null } = {}): Promise<RankDecisionResult> {
  const { site } = a;
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on') throw new HttpError(409, 'Rank protection is not switched on for this website.', 'rank_protect_off');
  if (st.unread) throw new HttpError(503, 'We could not read your searches just now. Please try again in a minute.', 'states_unread');
  const row = st.states.find((r) => S(r.key) === body.state_key);
  if (!row) throw notFound('Search not found');
  if (!S(row.episode) || S(row.episode) !== body.episode)
    throw new HttpError(409, 'This search has changed since the page was opened. Reload the page to see where it stands now.', 'episode_changed');
  const offered = rankChoicesOf(row);
  if (!offered.includes(body.choice)) throw new HttpError(409, 'That choice is not offered for this search right now.', 'choice_not_offered');
  if (rankRefreshedOf(row, st.decisions)) throw new HttpError(409, 'A refresh of this page has already started for this fall. We check the result and tell you.', 'already_refreshed');
  const wait = body.choice === 'refresh' ? rankRefreshWaitOf(row) : null;
  if (wait)
    throw new HttpError(
      409,
      wait.blocked === 'update'
        ? `Google is rolling out an update, so a refresh now could not be judged. It can be chosen${wait.until ? ` after ${wait.until.slice(0, 10)}` : ' once the update ends'}.`
        : `The page changed recently and Google is still settling on it. A refresh can be chosen${wait.until ? ` after ${wait.until.slice(0, 10)}` : ' once it has settled'}.`,
      'refresh_waits',
    );
  const now = Date.now();
  const by = a.user.id;
  const base = { stateKey: body.state_key, episode: body.episode };
  let until = '';
  if (body.choice === 'snooze') until = new Date(now + RANK_LIMITS.snoozeDays * 864e5).toISOString();
  if (body.choice === 'remind') {
    const asked = body.until ? Date.parse(body.until) : NaN;
    if (body.until && (!Number.isFinite(asked) || asked <= now || asked > now + RANK_LIMITS.remindMaxDays * 864e5))
      throw new HttpError(400, `Choose a date within the next ${RANK_LIMITS.remindMaxDays} days.`, 'bad_until');
    until = Number.isFinite(asked) ? new Date(asked).toISOString() : updateEndOf(row) || new Date(now + RANK_LIMITS.snoozeDays * 864e5).toISOString();
  }
  if (body.choice === 'refresh') {
    const r = await startRefresh(a, site, row, { reason: rankDecisionKey(body.state_key, body.episode), auto: false, acknowledge: o.acknowledge, req: o.req });
    const d = await writeDecision(site, { ...base, choice: 'refresh', by, requestId: r.requestId, credits: r.credits });
    await audit(o.req ?? null, site.orgId, { action: 'site.rank_decision', target: { type: 'site', id: site.id, label: site.domain }, details: { keyword: S(row.keyword), choice: 'refresh', runId: r.runId } });
    return { decision: view(d), run: { id: r.runId, status: r.status, quotedCredits: r.credits, replayed: r.replayed } };
  }
  const d = await writeDecision(site, { ...base, choice: body.choice, until, by });
  await audit(o.req ?? null, site.orgId, { action: 'site.rank_decision', target: { type: 'site', id: site.id, label: site.domain }, details: { keyword: S(row.keyword), choice: body.choice, ...(until ? { until } : {}) } });
  const lid = S(row.ladder_id);
  return { decision: view(d), ...(body.choice === 'replan' ? { replan: lid ? { ladderId: lid, page: `pipeline/ladders/${lid}`, keyword: S(row.keyword) } : null } : {}) };
}

const view = (d: Row): RankDecisionResult['decision'] => ({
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

async function noticesOf(siteId: string): Promise<{ keys: Set<string>; thisWeek: number }> {
  const rows = await db.select({ stateKey: schema.rankFallNotices.stateKey, episode: schema.rankFallNotices.episode, createdAt: schema.rankFallNotices.createdAt }).from(schema.rankFallNotices).where(eq(schema.rankFallNotices.siteId, siteId));
  const week = Date.now() - 7 * 864e5;
  return { keys: new Set(rows.map((r) => `${r.stateKey}|${r.episode}`)), thisWeek: rows.filter((r) => r.createdAt.getTime() >= week).length };
}

/** "Look after paused itself" items (C7.2): a ladder whose Look after stopped after 2 refreshes that did not bring its page back */
export function lookAfterPausedItems(st: Pick<RankProtectState, 'switchRows'>): NeedsYouItem[] {
  return st.switchRows
    .filter((r) => S(r.ladder_id) && S(r.updated_by) === LOOK_AFTER_PAUSED_BY && !(r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after))))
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
 * most 3, most impressions lost first, plus "Look after paused" items. The cards open in the job after the weekly site report (openRankFalls).
 */
export async function rankFallNeedsYou(site: SiteRow, st?: RankProtectState): Promise<NeedsYouItem[]> {
  const s = st ?? (await rankProtectState(site));
  if (s.mode !== 'on') return [];
  const groups = rankFallGroups(s.states, s.decisions);
  const notices = await noticesOf(site.id).catch(() => ({ keys: new Set<string>(), thisWeek: RANK_LIMITS.cardsPerWeek }));
  // reading: no card opens here (only the job opens cards), so every open card is one the app noticed
  const { show, more } = rankFallPick(groups, notices.keys, RANK_LIMITS.cardsPerWeek);
  return [...show.map((g, i) => rankFallItem(g, i === show.length - 1 ? more : 0)), ...lookAfterPausedItems(s)];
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
 * card: the notice row is the "once" (unique per website, search and episode). Kill switch on: nothing new opens.
 */
export async function openRankFalls(org: OrgRow, site: SiteRow, st: RankProtectState): Promise<number> {
  if (st.mode !== 'on' || st.killed) return 0;
  const groups = rankFallGroups(st.states, st.decisions);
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
// Look after (C7): the job after the weekly site report
// ---------------------------------------------------------------------------------------------------------------------------------

export interface LookAfterDeps {
  owner: (orgId: string) => Promise<UserRow | null>;
  start: typeof startRefresh;
  write: typeof writeDecision;
  pause: (site: SiteRow, ladderId: string) => Promise<void>;
}

const defaultDeps = (): LookAfterDeps => ({
  owner: async (orgId) => (await import('./companyOwner')).ownerOf(orgId),
  start: startRefresh,
  write: writeDecision,
  pause: (site, ladderId) => writeLookAfter(site, ladderId, false, LOOK_AFTER_PAUSED_BY),
});

/**
 * For every ladder with Look after on (rank protection on, not killed): refresh its main page when the shared rule says so (lookAfterVerdict:
 * D7 sure, Google not thin, nothing holding it, a large lasting fall, within its caps), with autopilot billing, a snapshot first and a
 * decision row by `look_after`; pause it (and ask) after 2 refreshes that did not bring the page back. Never a new page, a re-plan or a stop.
 */
export async function lookAfterTick(org: OrgRow, site: SiteRow, st: RankProtectState, log: { warn: (o: object, m: string) => void }, deps: LookAfterDeps = defaultDeps()): Promise<{ acted: string[]; paused: string[] }> {
  const out = { acted: [] as string[], paused: [] as string[] };
  if (st.mode !== 'on' || st.killed) return out;
  const ladders = st.switchRows.filter((r) => S(r.ladder_id) && (r.look_after === true || /^(true|1|yes|on)$/i.test(S(r.look_after))));
  if (!ladders.length) return out;
  const ladderRows = await siteRows<Row>('ladders', site.domain, { max: 1000 }).catch(() => [] as Row[]);
  let owner: UserRow | null | undefined;
  for (const lr of ladders) {
    const lid = S(lr.ladder_id);
    const mine = ladderRows.filter((l) => S(l.ladder_id) === lid);
    const head = S((mine.find((l) => Number(l.rung) === 4) ?? mine[mine.length - 1])?.keyword);
    const row = rankHeadRowOf(st.states, lid, head);
    const v = lookAfterVerdict({ ladderRow: lr, row, decisions: st.decisions, rows: st.states, killed: st.killed });
    if (v.code === 'paused') {
      await deps.pause(site, lid).then(() => out.paused.push(lid)).catch((err) => log.warn({ err: String(err), ladderId: lid }, 'look after could not be paused'));
      continue;
    }
    if (v.code !== 'act' || !row) continue;
    owner ??= await deps.owner(org.id);
    if (!owner) return out;
    const reason = rankDecisionKey(S(row.key), S(row.episode));
    try {
      const r = await deps.start({ user: owner, org, role: 'owner' }, site, row, { reason, auto: true });
      await deps.write(site, { stateKey: S(row.key), episode: S(row.episode), choice: 'refresh', by: 'look_after', requestId: r.requestId, credits: r.credits, note: lookAfterNote(lid, v.target) });
      out.acted.push(lid);
    } catch (err) {
      // a warning to answer, no credits, the engine refused: nothing is recorded, the next weekly report tries again
      log.warn({ err: String((err as Error)?.message ?? err).slice(0, 300), ladderId: lid, site: site.domain }, 'look after refresh not started');
    }
  }
  return out;
}

/** The job after the website's weekly site report (runs.ts ingestCallback): Look after first, then the new cards and their webhook. */
export async function afterSiteTracker(org: OrgRow, site: SiteRow, log: { warn: (o: object, m: string) => void }): Promise<void> {
  const st = await rankProtectState(site, { fresh: true });
  if (st.mode !== 'on' || st.killed || st.unread) return;
  const la = await lookAfterTick(org, site, st, log);
  // a refresh Look after just started answers its fall: read the decisions again before cards open
  const after = la.acted.length ? await rankProtectState(site, { fresh: true }) : st;
  await openRankFalls(org, site, after);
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
