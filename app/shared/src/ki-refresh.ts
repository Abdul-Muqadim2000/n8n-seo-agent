// A3 (launch gaps 2026-12-16, PLAN.md A3; docs/keyword-intel-2026-11-08/DESIGN.md §5, decision K2): the monthly refresh of keyword
// intelligence. Pure: the server reads the runs and calls these.
//
// The refresh: a website switched On (seo_monitors.ki_mode) with its monthly refresh on (ki_refresh, empty = yes: kiRefreshOf) gets one
// Competitors run and one Keyword research run a month, Competitors first (the research compares the website with the competitors it
// finds), never two at once, started through the normal run path as automatic work (credits, budgets and the run watcher apply). A
// website whose last KI run failed less than a day ago waits; at most two automatic tries of each kind a month. The platform switch
// (KI_AUTO_REFRESH on the server, default off) decides whether any of this runs.

import { isKiRunMode, kiModeOf, type KiMode, type KiRunMode } from './ki';

export const KI_REFRESH = {
  /** a reading older than this is refreshed */
  everyDays: 30,
  /** a KI run that failed less than this long ago holds the next start */
  failedWaitHours: 24,
  /** automatic tries of one kind within `everyDays` */
  maxAutoTries: 2,
  /** the order of one refresh */
  order: ['competitors', 'keyword_research'] as readonly KiRunMode[],
} as const;

/** The run statuses that mean "still going" (shared/src/api.ts RunStatus). */
const ACTIVE = new Set(['submitting', 'accepted', 'running']);
const DAY = 86_400_000;

/** One app run of a website, as the refresh reads it. */
export interface KiRefreshRun {
  mode: string;
  status: string;
  createdAt: string;
  completedAt?: string | null;
  /** started by the refresh (or another automatic start) */
  auto?: boolean;
}

export interface KiRefreshInput {
  /** the platform switch (KI_AUTO_REFRESH) */
  enabled: boolean;
  /** seo_monitors.ki_mode of the website */
  kiMode: unknown;
  /** seo_monitors.ki_refresh of the website (read with kiRefreshOf) */
  refresh: boolean;
  /** the website is paused (by a person or the credit guard), unverified, or its company disabled */
  paused: boolean;
  runs: readonly KiRefreshRun[];
  now: number;
}

export type KiRefreshStep = { action: 'start'; mode: KiRunMode; why: string } | { action: 'wait'; why: string } | { action: 'none'; why: string };

const timeOf = (iso: string | null | undefined) => {
  const t = Date.parse(String(iso ?? ''));
  return Number.isFinite(t) ? t : NaN;
};

/** When the last finished reading of this kind was made (ms), or null when there is none. */
function lastDone(runs: readonly KiRefreshRun[], mode: KiRunMode): number | null {
  let best: number | null = null;
  for (const r of runs) {
    if (r.mode !== mode || r.status !== 'completed') continue;
    const t = timeOf(r.completedAt) || timeOf(r.createdAt);
    if (Number.isFinite(t) && (best == null || t > best)) best = t;
  }
  return best;
}

/** When this kind is due again (ms): a month after its last finished reading; now when it never finished. */
export function kiRefreshDueAt(runs: readonly KiRefreshRun[], mode: KiRunMode, now: number): number {
  const last = lastDone(runs, mode);
  return last == null ? now : last + KI_REFRESH.everyDays * DAY;
}

/** The next refresh date (ISO): the earliest due kind, never before now. */
export function kiRefreshNextAt(runs: readonly KiRefreshRun[], now: number): string {
  const at = Math.min(...KI_REFRESH.order.map((m) => kiRefreshDueAt(runs, m, now)));
  return new Date(Math.max(now, at)).toISOString();
}

/** Whether the monthly refresh applies to a website at all (the platform switch, On, the website's own setting). */
export function kiRefreshApplies(o: { enabled: boolean; kiMode: unknown; refresh: boolean }): boolean {
  return o.enabled && kiModeOf(o.kiMode) === 'on' && o.refresh;
}

/** What the refresh does for one website now (pure). */
export function kiRefreshStep(i: KiRefreshInput): KiRefreshStep {
  if (!i.enabled) return { action: 'none', why: 'the monthly refresh is switched off for the platform (KI_AUTO_REFRESH)' };
  const mode: KiMode = kiModeOf(i.kiMode);
  if (mode !== 'on') return { action: 'none', why: `keyword intelligence is ${mode === 'trial' ? 'in Trial' : 'off'} for the website` };
  if (!i.refresh) return { action: 'none', why: 'the monthly refresh is switched off for the website' };
  if (i.paused) return { action: 'none', why: 'the website is paused' };
  const ki = i.runs.filter((r) => isKiRunMode(r.mode));
  if (ki.some((r) => ACTIVE.has(r.status))) return { action: 'wait', why: 'a research run is going' };
  const failedRecently = ki.some((r) => r.status === 'failed' && i.now - (timeOf(r.completedAt) || timeOf(r.createdAt)) < KI_REFRESH.failedWaitHours * 3_600_000);
  if (failedRecently) return { action: 'wait', why: `a research run failed less than ${KI_REFRESH.failedWaitHours} hours ago` };
  const notes: string[] = [];
  for (const m of KI_REFRESH.order) {
    if (kiRefreshDueAt(ki, m, i.now) > i.now) continue;
    const tries = ki.filter((r) => r.mode === m && r.auto && r.status !== 'joined' && i.now - timeOf(r.createdAt) < KI_REFRESH.everyDays * DAY).length;
    if (tries >= KI_REFRESH.maxAutoTries) {
      notes.push(`${m} was tried ${tries} times this month`);
      continue;
    }
    const last = lastDone(ki, m);
    return { action: 'start', mode: m, why: last == null ? `no finished ${m} reading yet` : `the last ${m} reading is older than ${KI_REFRESH.everyDays} days` };
  }
  return notes.length ? { action: 'none', why: notes.join('; ') } : { action: 'none', why: 'every reading is less than a month old' };
}

/** The overview's refresh block (GET .../ki `refresh`). */
export interface KiRefreshView {
  /** the monthly refresh runs by itself for this website */
  auto: boolean;
  /** when it runs next (ISO), when `auto` */
  nextAt: string | null;
}
