// AI-FOCUS (2026-10-27, n8n/seo-agent/docs/ai-panel-focus-2026-10-27/RESEARCH_AND_DESIGN.md): the AI question panel follows the client's focus.
//
// The rule itself is the engine's kit (n8n/seo-agent/v5/code/_ai_focus.js), written unchanged to ai-focus.generated.js by build_v4.py
// (ai_focus_app.py); ai-focus.parity.test.ts fails while it is stale. This module re-exports it with types and adds what the app does with it:
//   * aiPanelFocus(ctx)  the website's focus topics and what the weekly run would do with its stored questions (the panel manager's topic view);
//   * two checks of the one warning registry (consistency.ts CONSISTENCY_CHECKS), with Accept / Continue anyway:
//       ai.panel_off_focus      most of the questions are about something the website no longer works on (Accept: retire them, the next weekly
//                               check writes questions about the focus in their place);
//       ai.ladder_not_measured  a keyword ladder the panel has no room for (Accept: a bigger panel, with its price a month).
//     The market side (questions about other places, a changed country) stays with M7 (ai.question_place) and is not repeated here.
//   * aiQuestionCoverage(ctx)  CR1201-COV (client report 2026-12-01, devaicon.com): the AI visibility page's "Topics your AI questions cover"
//       section, from the same kit: the topics covered with their questions, each topic not covered with the concrete choices (measure it
//       instead of another topic: the questions replaced, verbatim; write your own questions about it; a bigger panel with its price), and
//       the topics the owner chose not to measure. The To-do of ai.ladder_not_measured opens it (page 'ai#question-coverage').

import { AIF } from './ai-focus.generated.js';
import type { AiFocus, AiFocusPick, AiFocusQuestion, AiFocusReconcile, AiFocusTopic } from './ai-focus.generated.js';
import { aiAskedSet } from './ai-panel';
import type { ConsistencyCheck, ConsistencyCtx, Warning } from './consistency';
import type { NeedsYouItem } from './data';

export { AIF };
export type { AiFocus, AiFocusInstead, AiFocusPick, AiFocusQuestion, AiFocusReconcile, AiFocusTopic, AiFocusState } from './ai-focus.generated.js';

/** What the server reads about a website for its AI panel's focus (each part optional: a part it could not read is simply not judged). */
export interface AiFocusContext {
  /** the panel size the client pays for (questions, the brand question included) */
  panelSize: number;
  /** the website's own country, ISO-2 */
  iso: string;
  /** the market its questions are asked in, e.g. 'PK-en' */
  ownMarket?: string;
  /** extra markets the owner set */
  markets?: readonly string[];
  /** the website's keyword ladders with their status (seo_ladder_settings) */
  ladders: readonly { id: string; head: string; status?: string; chosenBy?: string; createdAt?: string; rungs?: readonly string[]; /** CR1201-COV: the ladder's priority (seo_ladder_settings), as the engine reads it */ priority?: number }[];
  /** pages written / published (content log) */
  pages?: readonly { keyword: string; status: string; at?: string }[];
  /** the services the client declared (never the crawl's guesses) */
  services: readonly string[];
  /** the keywords it tracks */
  keywords: readonly string[];
  /** the stored questions (every status) */
  questions: readonly AiFocusQuestion[];
  /** 'off' = the panel never moves by itself (no off-focus warning then) */
  focusMode?: 'auto' | 'off';
  /** CR1201-COV: the owner's choice of topics (seo_monitors.ai_focus_pick, as stored) */
  pick?: string;
  /** CR1201-COV (review L4): whether the next weekly AI check is the month's full run, and how many weekly runs are on file (the engine's
   *  full_due / weeks), so the preview is that run's plan; absent = the month's review (full, a settled panel) */
  full?: boolean;
  weeks?: number;
  /** the price a month of `raiseTo` questions over the current panel, in the customer's words (e.g. "about 40 credits a month") */
  raisePrice?: (raiseTo: number) => string;
}

/** The website's focus and the weekly run's reconcile of its stored panel, as the engine computes them. */
export function aiPanelFocus(c: AiFocusContext, now = new Date().toISOString()): { focus: AiFocus; rec: AiFocusReconcile } {
  const focus = AIF.focusOf({
    ladders: c.ladders.flatMap((l) => [{ ladder_id: l.id, head_keyword: l.head, rung: 4, keyword: l.head }, ...(l.rungs ?? []).map((k) => ({ ladder_id: l.id, head_keyword: l.head, rung: 2, keyword: k }))]),
    settings: c.ladders.map((l) => ({ ladder_id: l.id, status: l.status ?? 'active', chosen_by: l.chosenBy ?? '', created_at: l.createdAt ?? '', ...(l.priority ? { priority: l.priority } : {}) })),
    content_log: (c.pages ?? []).map((p) => ({ keyword: p.keyword, status: p.status, published_at: p.at ?? '' })),
    keywords: c.keywords,
    services: c.services,
    iso: c.iso,
    now,
    pick: c.pick ?? '',
  });
  const rec = AIF.reconcile({ stored: c.questions, focus, N: c.panelSize, now, full: c.full ?? true, weeks: c.weeks ?? 99, own_market: c.ownMarket ?? '', markets: c.markets ?? [], ladder_ids: c.ladders.map((l) => l.id) });
  return { focus, rec };
}

/** The topic label of each live question (for grouping in the panel manager); '' = none of the website's focus topics. */
export function questionTopics(c: AiFocusContext): Map<string, { topic: string; state: string }> {
  const { rec } = aiPanelFocus(c);
  return new Map(rec.topic_of.map((t) => [t.prompt_id, { topic: t.topic, state: t.state }]));
}

const q = (s: string) => `"${s}"`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
function fp(parts: readonly string[]): string {
  let h = 2166136261;
  for (const ch of [...parts].sort().join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}
const live = (p: AiFocusQuestion) => !p.status || p.status === 'active';

/** The off-focus questions when most of the panel asks about something none of the website's topics cover (null: the panel is on focus). */
function offFocusOf(c: AiFocusContext, focus: AiFocus, rec: AiFocusReconcile): AiFocusQuestion[] | null {
  if (!focus.topics.some((t) => t.state === 'active')) return null;
  const qs = c.questions.filter((p) => live(p) && p.kind !== 'brand');
  if (qs.length < 3) return null;
  const of = new Map(rec.topic_of.map((t) => [t.prompt_id, t]));
  const off = qs.filter((p) => { const t = of.get(p.prompt_id); return !t || !t.topic || t.state === 'out' || t.state === 'watch'; });
  return off.length * 2 > qs.length ? off : null;
}

/** AI-FOCUS: most of the panel asks about something none of the website's ladders, pages, services or keywords cover. */
export const AI_PANEL_OFF_FOCUS: ConsistencyCheck = {
  code: 'ai.panel_off_focus',
  severity: 'data',
  on: ['site_standing'],
  run: (_a, _i, ctx: ConsistencyCtx) => {
    const c = ctx.aiFocus;
    if (!c || c.focusMode === 'off') return [];
    const { focus, rec } = aiPanelFocus(c);
    const off = offFocusOf(c, focus, rec);
    if (!off) return [];
    const active = focus.topics.filter((t) => t.state === 'active').sort((a, b) => b.weight - a.weight);
    const qs = c.questions.filter((p) => live(p) && p.kind !== 'brand');
    const autoOff = off.filter((p) => !AIF.ownerQ(p));
    const about = (() => { const m = new Map<string, number>(); for (const p of off) { const k = String(p.focus_topic || p.cluster || p.keyword || p.topic || '').trim().toLowerCase(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
      return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'other subjects'; })();
    const focusLabel = active[0].label;
    const w: Warning = {
      id: `ai.panel_off_focus:${fp(off.map((p) => p.prompt_id))}:${focusLabel}`,
      code: 'ai.panel_off_focus',
      severity: 'data',
      tone: 'warning',
      title: `Most of your AI questions are about ${q(about)}, but your keywords are about ${q(focusLabel)}`,
      body: `${plural(off.length, 'of your ' + qs.length + ' AI question')} measure something you no longer work on, so your AI visibility does not show how you do on ${q(focusLabel)}. Ask about ${q(focusLabel)} instead: the questions are retired (their history is kept) and the next weekly AI check writes new ones, at the same price.${autoOff.length < off.length ? ` Questions you added yourself are kept.` : ''}`,
      short: `${plural(off.length, 'question')} off your keywords`,
      confirm: 'Keep these questions',
      message: '',
      ...(ctx.siteApi && autoOff.length
        ? { accept: { label: `Ask about ${q(focusLabel)} instead`, change: { kind: 'call' as const, method: 'POST' as const, path: `${ctx.siteApi}/admin`, body: { action: 'ai_prompts', retire: autoOff.map((p) => p.prompt_id) } } } }
        : {}),
    };
    w.message = `${w.title}. ${w.body}`;
    return [w];
  },
};

/** AI-FOCUS: a keyword ladder the panel has no room for (each topic needs at least 2 questions to be a readable trend). */
export const AI_LADDER_NOT_MEASURED: ConsistencyCheck = {
  code: 'ai.ladder_not_measured',
  severity: 'money',
  on: ['site_standing'],
  run: (_a, _i, ctx: ConsistencyCtx) => {
    const c = ctx.aiFocus;
    if (!c || c.focusMode === 'off') return [];
    const { focus, rec } = aiPanelFocus(c);
    if (!rec.not_measured.length || !rec.raise_to) return [];
    // CR1201-COV: while most questions are off focus, the one To-do is ai.panel_off_focus (its Accept makes the room these topics need)
    if (offFocusOf(c, focus, rec)) return [];
    const names = rec.not_measured.map((t) => q(t.label));
    const n = rec.raise_to - c.panelSize;
    const price = c.raisePrice ? c.raisePrice(rec.raise_to) : '';
    const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    const w: Warning = {
      id: `ai.ladder_not_measured:${fp(rec.not_measured.map((t) => t.id))}:${c.panelSize}`,
      code: 'ai.ladder_not_measured',
      severity: 'money',
      tone: 'info',
      title: `Your AI questions do not cover ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''} yet`,
      // CR1201-COV: every topic named, and what the owner can do (the To-do's button opens the choices, ai#question-coverage)
      body: `Not measured yet: ${all}. Your panel holds ${c.panelSize} questions and each topic needs at least 2 to show a trend. Choose which topics to measure, or add questions: ${rec.raise_to} questions would cover ${names.length === 1 ? 'it' : 'them all'}${price ? ` (${price})` : ''}.`,
      short: `${plural(rec.not_measured.length, 'keyword')} not measured in AI answers`,
      message: '',
      ...(ctx.siteApi
        ? { accept: { label: `Add ${plural(n, 'question')}${price ? ` (${price})` : ''}`, change: { kind: 'call' as const, method: 'POST' as const, path: `${ctx.siteApi}/admin`, body: { action: 'monitors', monitors: { aiPromptsMax: rec.raise_to } } } } }
        : {}),
    };
    w.message = `${w.title}. ${w.body}`;
    return [w];
  },
};

/** AI-FOCUS: the two panel warnings as "Needs you" items on the Pipeline (the website's banner carries Accept and "Keep these questions"). */
export function aiPanelNeedsYou(warnings: readonly Warning[]): NeedsYouItem[] {
  return warnings
    .filter((w) => w.code === 'ai.panel_off_focus' || w.code === 'ai.ladder_not_measured')
    .map((w) => ({
      id: `ai_panel:${w.id}`,
      kind: 'ai_panel' as const,
      severity: w.tone === 'warning' ? ('warning' as const) : ('info' as const),
      title: w.title,
      detail: w.body,
      // CR1201-COV: a topic not covered opens the section that names it and its choices (the page scrolls there)
      action: w.code === 'ai.panel_off_focus' ? { label: 'Review your AI questions', page: 'ai' } : { label: 'Choose what to measure', page: `ai#${AI_COVERAGE_ANCHOR}` },
    }));
}

// ---------------- CR1201-COV: the AI visibility page's question coverage section ----------------

/** The id of the AI visibility page section the To-do opens (`ai#question-coverage`). */
export const AI_COVERAGE_ANCHOR = 'question-coverage';

export type AiCoverageKind = AiFocusTopic['source'];
export interface AiCoverageQuestion {
  promptId: string;
  prompt: string;
  /** a question the owner added or pinned */
  own: boolean;
  /** AI ranking measures progress on it until this date (YYYY-MM-DD); '' = not held */
  heldUntil: string;
}
export interface AiCoverageTopic {
  /** the topic's id in the owner's choice (ladder:<id>, page:<label>, service:<label>, keyword:<label>) */
  id: string;
  label: string;
  kind: AiCoverageKind;
  /** why it is a topic, in the customer's words */
  why: string;
  /** the questions asked about it now (verbatim) */
  questions: AiCoverageQuestion[];
  /** new questions the next weekly AI check writes for it */
  newQuestions: number;
  /** the owner chose to measure it */
  chosen: boolean;
  /** the owner chose not to measure it */
  skipped: boolean;
  /** questions of this topic the next weekly AI check stops asking, and why (review L4: shown, never hidden) */
  retiring: { promptId: string; prompt: string; reason: string }[];
}
/** "Measure <topic> instead of <donor>": the donor's questions that are replaced and what the next weekly check does. */
export interface AiCoverageSwap {
  donorId: string;
  donorLabel: string;
  donorWhy: string;
  /** the donor's questions that stop being asked (their history is kept) */
  replace: AiCoverageQuestion[];
  /** the donor's own (owner's) questions, which stay */
  keeps: number;
  /** new questions written about the topic */
  write: number;
  /** the topic is covered afterwards (2 or more questions) */
  covered: boolean;
  /** other topics that get a question from the room left */
  alsoWrites: { label: string; count: number }[];
  /** other questions the same plan stops asking (review H2: everything the choice changes is shown before it is made) */
  alsoRetires: { promptId: string; prompt: string; reason: string }[];
}
export interface AiCoverageGap extends AiCoverageTopic {
  /** questions it still needs to show a trend */
  need: number;
  /** the topics it can be measured instead of, best first */
  instead: AiCoverageSwap[];
  /** writing your own questions about it: how many, and the automatic questions that stop being asked to make room */
  own: { need: number; stopAsked: AiCoverageQuestion[] };
}
export interface AiCoverage {
  /** the panel size the client pays for (the stored setting, the brand question included) */
  panelSize: number;
  focusOff: boolean;
  covered: AiCoverageTopic[];
  gaps: AiCoverageGap[];
  /** topics not covered that the owner chose not to measure */
  leftOut: AiCoverageTopic[];
  /** questions about none of the website's topics (the owner's own, kept) */
  other: AiCoverageQuestion[];
  /** the bigger panel that covers every gap, with its price a month ('' when the price cannot be read) */
  addQuestions: { to: number; more: number; price: string } | null;
  /** the owner's choice as stored */
  pick: AiFocusPick;
}

const isLive = (p: AiFocusQuestion) => !['off', 'refused', 'retired', 'proposed'].includes(String(p.status || 'active').toLowerCase());
const heldUntilOf = (p: AiFocusQuestion, now: string) => { const t = Date.parse(String(p.core_until ?? '')); return Number.isFinite(t) && t > Date.parse(now) ? String(p.core_until).slice(0, 10) : ''; };

/** Why a topic is a topic, in the customer's words. */
export function aiTopicWhy(z: Pick<AiFocusTopic, 'source' | 'label' | 'state'> & { picked?: boolean }): string {
  const base = z.source === 'ladder' ? (z.state === 'paused' ? 'Your paused keyword ladder' : z.state === 'maintain' ? 'Your keyword ladder that reached its goal' : 'Your keyword ladder')
    : z.source === 'page' ? 'A page you published or we wrote for you' : z.source === 'service' ? 'A service you listed' : 'A keyword you track';
  return z.picked ? `${base}. You chose to measure it.` : `${base}.`;
}

/**
 * CR1201-COV: the question coverage view model, ONE builder for the server (GET .../ai/coverage) and the tests. The rule is the engine's kit
 * (AIF.reconcile with the owner's pick, AIF.instead), so the page shows what the next weekly AI check will do.
 */
export function aiQuestionCoverage(c: AiFocusContext, now = new Date().toISOString()): AiCoverage {
  const { focus, rec } = aiPanelFocus(c, now);
  const byId = new Map(focus.topics.map((z) => [z.id, z]));
  const topicOfQ = new Map(rec.topic_of.map((t) => [t.prompt_id, t.topic_id]));
  const retiring = new Set(rec.retire.map((r) => r.prompt_id));
  const live = c.questions.filter((p) => isLive(p) && p.kind !== 'brand' && !retiring.has(p.prompt_id));
  const qOf = (p: AiFocusQuestion): AiCoverageQuestion => ({ promptId: p.prompt_id, prompt: p.prompt, own: AIF.ownerQ(p), heldUntil: heldUntilOf(p, now) });
  const qsOf = (id: string) => live.filter((p) => topicOfQ.get(p.prompt_id) === id).map(qOf);
  const writes = (id: string) => rec.write.filter((w) => w.topic_id === id).reduce((t, w) => t + w.count, 0);
  const chosen = new Set(rec.chosen);
  const retiringOf = (id: string) => rec.retire.filter((r) => topicOfQ.get(r.prompt_id) === id).map((r) => ({ promptId: r.prompt_id, prompt: r.prompt, reason: r.reason }));
  const topicOf = (z: AiFocusTopic): AiCoverageTopic => ({ id: z.id, label: z.label, kind: z.source, why: aiTopicWhy(z), questions: qsOf(z.id), newQuestions: writes(z.id), chosen: chosen.has(z.id), skipped: !!z.skipped, retiring: retiringOf(z.id) });
  const gapIds = new Set(rec.not_measured.map((z) => z.id));
  const leftIds = new Set(rec.left_out.map((z) => z.id));
  const covered = focus.topics.filter((z) => !gapIds.has(z.id) && !leftIds.has(z.id)).map(topicOf).filter((t) => t.questions.length + t.newQuestions >= AIF.CFG.min_per_topic);
  const recIn = { stored: c.questions, focus, N: c.panelSize, now, full: c.full ?? true, weeks: c.weeks ?? 99, own_market: c.ownMarket ?? '', markets: c.markets ?? [], ladder_ids: c.ladders.map((l) => l.id) };
  const gaps: AiCoverageGap[] = rec.not_measured.map((g) => {
    const z = byId.get(g.id)!;
    const instead = AIF.instead(recIn, z.id).map((s): AiCoverageSwap => ({
      donorId: s.donor.id, donorLabel: s.donor.label, donorWhy: aiTopicWhy({ ...s.donor, picked: chosen.has(s.donor.id) }),
      replace: s.give.map((q0) => ({ promptId: q0.prompt_id, prompt: q0.prompt, own: false, heldUntil: q0.held_until })), keeps: s.keeps, write: s.write, covered: s.covered,
      alsoWrites: s.others.map((o) => ({ label: o.label, count: o.count })), alsoRetires: s.also_retire.map((r) => ({ promptId: r.prompt_id, prompt: r.prompt, reason: r.reason })) }));
    // your own questions about it: as many as it still needs, asked before the automatic ones; the plan they give (the kit's swap may retire
    // automatic questions of other topics; the panel size then decides which automatic questions are no longer asked)
    const need = Math.max(1, g.need);
    const extra: AiFocusQuestion[] = Array.from({ length: need }, (_, i) => ({ prompt_id: `__own_${i}`, prompt: z.label, kind: 'custom', source: 'custom', status: 'active', cluster: z.label, keyword: z.label }));
    const after = AIF.reconcile({ ...recIn, stored: [...c.questions, ...extra], raise: false });
    const gone = new Set(after.retire.map((r) => r.prompt_id));
    const rows = [...c.questions, ...extra].filter((p) => isLive(p) && !gone.has(p.prompt_id)).map((p) => ({ promptId: p.prompt_id, status: String(p.status || 'active'), source: String(p.source || ''), pinned: p.pinned === true || String(p.pinned) === 'true' }));
    const before = aiAskedSet(c.questions.filter(isLive).map((p) => ({ promptId: p.prompt_id, status: String(p.status || 'active'), source: String(p.source || ''), pinned: p.pinned === true || String(p.pinned) === 'true' })), c.panelSize).asked;
    const nowAsked = aiAskedSet(rows, c.panelSize).asked;
    const stopAsked = c.questions.filter((p) => before.has(p.prompt_id) && !nowAsked.has(p.prompt_id) && p.kind !== 'brand').map(qOf);
    return { ...topicOf(z), need: g.need, instead, own: { need, stopAsked } };
  });
  const leftOut = rec.left_out.map((g) => topicOf(byId.get(g.id)!));
  const other = live.filter((p) => !topicOfQ.get(p.prompt_id)).map(qOf);
  const more = rec.raise_to ? rec.raise_to - c.panelSize : 0;
  return {
    panelSize: c.panelSize,
    focusOff: c.focusMode === 'off',
    covered,
    gaps,
    leftOut,
    other,
    addQuestions: rec.raise_to && more > 0 ? { to: rec.raise_to, more, price: c.raisePrice ? c.raisePrice(rec.raise_to) : '' } : null,
    pick: AIF.pickOf(c.pick ?? ''),
  };
}

/** CR1201-COV: the owner's choice after one action on the section (the stored pick in, the new pick out; null = not a valid choice now). */
export function aiCoverageNextPick(cov: AiCoverage, a: { action: 'instead'; topic: string; donor: string } | { action: 'skip' | 'unskip' | 'unpick'; topic: string }): { pick: AiFocusPick; retire: string[] } | null {
  const P = { pick: [...cov.pick.pick], skip: [...cov.pick.skip] };
  const drop = (xs: string[], id: string) => xs.filter((x) => x !== id);
  if (a.action === 'instead') {
    const g = cov.gaps.find((x) => x.id === a.topic);
    const s = g?.instead.find((x) => x.donorId === a.donor);
    if (!g || !s) return null;
    return { pick: { pick: [...drop(drop(P.pick, a.topic), a.donor), a.topic].slice(-AIF.CFG.pick_max), skip: [...new Set([...drop(P.skip, a.topic), a.donor])].slice(-AIF.CFG.skip_max) }, retire: s.replace.map((q0) => q0.promptId) };
  }
  if (a.action === 'skip') {
    if (!cov.gaps.some((x) => x.id === a.topic)) return null;
    return { pick: { pick: drop(P.pick, a.topic), skip: [...new Set([...P.skip, a.topic])].slice(-AIF.CFG.skip_max) }, retire: [] };
  }
  if (a.action === 'unskip') { if (!P.skip.includes(a.topic)) return null; return { pick: { pick: P.pick, skip: drop(P.skip, a.topic) }, retire: [] }; }
  if (!P.pick.includes(a.topic)) return null;
  return { pick: { pick: drop(P.pick, a.topic), skip: P.skip }, retire: [] };
}

/** The engine's own test for a run of the month's full kind (AI Plan `isFull`): run_kind full / on_demand, or an older row with no run_kind
 *  that asked Gemini or Claude (the monthly engines) for real. */
export function aiRunIsFull(v: { run_kind?: unknown; engines_json?: unknown }): boolean {
  const k = String(v.run_kind ?? '');
  if (k === 'full' || k === 'on_demand') return true;
  if (k) return false;
  let e: Record<string, { asked?: unknown; carried?: unknown } | undefined> = {};
  try { const x = typeof v.engines_json === 'string' ? JSON.parse(v.engines_json || '{}') : v.engines_json; e = x && typeof x === 'object' ? (x as typeof e) : {}; } catch { e = {}; }
  return ['gemini', 'claude'].some((n) => { const r = e[n]; return !!r && Number(r.asked) > 0 && !r.carried; });
}

/**
 * CR1201-COV (review 2, N-L7): is the NEXT weekly AI check the month's full run? AI Plan's `full_due`: a cycle run takes its cycle's monthly
 * flag; otherwise no full run yet in the UTC month of the run itself. The month is the next run's (`nextAt`), never today's: on 30 Nov after a
 * November full run, a check on 1 Dec is full.
 */
export function aiNextCheckFull(o: { cycleMonthly?: boolean | null; nextAt?: string | null; now: string; runs: readonly { checked_at?: unknown; run_kind?: unknown; engines_json?: unknown }[] }): boolean {
  if (typeof o.cycleMonthly === 'boolean') return o.cycleMonthly;
  const at = Date.parse(String(o.nextAt || '')) > 0 ? new Date(String(o.nextAt)).toISOString() : new Date(o.now).toISOString();
  const month = at.slice(0, 7);
  return !o.runs.some((v) => { const t = Date.parse(String(v.checked_at ?? '')); return t > 0 && new Date(t).toISOString().slice(0, 7) === month && aiRunIsFull(v); });
}
