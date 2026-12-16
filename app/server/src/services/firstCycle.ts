import { and, desc, eq, gte, isNotNull, isNull } from 'drizzle-orm';
import {
  expectedFirstCycleStages,
  FIRST_CYCLE_CHECK_HOURS,
  FIRST_CYCLE_MAX_AGE_DAYS,
  firstCycleCheck,
  firstCycleLine,
  indexRunBetween,
  type FirstCycleAdminRow,
  type FirstCycleCheck,
  type LadderRow,
  type MonitorsRow,
} from '@seo/shared';
import { config } from '../config';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';
import { sendMail } from '../lib/mailer';
import { siteRows } from '../n8n/client';
import { monitorsFromRow } from './data';

// Launch gaps 2026-12-16 (A1, item 5): a day after a new website's first cycle (cycle 0, which "Track my site" opens at setup), compare the
// reports the cycle owes with the reports that arrived (shared/src/first-cycle.ts). The result is kept on the website (sites.first_cycle_check),
// listed on the platform admin page, and a missing report is an ops alert to the platform admins. Each website is checked once. Websites
// whose first cycle is older than FIRST_CYCLE_MAX_AGE_DAYS when the check first sees them are left alone (they existed before it).

type Log = { info: (o: object, m: string) => void; warn: (o: object, m: string) => void; error: (o: object, m: string) => void };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The check of one website, or null when it is not due yet or the engine could not be read (tried again on the next pass). */
export async function checkFirstCycle(site: Pick<SiteRow, 'id' | 'domain' | 'trackingStartedAt'>, now: Date): Promise<FirstCycleCheck | null> {
  const cycleAt = site.trackingStartedAt;
  if (!cycleAt || now.getTime() < cycleAt.getTime() + FIRST_CYCLE_CHECK_HOURS * HOUR) return null;
  let mon: MonitorsRow[];
  let ladders: LadderRow[];
  try {
    [mon, ladders] = await Promise.all([siteRows<MonitorsRow>('monitors', site.domain, { max: 5 }), siteRows<LadderRow>('ladders', site.domain, { max: 2000 })]);
  } catch {
    return null;
  }
  const m = monitorsFromRow(mon[0]);
  const hasLadder = ladders.some((l) => String(l.ladder_id || '').trim() !== '' && Date.parse(String(l.createdAt ?? '')) <= cycleAt.getTime());
  const expected = expectedFirstCycleStages({
    aiVisibility: m?.aiVisibility ?? true,
    backlinks: m?.backlinks ?? true,
    auditMonthly: m?.auditMonthly ?? true,
    indexWatch: m?.indexWatch ?? true,   // the engine reads an empty index_watch as on
    // M2: Index coverage reports on Mondays (other days only on news), so it is owed only when a Monday run fell inside the 24 hours
    indexMonday: indexRunBetween(cycleAt.getTime(), now.getTime()),
    hasLadder,
    monthly: true,   // cycle 0 is the website's monthly cycle
  });
  const reports = await db
    .select({ stage: schema.reports.stage, status: schema.reports.status, receivedAt: schema.reports.receivedAt })
    .from(schema.reports)
    .where(and(eq(schema.reports.siteId, site.id), gte(schema.reports.receivedAt, new Date(cycleAt.getTime() - HOUR))));
  return firstCycleCheck({
    domain: site.domain,
    cycleAt: cycleAt.toISOString(),
    checkedAt: now.toISOString(),
    expected,
    reports: reports.map((r) => ({ stage: r.stage, status: r.status, receivedAt: r.receivedAt.toISOString() })),
  });
}

/** One pass: every new website past its first cycle's day and not checked yet. Returns how many were checked. */
export async function firstCycleTick(log: Log, now: Date = new Date()): Promise<number> {
  const sites = await db.query.sites.findMany({
    where: and(
      isNotNull(schema.sites.verifiedAt),
      isNull(schema.sites.firstCycleCheck),
      eq(schema.sites.trackingStatus, 'active'),
      gte(schema.sites.trackingStartedAt, new Date(now.getTime() - FIRST_CYCLE_MAX_AGE_DAYS * DAY)),
    ),
  });
  let n = 0;
  for (const site of sites) {
    const c = await checkFirstCycle(site, now).catch((e) => (log.warn({ site: site.domain, err: String(e) }, 'first cycle check failed'), null));
    if (!c) continue;
    if (!c.ok) {
      const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.id, site.orgId) });
      const line = firstCycleLine(c);
      log.warn({ site: site.domain, missing: c.missing, failed: c.failed }, 'first cycle: reports missing');
      for (const to of config.platformAdmins)
        await sendMail(
          {
            to,
            subject: `First cycle incomplete: ${site.domain}${org ? ` (${org.name})` : ''}`,
            lines: [line, `The first cycle was due ${c.cycleAt.slice(0, 16).replace('T', ' ')} UTC; checked a day later. Expected: ${c.expected.length}, arrived: ${c.received.length}.`, 'Look at the engine executions for this website and re-run what is missing.'],
            action: { label: 'Open the admin panel', url: `${config.appUrl}/admin/costs` },
          },
          log,
        ).catch(() => false);
      c.alertedAt = now.toISOString();
    }
    await db.update(schema.sites).set({ firstCycleCheck: c as unknown as Record<string, unknown> }).where(eq(schema.sites.id, site.id));
    n++;
  }
  return n;
}

/** The latest checks for the platform admin page, incomplete ones first. */
export async function firstCycleChecks(limit = 50): Promise<FirstCycleAdminRow[]> {
  const rows = await db
    .select({ id: schema.sites.id, orgId: schema.sites.orgId, check: schema.sites.firstCycleCheck, orgName: schema.organizations.name })
    .from(schema.sites)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.sites.orgId))
    .where(isNotNull(schema.sites.firstCycleCheck))
    .orderBy(desc(schema.sites.trackingStartedAt))
    .limit(limit);
  return rows
    .map((r) => ({ ...(r.check as unknown as FirstCycleCheck), siteId: r.id, orgId: r.orgId, orgName: r.orgName }))
    .sort((a, b) => Number(a.ok) - Number(b.ok) || b.checkedAt.localeCompare(a.checkedAt));
}

/** The job's timer (hourly, first after five minutes). FIRST_CYCLE_CHECK=false stops it. */
export function startFirstCycleJobs(log: Log): () => void {
  if (process.env.FIRST_CYCLE_CHECK === 'false') return () => undefined;
  const tick = () => void firstCycleTick(log).then((n) => n && log.info({ sites: n }, 'first cycle checks')).catch((err) => log.warn({ err: String(err) }, 'first cycle check failed'));
  const first = setTimeout(tick, 5 * 60_000);
  const every = setInterval(tick, 60 * 60_000);
  first.unref?.();
  every.unref?.();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}

