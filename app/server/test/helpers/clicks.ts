import type { GscQuery, GscReader, GscRow } from '../../src/services/google';
import type { ReadingDeps } from '../../src/services/clickReading';

// no app code is loaded here: the mocks of the app's own modules use this file
const dayPlus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

/** CLICKS TO WIN tests: a made-up Search Console for acme.example. Figures are per 28 days; `at` lets them differ between periods. */
export interface FakeRow {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
  device?: string;
  country?: string;
}
export const DOMAIN = 'acme.example';
export const u = (path: string) => `https://${DOMAIN}/${path}`;
/** nine ordinary pages that earn about their usual clicks, and /pricing at #1 with almost none */
export const SITE: FakeRow[] = [
  ...Array.from({ length: 9 }, (_, i) => ({ query: `invoice topic ${i}`, page: u(`p${i}`), clicks: 40, impressions: 800, position: 1 })),
  { query: 'invoice software price', page: u('pricing'), clicks: 4, impressions: 900, position: 1 },
  { query: 'invoice software price', page: u('pricing#plans'), clicks: 1, impressions: 300, position: 1, country: 'gbr' },
  { query: 'invoice archive rules', page: u('archive'), clicks: 0, impressions: 2500, position: 14 },
  { query: 'acme', page: u(''), clicks: 50, impressions: 100, position: 1 },
];
export interface FakeGoogle {
  rows: (q: GscQuery) => FakeRow[];
  /** clicks and impressions Google counts for a page without naming the search */
  unnamed?: { page: string; clicks: number; impressions: number }[];
  ai?: { page: string; impressions: number }[] | 'refused';
  /** the days with final figures, given the asked range */
  days?: (q: GscQuery) => string[];
  asked: GscQuery[];
  fail?: Error;
}
export function fakeGoogle(g: FakeGoogle): GscReader {
  const row = (keys: string[], r: { clicks?: number; impressions: number; position?: number }): GscRow => ({ keys, clicks: r.clicks ?? 0, impressions: r.impressions, position: r.position ?? 1 });
  return {
    property: `sc-domain:${DOMAIN}`,
    read: async (q) => {
      g.asked.push(q);
      if (g.fail) throw g.fail;
      const done = (rows: GscRow[]) => ({ rows, capped: false });
      if (q.dimensions[0] === 'date') {
        const all: string[] = [];
        for (let d = q.start; d <= dayPlus(q.end, -2); d = dayPlus(d, 1)) all.push(d);
        return done((g.days?.(q) ?? all).map((d) => row([d], { impressions: 1 })));
      }
      if (q.ai) {
        if (g.ai === 'refused') throw new Error('Invalid scope');
        return done((g.ai ?? []).map((x) => row([x.page], x)));
      }
      const rows = g.rows(q);
      if (q.dimensions[0] === 'query') return done(rows.map((r) => row([r.query, r.page, r.device ?? 'DESKTOP', r.country ?? 'usa'], r)));
      return done([...rows, ...(g.unnamed ?? []).map((x) => ({ ...x, device: 'DESKTOP', position: 3 }))].map((r) => row([r.page, ('device' in r && r.device) || 'DESKTOP'], r)));
    },
  };
}
export const html = (o: { title?: string; description?: string; h1?: string; text?: string; head?: string }) =>
  `<!doctype html><html lang="en"><head>${o.head ?? ''}<title>${o.title ?? ''}</title>${o.description ? `<meta name="description" content="${o.description}">` : ''}</head><body><nav>Menu</nav><main><h1>${o.h1 ?? ''}</h1><p>${o.text ?? 'Invoice software for small teams. Plans start at 20 a month.'}</p></main></body></html>`;
export const readingDepsOf = (g: FakeGoogle, over: Partial<ReadingDeps> = {}): ReadingDeps => ({
  google: async () => fakeGoogle(g),
  fetchPage: async (url) => ({ status: 200, text: html({ title: 'Pricing', h1: 'Pricing' }), finalUrl: url }),
  results: async () => null,
  unusable: async () => new Set(),
  titles: async () => [],
  holds: async () => () => null,
  ...over,
});
