// A3 (launch gaps 2026-12-16, PLAN.md A3; docs/keyword-intel-2026-11-08/DESIGN.md §5, decision K2): the monthly refresh of keyword
// intelligence and the "what changed since the last research" card. Pure: the server reads the runs and the stored reports and calls these.
//
// The refresh: a website switched On (seo_monitors.ki_mode) with its monthly refresh on (ki_refresh, empty = yes: kiRefreshOf) gets one
// Competitors run and one Keyword research run a month, Competitors first (the research compares the website with the competitors it
// finds), never two at once, started through the normal run path as automatic work (credits, budgets and the run watcher apply). A
// website whose last KI run failed less than a day ago waits; at most two automatic tries of each kind a month. The platform switch
// (KI_AUTO_REFRESH on the server, default off) decides whether any of this runs.
//
// The changes: the latest two finished Keyword research reports of the same market (their `clusters`, the top 50 topic heads) and the
// latest two Competitors reports (their `competitors`, the scored rows): new and gone topics, verdict changes, search volume moves above a
// threshold, new and gone competitors. Nothing when there is only one reading.

import { KI_SCORED_CLASSES, KI_VERDICT_IDS, isKiRunMode, kiModeOf, type KiMode, type KiRunMode, type KiVerdict } from './ki';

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

// ---------------------------------------------------------------------------------------------------------------------------
// what changed since the last research
// ---------------------------------------------------------------------------------------------------------------------------

/** A volume move counts from this change on, both conditions (a small topic going from 10 to 20 searches is noise). */
export const KI_VOLUME_MOVE = { minRatio: 0.3, minAbs: 20 } as const;
/** At most this many names per list in the card (the counts are complete). */
export const KI_CHANGES_MAX = 8;

export interface KiTopicSnap {
  head: string;
  verdict: KiVerdict;
  demand: number | null;
}
export interface KiResearchSnap {
  runId: string;
  market: string;
  at: string;
  topics: KiTopicSnap[];
}
export interface KiCompetitorsSnap {
  runId: string;
  market: string;
  at: string;
  domains: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (v == null ? '' : String(v)).trim();
const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const normHead = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const verdictOf = (v: unknown): KiVerdict => ((KI_VERDICT_IDS as readonly string[]).includes(str(v)) ? (str(v) as KiVerdict) : 'unknown');
/** a final KI callback that delivered (ok or partial) */
const delivered = (p: Obj) => ['ok', 'partial'].includes(str(p.status).toLowerCase());

/** One stored `ki_research` report as a snapshot of its topics; null when it delivered none. */
export function kiResearchSnapOf(payload: unknown, receivedAt: string): KiResearchSnap | null {
  if (!isObj(payload) || !delivered(payload) || !Array.isArray(payload.clusters)) return null;
  const seen = new Set<string>();
  const topics: KiTopicSnap[] = [];
  for (const c of payload.clusters) {
    if (!isObj(c)) continue;
    const head = str(c.head);
    const k = normHead(head);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    topics.push({ head, verdict: verdictOf(c.verdict), demand: num(c.demand) });
  }
  return topics.length ? { runId: str(payload.run_id), market: str(payload.market), at: receivedAt, topics } : null;
}

/** One stored `ki_competitors` report as the competitors it found (direct and close ones, not the ones marked "not a competitor"). */
export function kiCompetitorsSnapOf(payload: unknown, receivedAt: string): KiCompetitorsSnap | null {
  if (!isObj(payload) || !delivered(payload) || !Array.isArray(payload.competitors)) return null;
  const domains = [
    ...new Set(
      payload.competitors
        .filter(isObj)
        .filter((c) => (KI_SCORED_CLASSES as readonly string[]).includes(str(c.class)) && str(c.status) !== 'dismissed')
        .map((c) => str(c.comp_domain).toLowerCase().replace(/^www\./, ''))
        .filter(Boolean),
    ),
  ];
  return domains.length ? { runId: str(payload.run_id), market: str(payload.market), at: receivedAt, domains } : null;
}

/**
 * The newest snapshot and the one before it of the same market (a different run), from newest-first snapshots; null when there is no pair.
 * A run reported twice (a retried callback) counts once.
 */
export function kiLatestPair<T extends { runId: string; market: string }>(newestFirst: readonly (T | null)[]): [T, T] | null {
  const list = newestFirst.filter((x): x is T => !!x);
  const latest = list[0];
  if (!latest) return null;
  const before = list.find((x) => x.market === latest.market && (!latest.runId || x.runId !== latest.runId) && x !== latest);
  return before ? [latest, before] : null;
}

export interface KiVerdictChange {
  head: string;
  from: KiVerdict;
  to: KiVerdict;
  /** the topic moved towards Go */
  better: boolean;
}
export interface KiVolumeMove {
  head: string;
  from: number;
  to: number;
}
export interface KiResearchChanges {
  /** the earlier reading's date */
  since: string;
  /** the latest reading's date */
  at: string;
  market: string;
  newTopics: KiTopicSnap[];
  goneTopics: KiTopicSnap[];
  verdictChanges: KiVerdictChange[];
  volumeMoves: KiVolumeMove[];
  /** complete counts (the lists are cut at KI_CHANGES_MAX) */
  counts: { newTopics: number; goneTopics: number; verdictChanges: number; volumeMoves: number };
}

const RANK: Partial<Record<KiVerdict, number>> = { go: 3, months: 2, hard: 1, gated: 0 };
const byDemand = (a: KiTopicSnap, b: KiTopicSnap) => (b.demand ?? -1) - (a.demand ?? -1) || a.head.localeCompare(b.head);

/** What changed between two research readings of the same market (newer, older); null when they cannot be compared. */
export function kiResearchChanges(newer: KiResearchSnap, older: KiResearchSnap, max = KI_CHANGES_MAX): KiResearchChanges | null {
  if (newer.market !== older.market || !newer.topics.length || !older.topics.length) return null;
  const was = new Map(older.topics.map((t) => [normHead(t.head), t]));
  const now = new Map(newer.topics.map((t) => [normHead(t.head), t]));
  const newTopics = newer.topics.filter((t) => !was.has(normHead(t.head))).sort(byDemand);
  const goneTopics = older.topics.filter((t) => !now.has(normHead(t.head))).sort(byDemand);
  const verdictChanges: KiVerdictChange[] = [];
  const volumeMoves: KiVolumeMove[] = [];
  for (const t of newer.topics) {
    const o = was.get(normHead(t.head));
    if (!o) continue;
    const a = RANK[o.verdict];
    const b = RANK[t.verdict];
    if (o.verdict !== t.verdict && a != null && b != null) verdictChanges.push({ head: t.head, from: o.verdict, to: t.verdict, better: b > a });
    if (o.demand != null && t.demand != null) {
      const d = t.demand - o.demand;
      const base = Math.max(1, o.demand);
      if (Math.abs(d) >= KI_VOLUME_MOVE.minAbs && Math.abs(d) / base >= KI_VOLUME_MOVE.minRatio) volumeMoves.push({ head: t.head, from: o.demand, to: t.demand });
    }
  }
  verdictChanges.sort((x, y) => Number(y.better) - Number(x.better) || (RANK[y.to] ?? 0) - (RANK[x.to] ?? 0) || x.head.localeCompare(y.head));
  volumeMoves.sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from) || x.head.localeCompare(y.head));
  return {
    since: older.at,
    at: newer.at,
    market: newer.market,
    newTopics: newTopics.slice(0, max),
    goneTopics: goneTopics.slice(0, max),
    verdictChanges: verdictChanges.slice(0, max),
    volumeMoves: volumeMoves.slice(0, max),
    counts: { newTopics: newTopics.length, goneTopics: goneTopics.length, verdictChanges: verdictChanges.length, volumeMoves: volumeMoves.length },
  };
}

export interface KiCompetitorChanges {
  since: string;
  at: string;
  market: string;
  added: string[];
  gone: string[];
  counts: { added: number; gone: number };
}

/** New and gone competitors between two Competitors readings of the same market (newer, older); null when they cannot be compared. */
export function kiCompetitorChanges(newer: KiCompetitorsSnap, older: KiCompetitorsSnap, max = KI_CHANGES_MAX): KiCompetitorChanges | null {
  if (newer.market !== older.market || !newer.domains.length || !older.domains.length) return null;
  const was = new Set(older.domains);
  const now = new Set(newer.domains);
  const added = newer.domains.filter((d) => !was.has(d));
  const gone = older.domains.filter((d) => !now.has(d));
  return { since: older.at, at: newer.at, market: newer.market, added: added.slice(0, max), gone: gone.slice(0, max), counts: { added: added.length, gone: gone.length } };
}

/** Whether a changes block has anything to say. */
export const kiResearchChanged = (c: KiResearchChanges | null | undefined): boolean => !!c && Object.values(c.counts).some((n) => n > 0);
export const kiCompetitorsChanged = (c: KiCompetitorChanges | null | undefined): boolean => !!c && (c.counts.added > 0 || c.counts.gone > 0);

/** The overview's refresh block (GET .../ki `refresh`). */
export interface KiRefreshView {
  /** the monthly refresh runs by itself for this website */
  auto: boolean;
  /** when it runs next (ISO), when `auto` */
  nextAt: string | null;
}
