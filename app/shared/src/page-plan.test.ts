import { describe, expect, it } from 'vitest';
import { ownedByOtherSearch, ownedPagesOf, pageOwnedId, type PagePlanInput, applyPagePlan, assertPagePlan, pageNewInsteadId, pagePlanOf, PagePlanError, resolvePagePlan, rungFor, sameSearchIn } from './page-plan';
import { ladders1116, logs1112, logs1116, pages1116, ROW50_PLANNED, T, lad, log, page } from './__fixtures__/cr23-techand-crm';

// CR23 (techand.ai, 2026-11-23): the ladder page's panel said "Improves an existing page" (/dynamics-365-crm-uae) and its Write now sent a NEW
// page; four rules of "the same search" gave three answers. ONE plan now (PLAN.md D1-D3), the engine's SP kit on the app's rows.

const AE = 'United Arab Emirates';
const src = (o: Partial<{ logs: ReturnType<typeof logs1116>; ladders: ReturnType<typeof ladders1116>; pages: ReturnType<typeof pages1116> }> = {}) => ({
  ladders: o.ladders ?? ladders1116(),
  logs: o.logs ?? logs1116(),
  pages: o.pages ?? pages1116(),
  market: AE,
  home: T,
  now: Date.parse('2026-11-16T12:19:00Z'),
});

describe('D2: the same search in the website\'s own market', () => {
  it('drops the words naming the market\'s own country, keeps cities and other countries apart', () => {
    expect(sameSearchIn('crm service provider', 'crm service provider in uae', AE)).toBe(true);
    expect(sameSearchIn('crm service provider', 'crm service provider uae', 'AE')).toBe(true);
    expect(sameSearchIn('crm service provider', 'crm service provider in the united arab emirates', 'AE')).toBe(true);
    expect(sameSearchIn('crm service provider', 'crm service provider dubai', 'AE')).toBe(false);
    expect(sameSearchIn('crm service provider', 'crm service provider in saudi arabia', 'AE')).toBe(false);
    expect(sameSearchIn('erp dubai', 'erp abu dhabi', 'AE')).toBe(false);
    // a website in the UK keeps "uae" as a word of the search
    expect(sameSearchIn('crm service provider', 'crm service provider uae', 'GB')).toBe(false);
    // plurals and joining words, as before
    expect(sameSearchIn('crm service providers', 'crm service provider', 'AE')).toBe(true);
  });
});

describe('rungFor: the ladder row a page run is for', () => {
  it('the caller\'s ladder and keyword; a typed keyword of the same search finds the rung (any market wording)', () => {
    const rows = ladders1116();
    expect(rungFor({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4 } }, rows, AE)?.id).toBe(50);
    expect(rungFor({ keyword: 'crm service provider' }, rows, AE)?.id).toBe(50);
    expect(rungFor({ keyword: 'crm service provider in uae' }, rows, AE)?.id).toBe(50);
    expect(rungFor({ keyword: 'crm service provider dubai' }, rows, AE)).toBeNull();
  });
  it('a set-aside or merged rung, and an archived ladder, own no search; a stopped or failed rung still does', () => {
    const rows = ladders1116();
    expect(rungFor({ keyword: 'crm service module' }, rows, AE)).toBeNull();
    expect(rungFor({ keyword: 'what is a crm company' }, rows, AE)?.id).toBe(47);
    expect(rungFor({ keyword: 'crm service provider' }, rows, AE, new Set(['lad_mw0goinsniv1']))).toBeNull();
  });
});

describe('the techand case: the ladder main page improves /dynamics-365-crm-uae (fails on the code of 2026-11-16)', () => {
  it('Write now on rung 4 (run 14918): improve the live service page at its own address', () => {
    const input = { keyword: 'crm service provider', existingPageUrl: '', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 } };
    const r = resolvePagePlan(input, src());
    expect(r.plan.action).toBe('improve');
    expect(r.input.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
    expect(r.body).toEqual({ existing_page_url: `${T}/dynamics-365-crm-uae`, ladder_target_url: `${T}/dynamics-365-crm-uae` });
    expect(r.warnings).toEqual([]);
    // the other pages of the search are named for consolidation: our 11-12 guide and the "-2" copy
    expect(r.plan.consolidate).toEqual(
      expect.arrayContaining([
        { from: `${T}/insights/dynamics-365-crm-uae`, to: `${T}/dynamics-365-crm-uae`, kind: 'same_search' },
        { from: `${T}/dynamics-365-crm-uae-2`, to: `${T}/dynamics-365-crm-uae`, kind: 'copy' },
      ]),
    );
    expect(() => assertPagePlan(r.body as unknown as Record<string, unknown>, r.plan)).not.toThrow();
  });

  it('the body of 2026-11-16 (a new page at the live page\'s address) is refused before anything is charged', () => {
    const plan = pagePlanOf({ keyword: 'crm service provider' }, ROW50_PLANNED, src());
    expect(() => assertPagePlan({ existing_page_url: '', ladder_target_url: `${T}/dynamics-365-crm-uae` }, plan)).toThrow(PagePlanError);
    expect(() => assertPagePlan({ existing_page_url: `${T}/dynamics-365-crm-uae`, ladder_target_url: `${T}/crm-service-provider` }, plan)).toThrow(PagePlanError);
  });

  it('a row still pointing at the "-2" copy improves the original, never the copy (D8)', () => {
    const rows = ladders1116().map((r) => (r.id === 50 ? { ...r, target_url: `${T}/dynamics-365-crm-uae-2` } : r));
    const plan = pagePlanOf({ keyword: 'crm service provider' }, rows.find((r) => r.id === 50)!, src({ ladders: rows }));
    expect(plan.action).toBe('improve');
    expect(plan.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
  });

  it('a typed keyword (Coming up, the form, the API) of the same search is written as that ladder page', () => {
    for (const keyword of ['crm service provider', 'crm service provider in uae']) {
      const r = resolvePagePlan({ keyword, existingPageUrl: '' } as PagePlanInput, src({ logs: logs1112() }));
      expect(r.input.ladder).toEqual({ id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 });
      expect(r.input.keyword).toBe('crm service provider');
      expect(r.input.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
    }
  });

  it('Coming up\'s item (ladder id and rung, no head or page number) gets the row\'s ladder fields', () => {
    const r = resolvePagePlan({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: '', pageNo: 0 } }, src());
    expect(r.input.ladder).toEqual({ id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 });
    expect(r.changed).toContain('ladder');
  });
});

describe('a separate page only on purpose (pageChoice new + page.new_instead)', () => {
  it('a new page at its own address, the existing one named, the warning to acknowledge', () => {
    const input = { keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 }, pageChoice: 'new' };
    const r = resolvePagePlan(input, src());
    expect(r.plan.action).toBe('new');
    expect(r.plan.insteadOf).toBe(`${T}/dynamics-365-crm-uae`);
    expect(r.body.page_choice).toBe('new');
    expect(r.body.existing_page_url).toBe('');
    expect(r.body.ladder_target_url).not.toBe(`${T}/dynamics-365-crm-uae`);
    expect(r.body.ladder_target_url).toMatch(/^https:\/\/www\.techand\.ai\/crm-service-provider$/);
    expect(r.warnings.map((w) => w.id)).toEqual([pageNewInsteadId('crm service provider', `${T}/dynamics-365-crm-uae`)]);
    expect(r.warnings[0].body).toMatch(/compete/);
    expect(r.warnings[0].body).not.toMatch(/\u2014|\u201c|\u201d|\.\.\./);
    expect(() => assertPagePlan(r.body as unknown as Record<string, unknown>, r.plan)).not.toThrow();
  });
  it('no warning when the plan writes a new page anyway', () => {
    const r = resolvePagePlan({ keyword: 'crm implementation partner abu dhabi', pageChoice: 'new' }, src());
    expect(r.plan.action).toBe('new');
    expect(r.warnings).toEqual([]);
  });
});

describe('our own pages count from the minute they are published (ADOPT, D1)', () => {
  it('a page run of a search we already wrote and published improves that page, not a second one', () => {
    // a ladder rung whose address is not live yet, and our guide of the same search live
    const rows = [lad({ id: 90, ladder_id: 'lad_x', head_keyword: 'crm consulting', rung: 4, page_no: 1, keyword: 'crm consulting', target_url: `${T}/crm-consulting`, page_exists: false })];
    const logs = [log({ id: 91, keyword: 'crm consulting uae', status: 'published', published_url: `${T}/insights/crm-consulting-uae`, published_at: '2026-11-14T08:00:00Z' })];
    const r = resolvePagePlan({ keyword: 'crm consulting', ladder: { id: 'lad_x', rung: 4 } } as PagePlanInput, { ...src({ logs, ladders: rows }), pages: [page(`${T}/`, 'Tech&')] });
    expect(r.plan.action).toBe('improve');
    expect(r.plan.source).toBe('own_page');
    expect(r.input.existingPageUrl).toBe(`${T}/insights/crm-consulting-uae`);
  });
  it('a ladder rung with no live page and nothing of ours: a new page at its planned address', () => {
    const rows = [lad({ id: 92, ladder_id: 'lad_y', head_keyword: 'crm partner', rung: 1, page_no: 1, keyword: 'crm partner cost', target_url: `${T}/crm-partner-cost` })];
    const r = resolvePagePlan({ keyword: 'crm partner cost', ladder: { id: 'lad_y', rung: 1 } }, src({ ladders: rows, logs: [] }));
    expect(r.plan.action).toBe('new');
    expect(r.body).toEqual({ existing_page_url: '', ladder_target_url: `${T}/crm-partner-cost` });
  });
});

describe('a named page that is not the ladder\'s (page.other_page)', () => {
  it('a stale screen sends another page: warned, Accept uses the ladder\'s page', () => {
    const r = resolvePagePlan({ keyword: 'crm service provider', existingPageUrl: `${T}/insights/crm-for-customers`, ladder: { id: 'lad_mw0goinsniv1', rung: 4 } }, src());
    // and that page is the page of another search (D9): both said
    expect(r.warnings.map((w) => w.code)).toEqual(['page.other_page', 'page.owned']);
    expect(r.warnings[0].accept?.change).toEqual({ kind: 'fields', set: { existingPageUrl: `${T}/dynamics-365-crm-uae` } });
  });
  it('the ladder\'s own page named: no warning', () => {
    const r = resolvePagePlan({ keyword: 'crm service provider', existingPageUrl: `${T}/dynamics-365-crm-uae`, ladder: { id: 'lad_mw0goinsniv1', rung: 4 } }, src());
    expect(r.warnings).toEqual([]);
  });
});

describe('applyPagePlan without a plan', () => {
  it('keeps the input as sent', () => {
    const x = applyPagePlan({ keyword: 'erp', existingPageUrl: `${T}/erp` }, null);
    expect(x.body).toEqual({ existing_page_url: `${T}/erp` });
    expect(x.changed).toEqual([]);
  });
});

describe('D9 (ADDENDUM 1): a page belongs to its search', () => {
  it('"Improve this page" of a ladder rung\'s page for another search is warned, with a new page offered', () => {
    // /insights/crm-for-customers is the published page of the rung "crm for customers"
    const r = resolvePagePlan({ keyword: 'crm pricing uae', existingPageUrl: `${T}/insights/crm-for-customers` } as PagePlanInput, src());
    const w = r.warnings.find((x) => x.code === 'page.owned');
    expect(w?.id).toBe(pageOwnedId('crm pricing uae', `${T}/insights/crm-for-customers`));
    expect(w?.title).toBe('/insights/crm-for-customers is your page for "crm for customers"');
    expect(w?.body).toMatch(/would take it off "crm for customers"/);
    expect(w?.accept?.change).toEqual({ kind: 'fields', set: { existingPageUrl: '', pageChoice: 'auto' } });
  });
  it('the same search (or a search of its own ladder row) may improve it', () => {
    const same = resolvePagePlan({ keyword: 'crm for customers uae', existingPageUrl: `${T}/insights/crm-for-customers` } as PagePlanInput, src());
    expect(same.warnings.filter((x) => x.code === 'page.owned')).toEqual([]);
    const main = resolvePagePlan({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4 } } as PagePlanInput, src());
    expect(main.warnings).toEqual([]);
  });
  it('our own published page for a search, read from the content log', () => {
    const owned = ownedPagesOf(ladders1116(), logs1116());
    expect(owned).toEqual(expect.arrayContaining([{ url: `${T}/insights/dynamics-365-crm-uae`, search: 'crm service provider in uae' }]));
    expect(ownedByOtherSearch(`${T}/insights/dynamics-365-crm-uae`, 'crm migration services', owned, AE)).toBe('crm service provider in uae');
    expect(ownedByOtherSearch(`${T}/insights/dynamics-365-crm-uae`, 'crm service provider', owned, AE)).toBe('');
    expect(ownedByOtherSearch(`${T}/some-client-page`, 'crm migration services', owned, AE)).toBe('');
  });
});
