import { describe, expect, it } from 'vitest';
import rowsJson from './__fixtures__/cr1201-ix-pages.json';
import { indexPageOf, indexPagesLink, indexPagesOfParam, indexPageStatusOf, indexPageVerdicts, indexReasonGroups, indexStillOut, type IndexPageVerdict } from './indexing';
import { livePageNow } from './technical-live';
import { clientTextIssues } from './client-copy';
import type { IndexPageRow } from './tables';

// CR1201-IX (client report 2026-12-01, devaicon.com issue 1): "The tool shows that most of pages are not in google yet. But when we click on
// the see pages option then it shows that pages are redirects instead of telling the actual reasons."
// Fixture: client D's 67 Index coverage rows of 2026-12-01 (production seo_index_pages, anonymised: domain and brand renamed).

const rows = rowsJson as Partial<IndexPageRow>[];
const D = 'https://client-d.example';
// the 8 pages of the production card of 2026-12-01 (recommendation_states.ix:not_indexed subjects)
const CARD = [
  '/services/ai-app-development-companies',
  '/services/ai-app-development-companies-2',
  '/services/ai-automation-services-pakistan',
  '/services/capabilities-infrastructure-enterprise-systems',
  '/services/industries-hospitality',
  '/services/industries-manufacturing',
  '/services/industries-nonprofit',
  '/services/industries-public-sector',
].map((p) => `${D}${p}`);
const NOW = Date.parse('2026-12-01T18:00:00.000Z');
const by = (vs: IndexPageVerdict[], path: string) => vs.find((v) => v.path === path)!;

describe('the one page rule on the newest reading (indexPageVerdicts)', () => {
  const vs = indexPageVerdicts(rows, CARD, { complete: true, now: NOW });
  it('the page in Google since 28 Nov and the -2 copy that redirects to it are not "not in Google"', () => {
    expect(by(vs, '/services/ai-app-development-companies')).toMatchObject({ status: 'in_google', label: 'In Google search', nextStep: 'In Google since 28 Nov. Nothing to do.' });
    const copy = by(vs, '/services/ai-app-development-companies-2');
    expect(copy).toMatchObject({ status: 'moved', movedTo: `${D}/services/ai-app-development-companies`, label: 'Redirects to /services/ai-app-development-companies' });
    expect(copy.nextStep).toMatch(/^This old address now redirects to \/services\/ai-app-development-companies\. Nothing to do/);
  });
  it('the six pages still out carry Google\'s own reason and one next step', () => {
    const out = vs.filter((v) => indexStillOut(v, true));
    expect(out.map((v) => v.path)).toEqual([
      '/services/ai-automation-services-pakistan',
      '/services/capabilities-infrastructure-enterprise-systems',
      '/services/industries-hospitality',
      '/services/industries-manufacturing',
      '/services/industries-nonprofit',
      '/services/industries-public-sector',
    ]);
    for (const v of out) {
      expect(v).toMatchObject({ status: 'not_in_google', reason: 'not_visited', label: 'Google has not found it yet' });
      expect(v.line).toBe(`${v.path}: Google has not found it yet`);
    }
    const h = by(vs, '/services/industries-hospitality');
    expect(h.nextStep).toBe('Google has not visited this page yet. It is linked from your home page and is in your sitemap. Ask Google to read it in Search Console, then press I asked Google on this page.');
    expect(h.guide).toBe('index-request-indexing');
    // watched 3 weeks with no visit: the lead says so
    // watched 3 weeks with no visit, asked 8 days ago: the lead says so, and the next step is a stronger link (not "wait")
    expect(by(vs, '/services/ai-automation-services-pakistan').nextStep).toBe(
      'Google has not visited this page in the 3 weeks we have watched it. It is linked from 1 page of yours and is in your sitemap. You asked Google on 23 Nov, and Google has not visited it since. A link from your home page or another main page that is in Google helps Google find it sooner.',
    );
  });
  it('every sentence passes the client-copy guard', () => {
    const all = indexPageVerdicts(rows, rows.map((r) => String(r.url)), { complete: true, now: NOW });
    expect(all.length).toBe(66);   // the utm copy of a job page is the same page as its own row
    for (const v of all) for (const t of [v.label, v.line, v.nextStep]) expect(clientTextIssues(t), t).toEqual([]);
  });
  it('review L6: a page the daily check does not track stays on a card that named it, as not checked by the daily check yet', () => {
    const [a] = indexPageVerdicts(rows, [`${D}/nowhere`], { complete: true });
    expect(a).toMatchObject({ status: 'not_checked', known: false, label: 'Not checked by our daily check yet', line: '/nowhere: Not checked by our daily check yet', guide: 'index-not-in-sitemap' });
    expect(indexStillOut(a)).toBe(true);
    const [b] = indexPageVerdicts(rows, [`${D}/nowhere`], { complete: false });
    expect(b.nextStep).toMatch(/could not read/);
    expect(indexStillOut(b)).toBe(true);
    // only a reading in Google, redirecting or left out on purpose takes a page off
    for (const st of ['in_google', 'moved', 'left_out'] as const) expect(indexStillOut({ status: st, known: true })).toBe(false);
  });
  it('review L2: of two readings of one address, a never-checked row never outranks a dated one in Google', () => {
    const indexed = { url: 'https://www.client-d.example/services/x/', state: 'indexed', inspect_at: '2026-11-28T01:00:00.000Z', indexed_since: '2026-11-28T01:00:00.000Z' } as Partial<IndexPageRow>;
    const never = { url: `${D}/services/x`, state: 'unknown', cause: '', action: 'none' } as Partial<IndexPageRow>;
    for (const order of [[indexed, never], [never, indexed]]) {
      const [v] = indexPageVerdicts(order, [`${D}/services/x`], { complete: true });
      expect(v.status).toBe('in_google');
    }
    // the later reading wins between two dated ones, whatever the order
    const old = { url: `${D}/services/y`, state: 'indexed', inspect_at: '2026-11-01T00:00:00.000Z' } as Partial<IndexPageRow>;
    const newer = { url: 'https://www.client-d.example/services/y', state: 'not_indexed', cause: 'crawled_not_indexed', action: 'quality', inspect_at: '2026-11-29T00:00:00.000Z' } as Partial<IndexPageRow>;
    expect(indexPageVerdicts([newer, old], [`${D}/services/y`], { complete: true })[0].status).toBe('not_in_google');
    expect(indexPageVerdicts([old, newer], [`${D}/services/y`], { complete: true })[0].status).toBe('not_in_google');
  });
  it('host, www, scheme and trailing slash aside; the row without a query string stands for its page', () => {
    const [a, b] = indexPageVerdicts(rows, ['http://www.client-d.example/services/ai-app-development-companies/', `${D}/careers/ai-ml-engineer`], { complete: true });
    expect(a.status).toBe('in_google');
    expect(b.page?.url).toBe(`${D}/careers/ai-ml-engineer`);
  });
  it('a redirect into a broken page is the old address\'s step, never "not in Google"', () => {
    const [v] = indexPageVerdicts(rows, [`${D}/capabilities/intelligent-systems-data`], { complete: true });
    expect(v.status).toBe('moved');
    expect(v.nextStep).toMatch(/Google still sees a problem there: page not found \(404\)\./);
  });
  it('the production counts by status', () => {
    const c: Record<string, number> = {};
    for (const r of rows) c[indexPageStatusOf(indexPageOf(r))] = (c[indexPageStatusOf(indexPageOf(r))] ?? 0) + 1;
    // 13 redirects, 2 redirects into a broken page and 1 removed page that redirects are old addresses; 2 removed pages are left out
    expect(c).toEqual({ in_google: 30, moved: 16, left_out: 2, not_in_google: 19 });
  });
  it('the technical finding\'s live reading uses the same rule (a redirected address is not "not indexed")', () => {
    const copy = indexPageOf(rows.find((r) => String(r.url).endsWith('/services/ai-app-development-companies-2'))!);
    expect(livePageNow(copy)).toBe('left_out');
  });
});

describe('the link from the card to the Indexing page', () => {
  it('paths only, encoded, at the panel anchor; read back as the same paths', () => {
    const link = indexPagesLink([`${D}/services/industries-hospitality`, `${D}/services/industries-hospitality/`, `${D}/a b`]);
    expect(link).toBe('indexing?pages=%2Fservices%2Findustries-hospitality,%2Fa%20b#your-pages');
    const q = new URL(`https://x.example/o/1/sites/2/${link}`).searchParams.get('pages');
    // a path with a space is not an address we would have written: ignored
    expect(indexPagesOfParam(q)).toEqual(['/services/industries-hospitality']);
    expect(indexPagesLink([])).toBe('indexing');
    expect(indexPagesOfParam('https://evil.example/x,javascript:alert(1),/ok')).toEqual(['/x', '/ok']);
  });
});

describe('the reason groups keep the nothing-to-do families apart', () => {
  it('moved and left_out groups exist but are not problems', () => {
    const groups = indexReasonGroups(rows.map(indexPageOf), [], NOW);
    expect(groups.map((g) => [g.reason, g.count])).toEqual([
      ['fault', 2],
      ['read_left_out', 2],
      ['not_visited', 17],
      ['moved', 14],
      ['left_out', 2],
    ]);
  });
});
