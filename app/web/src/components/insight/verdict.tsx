// UX review 2026-11-28, UX-4 (plain verdicts, method one step away) and UX-28 (colour means status): a change says what happened in
// words ("Up 22.4%", "Down 3.1%", "No real change") with the same digits the screen showed before, and the method behind it (the
// range, the sample, "within noise") sits in an info tip next to it. Colour follows meaning only: green = good, red = bad, grey = no
// real change or not tested. Nothing here computes or rounds a number: the value, its digits and the test's verdict come from the
// screen's own data. With the `simplify` flag off (lib/flags.ts) every component renders the screen's previous form.
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { simplifyOn } from '@/lib/flags';
import { Delta } from '@/components/ui/misc';
import { InfoTip } from './disclosure';
import { useSurface } from './surface';

/** What the app's own test said about a change: real, within the noise, or not tested. `undefined` = the screen has no test for it. */
export type ChangeTest = 'real' | 'noise' | 'untested';

/** Accessible name of the method tip, the same everywhere. */
export const METHOD_LABEL = 'How we measured this';

/** "Up 22.4%" / "Down 3.1%" / "No change": the screen's value in words, at the screen's own digits. */
export function changeWords(value: number, digits = 1, suffix = '%'): string {
  if (Math.abs(value) < Math.pow(10, -digits) / 2) return 'No change';
  return `${value > 0 ? 'Up' : 'Down'} ${Math.abs(value).toFixed(digits)}${suffix}`;
}

/** The signed figure as the screen showed it before ("+0.4 pts", "-3.1%"), for the method tip of a change that is not real. */
export function signedFigure(value: number, digits = 1, suffix = '%'): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}${suffix}`;
}

function MethodTip({ children }: { children?: ReactNode }) {
  if (children == null || children === false || children === '') return null;
  return (
    <InfoTip label={METHOD_LABEL} className="z-[2]">
      {children}
    </InfoTip>
  );
}

/**
 * ChangeVerdict: a change as a plain verdict. `test` is the screen's own verdict (never computed here): 'real' or undefined = coloured
 * by whether the direction is good; 'noise' = grey "No real change" (the measured figure moves into the tip); 'untested' = grey, in
 * words, marked "not tested". `method` (range, sample size, design effect) goes into an info tip. `legacy` is what the screen rendered
 * before, shown when the simplify flag is off (defaults to the previous Delta with `legacyLabel`).
 */
export function ChangeVerdict({
  value,
  suffix = '%',
  digits = 1,
  upIsGood = true,
  test,
  method,
  label,
  legacyLabel,
  legacy,
  className,
}: {
  value: number | null | undefined;
  suffix?: string;
  digits?: number;
  upIsGood?: boolean;
  test?: ChangeTest;
  method?: ReactNode;
  /** short muted text after the verdict, e.g. "vs last check" */
  label?: string;
  /** the label the previous Delta carried (simplify off) */
  legacyLabel?: string;
  legacy?: ReactNode;
  className?: string;
}) {
  const surface = useSurface();
  if (!simplifyOn()) return <>{legacy !== undefined ? legacy : <Delta value={value} suffix={suffix} digits={digits} upIsGood={upIsGood} neutral={test === 'noise' || test === 'untested'} label={legacyLabel} className={className} />}</>;
  if (value == null || !Number.isFinite(value)) return <Delta value={value} label={label} className={className} />;
  if (test === 'noise') {
    const muted = surface === 'blue' ? 'text-on-ink' : surface === 'ink' ? 'text-on-ink-2' : 'text-ink-3';
    return (
      <span className={cn('inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium', muted, className)}>
        <span className={cn('inline-flex h-5 items-center gap-0.5 rounded-md pl-1 pr-1.5', surface === 'light' ? 'bg-surface-2' : 'bg-on-ink/10')}>
          <Minus className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
          No real change
        </span>
        {label && <span className="font-normal">{label}</span>}
        <MethodTip>
          <span className="block">Measured change {signedFigure(value, digits, suffix)}, within the normal ups and downs: a test did not call it real.</span>
          {method && <span className="mt-1 block">{method}</span>}
        </MethodTip>
      </span>
    );
  }
  const untested = test === 'untested';
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-1 gap-y-0.5', className)}>
      <Delta value={value} suffix={suffix} digits={digits} upIsGood={upIsGood} neutral={untested} words label={untested ? [label, 'not tested'].filter(Boolean).join(', ') : label} />
      <MethodTip>{method}</MethodTip>
    </span>
  );
}

/** "Moved up 1.4 places" / "Moved down 1.4 places" / "No change". `placesUp` = previous position minus current: positive = a better rank. */
export function positionWords(placesUp: number, digits = 1): string {
  if (Math.abs(placesUp) < Math.pow(10, -digits) / 2) return 'No change';
  return `Moved ${placesUp > 0 ? 'up' : 'down'} ${Math.abs(placesUp).toFixed(digits)} places`;
}

/**
 * PositionChange: an average-position change in words. In Google a smaller position number is a better rank, so the sign of the
 * position number confuses: from 5 to 6.4 is "Moved down 1.4 places". Pass `placesUp` = previous minus current (as the Search page
 * computes it), never the raw difference current minus previous. Simplify off: the previous `Delta` ("+1.4" / "-1.4").
 */
export function PositionChange({ placesUp, digits = 1, method, className }: { placesUp: number | null | undefined; digits?: number; method?: ReactNode; className?: string }) {
  const surface = useSurface();
  if (!simplifyOn()) return <Delta value={placesUp} suffix="" digits={digits} className={className} />;
  if (placesUp == null || !Number.isFinite(placesUp)) return <Delta value={placesUp} className={className} />;
  const flat = Math.abs(placesUp) < Math.pow(10, -digits) / 2;
  const good = flat ? null : placesUp > 0;
  const muted = surface === 'blue' ? 'text-on-ink' : surface === 'ink' ? 'text-on-ink-2' : 'text-ink-3';
  const Icon = flat ? Minus : placesUp > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs font-medium tabular', good == null ? muted : good ? 'text-good-text' : 'text-critical-text', className)}>
      <span className={cn('inline-flex h-5 items-center gap-0.5 rounded-md pl-1 pr-1.5', good == null ? (surface === 'light' ? 'bg-surface-2' : 'bg-on-ink/10') : good ? 'bg-good-soft' : 'bg-critical-soft')}>
        <Icon className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
        {positionWords(placesUp, digits)}
      </span>
      <MethodTip>{method}</MethodTip>
    </span>
  );
}

/** A rate with its method one step away: the rate reads plainly, the range / sample sits in the tip (simplify off: both inline). */
export function RateWithMethod({ rate, method, inline }: { rate: ReactNode; method?: ReactNode; /** the previous inline text, shown with simplify off */ inline?: ReactNode }) {
  if (!simplifyOn()) return <>{rate}{inline}</>;
  return (
    <>
      {rate}
      {method ? (
        <>
          {' '}
          <MethodTip>{method}</MethodTip>
        </>
      ) : null}
    </>
  );
}
