import { and, desc, eq, gte, isNotNull, like, lt, ne, sql } from 'drizzle-orm';
import {
  composeMonthlySummary,
  isSummaryMonth,
  linkCounts,
  MONTHLY_SUMMARY_STAGE,
  monthlySummaryFigures,
  monthlySummaryRequestId,
  monthlySummaryTitle,
  summaryMonthOf,
  summaryPreviousMonth,
  type AiVisibilityRow,
  type AuditFindingRow,
  type AuditRow,
  type BacklinkRow,
  type ContentLogRow,
  type ListingRow,
  type MonthlySummary,
  type MonthlySummaryInput,
  type ProspectRow,
  type RankHistoryRow,
} from '@seo/shared';
import { db, schema } from '../db';
import type { OrgRow, SiteRow } from '../db/schema';
import { badRequest } from '../lib/errors';
import { siteRows } from '../n8n/client';
import { clickTitlesForSummary } from './clickCards';
import { toRef } from './data';
import { indexPageRows } from './indexing';
import { deliverReport } from './reportDelivery';
import { siteTasksOf } from './siteTasks';

/**
 * R1 (launch gaps 2026-12-16): the monthly client summary, "what we did this month and what it won", one per website and month.
 *
 * This file reads the rows (the app's own tables and the engine's Data Tables) and hands them to the pure composer in
 * `@seo/shared` (`monthly-summary.ts`, where every counting rule lives and is tested). The result is stored as an ordinary report row
 * (stage `monthly_summary`), so the existing share links (expiry, revocation, the customer's own mark), the report delivery and the agency
 * portal carry it unchanged, and a shared link is a snapshot: it never changes under its reader.
 *
 * - The whole month: made by `monthlySummaryTick` from the 1st of the next month, once the weekly site report covering the month's last
 *   day has arrived for a website with Search Console (until the 10th; catch-up until the 12th, M5), once per website
 *   (request id `msum:<site>:<YYYY-MM>`), and pushed through the company's report delivery like any finished report.
 * - The month so far: made on demand ("Make this month's summary so far"); kept in the app and shareable, never pushed by the delivery
 *   (report-delivery.ts holds it: the whole month follows on the 1st).
 *
 * It costs nothing: every source is a read of what is already stored. A source that cannot be read is said on the page, never shown as zero.
 */

type Log = { info: (o: object, m: string) => void; warn: (o: object, m: string) => void; error: (o: object, m: string) => void };

const DAY = 864e5;
const s = (v: unknown) => (v == null ? '' : String(v));
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const nn = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : '');
const parseList = (v: unknown): string[] => {
  try {
    const x = JSON.parse(s(v) || '[]');
    return Array.isArray(x) ? x.map((e) => (e && typeof e === 'object' ? s((e as Record<string, unknown>).key) : s(e))).filter(Boolean) : [];
  } catch {
    return [];
  }
};

/** One source read, or its name in `unread` (the page says it could not be read instead of showing nothing). */
async function read<T>(name: string, unread: string[], fn: () => Promise<T>, log?: Log): Promise<T | undefined> {
  try {
    return await fn();
  } catch (err) {
    unread.push(name);
    log?.warn({ err: String((err as Error)?.message ?? err), source: name }, 'monthly summary: a source could not be read');
    return undefined;
  }
}

/** Everything the composer needs for one website and month, read from what is stored. */
export async function monthlySummaryInputs(org: OrgRow, site: SiteRow, month: string, final: boolean, now: Date, log?: Log): Promise<MonthlySummaryInput> {
  const d = site.domain;
  const start = new Date(`${month}-01T00:00:00Z`);
  const nextStart = new Date(`${month}-01T00:00:00Z`);
  nextStart.setUTCMonth(nextStart.getUTCMonth() + 1);
  const end = final ? nextStart : new Date(Math.min(now.getTime(), nextStart.getTime()));
  const since = (days: number) => new Date(start.getTime() - days * DAY).toISOString();
  const unread: string[] = [];

  const [content, audits, findings, ranks, backlinks, prospects, listings, ai, indexed, sequences, tracker, steps, tasks, titles] = await Promise.all([
    read('The record of written pages', unread, () => siteRows<ContentLogRow>('contentLog', d, { sortBy: 'started_at:desc', max: 1000 }), log),
    read('The technical checks', unread, () => siteRows<AuditRow>('audits', d, { sortBy: 'audited_at:asc', max: 60 }), log),
    read('The technical findings', unread, () => siteRows<AuditFindingRow>('auditFindings', d, { extra: [{ columnName: 'audited_at', condition: 'gte', value: since(120) }], max: 4000 }), log),
    read('The weekly rank checks', unread, () => siteRows<RankHistoryRow>('rankHistory', d, { extra: [{ columnName: 'checked_at', condition: 'gte', value: since(70) }], max: 5000 }), log),
    read('The link data', unread, () => siteRows<BacklinkRow>('backlinks', d, { max: 3000 }), log),
    read('The link building data', unread, () => siteRows<ProspectRow>('prospects', d, { max: 2000 }), log),
    read('The listings checklist', unread, () => siteRows<ListingRow>('listings', d, { max: 300 }), log),
    read('The AI answer checks', unread, () => siteRows<AiVisibilityRow>('aiVisibility', d, { extra: [{ columnName: 'checked_at', condition: 'gte', value: since(62) }], sortBy: 'checked_at:asc', max: 120 }), log),
    read("Google's index readings", unread, () => indexPageRows(d, [{ columnName: 'indexed_since', condition: 'gte', value: start.toISOString().slice(0, 10) }]), log),
    read('The outreach e-mails', unread, () =>
      db
        .select({ domain: schema.outreachSequences.prospectDomain, startedAt: schema.outreachSequences.startedAt, status: schema.outreachSequences.status, wonAt: schema.outreachSequences.wonAt })
        .from(schema.outreachSequences)
        .where(and(eq(schema.outreachSequences.siteId, site.id), isNotNull(schema.outreachSequences.startedAt), gte(schema.outreachSequences.startedAt, new Date(start.getTime() - 200 * DAY)))),
    log),
    // Search Console's daily figures: every weekly site report carries the last 56 days, so the reports of the last ~3 months cover this
    // month and the one before; only the daily series is read, never the whole payload
    read('The Search Console figures', unread, () =>
      db
        .select({ at: schema.reports.receivedAt, daily: sql<unknown>`${schema.reports.payload}->'gsc'->'daily'`, connected: sql<unknown>`${schema.reports.payload}->'gsc'->'connected'` })
        .from(schema.reports)
        .where(and(eq(schema.reports.orgId, org.id), eq(schema.reports.siteId, site.id), eq(schema.reports.stage, 'site_tracker'), gte(schema.reports.receivedAt, new Date(start.getTime() - 75 * DAY)), lt(schema.reports.receivedAt, new Date(end.getTime() + 21 * DAY))))
        .orderBy(desc(schema.reports.receivedAt))
        .limit(30),
    log),
    // steps the client said were done and our check confirmed (the audit log keeps the moment; a done step's `done_at` moves on every
    // daily re-check, so it cannot say when the step was first done)
    read('The steps on your website', unread, () =>
      db
        .select({ at: schema.auditEvents.at, details: schema.auditEvents.details })
        .from(schema.auditEvents)
        .where(and(eq(schema.auditEvents.orgId, org.id), eq(schema.auditEvents.action, 'site_task.checked'), eq(schema.auditEvents.outcome, 'success'), eq(schema.auditEvents.targetId, site.id), gte(schema.auditEvents.at, start), lt(schema.auditEvents.at, end)))
        .limit(500),
    log),
    read('The steps on your website', unread, () => siteTasksOf(org, site), log),
    read('The new titles of your pages', unread, () => clickTitlesForSummary(site), log),   // clicks to win (S9): nothing is read unless it is on
  ]);

  // search: the newest reading of each day wins (Google revises the last days of a period)
  const daily = new Map<string, { date: string; clicks: number; impressions: number }>();
  let connected = !!site.gscProperty;
  for (const r of tracker ?? []) {
    if (r.connected === true) connected = true;
    if (!Array.isArray(r.daily)) continue;
    for (const x of r.daily as Record<string, unknown>[]) {
      const date = s(x?.date).slice(0, 10);
      if (date && !daily.has(date)) daily.set(date, { date, clicks: n(x.clicks), impressions: n(x.impressions) });
    }
  }

  // technical audits: their finding keys (the composer compares only technical audits with each other)
  const keysOf = new Map<string, { key: string; title: string }[]>();
  for (const f of findings ?? []) {
    const id = s(f.audit_id);
    if (!id) continue;
    const list = keysOf.get(id) ?? [];
    list.push({ key: s(f.finding_key), title: s(f.title) });
    keysOf.set(id, list);
  }
  const auditRows = (audits ?? []).filter((a) => keysOf.has(s(a.audit_id)) || s(a.audited_at) >= start.toISOString());

  const doneTasks = new Map((tasks ?? []).filter((t) => t.state === 'done' && !t.notNeeded).map((t) => [t.key, t.title]));
  const firstDone = new Map<string, string>();
  for (const e of steps ?? []) {
    const det = (e.details ?? {}) as Record<string, unknown>;
    const key = s(det.step);
    if (!key || det.done !== true || !doneTasks.has(key)) continue;
    const at = iso(e.at);
    if (!firstDone.has(key) || at < firstDone.get(key)!) firstDone.set(key, at);
  }

  return {
    domain: d,
    month,
    now,
    final,
    content: (content ?? []).map((r) => ({
      keyword: s(r.keyword),
      status: s(r.status),
      startedAt: s(r.started_at),
      publishedAt: s(r.published_at),
      publishedUrl: s(r.published_url),
      existingPageUrl: s(r.existing_page_url),
    })),
    audits: auditRows.map((a) => ({ id: s(a.audit_id), auditedAt: s(a.audited_at), reportType: s(a.report_type), findings: keysOf.get(s(a.audit_id)) ?? [], notFixed: parseList(a.not_fixed_json) })),
    rechecksFixed: (findings ?? []).filter((f) => s(f.recheck_state) === 'fixed' && s(f.recheck_at)).map((f) => ({ key: s(f.finding_key), title: s(f.title), at: s(f.recheck_at) })),
    siteTasks: [...firstDone.entries()].map(([key, at]) => ({ title: doneTasks.get(key) ?? '', doneAt: at })),
    outreach: {
      pitches: (sequences ?? []).map((q) => ({ site: q.domain, at: iso(q.startedAt) })),
      listings: (listings ?? [])
        .filter((l) => ['listed', 'linked'].includes(s(l.status)))
        .map((l) => ({ name: s(l.name), at: s(l.listed_at) || s(l.linked_at), url: /^https?:\/\//i.test(s(l.profile_url)) ? s(l.profile_url) : undefined })),
      // won: we contacted them and our own check found the link (the one link-status rule: a prospect's verified won, a sequence won)
      won: [
        ...(prospects ?? []).filter((p) => s(p.won_at) && s(p.verified_at)).map((p) => ({ site: s(p.prospect_domain), at: s(p.won_at) })),
        ...(sequences ?? []).filter((q) => q.status === 'won' && q.wonAt).map((q) => ({ site: q.domain, at: iso(q.wonAt) })),
      ],
    },
    ai: (ai ?? []).map((r) => ({
      checkedAt: s(r.checked_at),
      questions: n(r.prompts),
      // the rate is over the samples counted (the weekly answers plus the daily pulse's); older rows carry only `answers`
      answers: n(r.samples) || n(r.answers),
      mentionRate: nn(r.mention_rate),
      lo: nn(r.mention_lo),
      hi: nn(r.mention_hi),
    })),
    search: { connected, daily: [...daily.values()] },
    // one device: the weekly rank check's desktop reading (rows written before the device column carry '')
    ranks: (ranks ?? []).filter((r) => !s(r.device) || s(r.device) === 'desktop').map((r) => ({ keyword: s(r.keyword), checkedAt: s(r.checked_at), position: n(r.position) })),
    links: (backlinks ?? []).map((r) => {
      const ref = toRef(r);
      return { refDomain: ref.refDomain, fromUrl: ref.fromUrl, firstSeen: ref.firstSeen, verified: ref.verify === 'found', live: ref.status !== 'lost', counts: linkCounts(ref) };
    }),
    indexed: (indexed ?? []).map((r) => ({ url: s(r.url), indexedSince: s(r.indexed_since), indexedNow: s(r.state) === 'indexed' })),
    ...(titles ? { titles } : {}),
    unread: [...new Set(unread)],
  };
}

/**
 * Stores one summary as a report row of the website. REVIEW_APP L4 (2026-12-16): a whole-month summary is stored under a lock on its
 * request id and only when none is stored yet, so the job and a person's "last month" request at the same moment (or two servers) cannot
 * both store and deliver one. Returns the stored row's id and whether this call made it.
 */
async function storeOnce(org: OrgRow, site: SiteRow, summary: MonthlySummary, requestId: string, scheduled: boolean, final: boolean): Promise<{ id: string; made: boolean }> {
  if (!final) return { id: await store(db, org, site, summary, requestId, scheduled), made: true };
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${requestId}))`);
    const have = await tx.query.reports.findFirst({
      where: and(eq(schema.reports.orgId, org.id), eq(schema.reports.siteId, site.id), eq(schema.reports.stage, MONTHLY_SUMMARY_STAGE), eq(schema.reports.requestId, requestId)),
      columns: { id: true },
    });
    if (have) return { id: have.id, made: false };
    return { id: await store(tx, org, site, summary, requestId, scheduled), made: true };
  });
}

type Q = Pick<typeof db, 'insert'>;

async function store(q: Q, org: OrgRow, site: SiteRow, summary: MonthlySummary, requestId: string, scheduled: boolean): Promise<string> {
  const [row] = await q
    .insert(schema.reports)
    .values({
      orgId: org.id,
      siteId: site.id,
      runId: null,
      stage: MONTHLY_SUMMARY_STAGE,
      status: 'completed',
      title: monthlySummaryTitle(summary),
      requestId,
      scheduled,
      summary: monthlySummaryFigures(summary),
      payload: summary as unknown as Record<string, unknown>,
    })
    .returning({ id: schema.reports.id });
  return row!.id;
}

/** The stored whole-month summary of a website, if it was made. */
async function storedFinal(orgId: string, siteId: string, month: string): Promise<string | null> {
  const row = await db.query.reports.findFirst({
    where: and(eq(schema.reports.orgId, orgId), eq(schema.reports.siteId, siteId), eq(schema.reports.stage, MONTHLY_SUMMARY_STAGE), eq(schema.reports.requestId, monthlySummaryRequestId(siteId, month, true))),
    columns: { id: true },
  });
  return row?.id ?? null;
}

/** A "so far" summary made a few minutes ago is handed back rather than made again (a double click, two people at once). */
const SO_FAR_REUSE_MS = 10 * 60_000;

/**
 * Makes (or hands back) a summary. `month` = the current month makes the month so far; the month before makes the whole month when it is
 * not stored yet (a website added mid-month, a job that has not reached it yet) and hands the stored one back otherwise. Any other month
 * is refused: a summary is made from today's rows, so an older month would not be what the rows said then.
 */
export async function makeMonthlySummary(
  org: OrgRow,
  site: SiteRow,
  opts: { month?: string; now?: Date; scheduled?: boolean; log?: Log; skipEmpty?: boolean } = {},
): Promise<{ reportId: string; reused: boolean; final: boolean; month: string; skipped?: boolean }> {
  const now = opts.now ?? new Date();
  const current = summaryMonthOf(now);
  const month = opts.month ?? current;
  if (!isSummaryMonth(month)) throw badRequest('Choose a month as YYYY-MM', { month: 'Not a month' });
  const final = month !== current;
  if (final && month !== summaryPreviousMonth(current)) throw badRequest('A summary can be made for this month so far or for last month.', { month: 'Too old' });
  if (final) {
    const have = await storedFinal(org.id, site.id, month);
    if (have) return { reportId: have, reused: true, final, month };
  } else {
    const recent = await db.query.reports.findFirst({
      where: and(
        eq(schema.reports.orgId, org.id),
        eq(schema.reports.siteId, site.id),
        eq(schema.reports.stage, MONTHLY_SUMMARY_STAGE),
        like(schema.reports.requestId, `msum:${site.id}:${month}:sofar:%`),
        gte(schema.reports.receivedAt, new Date(now.getTime() - SO_FAR_REUSE_MS)),
      ),
      orderBy: desc(schema.reports.receivedAt),
      columns: { id: true },
    });
    if (recent) return { reportId: recent.id, reused: true, final, month };
  }
  const input = await monthlySummaryInputs(org, site, month, final, now, opts.log);
  const summary = composeMonthlySummary(input);
  const empty = !summary.did.length && !summary.won.length;
  // L3: a website whose schedules are not running and that has nothing to report for the month gets no summary from the job
  if (opts.skipEmpty && empty) return { reportId: '', reused: false, final, month, skipped: true };
  const stored = await storeOnce(org, site, summary, monthlySummaryRequestId(site.id, month, final, now), opts.scheduled ?? false, final);
  if (!stored.made) return { reportId: stored.id, reused: true, final, month };
  // the whole month goes out like any finished report (the company's delivery decides how and to whom); the month so far stays in the app.
  // L3: never for a disabled company, and never a summary with nothing done and nothing won (it stays in the app)
  if (final && opts.log && !org.disabled && !empty) void deliverReport(org.id, stored.id, opts.log).catch(() => undefined);
  return { reportId: stored.id, reused: false, final, month };
}

/**
 * REVIEW_APP M5 (2026-12-16): whether the search figures of the whole month are in: a weekly site report received after the month ended
 * carries Search Console's figures for its last day. Made on the 1st, the summary froze a search total that stopped about a week early.
 */
export async function searchCoversMonth(orgId: string, siteId: string, month: string): Promise<boolean> {
  const monthEnd = new Date(`${month}-01T00:00:00Z`);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
  const last = new Date(monthEnd.getTime() - DAY).toISOString().slice(0, 10);
  const rows = await db
    .select({ daily: sql<unknown>`${schema.reports.payload}->'gsc'->'daily'` })
    .from(schema.reports)
    .where(and(eq(schema.reports.orgId, orgId), eq(schema.reports.siteId, siteId), eq(schema.reports.stage, 'site_tracker'), gte(schema.reports.receivedAt, monthEnd)))
    .orderBy(desc(schema.reports.receivedAt))
    .limit(3);
  return rows.some((r) => Array.isArray(r.daily) && (r.daily as Record<string, unknown>[]).some((x) => s(x?.date).slice(0, 10) >= last));
}

/** How many websites one tick summarises (the reads are cached and free, but a tick should stay short). */
export const MONTHLY_SUMMARY_PER_TICK = 10;
/** The job catches up during the first days of the month (a server that was down on the 1st still makes every summary). */
export const MONTHLY_SUMMARY_CATCH_UP_DAYS = 12;
/**
 * M5: a website with Search Console waits for the first weekly site report that covers the month's last day, until this day of the next
 * month; after it the summary is made with what there is (its note says which days the search figures cover).
 */
export const MONTHLY_SUMMARY_SEARCH_WAIT_DAYS = 10;

let ticking = false;

/**
 * The 1st-of-the-month job: last month's summary for every verified website that existed before the month ended and has none yet. Runs
 * every hour; does nothing after the first week of the month.
 */
export async function monthlySummaryTick(log: Log, now = new Date(), perTick = MONTHLY_SUMMARY_PER_TICK): Promise<number> {
  if (ticking || now.getUTCDate() > MONTHLY_SUMMARY_CATCH_UP_DAYS) return 0;
  ticking = true;
  try {
    const month = summaryPreviousMonth(summaryMonthOf(now));
    const monthEnd = new Date(`${summaryMonthOf(now)}-01T00:00:00Z`);
    const sites = await db
      .select({ site: schema.sites, org: schema.organizations })
      .from(schema.sites)
      .innerJoin(schema.organizations, eq(schema.organizations.id, schema.sites.orgId))
      // L3: never for a disabled company, never for a website whose tracking never started
      .where(and(isNotNull(schema.sites.verifiedAt), lt(schema.sites.createdAt, monthEnd), eq(schema.organizations.disabled, false), ne(schema.sites.trackingStatus, 'not_started')));
    const done = await db
      .select({ requestId: schema.reports.requestId })
      .from(schema.reports)
      .where(and(eq(schema.reports.stage, MONTHLY_SUMMARY_STAGE), like(schema.reports.requestId, `msum:%:${month}`)));
    const have = new Set(done.map((r) => r.requestId));
    let made = 0;
    for (const { site, org } of sites) {
      if (made >= perTick) break;
      if (have.has(monthlySummaryRequestId(site.id, month, true))) continue;
      try {
        // M5: with Search Console connected, wait (until the wait day) for a weekly reading that covers the month's last day
        if (site.gscProperty && now.getUTCDate() <= MONTHLY_SUMMARY_SEARCH_WAIT_DAYS && !(await searchCoversMonth(org.id, site.id, month))) continue;
        // L3: a website whose schedules are not running gets a summary only when there is something in it
        const res = await makeMonthlySummary(org, site, { month, now, scheduled: true, log, skipEmpty: site.trackingStatus !== 'active' });
        if (!res.reused && !res.skipped) made++;
      } catch (err) {
        log.warn({ err: String((err as Error)?.message ?? err), site: site.domain, month }, 'monthly summary failed');
      }
    }
    if (made) log.info({ month, made }, 'monthly summaries made');
    return made;
  } finally {
    ticking = false;
  }
}
