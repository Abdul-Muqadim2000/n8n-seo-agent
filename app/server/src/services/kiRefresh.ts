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
import { sendMail } from '../lib/mailer';
import { ownerOf } from './companyOwner';
import { billingContacts } from './invoices';
import { firstOpenTitle, isConfirmNeeded } from './consistency';
import { kiAutoRefreshOn, NOT_KI_TRIAL_REPORT } from './ki';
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
  /** L6: keeps the hold (and the month the owner was told) on the website's row, so a restart does not retry at once */
  saveHold?: (siteId: string, hold: KiRefreshHold) => Promise<void>;
  /** M4: tells the company's billing contacts that the refresh could not start for credits (once a month per website) */
  notify?: (org: OrgRow, site: SiteRow, message: string) => Promise<void>;
}

export type KiRefreshHold = { until?: string; noticeMonth?: string };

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

const saveHoldRow = async (siteId: string, hold: KiRefreshHold) => {
  await db.update(schema.sites).set({ kiRefreshHold: hold }).where(eq(schema.sites.id, siteId));
};

/** M4: the owner hears once (a month, per website) that the automatic refresh could not start, in the credit notices' style. */
async function notifyRefused(org: OrgRow, site: SiteRow, message: string): Promise<void> {
  const quiet = { info: () => undefined, error: () => undefined };
  for (const to of await billingContacts(org.id))
    await sendMail(
      {
        to,
        subject: `Monthly research refresh could not start · ${site.domain}`,
        lines: [
          `This month's automatic refresh of the competitors and keyword research for ${site.domain} could not start.`,
          message,
          'We try again each day. Your other automatic work keeps its own schedule.',
        ],
        action: { label: 'Open Credits', url: `${config.appUrl}/o/${org.id}/settings/credits` },
      },
      quiet,
    ).catch(() => false);
}

const defaultDeps: KiRefreshDeps = {
  monitors: monitorsOf,
  runs: kiRunsOf,
  owner: ownerOf,
  start: (a, input, opts) => createRun(a, input, opts),
  saveHold: saveHoldRow,
  notify: notifyRefused,
};

/** websites held after a start that was refused before any run existed (siteId -> until, ms); kept in memory and on the website's row */
const held = new Map<string, number>();
/** the month each website's owner was told the refresh could not start (siteId -> YYYY-MM), also kept on the row */
const noticed = new Map<string, string>();
export const clearKiRefreshHolds = () => (held.clear(), noticed.clear());
const storedHold = (site: SiteRow): KiRefreshHold => {
  const h = (site as { kiRefreshHold?: KiRefreshHold | null }).kiRefreshHold;
  return h && typeof h === 'object' ? h : {};
};

const pausedSite = (org: OrgRow, site: SiteRow) => org.disabled || !site.verifiedAt || site.trackingStatus !== 'active' || !!site.creditsPausedAt;

/** The run body of one refresh: the website's market and its declared competitors, nothing else (the engine reads the rest itself). */
export function refreshInput(site: Pick<SiteRow, 'id' | 'country' | 'competitors'>, mode: KiRunMode) {
  return RUN_SCHEMAS[mode].safeParse({ mode, siteId: site.id, country: site.country, competitors: (site.competitors ?? []).slice(0, 5), seeds: [], kiForce: false, emailCopy: false });
}

/** One website: start what is due, or say why not. */
export async function refreshForSite(org: OrgRow, site: SiteRow, deps: KiRefreshDeps = defaultDeps, now = Date.now()): Promise<{ runId?: string; mode?: KiRunMode; reason: string }> {
  if (!config.kiAutoRefresh) return { reason: 'the monthly refresh is switched off for the platform (KI_AUTO_REFRESH)' };
  const until = Math.max(held.get(site.id) ?? 0, Date.parse(storedHold(site).until ?? '') || 0);
  if (until > now) return { reason: 'held after a refused start' };
  const mon = await deps.monitors(site.domain);
  if (!kiAutoRefreshOn(mon)) return { reason: 'the monthly refresh does not apply to this website' };
  const step = kiRefreshStep({ enabled: true, kiMode: mon?.ki_mode, refresh: true, paused: pausedSite(org, site), runs: await deps.runs(site.id), now });
  if (step.action !== 'start') return { reason: step.why };
  const owner = await deps.owner(org.id);
  if (!owner) return { reason: 'the company has no owner to start it for' };
  const parsed = refreshInput(site, step.mode);
  const hold = async (extra: KiRefreshHold = {}) => {
    const until = now + KI_REFRESH_JOB.holdMs;
    held.set(site.id, until);
    const value: KiRefreshHold = { ...storedHold(site), until: new Date(until).toISOString(), ...extra };
    await deps.saveHold?.(site.id, value).catch(() => undefined);
  };
  if (!parsed.success) {
    await hold();
    return { reason: "the website's details are incomplete (its country)" };
  }
  try {
    const run = await deps.start({ user: owner, org, role: 'owner' }, parsed.data as RunInput, { startedBy: 'auto' });
    return { runId: run.id, mode: step.mode, reason: `${step.why}: ${run.status === 'failed' ? 'the engine did not take it' : 'started'}` };
  } catch (err) {
    if (err instanceof HttpError && err.statusCode === 402) {
      // M4: refused for credits (the balance, or the company's automatic-work limit): the owner is told once a month, not left to a log
      const month = new Date(now).toISOString().slice(0, 7);
      const told = noticed.get(site.id) === month || storedHold(site).noticeMonth === month;
      if (!told && deps.notify) {
        noticed.set(site.id, month);
        await deps.notify(org, site, err.message).catch(() => undefined);
      }
      await hold(told || !deps.notify ? {} : { noticeMonth: month });
      return { reason: `${step.why}; could not start (no credits left)${told ? '' : deps.notify ? ', the owner was told' : ''}` };
    }
    await hold();
    if (err instanceof HttpError && err.statusCode === 429) return { reason: `${step.why}; could not start (a limit was reached)` };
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
 * The latest two finished readings of each kind, compared (shared kiResearchChanges / kiCompetitorChanges). A read error leaves the card out.
 * REVIEW_APP L5 (2026-12-16): our team's Trial readings are left out (the report mark `summary.trial`, and the callback's own `mode: trial`
 * for reports stored before that mark): the client never saw them, so the first On reading is not compared with one.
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
      .where(and(eq(schema.reports.siteId, siteId), eq(schema.reports.stage, stage), NOT_KI_TRIAL_REPORT, sql`lower(coalesce(${schema.reports.payload}->>'mode', '')) <> 'trial'`))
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
