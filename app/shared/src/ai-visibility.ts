// AI visibility statistics the app shows next to the engine's figures (benchmark area 8, n8n/seo-agent/docs/system-review-2026-10-14/
// BENCH_AREA8_ai_visibility.md rows B8-6 and B8-7). The engine (n8n v5/code/_ai_stats.js) judges every rate with a 95% Wilson range and
// refuses a rate under a floor; these are the same formulas and the same floors, so the app never prints a figure more precise than the
// engine measured it, and the settings page can say what each panel size and cadence buys BEFORE the owner pays for it.
import { AI_DEFAULT_ENGINES, AI_ENGINES, AI_PROMPTS_MAX, AI_PULSE_ENGINES, aiPulseQuestions, type AiEngine } from './constants';
import { AI_NOT_ASKED_STATUSES, AI_PANEL_LIMITS, aiAskedSet, aiPulsePerWeek } from './ai-panel';
import { plural } from './format';

/** under this many answers a headline rate is a straw poll (engine: MIN_RATE_SAMPLES) */
export const AI_MIN_RATE_SAMPLES = 12;
/** a per-question win rate needs this many answers before it says anything (engine: MIN_Q_SAMPLES) */
export const AI_MIN_QUESTION_SAMPLES = 4;
/** asked on the month's full run only, so never in the weekly figures (engine: AI_Plan.js CONFIG.monthly_engines) */
export const AI_MONTHLY_ENGINES: readonly AiEngine[] = ['claude'];
/** the AI Pulse runs Tuesday to Sunday */
export const AI_PULSE_DAYS_PER_WEEK = 6;
/** the panel sizes the precision table compares, besides the site's own */
export const AI_PRECISION_PANELS = [8, 20, 50, 100, 200, 500] as const;   // G6 (2026-10-18): the panel holds up to 500

/** 95% Wilson range of k out of n, in percent rounded to 0.1, the engine's `wilson` exactly. null without a sample. */
export function wilsonRange(k: number, n: number, z = 1.96): [number, number] | null {
  if (!n || n <= 0) return null;
  const kk = Math.max(0, Math.min(n, k));
  const p = kk / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, Math.round((1000 * (c - m)) / d) / 10), Math.min(100, Math.round((1000 * (c + m)) / d) / 10)];
}

/** Half the width of the 95% Wilson range, in points, for n answers at a true rate p (default 0.5: the widest it can be). */
export function halfWidth95(n: number, p = 0.5, z = 1.96): number | null {
  if (!n || n <= 0) return null;
  const d = 1 + (z * z) / n, m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return Math.round((1000 * m) / d) / 10;
}

export interface QuestionWin {
  /** the share of the week's answers naming the business, as the engine computed it */
  rate: number | null;
  samples: number;
  ci: [number, number] | null;
  /** false = too few answers to call it a rate (the grid says so instead of printing 0% as a result) */
  enough: boolean;
  why: string;
}

/**
 * B8-6: a question's win rate with its range and its floor. The engine sends `win: { ci, enough, why }` in the callback; when it is
 * present it is used as sent, otherwise the same range is rebuilt from the rate and the sample (k = rate × samples, exact to 0.1%).
 */
export function questionWin(q: { winRate: number | null; samples: number; win?: { ci?: unknown; enough?: unknown; why?: unknown } | null }): QuestionWin {
  const n = Math.max(0, Math.round(Number(q.samples) || 0));
  const rate = q.winRate == null ? null : Number(q.winRate);
  const w = q.win ?? null;
  const sentCi = w && Array.isArray(w.ci) && w.ci.length === 2 && w.ci.every((x) => typeof x === 'number') ? (w.ci as [number, number]) : null;
  const k = rate == null ? 0 : Math.round((rate * n) / 100);
  const ci = sentCi ?? (rate == null ? null : wilsonRange(k, n));
  const enough = typeof w?.enough === 'boolean' ? w.enough : n >= AI_MIN_QUESTION_SAMPLES;
  const why = typeof w?.why === 'string' && w.why ? w.why
    : !n ? 'no answer came back for this question this week'
    : enough ? '' : `measured on ${n} answer${n === 1 ? '' : 's'} only; a rate needs ${AI_MIN_QUESTION_SAMPLES} before it says anything`;
  return { rate, samples: n, ci, enough, why };
}

/** What one question collects in a week: the weekly run's answers and the daily pulse's, measured or modelled. */
export interface AiSampleRate {
  weeklyPerQuestion: number;
  pulsePerQuestion: number;
  /** the share of requests that came back with an answer (1 when modelled) */
  answerRate: number;
  basis: 'measured' | 'modelled';
  /** whether the pulse figure was measured or projected from the weekly answer rate */
  pulseBasis: 'measured' | 'modelled' | 'off';
  why: string;
}

const weeklyEngines = (engines: readonly AiEngine[]) => engines.filter((e) => !AI_MONTHLY_ENGINES.includes(e));
const pulseEngines = (engines: readonly AiEngine[]) => AI_PULSE_ENGINES.filter((e) => engines.includes(e));
const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Answers per question per week. Measured when the latest run is given (its 7-day sample over its buyer questions, the engine's own
 * figure, failed requests and AI Overviews Google did not show already left out); modelled otherwise (one answer per weekly engine per
 * question, six pulse mornings on the fast engines, every request answered, an upper bound, and it says so).
 */
export function aiSampleRate(o: {
  engines?: readonly AiEngine[];
  pulse?: boolean;
  measured?: { samples: number; pulseSamples: number; questions: number; checkedAt?: string; /** the engine's `metrics.rate_period` */ ratePeriod?: string | null } | null;
} = {}): AiSampleRate {
  const engines = o.engines && o.engines.length ? o.engines : AI_DEFAULT_ENGINES;
  const wE = weeklyEngines(engines).length, pE = pulseEngines(engines).length;
  const pulseOn = o.pulse !== false && pE > 0;
  const modelPulse = pulseOn ? AI_PULSE_DAYS_PER_WEEK * pE : 0;
  const m = o.measured;
  if (m && m.questions > 0 && m.samples > 0) {
    const weeklyN = Math.max(0, m.samples - (m.pulseSamples || 0));
    const weekly = weeklyN / m.questions;
    const answerRate = wE ? Math.min(1, weekly / wE) : 1;
    const measuredPulse = (m.pulseSamples || 0) / m.questions;
    const pulse = !pulseOn ? 0 : measuredPulse > 0 ? measuredPulse : modelPulse * answerRate;
    const pulseBasis: AiSampleRate['pulseBasis'] = !pulseOn ? 'off' : measuredPulse > 0 ? 'measured' : 'modelled';
    return {
      weeklyPerQuestion: r1(weekly), pulsePerQuestion: r1(pulse), answerRate: Math.round(answerRate * 100) / 100, basis: 'measured', pulseBasis,
      why: `measured on the run of ${m.checkedAt ? m.checkedAt.slice(0, 10) : 'the latest check'}: ${m.samples} answers ${m.ratePeriod?.trim() ? `from ${m.ratePeriod.trim()}` : 'since the previous run'} to ${m.questions} buyer question${m.questions === 1 ? '' : 's'}`
        + ` (${r1(weekly)} a question from the weekly run${measuredPulse > 0 ? `, ${r1(measuredPulse)} from the daily pulse` : ''})`
        + (pulseBasis === 'modelled' ? `; the daily pulse is projected at the same answer rate (${Math.round(answerRate * 100)}%)` : ''),
    };
  }
  return {
    weeklyPerQuestion: wE, pulsePerQuestion: modelPulse, answerRate: 1, basis: 'modelled', pulseBasis: pulseOn ? 'modelled' : 'off',
    why: `modelled before any run: ${wE} weekly engine${wE === 1 ? '' : 's'}${pulseOn ? ` and ${pE} pulse engine${pE === 1 ? '' : 's'} on ${AI_PULSE_DAYS_PER_WEEK} mornings` : ''}; every request is assumed answered, but real runs lose some (failed requests, searches with no AI Overview), so the true range is a little wider`,
  };
}

export interface AiPrecisionRow {
  /** the panel setting (questions tracked, the brand question included) */
  panel: number;
  /** buyer questions asked every week (the panel without its brand question) */
  asked: number;
  cadence: 'weekly' | 'weekly_pulse';
  /** answers the headline rates are measured on over 7 days */
  answers: number;
  /** ± points at 95% on "named in" for the whole panel, at worst (a rate near 50%) */
  headline: number | null;
  answersPerQuestion: number;
  /** ± points at 95% on one question's win rate, at worst */
  perQuestion: number | null;
  /** whether one question collects enough answers for its own rate */
  perQuestionEnough: boolean;
  /** true for the site's own setting */
  current: boolean;
}

/**
 * B8-7: the achievable 95% half-width at each panel size and cadence, from the engine's own sample. Evertune publishes ±44 / ±9 / ±1
 * points for 1 / 100 / 10,000 samples and Gumshoe ±5; this is the same statement for THIS site's panel, so the panel size (G20) is
 * chosen against what it buys. Half-widths are the widest case (a rate near 50%): a rate near 0% or 100% is narrower.
 */
export function aiPrecisionTable(o: {
  panel: number;
  engines?: readonly AiEngine[];
  pulse?: boolean;
  measured?: { samples: number; pulseSamples: number; questions: number; checkedAt?: string; ratePeriod?: string | null } | null;
  panels?: readonly number[];
  /** A18 (2026-10-23): the owner's pulse setting, the same the cost box uses ('' / auto, sample, full; mornings a week, 0 = automatic) */
  pulseMode?: string | null;
  pulsePerWeek?: number | null;
}): { basis: AiSampleRate['basis']; why: string; rate: AiSampleRate; pulseAvailable: boolean; rows: AiPrecisionRow[] } {
  const engines = o.engines && o.engines.length ? o.engines : AI_DEFAULT_ENGINES;
  const pulseAvailable = pulseEngines(engines).length > 0;
  // the pulse figure is wanted for the "with the daily pulse" rows even when the site has it off today
  const rate = aiSampleRate({ engines, pulse: true, measured: o.measured });
  const cur = Math.min(AI_PROMPTS_MAX, Math.max(3, Math.round(o.panel)));
  const panels = [...new Set([...(o.panels ?? AI_PRECISION_PANELS), cur])].filter((x) => x >= 3 && x <= AI_PROMPTS_MAX).sort((a, b) => a - b);
  const curPulse = o.pulse !== false && pulseAvailable;
  const rows: AiPrecisionRow[] = [];
  for (const panel of panels) {
    const asked = aiPulseQuestions(panel);
    // G6: above 50 questions the pulse asks each question on N of its six mornings (a rotating sample), not every morning
    const perWeek = pulseAvailable ? aiPulsePerWeek({ asked, weeklyEngines: weeklyEngines(engines).length, pulseEngines: pulseEngines(engines).length, mode: o.pulseMode === 'auto' ? '' : (o.pulseMode ?? ''), perWeek: o.pulsePerWeek || null }).perWeek : 0;
    for (const cadence of (pulseAvailable ? ['weekly', 'weekly_pulse'] : ['weekly']) as AiPrecisionRow['cadence'][]) {
      const perQ = rate.weeklyPerQuestion + (cadence === 'weekly_pulse' ? (rate.pulsePerQuestion * perWeek) / AI_PULSE_DAYS_PER_WEEK : 0);
      const answers = Math.round(perQ * asked);
      const qn = Math.round(perQ);
      rows.push({ panel, asked, cadence, answers, headline: halfWidth95(answers), answersPerQuestion: r1(perQ), perQuestion: halfWidth95(qn), perQuestionEnough: qn >= AI_MIN_QUESTION_SAMPLES,
        current: panel === cur && (cadence === 'weekly_pulse') === curPulse });
    }
  }
  return { basis: rate.basis, why: rate.why, rate, pulseAvailable, rows };
}

// ---------------- TR28-E (tester report 2026-11-28): one definition per AI figure ----------------
// The figures every AI screen prints, defined once (HANDOFF_E.md section 2):
//  * names you: an answer whose TEXT names your business (the engine's `named`, its F08 rule). A link to your page without your name is
//    "cites you", never "names you". A row stored before the engine wrote `named` falls back to its `mentioned`.
//  * the rates (named in, cited in) count the buyer questions only: the brand question ("what do you know about X?") measures whether an
//    assistant knows you and is never in a rate, as in the engine's headline.
//  * engines: the website's engines (its settings, else the defaults); Claude is asked on the monthly full run, the rest every week.

/** Whether one stored answer names the business (its text, not only a link): the engine's `named` when the row has it, else `mentioned`. */
export function aiAnswerNamesYou(row: { mentioned?: unknown; named?: unknown }): boolean {
  const n = row.named;
  if (typeof n === 'boolean') return n;
  if (typeof n === 'number') return n > 0;
  if (typeof n === 'string' && n.trim()) return !/^(false|0|no)$/i.test(n.trim());
  return row.mentioned === true || row.mentioned === 'true' || row.mentioned === 1;
}
/** The brand question (recognition only): never in a named or cited rate. */
export const aiIsBrandQuestion = (a: { kind?: string | null }): boolean => String(a.kind ?? '').trim().toLowerCase() === 'brand';

const engineName = (e: string): string => AI_ENGINES.find((x) => x.value === e)?.label.replace(/ \(.*\)$/, '') ?? e;
const andList = (xs: readonly string[]): string => (xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/**
 * TR28-E (M27, L9): THE engine count and list of a website, so no screen says "6 engines" and names five. `engines` = the website's own
 * setting (monitors.aiEngines), else the defaults. Claude is asked on the monthly full run, every other engine every week.
 */
export function aiEnginesSummary(engines?: readonly string[] | null): { count: number; weekly: string[]; monthly: string[]; text: string } {
  const list = [...new Set((engines && engines.length ? engines : AI_DEFAULT_ENGINES).map(String))];
  const weekly = list.filter((e) => !(AI_MONTHLY_ENGINES as readonly string[]).includes(e)).map(engineName);
  const monthly = list.filter((e) => (AI_MONTHLY_ENGINES as readonly string[]).includes(e)).map(engineName);
  const text = `${list.length} ${list.length === 1 ? 'engine' : 'engines'}: ${andList(weekly)}${weekly.length ? ' every week' : ''}${monthly.length ? `${weekly.length ? ', ' : ''}${andList(monthly)} once a month` : ''}`;
  return { count: list.length, weekly, monthly, text };
}
/**
 * TR28-E (M27), LT-E2: THE count of buyer questions a website's panel asks every week: the stored questions the engine asks (never a
 * switched-off, refused, retired or proposed one) without the brand question (asked once a month), cut at the panel size `setting` the
 * way the engine cuts it (aiAskedSet; the size includes the brand question, so a size of 10 asks 9 buyer questions). Without `setting`,
 * every question that can be asked. The same figure as the latest run's panel (panel_json.size) when nothing changed since.
 */
export function aiPanelQuestions(prompts: readonly { promptId?: string; status?: string; kind?: string; source?: string; pinned?: boolean }[], setting?: number | null): number {
  const live = prompts.filter((p) => !(AI_NOT_ASKED_STATUSES as readonly string[]).includes(String(p.status || 'active')));
  if (!(setting != null && setting > 0)) return live.filter((p) => !aiIsBrandQuestion(p)).length;
  const rows = live.map((p, i) => ({ promptId: String(i), status: String(p.status || 'active'), source: String(p.source ?? ''), pinned: p.pinned === true }));
  const cut = aiAskedSet(rows, setting);
  return live.filter((p, i) => cut.asked.has(String(i)) && !aiIsBrandQuestion(p)).length;
}
/**
 * LT-E2: the questions one run asked, in words. A weekly run asks the buyer questions; the month's full run (and an on-demand check) asks
 * the brand question too, so its question count is one more. `panelSize` = that run's own panel (panel_json.size: buyer questions only),
 * when known. "9 buyer questions and the brand question", never a bare "10 questions" beside "9 buyer questions".
 */
export function aiRunQuestions(run: { prompts: number; runKind?: string | null }, panelSize?: number | null): { buyer: number; brand: boolean; text: string } {
  const n = Math.max(0, Number(run.prompts) || 0);
  const withBrand = run.runKind === 'full' || run.runKind === 'on_demand';
  const buyer = panelSize != null && panelSize > 0 ? Math.min(panelSize, n || panelSize) : Math.max(0, n - (withBrand && n > 1 ? 1 : 0));
  const brand = n > buyer;
  return { buyer, brand, text: `${plural(buyer, 'buyer question')}${brand ? ' and the brand question' : ''}` };
}
/**
 * TR28-E (M27): how the daily pulse asks a panel of `questions` buyer questions, in words: every question each morning up to 49, a rotating
 * sample above that (the engine's automatic rule, AI_PANEL_LIMITS.full_pulse_max_panel). Never "above 50 questions" for a 10-question panel.
 */
export function aiPulseCadenceText(questions: number): string {
  if (!(questions > 0)) return 'your questions most mornings';
  return questions < AI_PANEL_LIMITS.full_pulse_max_panel
    ? `all ${questions} of your questions most mornings`
    : `a rotating sample of your ${questions} questions most mornings, so each one is asked a few times a week`;
}
