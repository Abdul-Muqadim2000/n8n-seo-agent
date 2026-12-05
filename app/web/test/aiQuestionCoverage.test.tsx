import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { AI_COVERAGE_ANCHOR, aiPanelNeedsYou, aiQuestionCoverage, consistencyWarnings, type AiFocusContext } from '@seo/shared';
import { CoverageSection, coverageView, openCoverageAnchor, whenText, type AiCoverageView } from '@/pages/site/_components/ai-question-coverage';
import { paths } from '@/lib/paths';

// CR1201-COV (client report 2026-12-01, issue 3): the Pipeline To-do "Your AI questions do not cover ..." had a "See your AI questions" button to
// the top of the AI page, where nothing named a topic or a question to replace. Its button now opens the section `question-coverage`, which
// names every topic with its questions and, for each topic not covered, what replaces what. Production's panel (anonymised fixture).
const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures_cr1201_cov.json'), 'utf8'));
const ctx = (): AiFocusContext => {
  const set = new Map<string, { status: string; priority: number; created_at: string; chosen_by: string }>(FX.settings.map((s: { ladder_id: string }) => [s.ladder_id, s]));
  const by = new Map<string, { id: string; head: string; status: string; createdAt: string; rungs: string[]; priority?: number }>();
  for (const r of FX.ladders as { ladder_id: string; head_keyword: string; rung: number; keyword: string }[]) {
    const s = set.get(r.ladder_id);
    const l = by.get(r.ladder_id) ?? { id: r.ladder_id, head: r.head_keyword, status: s?.status ?? 'active', createdAt: s?.created_at ?? '', rungs: [], priority: s?.priority };
    if (Number(r.rung) !== 4) l.rungs.push(r.keyword);
    by.set(r.ladder_id, l);
  }
  return { panelSize: 10, iso: 'AE', ownMarket: 'AE-en', ladders: [...by.values()], pages: FX.content_log.filter((r: { status: string }) => r.status === 'published').map((r: { keyword: string; status: string; published_at: string }) => ({ keyword: r.keyword, status: r.status, at: r.published_at })),
    services: FX.services, keywords: [], questions: FX.prompts, raisePrice: (to) => `about ${(to - 10) * 20} more credits a month` };
};
const view: AiCoverageView = { ...aiQuestionCoverage(ctx(), FX.now), nextCheck: '2026-12-03T06:00:00.000Z' };
const text = (h: string) => h.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const render = (isAdmin: boolean) => renderToString(<MemoryRouter><CoverageSection d={view} isAdmin={isAdmin} busy={false} onAct={() => undefined} onAddOwn={() => undefined} onRaise={() => undefined} /></MemoryRouter>);

describe('the To-do opens the section', () => {
  it('its button links to the AI page at #question-coverage', () => {
    const w = consistencyWarnings('site_standing', {}, { site: { domain: 'example-co.com', country: 'United Arab Emirates' }, siteApi: '/api/orgs/o/sites/s', aiFocus: ctx() }).filter((x) => x.code === 'ai.ladder_not_measured');
    const it0 = aiPanelNeedsYou(w)[0];
    expect(it0.action).toEqual({ label: 'Choose what to measure', page: 'ai#question-coverage' });
    expect(paths.site('o', 's', it0.action!.page!)).toBe('/o/o/sites/s/ai#question-coverage');
  });
  it('the page scrolls to the section and moves the focus to its heading (only for that hash)', () => {
    const scrolled: unknown[] = []; const focused: unknown[] = [];
    const el = { scrollIntoView: (o: unknown) => scrolled.push(o) };
    const doc = { getElementById: vi.fn((id: string) => (id === AI_COVERAGE_ANCHOR ? el : null)) } as unknown as Document;
    const heading = { focus: (o?: FocusOptions) => void focused.push(o) };
    expect(openCoverageAnchor('#question-coverage', doc, heading)).toBe(true);
    expect(scrolled).toEqual([{ block: 'start' }]);
    expect(focused).toEqual([{ preventScroll: true }]);
    expect(openCoverageAnchor('#answers', doc, heading)).toBe(false);
    expect(openCoverageAnchor('#question-coverage', { getElementById: () => null } as unknown as Document, heading)).toBe(false);
  });
});

describe('the section', () => {
  it('carries the anchor id and names every topic not covered, the questions covering the others, and when a change applies', () => {
    const h = render(true);
    expect(h).toContain(`id="${AI_COVERAGE_ANCHOR}"`);
    const t = text(h);
    expect(t).toContain('Topics your AI questions cover');
    expect(t).toContain('Not covered yet (5)');
    for (const g of view.gaps) expect(t).toContain(`"${g.label}"`);
    expect(t).toContain('Covered now (4)');
    expect(t).toContain('Who are the top agentic AI development companies in the UAE for building autonomous business agents?');
    expect(t).toContain('A change here applies at the next weekly AI check (');
    expect(t).toContain('trends restart only for the topics that change');
  });
  it('an admin sees the choices: instead of another topic, their own questions, leave it out, and the bigger panel with its price', () => {
    const t = text(render(true));
    expect(t).toContain('Instead of "engagement models"');
    expect(t).toContain('Write your own questions about it');
    expect(t).toContain('Do not measure this topic');
    expect(t).toContain('Add 16 questions (about 320 more credits a month)');
  });
  it('a viewer sees the topics and questions, no button that changes them', () => {
    const t = text(render(false));
    expect(t).toContain('"open edx customization services"');
    expect(t).not.toContain('Instead of');
    expect(t).not.toContain('Do not measure this topic');
  });
  it('review L4: a question the next check stops asking is shown under its topic, never hidden', () => {
    const t0 = view.covered[0];
    const v2: AiCoverageView = { ...view, covered: [{ ...t0, retiring: [{ promptId: 'x1', prompt: 'Which partner keeps our old reports running?', reason: 'a won keyword ladder keeps two questions' }] }, ...view.covered.slice(1)] };
    const t = text(renderToString(<MemoryRouter><CoverageSection d={v2} isAdmin busy={false} onAct={() => undefined} onAddOwn={() => undefined} onRaise={() => undefined} /></MemoryRouter>));
    expect(t).toContain('stops asking (their history is kept): - Which partner keeps our old reports running?');
  });
  it('review M5: a topic left out by the owner is listed with "Measure it again"', () => {
    const t0 = view.covered[0];
    const v2: AiCoverageView = { ...view, leftOut: [{ ...t0, id: 'service:automation', label: 'automation', kind: 'service', skipped: true, questions: [] }] };
    const t = text(renderToString(<MemoryRouter><CoverageSection d={v2} isAdmin busy={false} onAct={() => undefined} onAddOwn={() => undefined} onRaise={() => undefined} /></MemoryRouter>));
    expect(t).toContain('Left out by you (1)');
    expect(t).toContain('Measure it again');
  });
  it('review 2 N-L8: a server that leaves the new lists out (retiring, alsoRetires, ...) still renders the section', () => {
    const old = JSON.parse(JSON.stringify(view)) as Record<string, unknown> & { covered: Record<string, unknown>[]; gaps: Record<string, unknown>[] };
    for (const t of old.covered) delete t.retiring;
    for (const g of old.gaps) { delete g.retiring; for (const s of g.instead as Record<string, unknown>[]) { delete s.alsoRetires; delete s.alsoWrites; } delete g.own; }
    delete old.leftOut; delete old.other; delete old.pick;
    const d = coverageView(old as never)!;
    const t = text(renderToString(<MemoryRouter><CoverageSection d={d} isAdmin busy={false} onAct={() => undefined} onAddOwn={() => undefined} onRaise={() => undefined} /></MemoryRouter>));
    expect(t).toContain('Not covered yet (5)');
    expect(t).toContain('Instead of "engagement models"');
    expect(coverageView({ panelSize: 10 } as never)).toMatchObject({ covered: [], gaps: [], leftOut: [], other: [], pick: { pick: [], skip: [] }, addQuestions: null });
    expect(coverageView(null)).toBeNull();
  });
  it('the next weekly check by date, or in words when the schedule does not know it', () => {
    expect(whenText('')).toBe('the next weekly AI check');
    expect(whenText('2026-12-03T06:00:00Z')).toMatch(/^the next weekly AI check \(.+\)$/);
  });
  it('no customer text carries an id, a table or an engine name, and no em dash, curly quote or ellipsis', () => {
    const t = text(render(true));
    expect(t).not.toMatch(/ladder:|page:|service:|seo_|AIF|core_until|[—‘’“”…]/);
  });
});
