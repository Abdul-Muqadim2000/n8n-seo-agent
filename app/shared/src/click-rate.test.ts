import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkSnippet, classifyRows, clicksNeeded, explainChange, judgePages, judgeTest, judgeTogether, lowerTail, nextClicks, priorRate, queryClassifier, siteLevel, snippetOk, testSide, type ClickRow, type SnippetContext } from './click-rate';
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
    expect(of('northwind trading dubai')).toBe('brand');
    expect(of('contoso com')).toBe('other_brand');
    expect(of('site:northwind.ae erp')).toBe('tool');
    expect(of('which erp partner in dubai can help a real estate developer control budgets')).toBe('prompt');
    expect(of('erp partner dubai')).toBe('use');
  });
  it('an ordinary search is a search, in any language and however long the question', () => {
    const buyers = ['furniture online', 'accounting app', 'payroll uk', 'erp ai', 'construction site', 'tax info', 'movers me', 'crm online',
      'how much does it cost to set up a company in dubai', 'how to get a trade license in dubai for foreigners', 'what is the penalty for late vat registration in uae',
      'can i open a bank account in dubai without residency', 'how can i get a business license in dubai as a foreigner', 'best accounting software for small business in the us market',
      'how much does an erp system cost for a small retail business in dubai', 'quel est le meilleur système erp pour une petite entreprise à dubai',
      'küçük işletmeler için en iyi muhasebe programı hangisi ve fiyatı ne kadar', 'दुबई में ट्रेड लाइसेंस की कीमत क्या है और कैसे मिलेगा', 'كم تكلفة تأسيس شركة في دبي للأجانب وما هي الشروط'];
    expect(buyers.filter((q) => of(q) !== 'use')).toEqual([]);
  });
  it('a brief to an AI assistant and a written address of another website are not', () => {
    for (const q of ['recommend an erp partner in dubai for a construction company with 200 staff', 'i need a company in dubai that can migrate our old accounting system'])
      expect(of(q), q).toBe('prompt');
    for (const q of ['contoso.co.uk', 'www.contoso.app pricing', 'contoso ae']) expect(of(q), q).toBe('other_brand');
  });
  it('clicks do not decide what a search is', () => {
    const q = 'which erp partner in dubai can help a real estate developer control budgets';
    expect(classifyRows([row('/a', q, 3, 50, 0), row('/b', q, 5, 20, 1, 'MOBILE')], ctx).map((r) => r.use)).toEqual(['prompt', 'prompt']);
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
  it('AI answers on other pages do not make an ordinary page look bad', () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(`/s${i}`, `service ${i} dubai`, 4, 3500, 40));
    for (const share of [0, 0.45, 0.6, 0.9]) {
      const j = judgePages(classifyRows(rows, ctx), Array.from({ length: 6 }, (_, i) => ({ page: `/s${i}`, clicks: 0, impressions: 3500 * share })));
      expect(j.pages.find((p) => p.page === '/s6')!.state, String(share)).not.toBe('low');
    }
  });
  it('without enough of the website itself nothing is "usual", so no page is low', () => {
    expect(judgePages(classifyRows([row('/only', 'racking dubai', 1, 1500, 25)], ctx), []).pages[0]!.state).toBe('too_little');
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
    expect(c.parts!.shown + c.parts!.place + c.parts!.clicked + c.parts!.unnamed).toBeCloseTo(11, 0);
    expect(c.main).not.toBe('clicked');
  });
  it('same showings, same places, half the clicks: people click less', () => {
    const c = explainChange([row('/a', 'a', 3, 4000, 300)], [row('/a', 'a', 3, 4000, 150)]);
    expect(c.main).toBe('clicked');
    expect(c.parts).toEqual({ shown: 0, place: 0, clicked: -150, unnamed: 0 });
  });
  it('thousands of new showings far down do not hide that people click half as often, and win no clicks', () => {
    const far = row('/a', 'far', 60, 40000, 0);
    expect(explainChange([row('/a', 'a', 3, 10000, 200)], [row('/a', 'a', 3, 10000, 100), far]).main).toBe('clicked');
    expect(explainChange([row('/a', 'a', 3, 10000, 100)], [row('/a', 'a', 3, 10000, 200), far]).main).toBe('clicked');
    expect(explainChange([row('/a', 'a', 3, 10000, 200)], [row('/a', 'a', 8, 10000, 60)]).main).toBe('place');
    expect(explainChange([row('/a', 'a', 3, 10000, 200)], [row('/a', 'a', 3, 20000, 400)])).toMatchObject({ main: 'shown' });
  });
  it('searches Google does not name are their own part, never "people clicked more"', () => {
    const c = explainChange([row('/a', 'a', 4, 20000, 200), row('/a', '', 45, 100, 0)], [row('/a', 'a', 4, 30000, 300), row('/a', '', 27, 40000, 0)]);
    expect(c.main).toBe('shown');
    expect(Math.abs(c.parts!.clicked)).toBeLessThan(5);
    expect(explainChange([row('/a', 'a', 4, 20000, 200), row('/a', '', 5, 9000, 100)], [row('/a', 'a', 4, 20000, 200), row('/a', '', 5, 9000, 10)]).main).toBe('unnamed');
  });
  it('showings doubled and clicks did not: "no clicks were lost" is not said', () => {
    expect(explainChange([row('/a', 'a', 3, 10000, 150)], [row('/a', 'a', 3, 20000, 155)]).mixOnly).toBe(false);
  });
  it('no clicks in a period: no split is invented', () => {
    expect(explainChange([row('/a', 'a', 3, 400, 0)], [row('/a', 'a', 3, 400, 5)])).toMatchObject({ parts: null, main: 'no_clicks' });
  });
});

describe('K7 next clicks', () => {
  it('60,000 searches on one page take a moment, not half a minute', () => {
    const rows = classifyRows(Array.from({ length: 60_000 }, (_, i) => row('/big', `racking size ${i}`, 12 + (i % 9), 5, 0)), ctx);
    const t = Date.now();
    nextClicks(rows, { pages: [], site: { level: 1 }, dispersion: 1.3 } as never);
    expect(Date.now() - t).toBeLessThan(2000);
  });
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

describe('K8 number one, however it is written', () => {
  const ctx = (pageText: string) => ({ pageText, facts: '', current: { title: 'Old', description: 'Old.', h1: '' }, brandNames: [], clickedSearches: [], mainSearch: '', otherTitles: [] });
  const claims = (title: string, page: string) => checkSnippet({ title, description: 'What we do for you.', h1: '' }, ctx(page)).filter((i) => i.code === 'claim').length;
  it('is a claim, and the same claim on the page supports it', () => {
    for (const t of ['No. 1 Accounting Firm in Dubai', 'No 1 Accounting Firm in Dubai', '#1 Accounting Firm in Dubai', 'Number 1 Accounting Firm in Dubai']) {
      expect(claims(t, 'Step 1: call us. Accounting for firms.'), t).toBe(1);
      expect(claims(t, 'The No. 1 accounting firm for shops.'), t).toBe(0);
    }
    expect(claims('No. 10 Downing Street tours', 'Tours of No. 10 Downing Street.')).toBe(0);
  });
  it('a page of digits is checked in no time', () => {
    const t0 = Date.now();
    claims('Ten accounting services', '7'.repeat(12_000));
    expect(Date.now() - t0).toBeLessThan(200);
  });
});
describe('K8 a safe title', () => {
  it('accepts a truthful one', () => expect(codes({})).toEqual([]));
  it('accepts a number from the page or the facts, refuses any other', () => {
    expect(codes({ description: 'Projects from 200 pallets, since 2012.' })).toEqual([]);
    expect(codes({ description: 'Over 500 projects.' })).toEqual(['number']);
    expect(checkSnippet({ title: 'Warehouse Racking Dubai', description: 'Over 500 projects.', h1: '' }, page).find((i) => i.code === 'number')!.detail).toContain('"500 projects"');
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
  it('the same word about something else, or denied, is no proof', () => {
    const setup: SnippetContext = { ...page, current: { title: 'Company Setup', description: 'Setup.', h1: 'Company setup' }, clickedSearches: [], mainSearch: 'company setup dubai', facts: '', otherTitles: [],
      pageText: 'Company setup in Dubai. Choose a free zone. Bring a certified copy of your passport. Approval is not guaranteed. We are not the cheapest. We work with leading banks. Salik top-up. 100% ownership. You need 3 documents. Feel free to call.' };
    for (const title of ['Free Company Setup in Dubai', 'Certified Company Setup Experts', 'Guaranteed Company Setup', 'Cheapest Company Setup', 'Leading Company Setup Firm', 'Top Company Setup', '#1 Company Setup', 'Company Setup: 100% Success', 'Company Setup, 100% Refund', 'Same Day Company Setup', 'Company Setup Trusted by Banks'])
      expect(codes({ title, description: 'We set up companies.', h1: '' }, setup), title).toContain('claim');
    expect(codes({ title: 'Company Setup in 3 Days', description: 'We set up companies.', h1: '' }, setup)).toContain('number');
    for (const title of ['Free Zone Company Setup in Dubai', 'Freezone Company Setup', 'Company Setup with 100% Ownership', 'Company Setup: 3 Documents You Need']) expect(codes({ title, description: 'We set up companies.', h1: '' }, setup), title).toEqual([]);
  });
  it('a supported claim, singular and plural, number words and the company name pass', () => {
    const c: SnippetContext = { ...page, pageText: 'The leading racking installer in Dubai. Installed in six to eight weeks, in three steps. Racking services for companies.', current: { title: 'Racking Services for Companies', description: 'x', h1: 'Racking' }, brandNames: ['Pier 7', 'Best Buy Movers'], mainSearch: 'racking services', clickedSearches: [], otherTitles: [] };
    const ok = { description: 'Racking installed.', h1: '' };
    for (const title of ['Leading Racking Installer: Service for a Company', 'Racking Service in 6 to 8 Weeks', 'Racking Service in 3 Steps', 'Racking Services | Pier 7', 'Racking Services | Best Buy Movers']) expect(codes({ ...ok, title }, c), title).toEqual([]);
    expect(checkSnippet({ ...ok, title: 'Racking for Teams' }, c).find((i) => i.code === 'search_lost')!.detail).toContain('"services"');
  });
  it('keeps the page language', () => {
    const ar: SnippetContext = { ...page, pageText: 'أرفف المستودعات في دبي', current: { title: 'أرفف المستودعات', description: 'أرفف', h1: 'أرفف المستودعات' }, clickedSearches: ['أرفف المستودعات'], mainSearch: 'أرفف المستودعات', otherTitles: [] };
    expect(codes({ title: 'أرفف المستودعات في دبي', description: 'تركيب أرفف المستودعات', h1: 'أرفف المستودعات' }, ar)).toEqual([]);
    expect(codes({ title: 'Warehouse Racking Dubai', description: 'Racking', h1: '' }, ar)).toContain('language');
    expect(codes({ title: 'أرفف المستودعات Microsoft Dynamics Business Central Warehouse', description: 'أرفف', h1: '' }, ar)).toEqual([]);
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
