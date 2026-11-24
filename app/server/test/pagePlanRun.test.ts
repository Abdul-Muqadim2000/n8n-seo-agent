import { describe, expect, it } from 'vitest';
import { buildN8nPayload, compactBody, PagePlanError, parseRunInput, type ContentLogRow, type LadderRow, type SitePageRow } from '@seo/shared';
import { ladderRowAtStart, pagePlanBody, withPlanWarnings } from '../src/services/runs';
import { LADDERS_UNREADABLE, pagePlanSources, sitePagePlan, type PagePlanReaders } from '../src/services/pagePlan';
import { HttpError } from '../src/lib/errors';
import { ladders1116, logs1112, logs1116, pages1116, T } from '../../shared/src/__fixtures__/cr23-techand-crm';

// CR23 (techand.ai, 2026-11-23, PLAN.md D3): the server's guarantee. Run 14918 ("Write now" on the CRM ladder's main page) left the app as
// `ladder_target_url = /dynamics-365-crm-uae, existing_page_url = ''`: a NEW page at the address of a live page. Every keyword page run on a
// website now carries its one page plan, whatever the caller sent, and a body that contradicts it never leaves.

const SITE = { domain: 'techand.ai', country: 'United Arab Emirates' };
const NOW = Date.parse('2026-11-16T12:19:00Z');
const readers = (o: { ladders?: () => Promise<LadderRow[]>; logs?: ContentLogRow[] } = {}): PagePlanReaders => ({
  ladders: o.ladders ?? (async () => ladders1116()),
  logs: async () => o.logs ?? logs1116(),
  pages: async () => pages1116() as SitePageRow[],
  settings: async () => [],
});
const keywordInput = (o: Record<string, unknown>) => {
  const p = parseRunInput({ mode: 'keyword', siteId: '7a1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8', country: 'United Arab Emirates', pageType: 'Service Page', ...o });
  if (!p.success || p.data.mode !== 'keyword') throw new Error('bad input');
  return p.data;
};
const ctx = { domain: 'techand.ai', country: 'United Arab Emirates' } as Parameters<typeof buildN8nPayload>[1];
const delivery = { callbackUrl: 'http://app/api/hooks/n8n/x', email: '' };

/** the body createRunWithMeta builds for a keyword page run (buildN8nPayload, then the plan's ladder fields and the invariant) */
async function bodyFor(o: Record<string, unknown>, r = readers()) {
  const pp = await sitePagePlan(SITE, keywordInput(o), r, NOW);
  const body = compactBody(buildN8nPayload(pp.input, ctx, delivery)) as Record<string, unknown>;
  pagePlanBody(body, pp.input, pp);
  return { body, pp };
}

describe('the "Write now" body of the ladder\'s main page (run 14918; fails on the code of 2026-11-16)', () => {
  it('improves /dynamics-365-crm-uae at its own address', async () => {
    const { body, pp } = await bodyFor({ keyword: 'crm service provider', existingPageUrl: '', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 } });
    expect(body.existing_page_url).toBe(`${T}/dynamics-365-crm-uae`);
    expect(body.ladder_target_url).toBe(`${T}/dynamics-365-crm-uae`);
    expect(body.ladder_id).toBe('lad_mw0goinsniv1');
    expect(body.page_choice).toBeUndefined();
    expect(pp.warnings).toEqual([]);
    // the content-log row the app opens records the page it improves (it was '' for rows 64 and 68)
    expect(pp.input.existingPageUrl).toBe(`${T}/dynamics-365-crm-uae`);
    // the main page links down to the ladder's other pages
    expect((body.ladder_links as { role: string }[]).every((l) => l.role === 'down')).toBe(true);
  });

  it('Coming up (ladder id, no head) and a typed keyword of the same search send the same body', async () => {
    const coming = await bodyFor({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: '', pageNo: 0 } });
    const typed = await bodyFor({ keyword: 'crm service provider' });
    const inUae = await bodyFor({ keyword: 'crm service provider in uae' }, readers({ logs: logs1112() }));
    for (const b of [coming.body, typed.body, inUae.body]) {
      expect(b.existing_page_url).toBe(`${T}/dynamics-365-crm-uae`);
      expect(b.ladder_target_url).toBe(`${T}/dynamics-365-crm-uae`);
      expect(b.ladder_id).toBe('lad_mw0goinsniv1');
      expect(b.ladder_head).toBe('crm service provider');
      expect(b.keyword).toBe('crm service provider');
    }
  });

  it('a separate page only on purpose: page_choice last, its own address, the acknowledgement asked for', async () => {
    const { body, pp } = await bodyFor({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4, head: 'crm service provider', pageNo: 5 }, pageChoice: 'new' });
    expect(body.page_choice).toBe('new');
    expect(body.existing_page_url ?? '').toBe('');
    expect(body.ladder_target_url).toBe(`${T}/crm-service-provider`);
    expect(pp.warnings.map((w) => w.code)).toEqual(['page.new_instead']);
    // the ladder row then says where the new page goes and why
    expect(ladderRowAtStart(pp.plan)).toEqual({
      status: 'writing',
      page_exists: false,
      target_url: `${T}/crm-service-provider`,
      target_why: 'you chose a separate page at /crm-service-provider; /dynamics-365-crm-uae stays live, and the two pages answer the same search',
    });
  });

  it('a body that still asks for a new page at the live page\'s address is refused (the invariant)', async () => {
    const pp = await sitePagePlan(SITE, keywordInput({ keyword: 'crm service provider', ladder: { id: 'lad_mw0goinsniv1', rung: 4 } }), readers(), NOW);
    const bad = { ladder_target_url: `${T}/dynamics-365-crm-uae`, existing_page_url: '' };
    expect(() => pagePlanBody(bad, { keyword: 'crm service provider' }, pp)).toThrow(PagePlanError);
  });
});

describe('the ladder rows are required', () => {
  it('unreadable ladder rows: 503 before anything is charged', async () => {
    const r = readers({ ladders: async () => { throw new Error('n8n down'); } });
    await expect(pagePlanSources(r)).rejects.toMatchObject({ statusCode: 503, code: 'ladders_unreadable', message: LADDERS_UNREADABLE });
    await expect(sitePagePlan(SITE, keywordInput({ keyword: 'crm service provider' }), r, NOW)).rejects.toBeInstanceOf(HttpError);
  });
  it('an unreadable content log or inventory degrades (the engine decides again)', async () => {
    const r: PagePlanReaders = { ...readers(), logs: async () => { throw new Error('x'); }, pages: async () => { throw new Error('y'); } };
    const src = await pagePlanSources(r);
    expect(src.logs).toEqual([]);
    expect(src.pages).toEqual([]);
  });
  it('an archived ladder claims no search', async () => {
    const r: PagePlanReaders = { ...readers(), settings: async () => [{ ladder_id: 'lad_mw0goinsniv1', status: 'archived' }] as never };
    const pp = await sitePagePlan(SITE, keywordInput({ keyword: 'crm service provider' }), r, NOW);
    expect(pp.input.ladder).toBeUndefined();
  });
});

describe('the run\'s warnings with the plan\'s', () => {
  it('each id once', () => {
    const w = (id: string) => ({ id, code: id, severity: 'money' as const, tone: 'warning' as const, title: id, body: '', message: '', short: '' });
    expect(withPlanWarnings([w('a'), w('b')], [w('b'), w('c')]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
