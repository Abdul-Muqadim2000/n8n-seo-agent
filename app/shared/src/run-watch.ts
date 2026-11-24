/**
 * When a run that has not answered counts as overdue (prod 2026-11-04, devaicon.com: a one-minute publish check sat at "Queued in the
 * SEO engine" for over an hour, because the engine's host was cut off after it had accepted the run).
 *
 * Past this point the server stops waiting for the result by itself: it asks the engine whether anything is still working on the run and
 * closes the run when nothing is (app/server/src/services/engineFailures.ts). The run page shows the same moment, so what it says matches
 * what the server does. Before it, the run is left to the engine: slow AI models and large sites are normal, an hour of silence on a
 * one-minute check is not.
 */
export const RUN_OVERDUE_MIN_MINUTES = 10;

/** Minutes after acceptance at which a run with no result is overdue: three times its expected time, never under 10 minutes. */
export function runOverdueMinutes(etaMinutes: number | null | undefined): number {
  const eta = Number.isFinite(etaMinutes as number) ? Math.max(0, etaMinutes as number) : 0;
  return Math.max(RUN_OVERDUE_MIN_MINUTES, 3 * eta);
}

/** Minutes a result may take to arrive after the engine's last execution of the run ended, before it counts as lost on the way. */
export const RUN_RESULT_GRACE_MINUTES = 10;

/**
 * Writing slots (P1, 2026-11-12, prod review S1-01): the engine writes at most two pages at the same time. A page run that finds both slots
 * taken waits in line and tells the app with a progress callback of stage `page_slot` (`slot: 'waiting'` with how many pages are ahead and
 * an estimate, then `slot: 'started'` once it writes). That callback is not a report: the app only moves the run's stage and its expected
 * time, so a run that waits is never taken for an overdue one (runOverdueMinutes) or expired.
 */
export const PAGE_SLOT_STAGE = 'page_slot';
/** the run's lastStage while its page waits for a writing slot */
export const PAGE_WAITING = 'page_waiting';
/** the run's lastStage once its page took a slot after waiting */
export const PAGE_WRITING = 'page_writing';
/** what the run page says while a page waits for its slot */
export const PAGE_WAITING_NOTE = 'Pages are written two at a time; yours starts as soon as one finishes. Nothing is charged while it waits.';
/**
 * Prod review 2026-11-12 (S1-05): how long a page run may be on its way. With the writing slots (plan P1) a page may wait up to 6 hours
 * in line before it writes, then runs at most 2 hours (the engine's executionTimeout 7200, AIR-PAGETIME): 8 hours. A content-log row still
 * `started` after this never finished: it is no page, never a page waiting to be published, and it never counts towards the pile-up limit.
 * (It was 3 before the writing slots: a 2-hour run plus margin.)
 */
export const PAGE_IN_FLIGHT_HOURS = 8;
/** the engine's Cadence_Plan.js `in_flight_hours` (the cadence's "already started this week" window): 8 with the writing slots (P1) */
export const CADENCE_IN_FLIGHT_HOURS = 8;

/**
 * CR23-F (client report 2026-11-23, techand.ai; INV_1 T7): a page run the Content Cadence started has no app run, so when n8n cancels it (its time
 * limit, a restart) nothing closed its content-log row: rows 61-63 said `started` for 11 days and the AI question its run was writing said
 * "being written" all that time. A `started` row this long after its run began is a run that stopped before it wrote the page: no page run lives
 * that long (PAGE_IN_FLIGHT_HOURS in line and writing, plus margin). The engine's cycle dispatcher closes it with the same rule (_cycle.js
 * CYC.deadPages, CYC.DEAD_PAGE_HOURS); the app's run watcher closes the ones the engine has not (engineFailures.ts checkDeadPageRows).
 */
export const DEAD_PAGE_HOURS = 12;
/** the plain note a dead page run's content-log row carries (publish_note), word for word the engine's CYC.DEAD_PAGE_NOTE */
export const DEAD_PAGE_NOTE = 'the run was stopped before it wrote the page';

/** A content-log row as the watcher reads it (engine spelling). */
export interface DeadPageLogRow {
  keyword?: string | null;
  status?: string | null;
  request_id?: string | null;
  started_at?: string | null;
  published_url?: string | null;
}

/**
 * (pure) the content-log rows of page runs that stopped before they wrote the page: `started`, no published address, started DEAD_PAGE_HOURS ago
 * or more, and not the row of a run the app still follows (`openRequestIds`: an open app run is the run watcher's, which closes it itself).
 * One entry per request id and keyword.
 */
export function deadPageRows<T extends DeadPageLogRow>(rows: readonly T[], o: { now: number; openRequestIds?: ReadonlySet<string>; hours?: number }): T[] {
  const hours = o.hours && o.hours > 0 ? o.hours : DEAD_PAGE_HOURS;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    const rid = String(r?.request_id ?? '').trim();
    const kw = String(r?.keyword ?? '').trim();
    if (!r || String(r.status ?? '') !== 'started' || !rid || !kw || String(r.published_url ?? '').trim()) continue;
    const t = Date.parse(String(r.started_at ?? ''));
    if (!Number.isFinite(t) || o.now - t < hours * 3600_000) continue;
    if (o.openRequestIds?.has(rid)) continue;
    const k = `${rid}|${kw.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}
