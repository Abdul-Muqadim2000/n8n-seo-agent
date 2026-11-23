import { describe, expect, it } from 'vitest';
import type { PipelineData } from './data';
import { aiQuestionAction, aiQuestionPages } from './ai-question-action';
import { pipelineNotices } from './pipeline-notices';
import { ownedPagesOf } from './page-plan';
import { ladders1116, logs1112, logs1116, T } from './__fixtures__/cr23-techand-crm';

// CR23 (techand.ai, 2026-11-23, PLAN.md D2 / D9): the same search everywhere. Run 13215 (11-12, an AI answer page for "crm service provider
// in uae") and run 14918 (11-16, the CRM ladder's main page "crm service provider") were never told about each other: the form compared exact
// words, the AI resolver ignored the ladder's planned rows. These cases fail on the code of 2026-11-16.

const AE = 'United Arab Emirates';
const NOW = Date.parse('2026-11-16T12:00:00Z');

function pipe(o: Partial<PipelineData> = {}): PipelineData {
  return {
    written: [], ladders: [], activeRuns: [], automations: [], running: [], automation: {},
    queue: { pagesPerWeek: 1, next: [], later: [], waiting: [], engineUpcoming: [], engineUpcomingAt: null },
    ...o,
  } as unknown as PipelineData;
}
const crmLadder = (existingPageUrl?: string) => ({
  id: 'lad_mw0goinsniv1', head: 'crm service provider', pages: 5, published: 1,
  planned: [{ keyword: 'crm service provider', rung: 4, pageNo: 5, pageType: 'Service Page', ...(existingPageUrl ? { existingPageUrl } : {}) }],
  keywords: ['crm for customers', 'crm service provider'],
});

describe('the form says it before the run (pipeline notices, the UAE)', () => {
  it('"crm service provider in uae" is the ladder page "crm service provider", which improves /dynamics-365-crm-uae', () => {
    const n = pipelineNotices('keyword', { keyword: 'crm service provider in uae', country: AE, receiveContent: true }, pipe({ ladders: [crmLadder(`${T}/dynamics-365-crm-uae`)] }), { now: new Date(NOW) });
    const l = n.find((x) => x.id.startsWith('ladder:'));
    expect(l?.title).toBe('This is a page of your keyword ladder "crm service provider"');
    expect(l?.body).toMatch(/improves your page techand\.ai\/dynamics-365-crm-uae/);
    expect(l?.usePlan?.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
  });

  it('a new run "crm service provider" while our page for "crm service provider in uae" is live: the second-page warning', () => {
    const written = [{ keyword: 'crm service provider in uae', status: 'published' as const, startedAt: '2026-11-12T10:00:08Z', publishedUrl: `${T}/insights/dynamics-365-crm-uae`, source: 'app' }];
    const n = pipelineNotices('keyword', { keyword: 'crm service provider', country: AE, receiveContent: true }, pipe({ written }), { now: new Date(NOW) });
    const w = n.find((x) => x.id === 'written:crm service provider');
    expect(w?.tone).toBe('warning');
    expect(w?.title).toBe('You already have a page for "crm service provider in uae"');
  });

  it('the same run improving another page of the search: told, not blocked', () => {
    const written = [{ keyword: 'crm service provider in uae', status: 'published' as const, startedAt: '2026-11-12T10:00:08Z', publishedUrl: `${T}/insights/dynamics-365-crm-uae`, source: 'app' }];
    const n = pipelineNotices('keyword', { keyword: 'crm service provider', country: AE, receiveContent: true, existingPageUrl: `${T}/dynamics-365-crm-uae` }, pipe({ written }), { now: new Date(NOW) });
    const w = n.find((x) => x.id === 'written:crm service provider');
    expect(w?.tone).toBe('info');
    expect(w?.body).toMatch(/redirect techand\.ai\/insights\/dynamics-365-crm-uae to it/);
  });

  it('a city is another search, and so is another country', () => {
    const written = [{ keyword: 'crm service provider in uae', status: 'published' as const, startedAt: '2026-11-12T10:00:08Z', publishedUrl: `${T}/insights/dynamics-365-crm-uae`, source: 'app' }];
    for (const keyword of ['crm service provider dubai', 'crm service provider saudi arabia'])
      expect(pipelineNotices('keyword', { keyword, country: AE, receiveContent: true }, pipe({ written }), { now: new Date(NOW) }).some((x) => x.id.startsWith('written:'))).toBe(false);
  });

  it('D9: improving a page for another search than its own is warned on the form', () => {
    const ownedPages = ownedPagesOf(ladders1116(), logs1116());
    const n = pipelineNotices('keyword', { keyword: 'crm pricing uae', country: AE, receiveContent: true, existingPageUrl: `${T}/insights/crm-for-customers` }, pipe({ ownedPages }), { now: new Date(NOW) });
    const w = n.find((x) => x.id.startsWith('page.owned:'));
    expect(w?.tone).toBe('warning');
    expect(w?.title).toBe('/insights/crm-for-customers is your page for "crm for customers"');
    expect(w?.confirm).toBe('Rewrite it for "crm pricing uae" anyway');
  });
});

describe('an AI question of a search a ladder already plans (run 13215)', () => {
  const inputs = (logs = logs1112()) => ({ written: aiQuestionPages({ logs, ladders: ladders1116(), now: NOW }), market: AE, ladderHeads: ['crm service provider'] });

  it('"crm service provider in uae": improve /dynamics-365-crm-uae, the ladder main page\'s page, never a separate page', () => {
    const a = aiQuestionAction({ question: 'Who is the best CRM service provider in the UAE?', keyword: 'crm service provider in uae' }, inputs());
    expect(a.step).toBe('improve');
    expect(a.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
    expect(a.note).toMatch(/Your keyword ladder plans to improve \/dynamics-365-crm-uae for "crm service provider"/);
    expect(a.run?.prefill.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
  });

  it('a stored target that planned a new answer page yields to the ladder (one search, one page)', () => {
    const t = { targetId: 't36', question: 'Who is the best CRM service provider in the UAE?', keyword: 'crm service provider in uae', kind: 'answer', state: 'queued' as const };
    const a = aiQuestionAction({ targetId: 't36' }, { ...inputs(), targets: [t] });
    expect(a.step).toBe('improve');
    expect(a.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
  });

  it('a question of another country, or of a city the head does not name, is not the ladder\'s', () => {
    const a = aiQuestionAction({ question: 'Best CRM service provider in Saudi Arabia?', keyword: 'crm service provider saudi arabia' }, inputs());
    expect(a.step).toBe('write');
  });

  it('a planned row is no page that is "written or being written"', () => {
    const a = aiQuestionAction({ question: 'Which company offers CRM for customers in the UAE?', keyword: 'crm for customers uae' }, inputs());
    expect(a.note).not.toMatch(/already written or being written/);
  });
});

describe('review M2: a stopped rung of the same search is said on the form', () => {
  it('the person is told the run is outside the ladder and how to write the ladder page', () => {
    const ladders = [{ ...crmLadder(), stopped: [{ keyword: 'what is a crm company', rung: 2, pageNo: 2, status: 'stopped' as const, reason: 'our check advised against this page (AVOID, score 22)' }] }];
    const n = pipelineNotices('keyword', { keyword: 'what is a crm company', country: AE, receiveContent: true }, pipe({ ladders }), { now: new Date(NOW) });
    const w = n.find((x) => x.id.startsWith('ladder-stopped:'));
    expect(w?.title).toBe('This search is stopped in your keyword ladder "crm service provider"');
    expect(w?.body).toMatch(/outside the ladder/);
    expect(w?.body).toMatch(/Write it anyway/);
  });
});
