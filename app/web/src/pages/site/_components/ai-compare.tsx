// F3 (2026-10-23, n8n/seo-agent/docs/ai-visibility-2026-10-23/APP_AUDIT.md A1): a change on the AI visibility screens is drawn only for a
// comparable pair of runs (the engine's compare_json, or the app's like-for-like rule on older rows), coloured only when a test called
// it real; otherwise it is greyed ("within noise" / "not tested") or replaced by the reason it was not compared. One component, so the
// hero, the metric cards and the Overview tile cannot disagree. Kept small and data-driven for the later UX build-out.
import { simplifyOn } from '@/lib/flags';
import { aiChangeOf, aiRunQuestions, compactNumber, type AiCompare, type AiCompareMetricKey, type AiRun } from '@seo/shared';
import { pct } from './format';
import { ChangeVerdict } from '@/components/insight/verdict';

export const VERDICT_WORDS: Record<'real' | 'noise' | 'untested', string> = {
  real: 'a real change at 95%',
  noise: 'within noise',
  untested: 'not tested',
};

const REAL_WORDS = 'A test called this change real at 95%, against the previous comparable run.';

/**
 * The change of one figure against the previous comparable run, or nothing when the runs are not comparable. LT UX-9: `method` = what the
 * screen already shows about the figure (its 95% range, the answers counted, the period; aiRateMethod), added to the "How we measured
 * this" tip after the test's own words. Nothing is computed here.
 */
export function AiDelta({ compare, metric, suffix = ' pts', digits = 1, upIsGood = true, method }: { compare: AiCompare | null | undefined; metric: AiCompareMetricKey; suffix?: string; digits?: number; upIsGood?: boolean; method?: string | null }) {
  const c = aiChangeOf(compare, metric);
  if (c.verdict === 'none' || c.delta == null) return null;
  const how = method ? `${method.replace(/\.$/, '')}.` : undefined;
  // UX-4: a plain verdict ("Up 10.0 pts", grey "No real change"); the test's words go into the method tip (simplify off: as before)
  return <ChangeVerdict value={c.delta} suffix={suffix} digits={digits} upIsGood={upIsGood} test={c.verdict} legacyLabel={c.verdict === 'real' ? undefined : VERDICT_WORDS[c.verdict]} method={c.verdict === 'real' ? (how ? `${REAL_WORDS} ${how}` : REAL_WORDS) : how} />;
}

/** LT UX-9: a rate's method in the page's own words: "95% range 3% to 9% · 205 answers, <period>", or the answers and period alone. */
export function aiRateMethod(ci: readonly [number, number] | null | undefined, samples: number | null | undefined, period: string): string | null {
  const n = Number(samples) || 0;
  if (!ci && !n) return null;
  return [ci ? `95% range ${pct(ci[0], 0)} to ${pct(ci[1], 0)}` : null, n ? `${compactNumber(n)} answers, ${period}` : null].filter(Boolean).join(' · ');
}

/** One sentence on what the change is measured against, or why there is none. */
export function compareNote(compare: AiCompare | null | undefined, fmt: (iso: string) => string): string | null {
  if (!compare) return null;
  if (!compare.comparable) return compare.reason;
  const at = compare.previousAt ? fmt(compare.previousAt) : 'the previous run';
  return `Changes are in percentage points against the run of ${at}. A coloured arrow is a change a test called real at 95%; a grey one is within the noise or not tested.`;
}

/** The hero headline: how often AI names you, and the change only when it is comparable and real. */
export function aiHeadline(rate: number | null, compare: AiCompare | null | undefined, fallback?: string): string {
  if (rate == null) return fallback || 'Your latest AI visibility report';
  const c = aiChangeOf(compare, 'named_rate');
  const d = c.delta;
  const change = d == null || c.verdict === 'none' ? '' : c.verdict !== 'real' ? (Math.abs(d) < 0.05 ? ', no change' : ', no real change') : d > 0 ? `, up ${d.toFixed(1)} pts` : `, down ${Math.abs(d).toFixed(1)} pts`;
  // UX-4: the verdict as its own short sentence ("You're named in 4.4% of AI answers. No real change."); simplify off: as before
  if (simplifyOn()) {
    const v = change.slice(2);
    const tail = v ? `. ${v.charAt(0).toUpperCase()}${v.slice(1)}.` : '';
    if (rate <= 0) return `You're not named in AI answers yet${tail}`;
    return `You're named in ${rate.toFixed(1).replace(/\.0$/, '')}% of AI answers${tail}`;
  }
  if (rate <= 0) return `You're not named in AI answers yet${change}`;
  return `You're named in ${rate.toFixed(1).replace(/\.0$/, '')}% of AI answers${change}`;
}

/**
 * UX-4: the "Named in answers" hint in plain words, and the method (95% range, answers counted, period) for its info tip. Same figures
 * and digits as the previous hint; nothing computed here.
 */
export function aiNamedHint(L: Pick<AiRun, 'ciNamed' | 'mentionLo' | 'mentionHi' | 'samples' | 'answers' | 'prompts'> & { runKind?: string | null }, period: string, panelSize?: number | null): { hint: string; method: string | null } {
  const ci: [number, number] | null = L.ciNamed ? L.ciNamed : L.mentionLo != null && L.mentionHi != null ? [L.mentionLo, L.mentionHi] : null;
  return {
    // LT-E2 (M27): the run's questions in the one wording (shared aiRunQuestions): "9 buyer questions and the brand question" on a full run
    hint: `of ${compactNumber(L.answers)} answers to ${aiRunQuestions(L, panelSize).text}`,
    method: ci ? aiRateMethod(ci, L.samples, period) : null,
  };
}
