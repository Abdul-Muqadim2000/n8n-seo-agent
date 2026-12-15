// RANK PROTECTION C1.3 (2026-12-15): results page pairs and the overlap the engine's RS.churn gives them (1 - entered / depth;
// n8n/seo-agent/v5/code/_rank_serp.js). The expected values were computed by running the kit itself in node (2026-12-15); the parity
// test also re-runs the kit on these pairs when the engine folder is present. null = RS.churn says the pages cannot be compared.
const u = (d: string, path = '') => `https://${d}/${path}`;
type E = string | { u: string; x?: number };
const top = (list: E[]) => list.map((x, i) => (typeof x === 'string' ? { p: i + 1, u: x, t: 't' } : { p: i + 1, ...x }));
const base = ['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com'].map((d) => u(d, 'page'));
export const OVERLAP_CASES: { name: string; older: unknown; newer: unknown; overlap: number | null }[] = [
  { name: 'the same ten pages', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top(base) }, overlap: 1 },
  { name: 'three new pages', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top([...base.slice(0, 7), u('x.com'), u('y.com'), u('z.com')]) }, overlap: 0.7 },
  { name: 'five new pages (half the page)', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top([...base.slice(0, 5), u('v.com'), u('w.com'), u('x.com'), u('y.com'), u('z.com')]) }, overlap: 0.5 },
  { name: 'six new pages, reshuffled (the whole page changed)', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top([u('s.com'), base[3], u('u.com'), base[0], u('w.com'), base[9], u('x.com'), u('y.com'), base[5], u('z.com')]) }, overlap: 0.4 },
  { name: 'www, http, trailing slash and query do not matter', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top(base.map((x) => x.replace('https://', 'http://www.') + '/?utm=1')) }, overlap: 1 },
  { name: 'an approximate address compares by site', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top(base.map((x, i) => (i === 2 ? { u: x.replace('/page', '/other'), x: 1 } : x))) }, overlap: 1 },
  { name: 'a poisoned page (Google redirect links) cannot be compared', older: { device: 'desktop', top: top(base) }, newer: { device: 'desktop', top: top(base.map((x, i) => (i < 3 ? 'https://www.google.com/goto?url=' + i : x))) }, overlap: null },
  { name: 'fewer than five results in one reading', older: { device: 'desktop', top: top(base.slice(0, 4)) }, newer: { device: 'desktop', top: top(base) }, overlap: null },
  { name: 'different devices', older: { device: 'mobile', top: top(base) }, newer: { device: 'desktop', top: top(base) }, overlap: null },
  { name: 'a trimmed tail: compared over the seven both kept', older: { device: 'desktop', top: top(base.slice(0, 7)), trimmed: 'titles+tail' }, newer: { device: 'desktop', top: top([...base.slice(0, 5), u('y.com'), u('z.com'), ...base.slice(7)]) }, overlap: 0.714 },
  { name: 'an unreadable reading', older: { device: 'desktop', top: top(base) }, newer: { unavailable: true, device: 'desktop', top: [] }, overlap: null },
  { name: 'a packed JSON string, gaps in the positions', older: JSON.stringify({ device: 'desktop', top: top(base).filter((e) => e.p !== 4) }), newer: JSON.stringify({ device: 'desktop', top: top([...base.slice(0, 6), u('q.com'), ...base.slice(7)]) }) , overlap: 0.778 },
];
