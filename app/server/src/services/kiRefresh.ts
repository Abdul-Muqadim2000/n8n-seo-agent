// A3 (launch gaps 2026-12-16, PLAN.md A3; docs/keyword-intel-2026-11-08/DESIGN.md §5, decision K2): keyword intelligence's monthly refresh
// and the "what changed since the last research" reads.
//
// The job (every hour, KI_AUTO_REFRESH): for every verified, tracked, unpaused website of an enabled company whose engine row says On with
// its monthly refresh on (services/ki.ts kiAutoRefreshOn), the pure step (shared/src/ki-refresh.ts kiRefreshStep) decides: start
// Competitors, then Keyword research, a month after each one's last finished reading. The start goes through createRun on the owner's
// behalf with startedBy 'auto', so the KI switch and kill switch, the credit guard, the budgets, the warnings (an automatic start never
// passes one) and the run watcher apply exactly as for a person. Never two KI runs at once for a website; a website whose last KI run
// failed within a day waits; at most two automatic tries of each kind a month; a start refused before any run existed (no credits, a
// limit, a warning) holds that website for a day. Default off: the owner prices it first.

import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  KI_RUN_MODES,
  KI_REFRESH,
  RUN_SCHEMAS,
  kiCompetitorChanges,
  kiCompetitorsSnapOf,
  kiLatestPair,
  kiRefreshNextAt,
  kiRefreshStep,
  kiResearchChanges,
  kiResearchSnapOf,
  type KiCompetitorChanges,
  type KiRefreshRun,
  type KiRefreshView,
  type KiResearchChanges,
  type KiRunMode,
  type MonitorsRow,
  type RunInput,
} from '@seo/shared';
import type { OrgAccess } from '../auth/access';
import { config } from '../config';
import { db, schema } from '../db';
import type { OrgRow, RunRow, SiteRow, UserRow } from '../db/schema';
import { HttpError } from '../lib/errors';
import { siteRows } from '../n8n/client';
import { ownerOf } from './companyOwner';
import { firstOpenTitle, isConfirmNeeded } from './consistency';
import { kiAutoRefreshOn } from './ki';
import { createRun } from './runs';

type Log = { info: (o: object, m: string) => void; warn: (o: object, m: string) => void };

export const KI_REFRESH_JOB = {
  tickMs: 60 * 60_000,
  firstAfterMs: 5 * 60_000,
  /** a start refused before a run existed holds the website this long */
  holdMs: KI_REFRESH.failedWaitHours * 3_600_000,
} as const;

export interface KiRefreshDeps {
  monitors: (domain: string) => Promise<MonitorsRow | null>;
  runs: (siteId: string) => Promise<KiRefreshRun[]>;
  owner: (orgId: string) => Promise<UserRow | null>;
  start: (a: OrgAccess, input: RunInput, opts: Parameters<typeof createRun>[2]) => Promise<RunRow>;
}

/** The engine's monitors row of this website (its own row, by domain); null when it has none. Throws when the engine cannot be read. */
async function monitorsOf(domain: string): Promise<MonitorsRow | null> {
  const all = await siteRows<MonitorsRow>('monitors', domain, { max: 5 });
  return all.find((m) => String(m.domain ?? '').trim().toLowerCase() === domain.toLowerCase()) ?? null;
}

/** The website's KI runs of the last two months (the step reads finished, failed, going and automatic ones). */
async function kiRunsOf(siteId: string): Promise<KiRefreshRun[]> {
  const rows = await db
    .select({ mode: schema.runs.mode, status: schema.runs.status, createdAt: schema.runs.createdAt, completedAt: schema.runs.completedAt, input: schema.runs.input })
    .from(schema.runs)
    .where(and(eq(schema.runs.siteId, siteId), inArray(schema.runs.mode, [...KI_RUN_MODES])))
    .orderBy(desc(schema.runs.createdAt))
    .limit(40);
  return rows.map((r) => ({ mode: r.mode, status: r.status, createdAt: r.createdAt.toISOString(), completedAt: r.completedAt?.toISOString() ?? null, auto: (r.input as Record<string, unknown>)?.autoStart === true }));
}

const defaultDeps: KiRefreshDeps = { monitors: monitorsOf, runs: kiRunsOf, owner: ownerOf, start: (a, input, opts) => createRun(a, input, opts) };

/** websites held after a start that was refused before any run existed (siteId -> until, ms); per process */
const held = new Map<string, number>();
export const clearKiRefreshHolds = () => held.clear();

const pausedSite = (org: OrgRow, site: SiteRow) => org.disabled || !site.verifiedAt || site.trackingStatus !== 'active' || !!site.creditsPausedAt;

/** The run body of one refresh: the website's market and its declared competitors, nothing else (the engine reads the rest itself). */
export function refreshInput(site: Pick<SiteRow, 'id' | 'country' | 'competitors'>, mode: KiRunMode) {
  return RUN_SCHEMAS[mode].safeParse({ mode, siteId: site.id, country: site.country, competitors: (site.competitors ?? []).slice(0, 5), seeds: [], kiForce: false, emailCopy: false });
}

/** One website: start what is due, or say why not. */
export async function refreshForSite(org: OrgRow, site: SiteRow, deps: KiRefreshDeps = defaultDeps, now = Date.now()): Promise<{ runId?: string; mode?: KiRunMode; reason: string }> {
  if (!config.kiAutoRefresh) return { reason: 'the monthly refresh is switched off for the platform (KI_AUTO_REFRESH)' };
  const until = held.get(site.id) ?? 0;
  if (until > now) return { reason: 'held after a refused start' };
  const mon = await deps.monitors(site.domain);
  if (!kiAutoRefreshOn(mon)) return { reason: 'the monthly refresh does not apply to this website' };
  const step = kiRefreshStep({ enabled: true, kiMode: mon?.ki_mode, refresh: true, paused: pausedSite(org, site), runs: await deps.runs(site.id), now });
  if (step.action !== 'start') return { reason: step.why };
  const owner = await deps.owner(org.id);
  if (!owner) return { reason: 'the company has no owner to start it for' };
  const parsed = refreshInput(site, step.mode);
  if (!parsed.success) {
    held.set(site.id, now + KI_REFRESH_JOB.holdMs);
    return { reason: "the website's details are incomplete (its country)" };
  }
  try {
    const run = await deps.start({ user: owner, org, role: 'owner' }, parsed.data as RunInput, { startedBy: 'auto' });
    return { runId: run.id, mode: step.mode, reason: `${step.why}: ${run.status === 'failed' ? 'the engine did not take it' : 'started'}` };
  } catch (err) {
    held.set(site.id, now + KI_REFRESH_JOB.holdMs);
    if (err instanceof HttpError && (err.statusCode === 402 || err.statusCode === 429)) return { reason: `${step.why}; could not start (${err.statusCode === 402 ? 'no credits left' : 'a limit was reached'})` };
    if (isConfirmNeeded(err)) return { reason: `${step.why}; waits for a person (${firstOpenTitle(err)})` };
    if (err instanceof HttpError) return { reason: `${step.why}; refused: ${err.message}` };
    throw err;
  }
}

/** Every website the refresh may concern, one after the other (never two starts at once from this process). */
export async function refreshEverywhere(log: Log, deps: KiRefreshDeps = defaultDeps): Promise<number> {
  if (!config.kiAutoRefresh) return 0;
  const sites = await db.query.sites.findMany({ where: and(isNotNull(schema.sites.verifiedAt), eq(schema.sites.trackingStatus, 'active'), isNull(schema.sites.creditsPausedAt)) });
  let started = 0;
  for (const site of sites) {
    try {
      const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.id, site.orgId) });
      if (!org || org.disabled) continue;
      const r = await refreshForSite(org, site, deps);
      if (r.runId) {
        started++;
        log.info({ site: site.domain, mode: r.mode, run: r.runId, reason: r.reason }, 'keyword intelligence refresh started');
      } else if (/could not start|waits for a person|refused|incomplete/.test(r.reason)) log.warn({ site: site.domain, reason: r.reason }, 'keyword intelligence refresh did not start');
    } catch (err) {
      log.warn({ site: site.domain, err: String(err) }, 'keyword intelligence refresh failed');
    }
  }
  return started;
}

/** The timer (index.ts): nothing at all while KI_AUTO_REFRESH is off. */
export function startKiRefreshJobs(log: Log): () => void {
  if (!config.kiAutoRefresh) return () => undefined;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await refreshEverywhere(log);
    } catch (err) {
      log.warn({ err: String(err) }, 'keyword intelligence refresh pass failed');
    } finally {
      busy = false;
    }
  };
  const first = setTimeout(() => void tick(), KI_REFRESH_JOB.firstAfterMs);
  const t = setInterval(() => void tick(), KI_REFRESH_JOB.tickMs);
  return () => {
    clearTimeout(first);
    clearInterval(t);
  };
}

// ---------------------------------------------------------------------------------------------------------------------------
// what the pages show
// ---------------------------------------------------------------------------------------------------------------------------

/** The overview's refresh block: automatic and when, or manual. */
export async function kiRefreshView(site: Pick<SiteRow, 'id'>, mon: MonitorsRow | null | undefined, now = Date.now(), runs: (siteId: string) => Promise<KiRefreshRun[]> = kiRunsOf): Promise<KiRefreshView> {
  if (!kiAutoRefreshOn(mon)) return { auto: false, nextAt: null };
  const list = await runs(site.id).catch(() => null);
  return { auto: true, nextAt: list ? kiRefreshNextAt(list, now) : null };
}

/**
 * The latest two finished readings of each kind, compared (shared kiResearchChanges / kiCompetitorChanges). Read from the stored final
 * reports, whatever their Trial mark, as kiPlanFor does: this is only called for a website whose research is visible to this person, and
 * the topics and competitors of the latest run are on the page already. A read error leaves the card out.
 */
export async function kiChangesFor(siteId: string): Promise<{ research: KiResearchChanges | null; competitors: KiCompetitorChanges | null }> {
  const read = async (stage: 'ki_research' | 'ki_competitors', field: 'clusters' | 'competitors') =>
    db
      .select({
        status: sql<string>`${schema.reports.payload}->>'status'`,
        runId: sql<string>`${schema.reports.payload}->>'run_id'`,
        market: sql<string>`${schema.reports.payload}->>'market'`,
        list: sql<unknown>`${schema.reports.payload}->${sql.raw(`'${field}'`)}`,
        receivedAt: schema.reports.receivedAt,
      })
      .from(schema.reports)
      .where(and(eq(schema.reports.siteId, siteId), eq(schema.reports.stage, stage)))
      .orderBy(desc(schema.reports.receivedAt))
      .limit(12);
  try {
    const [r, c] = await Promise.all([read('ki_research', 'clusters'), read('ki_competitors', 'competitors')]);
    const rp = kiLatestPair(r.map((x) => kiResearchSnapOf({ status: x.status, run_id: x.runId, market: x.market, clusters: x.list }, x.receivedAt.toISOString())));
    const cp = kiLatestPair(c.map((x) => kiCompetitorsSnapOf({ status: x.status, run_id: x.runId, market: x.market, competitors: x.list }, x.receivedAt.toISOString())));
    return { research: rp ? kiResearchChanges(rp[0], rp[1]) : null, competitors: cp ? kiCompetitorChanges(cp[0], cp[1]) : null };
  } catch {
    return { research: null, competitors: null };
  }
}
