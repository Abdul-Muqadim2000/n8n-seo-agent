import { addLocalDays, cycleDueAt, ENGINE_TIMEZONE, localDateOf } from './cycle-clock';
import { finishedStatus } from './report-delivery';

// Launch gaps 2026-12-16 (A1, item 5): did a new website's first cycle deliver every report it should have?
// The Pipeline shows "missed on <date>" per schedule, but nothing checked, after a new website's first cycle, that each report the cycle
// owes actually arrived. A day after the first cycle the server compares the reports expected (the weekly site report always; AI visibility,
// backlinks, the audit and index coverage when those monitors are on; the rank report when the website has a keyword ladder) with the
// reports received for that website since the cycle began. The result is kept on the website and shown on the platform admin page, and a
// missing report raises an ops alert. Pure.

/** How long after the first cycle is due the check runs (the slowest job, the audit's crawl, is done well within it). */
export const FIRST_CYCLE_CHECK_HOURS = 24;
/** A website whose first cycle is older than this when the check first sees it is not checked (it existed before the check did). */
export const FIRST_CYCLE_MAX_AGE_DAYS = 7;

/** The report stages a first cycle owes, and their names on the admin page. */
export const FIRST_CYCLE_STAGES: Record<string, string> = {
  site_tracker: 'Weekly site report',
  ai_visibility: 'AI visibility',
  backlinks: 'Backlinks',
  site_audit: 'Technical audit',
  index_coverage: 'Index coverage',
  rank_tracker: 'Rank report',
};

/** Stages that stand in for one another (the "Track my site" run delivers its site report as `site_tracker_setup`; an audit may be the full report). */
const SAME_AS: Record<string, string[]> = { site_tracker: ['site_tracker', 'site_tracker_setup'], site_audit: ['site_audit', 'full_report'] };

export interface FirstCycleSetup {
  aiVisibility: boolean;
  backlinks: boolean;
  auditMonthly: boolean;
  indexWatch: boolean;
  /**
   * REVIEW_APP M2 (2026-12-16): the daily index check sends its report on Mondays (the engine's calendar; other days only when a page
   * dropped out or Google announced an update, IX_Report.js), so Index coverage is owed only when a Monday run fell inside the window
   * (`indexRunBetween`). Left out = not owed.
   */
  indexMonday?: boolean;
  /** the website had a keyword ladder when the cycle began */
  hasLadder: boolean;
  /** the cycle is the website's monthly one (cycle 0 always is): the audit runs in it */
  monthly: boolean;
}

/** The stages the cycle owes, in the cycle's own order. */
export function expectedFirstCycleStages(s: FirstCycleSetup): string[] {
  return [
    ...(s.aiVisibility ? ['ai_visibility'] : []),
    ...(s.backlinks ? ['backlinks'] : []),
    ...(s.hasLadder ? ['rank_tracker'] : []),
    'site_tracker',
    ...(s.auditMonthly && s.monthly ? ['site_audit'] : []),
    ...(s.indexWatch && s.indexMonday ? ['index_coverage'] : []),
  ];
}

/** When the engine's daily index check runs (workflow SEOagentIndexCv1, 05:15 on the engine's clock). */
export const INDEX_CHECK_LOCAL_TIME = '05:15';
/** How long after its start the Monday run's report is given to arrive before it counts as owed. */
const INDEX_REPORT_GRACE_MS = 2 * 3_600_000;

/** M2: whether a Monday run of the daily index check (the day it always reports) fell in [from, to - grace), on the engine's clock. */
export function indexRunBetween(fromMs: number, toMs: number, tz: string = ENGINE_TIMEZONE): boolean {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return false;
  let date = localDateOf(tz, fromMs).date;
  for (let i = 0; i < 14; i++, date = addLocalDays(date, 1)) {
    const at = cycleDueAt(tz, date, INDEX_CHECK_LOCAL_TIME);
    if (!Number.isFinite(at) || at >= toMs - INDEX_REPORT_GRACE_MS) break;
    if (at >= fromMs && localDateOf(tz, at).weekday === 1) return true;
  }
  return false;
}

export interface FirstCycleReport {
  stage: string;
  status: string;
  receivedAt: string;
}

export interface FirstCycleCheck {
  domain: string;
  /** when the cycle was due (ISO) */
  cycleAt: string;
  checkedAt: string;
  expected: string[];
  received: string[];
  missing: string[];
  /** expected stages that arrived only as a failed or refused report */
  failed: string[];
  ok: boolean;
  /** when the ops alert went out (missing reports only) */
  alertedAt?: string | null;
}

/** A check as the platform admin page lists it. */
export interface FirstCycleAdminRow extends FirstCycleCheck {
  siteId: string;
  orgId: string;
  orgName: string;
}

/** How much earlier than the cycle's due time a report still counts (clock drift, a cycle 0 started at setup). */
const SLACK_MS = 60 * 60_000;

export function firstCycleCheck(input: { domain: string; cycleAt: string; checkedAt: string; expected: readonly string[]; reports: readonly FirstCycleReport[] }): FirstCycleCheck {
  const from = Date.parse(input.cycleAt) - SLACK_MS;
  const inCycle = input.reports.filter((r) => Date.parse(r.receivedAt) >= from);
  const received: string[] = [];
  const failed: string[] = [];
  const missing: string[] = [];
  for (const stage of input.expected) {
    const mine = inCycle.filter((r) => (SAME_AS[stage] ?? [stage]).includes(r.stage));
    if (mine.some((r) => finishedStatus(r.stage, r.status))) received.push(stage);
    else {
      missing.push(stage);
      if (mine.length) failed.push(stage);
    }
  }
  return { domain: input.domain, cycleAt: input.cycleAt, checkedAt: input.checkedAt, expected: [...input.expected], received, missing, failed, ok: missing.length === 0 };
}

/** One line for the ops alert and the admin page: "devaicon.com: Backlinks and Index coverage did not arrive (AI visibility failed)". */
export function firstCycleLine(c: Pick<FirstCycleCheck, 'domain' | 'missing' | 'failed' | 'expected'>): string {
  const name = (s: string) => FIRST_CYCLE_STAGES[s] ?? s;
  if (!c.missing.length) return `${c.domain}: all ${c.expected.length} reports of the first cycle arrived`;
  const notArrived = c.missing.filter((s) => !c.failed.includes(s)).map(name);
  const parts = [notArrived.length ? `${notArrived.join(', ')} did not arrive` : '', c.failed.length ? `${c.failed.map(name).join(', ')} arrived as failed` : ''].filter(Boolean);
  return `${c.domain}: ${parts.join('; ')}`;
}
