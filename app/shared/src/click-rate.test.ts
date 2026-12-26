import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkSnippet, classifyRows, clicksNeeded, explainChange, isPromptLike, judgePages, judgeTest, judgeTogether, lowerTail, nextClicks, priorRate, queryClassifier, siteLevel, snippetOk, testSide, type ClickRow, type SnippetContext } from './click-rate';
import { GQ } from './gsc-queries';

const here = dirname(fileURLToPath(import.meta.url));
const KIT_SRC = readFileSync(join(here, '../../../n8n/seo-agent/v5/code/_gsc_queries.js'), 'utf8').replace(/\n+$/, '');
const KIT = new Function(`${KIT_SRC}\nreturn GQ;`)() as typeof GQ;
const ctx = { domain: 'northwind.ae', brandNames: ['Northwind Trading'] };
const row = (page: string, query: string, position: number, impressions: number, clicks: number, device: ClickRow['device'] = 'DESKTOP'): ClickRow => ({ page, query, position, impressions, clicks, device });
/** a website whose pages earn `level` times the default at #4 */
const steady = (level: number, pages = 12, impressions = 9000) =>
  Array.from({ length: pages }, (_, i) => row(`/p${i}`, `service number ${i} dubai`, 4, impressions, Math.round(impressions * priorRate(4) * level)));

describe('the engine copy', () => {
  it('is the kit, byte for byte', () => {
    expect(readFileSync(join(here, 'gsc-queries.generated.js'), 'utf8')).toContain(KIT_SRC);
    for (const q of ['northwind trading', 'northwindkey com', 'site:northwind.ae erp', 'erp dubai']) {
      expect(GQ.isScraper(q)).toBe(KIT.isScraper(q));
      expect(GQ.brandTest(ctx.domain, ctx.brandNames).is(q)).toBe(KIT.brandTest(ctx.domain, ctx.brandNames).is(q));
    }
  });
});

describe('K1 searches a title cannot win', () => {
  const of = queryClassifier(ctx);
  it('sorts brand, other websites, tools, prompts and real searches', () => {
    expect(of('northwind trading dubai', 0)).toBe('brand');
    expect(of('contoso com', 0)).toBe('other_brand');
    expect(of('site:northwind.ae erp', 0)).toBe('tool');
    expect(of('which erp partner in dubai can help a real estate developer control budgets', 0)).toBe('prompt');
    expect(of('erp partner dubai', 0)).toBe('use');
  });
  it('a clicked search was a person, and a short question is a search', () => {
    expect(isPromptLike('which erp partner in dubai can help a real estate developer control budgets', 1)).toBe(false);
    expect(isPromptLike('how much does erp cost', 0)).toBe(false);
  });
  it('counts clicks over every page and device before calling a search a prompt', () => {
    const q = 'how much does an erp system cost for a small retail business in dubai';
    expect(classifyRows([row('/a', q, 3, 50, 0), row('/b', q, 5, 20, 1, 'MOBILE')], ctx).map((r) => r.use)).toEqual(['use', 'use']);
  });
});

describe('K2 default rate', () => {
  it('falls with the position without steps, and never below zero', () => {
    let last = 1;
    for (let p = 1; p <= 120; p += 0.1) {
      const r = priorRate(p);
      expect(r).toBeGreaterThan(0);
      expect(r).toBeLessThanOrEqual(last + 1e-12);
      last = r;
    }
  });
});

describe('K3 / K4 pages', () => {
  it('a small website stays near the default, a large one is read from its own clicks', () => {
    expect(siteLevel([{ page: '/a', clicks: 0, expected: 1 }]).level).toBeCloseTo(5 / 6, 5);
    expect(siteLevel([{ page: '/a', clicks: 500, expected: 1000 }]).level).toBeCloseTo(0.5, 1);
  });
  it('finds the one page under its places, and only that one', () => {
    const rows = [...steady(1), row('/low', 'warehouse racking dubai', 4, 18000, Math.round(18000 * priorRate(4) * 0.3))];
    const j = judgePages(classifyRows(rows, ctx), []);
    expect(j.pages.filter((p) => p.state === 'low').map((p) => p.page)).toEqual(['/low']);
    expect(j.pages[0]!.clicksToWin).toBeGreaterThan(0);
    expect(j.pages[0]!.clicksToWin).toBeLessThan(j.pages[0]!.expected - j.pages[0]!.clicks + 0.1);
  });
  it('a website that earns less everywhere has no low page: it is compared with itself', () => {
    expect(judgePages(classifyRows(steady(0.35), ctx), []).pages.some((p) => p.state === 'low')).toBe(false);
  });
  it('zero clicks on too few showings is never a finding', () => {
    const j = judgePages(classifyRows([...steady(1), row('/new', 'racking inspection', 8, 100, 0)], ctx), []);
    expect(j.pages.find((p) => p.page === '/new')!.state).toBe('too_little');
  });
  it('a page on page 3 is a ranking matter', () => {
    const j = judgePages(classifyRows([...steady(1), row('/deep', 'racking design', 28, 5000, 0)], ctx), []);
    expect(j.pages.find((p) => p.page === '/deep')!.state).toBe('ranking');
  });
  it('brand, other brands and prompts never make a page look bad', () => {
    const rows = [...steady(1), row('/x', 'contoso com', 3, 9000, 0), row('/x', 'which racking partner in dubai can help our team plan a new warehouse', 2, 5000, 0)];
    const x = judgePages(classifyRows(rows, ctx), []).pages.find((p) => p.page === '/x')!;
    expect(x.state).toBe('too_little');
    expect(x.left).toMatchObject({ other_brand: 9000, prompt: 5000 });
  });
  it('a page shown mostly inside AI answers is not blamed on its title', () => {
    const rows = [...steady(1), row('/ai', 'what is racking', 3, 9000, 30)];
    const at = (impressions: number) => judgePages(classifyRows(rows, ctx), [{ page: '/ai', clicks: 0, impressions }]).pages.find((p) => p.page === '/ai')!.state;
    expect(at(0)).toBe('low');
    expect(at(6000)).toBe('ai_answers');
  });
  it('random noise alone: false alarms stay rare over 1,500 simulated websites', () => {
    // mulberry32: a plain linear generator is correlated from draw to draw and made up alarms of its own
    let s = 42;
    const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const poisson = (m: number) => { const L = Math.exp(-m); let k = 0; let p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
    let sitesWithAlarm = 0;
    for (let i = 0; i < 1500; i++) {
      const rows = Array.from({ length: 25 }, (_, k) => { const m = 10 + 40 * rnd(); return row(`/p${k}`, `search ${k} dubai`, 4, m / priorRate(4), poisson(m * (0.75 + 0.5 * rnd()))); });
      if (judgePages(classifyRows(rows, ctx), []).pages.some((p) => p.state === 'low')) sitesWithAlarm++;
    }
    expect(sitesWithAlarm / 1500).toBeLessThan(0.05);
  });
});

describe('K8 numbers in other scripts', () => {
  const arabic = (n: string) => `رفوف التخزين ${n} سنة`;
  const at = (title: string, pageText: string) => checkSnippet({ title, description: 'نبيع رفوف التخزين للمستودعات', h1: '' }, { current: { title: 'رفوف', description: '', h1: '' }, pageText, facts: '', otherTitles: [], brandNames: [], mainSearch: '', clickedSearches: [] }).map((x) => x.code);
  it('an invented number is found whatever its digits, and a true one matches across scripts', () => {
    expect(at(arabic('٢٥'), 'رفوف التخزين للمستودعات')).toContain('number');
    expect(at(arabic('٢٥'), 'رفوف التخزين منذ 25 سنة')).not.toContain('number');
    expect(at(arabic('۱۲'), 'رفوف التخزين منذ १२ سنة')).not.toContain('number');
  });
});

describe('statistics', () => {
  it('lower tail agrees with known values', () => {
    expect(lowerTail(0, 5, 1)).toBeCloseTo(Math.exp(-5), 8);
    expect(lowerTail(5, 5, 1)).toBeCloseTo(0.615961, 5);
    expect(lowerTail(3, 10, 2)).toBeGreaterThan(lowerTail(3, 10, 1));
    expect(lowerTail(5000, 5000, 1.5)).toBeGreaterThan(0.4);
  });
});

describe('K6 why clicks moved', () => {
  it('impressions up threefold on page 3, clicks up a little: not a title problem', () => {
    const prev = [row('/a', 'a', 4, 1000, 31), row('/b', 'b', 26, 4700, 2)];
    const cur = [row('/a', 'a', 4, 1300, 40), row('/b', 'b', 24, 17600, 4)];
    const c = explainChange(prev, cur);
    expect(c.mixOnly).toBe(true);
    expect(c.parts!.shown + c.parts!.place + c.parts!.clicked).toBeCloseTo(11, 0);
    expect(c.main).not.toBe('clicked');
  });
  it('same showings, same places, half the clicks: people click less', () => {
    const c = explainChange([row('/a', 'a', 3, 4000, 300)], [row('/a', 'a', 3, 4000, 150)]);
    expect(c.main).toBe('clicked');
    expect(c.parts).toEqual({ shown: 0, place: 0, clicked: -150 });
  });
  it('no clicks in a period: no split is invented', () => {
    expect(explainChange([row('/a', 'a', 3, 400, 0)], [row('/a', 'a', 3, 400, 5)])).toMatchObject({ parts: null, main: 'no_clicks' });
  });
});

describe('K7 next clicks', () => {
  it('points a page-two page to ranking work and counts prompts apart', () => {
    const rows = classifyRows([...steady(1), row('/two', 'crm dubai', 13, 2600, 0), row('/two', 'which crm partner in dubai can help our real estate company', 4, 300, 0)], ctx);
    const nx = nextClicks(rows, judgePages(rows, []));
    expect(nx.list[0]).toMatchObject({ kind: 'ranking', page: '/two' });
    expect(nx.promptImpressions).toBe(300);
  });
});

const page: SnippetContext = {
  pageText: 'Warehouse racking in Dubai. We install pallet racking and inspect it once a year. Projects from 200 pallets.',
  facts: 'Founded in 2012.',
  current: { title: 'Warehouse Racking | Northwind', description: 'Racking services.', h1: 'Warehouse racking' },
  brandNames: ['Northwind'],
  clickedSearches: ['warehouse racking dubai'],
  mainSearch: 'warehouse racking dubai',
  otherTitles: ['Pallet Racking Inspection | Northwind'],
};
const codes = (o: Partial<{ title: string; description: string; h1: string }>, c = page) => checkSnippet({ title: 'Warehouse Racking in Dubai: Installed and Inspected | Northwind', description: 'Pallet racking installed and inspected once a year.', h1: 'Warehouse racking', ...o }, c).filter((i) => i.level === 'error').map((i) => i.code);

describe('K8 a safe title', () => {
  it('accepts a truthful one', () => expect(codes({})).toEqual([]));
  it('accepts a number from the page or the facts, refuses any other', () => {
    expect(codes({ description: 'Projects from 200 pallets, since 2012.' })).toEqual([]);
    expect(codes({ description: 'Over 500 projects.' })).toEqual(['number']);
    expect(codes({ title: 'Warehouse Racking Dubai 2027' })).toEqual(['number']);
  });
  it('refuses unsupported claims, bait, copies, lost searches, a repeated brand and markup', () => {
    expect(codes({ title: 'Best Warehouse Racking Dubai' })).toContain('claim');
    expect(codes({ title: "Warehouse Racking: You Won't Believe It!!" })).toContain('bait');
    expect(codes({ title: 'Pallet racking inspection | Northwind' })).toContain('duplicate');
    expect(codes({ title: 'Storage Systems | Northwind' })).toContain('search_lost');
    expect(codes({ title: 'Northwind Warehouse Racking | Northwind' })).toContain('brand_twice');
    expect(codes({ title: 'Warehouse Racking <b>Dubai</b>' })).toContain('markup');
  });
  it('keeps the page language', () => {
    const ar: SnippetContext = { ...page, pageText: 'أرفف المستودعات في دبي', current: { title: 'أرفف المستودعات', description: 'أرفف', h1: 'أرفف المستودعات' }, clickedSearches: ['أرفف المستودعات'], mainSearch: 'أرفف المستودعات', otherTitles: [] };
    expect(codes({ title: 'أرفف المستودعات في دبي', description: 'تركيب أرفف المستودعات', h1: 'أرفف المستودعات' }, ar)).toEqual([]);
    expect(codes({ title: 'Warehouse Racking Dubai', description: 'Racking', h1: '' }, ar)).toContain('language');
  });
  it('length is a warning, never a refusal', () => {
    const long = checkSnippet({ title: `Warehouse Racking Dubai ${'and pallet storage '.repeat(5)}`, description: 'Racking installed.', h1: '' }, page);
    expect(long.some((i) => i.code === 'long_title' && i.level === 'warning')).toBe(true);
    expect(snippetOk(long)).toBe(true);
  });
});

describe('K9 did it help', () => {
  const control = { controlBefore: { clicks: 400, expected: 400, pages: 20 }, controlAfter: { clicks: 400, expected: 400, pages: 20 } };
  it('a ranking rise without a better click rate is not a win', () => {
    const r = judgeTest({ before: { clicks: 400, expected: 400 }, after: { clicks: 800, expected: 800 }, ...control, controlBefore: { clicks: 4000, expected: 4000, pages: 20 }, controlAfter: { clicks: 4000, expected: 4000, pages: 20 } });
    expect(r.verdict).toBe('no_clear_change');
  });
  it('a rise of the whole website is not credited to the title', () => {
    const r = judgeTest({ before: { clicks: 100, expected: 100 }, after: { clicks: 150, expected: 100 }, controlBefore: { clicks: 1000, expected: 1000, pages: 20 }, controlAfter: { clicks: 1500, expected: 1000, pages: 20 } });
    expect(r.change).toBeCloseTo(0, 1);
    expect(r.verdict).not.toBe('up');
  });
  it('sees a real gain and a real loss', () => {
    expect(judgeTest({ before: { clicks: 200, expected: 300 }, after: { clicks: 340, expected: 300 }, ...control }).verdict).toBe('up');
    expect(judgeTest({ before: { clicks: 200, expected: 300 }, after: { clicks: 340, expected: 300 }, ...control, shown: false }).verdict).toBe('not_tested');
    expect(judgeTest({ before: { clicks: 340, expected: 300 }, after: { clicks: 180, expected: 300 }, ...control }).verdict).toBe('down');
  });
  it('few clicks or no control group: not enough data, never "no change"', () => {
    expect(judgeTest({ before: { clicks: 2, expected: 5 }, after: { clicks: 5, expected: 5 }, ...control }).verdict).toBe('not_enough_data');
    expect(judgeTest({ before: { clicks: 200, expected: 300 }, after: { clicks: 340, expected: 300 }, controlBefore: { clicks: 0, expected: 0 }, controlAfter: { clicks: 0, expected: 0 } }).verdict).toBe('not_enough_data');
    expect(judgeTest({ before: { clicks: 20, expected: 20 }, after: { clicks: 22, expected: 20 }, ...control }).verdict).toBe('not_enough_data');
  });
  it('pages picked for being low and then left alone are not called wins', () => {
    let s = 9;
    const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const poisson = (m: number) => { const L = Math.exp(-m); let k = 0; let p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
    let picked = 0;
    let up = 0;
    let raw = 0;
    while (picked < 2000) {
      const m = 30 * (0.7 + 0.6 * rnd());
      const before = poisson(m);
      if (before > 0.6 * 30) continue; // the pages we would pick
      picked++;
      const after = poisson(m);
      raw += after / Math.max(1, before) - 1;
      if (judgeTest({ before: { clicks: before, expected: 30 }, after: { clicks: after, expected: 30 }, controlBefore: { clicks: 600, expected: 600, pages: 20 }, controlAfter: { clicks: 600, expected: 600, pages: 20 } }).verdict === 'up') up++;
    }
    expect(raw / picked).toBeGreaterThan(0.2); // the trap: they "gain" without any change
    expect(up / picked).toBeLessThan(0.03);
  });
  it('several small changes are judged together, with the shared control group counted once', () => {
    const big = { controlBefore: { clicks: 3000, expected: 3000, pages: 30 }, controlAfter: { clicks: 3000, expected: 3000, pages: 30 } };
    const one = { before: { clicks: 15, expected: 20 }, after: { clicks: 30, expected: 20 }, ...big };
    expect(judgeTest(one).verdict).toBe('not_enough_data');
    const all = judgeTogether(Array.from({ length: 10 }, () => one))!;
    expect(all).toMatchObject({ verdict: 'up', pages: 10 });
    expect(judgeTogether([one])).toBeNull();
    expect(judgeTogether([one, { ...one, unclean: ['the page was rewritten'] }])).toBeNull();
  });
  it('says how many clicks a proof takes', () => {
    expect(clicksNeeded(0.5)).toBeLessThan(clicksNeeded(0.2));
    expect(clicksNeeded(0.2)).toBeGreaterThan(400);
  });
  it('reads only real searches near the first pages', () => {
    const s = testSide(classifyRows([row('/a', 'racking dubai', 5, 100, 4), row('/a', 'northwind trading', 1, 100, 40), row('/a', 'racking', 45, 900, 0)], ctx));
    expect(s).toMatchObject({ clicks: 4, pages: 1 });
  });
});
