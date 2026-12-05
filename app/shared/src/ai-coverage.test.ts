import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AI_COVERAGE_ANCHOR, aiCoverageNextPick, aiNextCheckFull, aiPanelNeedsYou, aiQuestionCoverage, aiRunIsFull, type AiFocusContext, type AiFocusQuestion } from './ai-focus';
import { consistencyWarnings } from './consistency';

// CR1201-COV (client report 2026-12-01, issue 3): the Pipeline To-do "Your AI questions do not cover "agentic ai development in uae" and "open
// edx customization services" and 4 more yet" opened the AI page, where nothing named a topic, its questions or what to replace. The panel is
// production's (n8n/seo-agent/harness/fixtures_cr1201_cov.json: 10 questions, every active one held by AI ranking; brand, domain, ids
// anonymised), built the way the server builds it (services/aiFocus.ts aiFocusCtx).
const here = dirname(fileURLToPath(import.meta.url));
interface Fx { now: string; N: number; iso: string; own_market: string; services: string[]; prompts: AiFocusQuestion[]; ladders: { ladder_id: string; head_keyword: string; rung: number; keyword: string; start_date: string }[];
  settings: { ladder_id: string; status: string; priority: number; chosen_by: string; created_at: string }[]; content_log: { keyword: string; status: string; published_at: string; started_at: string }[] }
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures_cr1201_cov.json'), 'utf8')) as Fx;
const NOW = FX.now;
const ctxOf = (over: Partial<AiFocusContext> = {}, withPriority = true): AiFocusContext => {
  const set = new Map(FX.settings.map((s) => [s.ladder_id, s]));
  const by = new Map<string, { id: string; head: string; status: string; chosenBy: string; createdAt: string; rungs: string[]; priority?: number }>();
  for (const r of FX.ladders) {
    const s = set.get(r.ladder_id);
    const l = by.get(r.ladder_id) ?? { id: r.ladder_id, head: r.head_keyword, status: s?.status || 'active', chosenBy: s?.chosen_by || '', createdAt: s?.created_at || r.start_date, rungs: [], ...(withPriority && s?.priority ? { priority: s.priority } : {}) };
    if (Number(r.rung) !== 4 && r.keyword) l.rungs.push(r.keyword);
    by.set(r.ladder_id, l);
  }
  return {
    panelSize: FX.N, iso: FX.iso, ownMarket: FX.own_market, ladders: [...by.values()],
    pages: FX.content_log.filter((r) => ['written', 'published'].includes(r.status)).map((r) => ({ keyword: r.keyword, status: r.status, at: r.published_at || r.started_at })),
    services: FX.services, keywords: [], questions: FX.prompts, raisePrice: (to) => `about ${(to - FX.N) * 20} more credits a month`, ...over,
  };
};
const warning = (c: AiFocusContext) => consistencyWarnings('site_standing', {}, { site: { domain: 'example-co.com', country: 'United Arab Emirates' }, siteApi: '/api/orgs/o/sites/s', aiFocus: c }).find((w) => w.code === 'ai.ladder_not_measured');
const OPENEDX = 'page:open edx customization services', ENG = 'page:engagement models';

describe('the To-do on the production panel', () => {
  it('names only the topics with fewer than 2 questions (today it named the keyword ladder that holds 2), every one of them, and what the owner can do', () => {
    const w = warning(ctxOf());
    expect(w).toBeTruthy();
    expect(w!.title).not.toContain('agentic ai development in uae');
    expect(w!.title).toBe('Your AI questions do not cover "software development in dubai" and "strategic consulting & transformation" and 3 more yet');
    expect(w!.body).toBe('Not measured yet: "software development in dubai", "strategic consulting & transformation", "banking & financial services technology", "governed vs autonomous ai agents" and "open edx customization services". Your panel holds 10 questions and each topic needs at least 2 to show a trend. Choose which topics to measure, or add questions: 26 questions would cover them all (about 320 more credits a month).');
    expect(w!.accept?.change).toEqual({ kind: 'call', method: 'POST', path: '/api/orgs/o/sites/s/admin', body: { action: 'monitors', monitors: { aiPromptsMax: 26 } } });
    for (const s of [w!.title, w!.body]) expect(s).not.toMatch(/[—‘’“”…]/);
  });
  it('the ladder priority is read like the engine reads it (without it the app ranked the ladder last)', () => {
    // the same panel without the ladder priorities: the engine's order is lost, but the To-do still names only topics with < 2 questions
    expect(warning(ctxOf({}, false))!.title).not.toContain('agentic ai development in uae');
  });
  it('its button opens the section that names the topics and their choices', () => {
    const items = aiPanelNeedsYou([warning(ctxOf())!]);
    expect(items[0].action).toEqual({ label: 'Choose what to measure', page: `ai#${AI_COVERAGE_ANCHOR}` });
    expect(AI_COVERAGE_ANCHOR).toBe('question-coverage');
  });
});

describe('the coverage section (aiQuestionCoverage)', () => {
  const cov = aiQuestionCoverage(ctxOf(), NOW);
  it('lists the topics covered now with their questions, verbatim', () => {
    const agentic = cov.covered.find((t) => t.label === 'agentic ai development in uae');
    expect(agentic).toMatchObject({ kind: 'ladder', why: 'Your keyword ladder.' });
    expect(agentic!.questions.map((q) => q.prompt)).toEqual(FX.prompts.filter((p) => p.status === 'active' && p.focus_topic === 'agentic ai development in uae').map((p) => p.prompt));
    expect(cov.covered.map((t) => t.label).sort()).toEqual(['agentic ai development in uae', 'ai in industrial automation', 'custom ai solutions uae', 'engagement models']);
    expect(cov.covered.flatMap((t) => t.questions).some((q) => /What is Example Co/.test(q.prompt))).toBe(false);   // the brand question is not a topic's
  });
  it('lists each topic not covered with the questions it would replace (verbatim, held by AI ranking said), never the brand question', () => {
    expect(cov.gaps.map((g) => g.label)).toEqual(['software development in dubai', 'strategic consulting & transformation', 'banking & financial services technology', 'governed vs autonomous ai agents', 'open edx customization services']);
    const g = cov.gaps.find((x) => x.id === OPENEDX)!;
    expect(g).toMatchObject({ kind: 'page', need: 2, questions: [] });
    // over its share first (engagement models holds 2 with no room in the quota, the automation page 3 for 2), the keyword ladder last
    expect(g.instead.map((s) => s.donorLabel)).toEqual(['engagement models', 'ai in industrial automation', 'custom ai solutions uae', 'agentic ai development in uae']);
    const eng = g.instead.find((s) => s.donorId === ENG)!;
    expect(eng).toMatchObject({ write: 2, covered: true, keeps: 0, alsoWrites: [] });
    expect(eng.replace.map((q) => q.prompt)).toEqual(FX.prompts.filter((p) => p.status === 'active' && p.focus_topic === 'engagement models').map((p) => p.prompt));
    expect(eng.replace.every((q) => q.heldUntil === '2027-01-01')).toBe(true);
    expect(cov.addQuestions).toEqual({ to: 26, more: 16, price: 'about 320 more credits a month' });
  });
  it('writing your own questions: how many, and which automatic questions stop being asked to stay within the panel', () => {
    const g = cov.gaps.find((x) => x.id === OPENEDX)!;
    expect(g.own.need).toBe(2);
    expect(g.own.stopAsked).toHaveLength(2);
    expect(g.own.stopAsked.every((q) => !q.own)).toBe(true);
  });
  it('the owner\'s choice: "measure open edx instead of engagement models" stores the pick and retires exactly the questions the section showed', () => {
    const next = aiCoverageNextPick(cov, { action: 'instead', topic: OPENEDX, donor: ENG })!;
    expect(next.pick).toEqual({ pick: [OPENEDX], skip: [ENG] });
    expect(next.retire).toEqual(cov.gaps.find((x) => x.id === OPENEDX)!.instead.find((s) => s.donorId === ENG)!.replace.map((q) => q.promptId));
    // the page right after the choice (the same kit + the stored pick): covered with 2 new questions at the next weekly check, the donor left out
    const after = aiQuestionCoverage(ctxOf({ pick: JSON.stringify(next.pick), questions: FX.prompts.map((p) => (next.retire.includes(p.prompt_id) ? { ...p, status: 'retired' } : p)) }), NOW);
    expect(after.covered.find((t) => t.id === OPENEDX)).toMatchObject({ chosen: true, newQuestions: 2 });
    expect(after.leftOut.map((t) => t.id)).toEqual([ENG]);
    expect(after.gaps.map((g) => g.id)).not.toContain(OPENEDX);
    expect(warning(ctxOf({ pick: JSON.stringify(next.pick), questions: FX.prompts.map((p) => (next.retire.includes(p.prompt_id) ? { ...p, status: 'retired' } : p)) }))!.body).not.toContain('open edx');
    // undo: stop choosing it, measure the donor again
    expect(aiCoverageNextPick(after, { action: 'unpick', topic: OPENEDX })).toEqual({ pick: { pick: [], skip: [ENG] }, retire: [] });
    expect(aiCoverageNextPick(after, { action: 'unskip', topic: ENG })).toEqual({ pick: { pick: [OPENEDX], skip: [] }, retire: [] });
  });
  it('leave a topic out: the To-do no longer names it; a choice the page no longer offers is refused', () => {
    const next = aiCoverageNextPick(cov, { action: 'skip', topic: OPENEDX })!;
    expect(next).toEqual({ pick: { pick: [], skip: [OPENEDX] }, retire: [] });
    expect(warning(ctxOf({ pick: JSON.stringify(next.pick) }))!.body).not.toContain('open edx');
    expect(aiCoverageNextPick(cov, { action: 'instead', topic: OPENEDX, donor: 'page:not a topic' })).toBeNull();
    expect(aiCoverageNextPick(cov, { action: 'skip', topic: 'page:engagement models' })).toBeNull();   // covered: nothing to leave out
  });
  it('no customer text carries an id, a table or an engine name', () => {
    const text = JSON.stringify([cov.covered.map((t) => t.why), cov.gaps.map((g) => g.why)]);
    expect(text).not.toMatch(/ladder:|page:|service:|seo_|AIF|core_until|[—‘’“”…]/);
  });
});

describe('review round (2026-12-02, REVIEW.md H2 / M5 / L4)', () => {
  // the service "automation" holds 2 automatic questions (the reviewer's t5 case), no AI ranking holds
  const free = FX.prompts.map((p) => { const q0 = { ...p } as AiFocusQuestion & { core_until?: string }; delete q0.core_until; return q0; })
    .map((p) => (p.prompt_id === 'q26' || p.prompt_id === 'q27' ? { ...p, prompt: `Which company offers business process automation in the UAE ${p.prompt_id}?`, cluster: 'automation', keyword: 'automation', topic: 'automation', focus_topic: 'automation', focus_source: 'service' } : p));
  const AUTO = 'service:automation', IND = 'page:ai in industrial automation';
  it('H2: "instead of automation" changes only the service; the page about industrial automation keeps its questions and is never left out', () => {
    const cov = aiQuestionCoverage(ctxOf({ questions: free }), NOW);
    const way = cov.gaps.find((g) => g.id === OPENEDX)!.instead.find((s) => s.donorId === AUTO)!;
    expect(way.replace.map((q) => q.promptId).sort()).toEqual(['q26', 'q27']);
    const next = aiCoverageNextPick(cov, { action: 'instead', topic: OPENEDX, donor: AUTO })!;
    const after = aiQuestionCoverage(ctxOf({ pick: JSON.stringify(next.pick), questions: free.map((p) => (next.retire.includes(p.prompt_id) ? { ...p, status: 'retired' } : p)) }), NOW);
    expect(after.covered.find((t) => t.id === IND)?.questions).toHaveLength(3);
    expect(after.covered.find((t) => t.id === IND)?.skipped).toBe(false);
    // M5: the service is listed as left out (with its undo) and the undo is a valid choice
    expect(after.leftOut.map((t) => t.id)).toEqual([AUTO]);
    expect(aiCoverageNextPick(after, { action: 'unskip', topic: AUTO })).toEqual({ pick: { pick: [OPENEDX], skip: [] }, retire: [] });
  });
  it('L4: the preview is the next weekly run\'s own plan (not the month\'s review) and shows the questions it stops asking', () => {
    // a keyword ladder that reached its goal keeps 2 questions; its third retires on the month's full run only (the engine's rule)
    const won: AiFocusContext = { panelSize: 10, iso: 'GB', ownMarket: 'GB-en', ladders: [{ id: 'lad_w', head: 'payroll outsourcing london', status: 'won', createdAt: '2026-08-01T00:00:00Z' }], services: [], keywords: [],
      questions: [{ prompt_id: 'b', prompt: 'What is Multi?', kind: 'brand', source: 'auto', status: 'active', market: 'GB-en' }, ...[0, 1, 2].map((i) => ({ prompt_id: `w${i}`, prompt: `Who offers payroll outsourcing in London ${i}?`, kind: 'recommend', source: 'auto', status: 'active', keyword: 'payroll outsourcing london', cluster: 'payroll outsourcing london', market: 'GB-en', created_at: `2026-08-0${i + 1}T00:00:00Z` }))] };
    const retiringOf = (c: AiFocusContext) => aiQuestionCoverage(c, NOW).covered.flatMap((t) => t.retiring.map((r) => r.promptId));
    expect(retiringOf({ ...won, full: false, weeks: 8 })).toEqual([]);   // the next weekly check keeps asking all three
    expect(retiringOf({ ...won, full: true, weeks: 8 })).toEqual(['w2']);   // the month's full run retires the newest one, and the page says so
    const weekly = aiQuestionCoverage(ctxOf({ full: false, weeks: 8 }), NOW);
    // nothing is hidden: a question the plan retires is listed under its topic as "stops asking", never dropped from the page
    const all = (c: typeof weekly) => [...c.covered, ...c.gaps, ...c.leftOut].flatMap((t) => [...t.questions, ...t.retiring].map((q) => q.promptId));
    const liveIds = FX.prompts.filter((p) => p.status === 'active' && p.kind !== 'brand').map((p) => p.prompt_id).sort();
    expect([...new Set([...all(weekly), ...weekly.other.map((q) => q.promptId)])].sort()).toEqual(liveIds);
  });
});

describe('review 2 (N-L7): is the next weekly check the month\'s full run? (AI Plan full_due, at the month boundary in UTC)', () => {
  const novFull = [{ checked_at: '2026-11-02T07:10:00Z', run_kind: 'full' }, { checked_at: '2026-11-23T07:10:00Z', run_kind: 'weekly' }];
  it('a check at 00:01 on the 1st is the new month\'s full run, even when the preview is made at 23:59 on the last day', () => {
    expect(aiNextCheckFull({ now: '2026-11-30T23:59:00Z', nextAt: '2026-12-01T00:01:00Z', runs: novFull })).toBe(true);
  });
  it('a check still inside the month that had its full run is not', () => {
    expect(aiNextCheckFull({ now: '2026-11-30T23:58:00Z', nextAt: '2026-11-30T23:59:00Z', runs: novFull })).toBe(false);
    expect(aiNextCheckFull({ now: '2026-12-01T00:01:00Z', nextAt: '2026-12-01T00:02:00Z', runs: [...novFull, { checked_at: '2026-12-01T00:01:00Z', run_kind: 'full' }] })).toBe(false);
  });
  it('the cycle\'s own monthly flag wins; an older row with no run kind counts as full when it really asked Gemini or Claude', () => {
    expect(aiNextCheckFull({ cycleMonthly: false, now: '2026-11-30T23:59:00Z', nextAt: '2026-12-01T00:01:00Z', runs: novFull })).toBe(false);
    expect(aiRunIsFull({ run_kind: '', engines_json: JSON.stringify({ claude: { asked: 9 } }) })).toBe(true);
    expect(aiRunIsFull({ run_kind: '', engines_json: JSON.stringify({ claude: { asked: 9, carried: true } }) })).toBe(false);
    expect(aiNextCheckFull({ now: '2026-12-01T00:01:00Z', runs: [{ checked_at: '2026-12-01T00:00:30Z', engines_json: JSON.stringify({ gemini: { asked: 3 } }) }] })).toBe(false);
  });
});
