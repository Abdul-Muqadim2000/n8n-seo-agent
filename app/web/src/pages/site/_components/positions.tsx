// Google positions: 1 is best. Stored values follow the rank tracker: 0 = not in the top 50, -1 = the check failed (check
// again), null = never checked. Charts plot "not in the top 50" on a floor line below 50 instead of at 0.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { confirmedMoveOf, formatPosition, rankMoveOf, type DropGoogleFigure, type RankMove, type RankReading } from '@seo/shared';
import { cn } from '@/lib/utils';
import { useSurface } from '@/components/insight';

export const OFF_CHART = 51;

/** Value to plot: positions as is, "not in the top 50" on the floor, failed / unknown checks as gaps. */
export function plotPos(p: number | null | undefined): number | null {
  if (p == null || !Number.isFinite(p) || p < 0) return null;
  if (p === 0) return OFF_CHART;
  return p;
}

/** Search Console average position: 0 means no impressions that day, not "position 0". */
export function plotAvgPos(p: number | null | undefined): number | null {
  if (p == null || !Number.isFinite(p) || p <= 0) return null;
  return p;
}

export const posAxis = (v: number) => (v >= OFF_CHART ? '>50' : v < 1 ? '' : String(Math.round(v)));
export const posValue = (v: number) => (v >= OFF_CHART ? 'not in top 50' : Number.isInteger(v) ? String(v) : v.toFixed(1));

/** A ranking position, ready to show. */
export const posText = formatPosition;

/** A real ranking (in the top 50). */
export const ranked = (p: number | null | undefined): p is number => p != null && p > 0;

export type Bucket = 'top3' | 'top10' | 'top20' | 'top50' | 'out' | 'unknown';
export const BUCKETS: { key: Bucket; label: string }[] = [
  { key: 'top3', label: 'Top 3' },
  { key: 'top10', label: '4-10' },
  { key: 'top20', label: '11-20' },
  { key: 'top50', label: '21-50' },
  { key: 'out', label: 'Not in top 50' },
  { key: 'unknown', label: 'No recent check' },
];

export function bucketOf(p: number | null | undefined): Bucket {
  if (p == null || p < 0) return 'unknown';
  if (p === 0) return 'out';
  if (p <= 3) return 'top3';
  if (p <= 10) return 'top10';
  if (p <= 20) return 'top20';
  if (p <= 50) return 'top50';
  return 'out';
}

export type Move = RankMove;

/**
 * TR28-A (L5): the one movement rule (shared rankMoveOf): "entered the top 10" names the band reached, never always "the top 50".
 * RANK PROTECTION C1.3 (2026-12-15): with the keyword's readings, a fall counts only when it is a confirmed drop (shared confirmedMoveOf:
 * two readings in a row past the line); otherwise it is `unconfirmed` and shown muted with its reason ("one reading"). Search Console
 * averages pass no history and keep the plain rule.
 */
export const moveOf = (prev: number | null | undefined, cur: number | null | undefined, history?: readonly RankReading[] | null, google?: DropGoogleFigure | null): RankMove =>
  history ? confirmedMoveOf(prev, cur, history, { google: google ?? null }) : rankMoveOf(prev, cur);   // RP fix-app2: with Google's own figure, as the engine

/** Movement between two checks: arrow + text, green when the page moved up (never colour alone). `history` applies the confirmed-drop rule;
 *  `move` is one already computed (the server's board). */
export function PositionMove({ prev, cur, digits = 0, className, showFirst, history, google, move }: { prev: number | null | undefined; cur: number | null | undefined; digits?: number; className?: string; showFirst?: boolean; history?: readonly RankReading[] | null; google?: DropGoogleFigure | null; move?: RankMove }) {
  const m = move ?? moveOf(prev, cur, history, google);
  // inside a SummaryHero (ink / blue): green / red text sits on its soft chip, neutral text turns on-dark
  const surface = useSurface();
  const dark = surface !== 'light';
  const base = cn('relative inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium tabular', dark && 'h-5 rounded-md pl-1 pr-1.5', className);
  const goodCls = cn('text-good-text', dark && 'bg-good-soft');
  const badCls = cn('text-critical-text', dark && 'bg-critical-soft');
  const mutedCls = surface === 'blue' ? 'text-on-ink' : surface === 'ink' ? 'text-on-ink-2' : 'text-ink-3';
  switch (m.kind) {
    case 'up':
      return (
        <span className={cn(base, goodCls)} title={`Up ${m.places.toFixed(digits)} places`}>
          <ArrowUpRight className="size-3.5" aria-hidden />+{m.places.toFixed(digits)}
          <span className="sr-only"> places up</span>
        </span>
      );
    case 'down':
      return (
        <span className={cn(base, badCls)} title={`Down ${m.places.toFixed(digits)} places`}>
          <ArrowDownRight className="size-3.5" aria-hidden />−{m.places.toFixed(digits)}
          <span className="sr-only"> places down</span>
        </span>
      );
    case 'entered':
      return prev == null && !showFirst ? (
        <span className={cn(base, mutedCls)}>first check</span>
      ) : (
        <span className={cn(base, goodCls)}>
          <ArrowUpRight className="size-3.5" aria-hidden />
          {m.label}
        </span>
      );
    case 'dropped':
      return (
        <span className={cn(base, badCls)}>
          <ArrowDownRight className="size-3.5" aria-hidden />
          {m.label}
        </span>
      );
    case 'unconfirmed':
      // RANK PROTECTION C1.3: a fall not confirmed by a second reading: said in words, muted, never red
      return (
        <span className={cn(base, mutedCls, 'whitespace-normal')} title={m.label}>
          {m.label}
        </span>
      );
    case 'same':
      return (
        <span className={cn(base, mutedCls)}>
          <Minus className="size-3.5" aria-hidden />
          no change
        </span>
      );
    default:
      return <span className={cn(base, mutedCls)}>-</span>;
  }
}

/**
 * A Google position as a small pill on the blue ramp: top 3 solid brand blue, 4-10 brand tint, 11-50 neutral, not ranked / not
 * checked quiet. The text is always the position itself (colour only adds weight). `avg` shows one decimal (Search Console).
 */
export function PositionPill({ p, text, avg, className }: { p: number | null | undefined; text?: string; avg?: boolean; className?: string }) {
  const has = p != null && p > 0;
  const tier = p == null || p < 0 ? 'none' : !has ? 'deep' : p <= 3 ? 'top3' : p <= 10 ? 'top10' : p <= 50 ? 'ranked' : 'deep';
  const label = text ?? (has ? (avg ? p.toFixed(1) : posText(p)) : posText(p));
  const light = useSurface() === 'light';
  return (
    <span
      className={cn(
        'inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-full px-2 text-xs font-semibold whitespace-nowrap tabular',
        tier === 'top3' && 'bg-accent text-accent-ink',
        tier === 'top10' && 'bg-accent-soft text-accent-text ring-1 ring-accent/25',
        tier === 'ranked' && 'bg-surface-2 text-ink ring-1 ring-line',
        tier === 'deep' && 'bg-surface-2 text-ink-2',
        tier === 'none' && (light ? 'text-ink-3 ring-1 ring-line ring-inset' : 'text-on-ink-2 ring-1 ring-line-on-ink ring-inset'),
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Sorting key for positions: unranked and unknown sink to the bottom. */
export const posSort = (p: number | null | undefined): number => (p == null || p < 0 ? 999 : p === 0 ? 500 : p);

/** TR28-A (M7): the average position's tip. The number falls as you move up; the change beside it counts places (+ = up, - = down). */
export const AVG_POSITION_INFO = 'Search Console average over every query: a lower number is better. The change beside it counts places: + means you moved up, - means you moved down.';
