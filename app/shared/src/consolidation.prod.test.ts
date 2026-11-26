import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { indexImprovementsOf, mergeHasNewPairs, mergePayloadKeepingDone, searchDuplicatesOf, SP, waysForwardOf, type ContentLogRow, type LadderRow, type SitePageRow } from './index';

// CR23 fix round R1 (2026-11-24, PLAN ADDENDUM 3 K0-K4): ONE consolidation for the engine and the app. The production rows of both client
// sites (read READ ONLY on 2026-11-24) are the engine harness's own fixture (n8n/seo-agent/harness/fixtures/cr23_prod_rows.json, CR23R11 /
// CR23R12 there), so the app and the engine are pinned to the same answer on the same rows:
//   techand.ai  keep /dynamics-365-crm-uae (the service page) and /insights/dynamics-365-crm-uae (the guide Google shows, 484 impressions);
//               /crm-service-provider-uae goes into the guide; /dynamics-365-crm-uae-2 into the service page
//   devaicon    content-log row 17 (the home page "improved" at its own address) makes no pair; row 19's move of 11-11 stays done (never
//               reversed, never reopened); /services/ai-app-development-companies-2 goes into /services/ai-app-development-companies
// Needs the repo root (CI checks it out whole).

const here = dirname(fileURLToPath(import.meta.url));
type Fx = {
  ladders: (LadderRow & { id: number })[];
  logs: (ContentLogRow & { id: number })[];
  pages: SitePageRow[];
  settings: Record<string, unknown>[];
  market: string;
  devaicon_merge_step: { payload: { pairs: { from: string; to: string; at: string }[] }; last_check: { at: string; by: 'daily'; ok: boolean; message: string; pairs: { from: string; to: string; done: boolean }[] } };
};
const FX = JSON.parse(readFileSync(join(here, '../../../n8n/seo-agent/harness/fixtures/cr23_prod_rows.json'), 'utf8')) as Fx;
const siteOf = (d: string) => ({
  ladders: FX.ladders.filter((r) => r.domain === d),
  logs: FX.logs.filter((r) => r.domain === d),
  pages: FX.pages.filter((r) => r.site_id === (d === 'techand.ai' ? 'site_techand-ai' : 'site_devaicon-com')),
  settings: FX.settings.filter((r) => r.domain === d),
});
const P = (u: string) => u.replace(/^https?:\/\/[^/]+/, '') || '/';
const T = 'https://www.techand.ai';
const D = 'https://devaicon.com';
const G = `${T}/insights/dynamics-365-crm-uae`;
const Y = `${T}/crm-service-provider-uae`;
const X = `${T}/dynamics-365-crm-uae`;
const DONE = FX.devaicon_merge_step.last_check.pairs.filter((p) => p.done).map((p) => ({ from: p.from, to: p.to }));

describe('ADDENDUM 3 on production rows: techand.ai', () => {
  const t = siteOf('techand.ai');
  const pairs = searchDuplicatesOf({ ...t, market: FX.market });
  it('two pairs: our 0-impression ladder page into the guide Google shows, the copy into the service page; both kept pages stay', () => {
    expect(pairs.map((p) => [P(p.from), P(p.to), p.why]).sort()).toEqual([
      ['/crm-service-provider-uae', '/insights/dynamics-365-crm-uae', 'same_search'],
      ['/dynamics-365-crm-uae-2', '/dynamics-365-crm-uae', 'copy'],
    ]);
    expect(pairs.some((p) => P(p.from) === '/dynamics-365-crm-uae' || P(p.from) === '/insights/dynamics-365-crm-uae')).toBe(false);
    expect(pairs.find((p) => p.why === 'same_search')?.keyword).toBe('crm service provider');
    expect(pairs.find((p) => p.why === 'same_search')?.reason).toMatch(/Google shows it more \(484 impressions/);
  });
  it('the engine kit answers the same (SP.consolidation is the rule; the app adds nothing)', () => {
    const c = SP.consolidation({ ...t, market: FX.market } as never);
    expect(c.pairs.map((p) => [p.from, p.to, p.kind]).sort()).toEqual(pairs.map((p) => [p.from, p.to, p.why]).sort());
    expect(c.kept).toEqual([G]);
  });
  it('SP.keptPage over addresses a caller knows answer one search: the guide over our 0-impression page, the service page over its copy (K1 / K2)', () => {
    const a = SP.keptPage([Y, G], { pages: t.pages, market: FX.market } as never);
    expect(a.keep).toBe(G);
    expect(a.redirect.map((r) => r.from)).toEqual([Y]);
    expect(SP.keptPage([`${X}-2`, X], { pages: t.pages, market: FX.market } as never)).toMatchObject({ keep: X, redirect: [{ from: `${X}-2`, why: `a copy of /dynamics-365-crm-uae` }] });
  });
  it('the ladder\'s next main-page run improves the guide (the kept page), and "Improve the main page" points at it', () => {
    const r50 = t.ladders.find((r) => r.id === 50)!;
    const pa = SP.pageAction({ keyword: 'crm service provider', market: FX.market, ladder_id: r50.ladder_id, ladder_rung: 4, ladder_row: r50, pages: t.pages, logs: t.logs, ladders: t.ladders, settings: t.settings } as never);
    expect(pa.existing_url).toBe(G);
    const c = SP.consolidation({ ...t, market: FX.market } as never);
    const wf = waysForwardOf({
      ladder: { status: 'no_pages_left', head: 'crm service provider', country: FX.market, pages: [{ rung: 4, keyword: 'crm service provider', state: 'published', publishedUrl: Y, targetUrl: Y, position: 55, pageType: 'Service Page' } as never] },
      candidates: { candidates: [], note: '' },
      mainChangedAt: '',
      consolidation: c,
      now: Date.parse('2026-12-31T00:00:00Z'),
    });
    expect(wf?.improveMain?.url).toBe(G);
  });
  it('Index coverage: the improvement of the service page published at /crm-service-provider-uae is no move (that address goes into the guide)', () => {
    const logs = t.logs.map((l) => (l.id === 68 ? { ...l, existing_page_url: X } : l));
    expect(indexImprovementsOf(logs, { pages: t.pages, market: FX.market }).filter((i) => i.to)).toEqual([]);
    // without the website's rows it is the content log's own record, as before
    expect(indexImprovementsOf(logs).filter((i) => i.to).map((i) => [P(i.url), P(i.to)])).toContainEqual(['/dynamics-365-crm-uae', '/crm-service-provider-uae']);
  });
});

describe('ADDENDUM 3 on production rows: devaicon.com', () => {
  const d = siteOf('devaicon.com');
  // CR26 U1 (INV_B #6): the copy holds text written for ANOTHER search ("ai app development"), so it is only redirected, never pasted over
  // the original (before: improved, "put its new text on" the original)
  it('one open pair: the -2 copy into its original (its text is another search\'s, so only redirected); no pair from or into the home page (row 17)', () => {
    const pairs = searchDuplicatesOf({ ...d, market: FX.market, done: DONE });
    expect(pairs.map((p) => [P(p.from), P(p.to), p.why, !!p.improved])).toEqual([['/services/ai-app-development-companies-2', '/services/ai-app-development-companies', 'copy', false]]);
  });
  it("row 19's move stays done: a stale inventory reading never reverses it, and the stored step only reopens for the new pair", () => {
    const pairs = searchDuplicatesOf({ ...d, market: FX.market, done: DONE });
    expect(pairs.some((p) => /application-software-development/.test(p.from + p.to))).toBe(false);
    // the step's own payload and checks: the next payload keeps the done pairs beside the new one, and only the -2 address is new
    const next = { pairs: pairs.map((p) => ({ from: p.from, to: p.to, at: p.at, why: p.why, keyword: p.keyword })) };
    const kept = mergePayloadKeepingDone(FX.devaicon_merge_step.payload, FX.devaicon_merge_step.last_check, next) as { pairs: { from: string }[] };
    expect(kept.pairs.map((p) => P(p.from))).toEqual(['/services/ai-app-development-companies-2', '/capabilities/consulting-transformation', '/capabilities/application-software-development', '/industries/bfsi', '/engagement-models']);
    expect(mergeHasNewPairs(FX.devaicon_merge_step.payload, next, FX.devaicon_merge_step.last_check)).toBe(true);
    // a reading without the -2 pair (once it is done) reopens nothing, even though the stored payload no longer lists a done pair (M5)
    expect(mergeHasNewPairs({ pairs: [] }, { pairs: FX.devaicon_merge_step.payload.pairs }, FX.devaicon_merge_step.last_check)).toBe(false);
    // without the step's record (the engine side), the move is still old -> new, never new -> old
    const raw = searchDuplicatesOf({ ...d, market: FX.market });
    expect(raw.some((p) => P(p.from) === '/services/capabilities-application-software-development')).toBe(false);
  });
  it('Index coverage never moves the home page (K0)', () => {
    expect(indexImprovementsOf(d.logs, { pages: d.pages, market: FX.market }).some((i) => i.url === `${D}/` || i.url === D)).toBe(false);
  });
});

describe('no flip: three cycles of the same rows give the same pairs and the same row (ADDENDUM 2 R1)', () => {
  it('techand row 50: the page decision moves the row to the kept page once, then nothing changes', () => {
    const t = siteOf('techand.ai');
    let ladders = t.ladders.map((r) => (r.id === 50 ? { ...r, status: 'writing' } : r));
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      const row = ladders.find((r) => r.id === 50)!;
      const pa = SP.pageAction({ keyword: 'crm service provider', market: FX.market, ladder_id: row.ladder_id, ladder_row: row, pages: t.pages, logs: t.logs, ladders, settings: t.settings } as never);
      // what Ladder Row Written stores: target = the page decided on, the pairs recomputed (never appended)
      ladders = ladders.map((r) => (r.id === 50 ? { ...r, target_url: pa.url, consolidate_json: JSON.stringify(pa.consolidate) } : r));
      const pairs = searchDuplicatesOf({ ...t, ladders, market: FX.market });
      seen.push(JSON.stringify({ url: pa.url, cons: pa.consolidate, pairs: pairs.map((p) => [p.from, p.to, p.why]) }));
    }
    expect(new Set(seen).size).toBe(1);
    expect(JSON.parse(seen[0]).url).toBe(G);
  });
});
