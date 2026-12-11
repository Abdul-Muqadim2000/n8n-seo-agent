// R3-P4 (backlinks round 3, item 10, 2026-12-11): the anchor mix of the live links, as the engine's Backlink Monitor writes it
// (seo_backlink_snapshots.anchors_json.mix, v5/code/_bl_anchor.js): the link text of every live linking site in five groups (brand, web
// address, page title, generic, exact keyword) plus other text and image / empty, and each exact keyword's share of the linking sites. The
// warning limit is the site's own setting (link settings `anchorKeywordLimit`, default 10%), applied here, with no minimum sample: a small
// sample is said plainly instead.

export const ANCHOR_GROUPS = ['brand', 'domain', 'title', 'generic', 'exact', 'other', 'image_or_empty'] as const;
export type AnchorGroup = (typeof ANCHOR_GROUPS)[number];
export const ANCHOR_GROUP_LABEL: Record<AnchorGroup, string> = {
  brand: 'Your name',
  domain: 'Web address',
  title: 'Page title',
  generic: 'Generic ("click here")',
  exact: 'Exact keyword',
  other: 'Other text',
  image_or_empty: 'Image or empty',
};
export const DEFAULT_ANCHOR_KEYWORD_LIMIT = 10;
/** the site setting, kept between 1% and 50% */
export const anchorLimitOf = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(50, n) : DEFAULT_ANCHOR_KEYWORD_LIMIT;
};

export interface AnchorKeywordShare { keyword: string; sites: number; share: number }
export interface AnchorMix {
  groups: Record<AnchorGroup, number>;
  shares: Record<AnchorGroup, number>;
  sites: number;
  byKeyword: AnchorKeywordShare[];
  smallSample: boolean;
  note: string;
}

const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The engine's `mix` object (snake case) as the app's shape; null when the check has not written one yet. */
export function parseAnchorMix(raw: unknown): AnchorMix | null {
  const m = rec(raw);
  if (!Object.keys(m).length) return null;
  const g = rec(m.groups), sh = rec(m.shares);
  const groups = Object.fromEntries(ANCHOR_GROUPS.map((k) => [k, num(g[k])])) as Record<AnchorGroup, number>;
  const shares = Object.fromEntries(ANCHOR_GROUPS.map((k) => [k, num(sh[k])])) as Record<AnchorGroup, number>;
  const byKeyword = (Array.isArray(m.by_keyword) ? m.by_keyword : []).map((x) => rec(x)).map((x) => ({ keyword: String(x.keyword ?? ''), sites: num(x.sites), share: num(x.share) })).filter((x) => x.keyword);
  const sites = num(m.sites);
  return { groups, shares, sites, byKeyword, smallSample: m.small_sample === true || sites < 10, note: String(m.note ?? '') };
}

const pct = (n: number) => `${n.toFixed(1).replace(/\.0$/, '')}%`;

/** The exact keywords above the site's limit, and one plain warning (empty when none is above). */
export function anchorKeywordWarnings(mix: AnchorMix | null, limit: number = DEFAULT_ANCHOR_KEYWORD_LIMIT): { over: AnchorKeywordShare[]; text: string } {
  if (!mix || !mix.sites) return { over: [], text: '' };
  const lim = anchorLimitOf(limit);
  const over = mix.byKeyword.filter((k) => k.share > lim);
  if (!over.length) return { over, text: '' };
  const names = over.map((k) => `"${k.keyword}" (${pct(k.share)})`).join(', ');
  const small = mix.sites < 10 ? ` You have ${mix.sites} linking ${mix.sites === 1 ? 'site' : 'sites'}, so one link moves this a lot.` : '';
  return { over, text: `${names} ${over.length === 1 ? 'is' : 'are'} above your limit of ${lim}% of linking sites. Ask new links to use your name or the page title.${small}` };
}

/** The small-sample sentence ('' from 10 linking sites up). */
export const anchorSampleNote = (mix: AnchorMix | null): string =>
  !mix || !mix.sites ? 'No live link with its text read yet.' : mix.sites < 10 ? `Only ${mix.sites} linking ${mix.sites === 1 ? 'site' : 'sites'} so far: one new link moves these shares a lot.` : '';
