// R3-P4 (backlinks round 3, contract 12, 2026-12-11): the weekly backlink scorecard. The engine's Link Builder writes one row per site and ISO
// week (seo_backlink_scorecard): real referring sites, impressions of the pages real links point to (last 28 days, Search Console), links
// won, and the AI "Named" rate (percent). The Backlinks page shows the last 8 weeks as a strip of four tiles. A figure the engine could not
// measure is null and is shown as "not measured", never as 0.

export interface BacklinkScorecardRow {
  site_id: string; domain: string; week: string; real_domains: number | null; linked_pages_impressions: number | null; links_won: number | null; named_rate: number | null; created_at: string;
}
export interface ScorecardWeek { week: string; realDomains: number | null; linkedPagesImpressions: number | null; linksWon: number | null; namedRate: number | null; createdAt: string }
export type ScorecardKey = 'realDomains' | 'linkedPagesImpressions' | 'linksWon' | 'namedRate';
// AUDIT F-6 (2026-12-12): `noChange` says why a tile shows no change over the weeks. The AI "Named" rate of two weeks can come from
// different question panels and engines and has no sample size here (the AI visibility page refuses exactly that comparison), and the
// impressions of linked pages are summed over a page set that grows when a link to a new page is found, so their difference mixes "more
// pages counted" with "pages shown more". Both show the latest value and the weeks' values, never a change.
export const SCORECARD_TILES: { key: ScorecardKey; label: string; help: string; unit: '' | '%'; noChange?: string }[] = [
  { key: 'realDomains', label: 'Referring sites', help: 'Real websites that link to you (link farms and automatic report pages left out).', unit: '' },
  {
    key: 'linkedPagesImpressions',
    label: 'Impressions of linked pages',
    help: 'How often Google showed the pages your links point to, over the last 28 days.',
    unit: '',
    noChange: 'No change over the weeks is shown: the pages counted grow when a link to a new page is found, so a rise can be more pages, not pages shown more.',
  },
  { key: 'linksWon', label: 'Links won', help: 'Sites we wrote to that now link to you, found on their page by our check.', unit: '' },
  {
    key: 'namedRate',
    label: 'Named in AI answers',
    help: 'The share of AI answers to your questions that name you, from the latest AI visibility check.',
    unit: '%',
    noChange: 'No change over the weeks is shown: two weeks can ask different questions on different AI engines. The AI visibility page compares weeks only when that is fair.',
  },
];
export const SCORECARD_WEEKS = 8;

const nn = (v: unknown): number | null => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** The last 8 weeks, oldest first, one row per week (the latest write of a week wins). */
export function scorecardWeeks(rows: readonly Partial<BacklinkScorecardRow>[]): ScorecardWeek[] {
  const by = new Map<string, ScorecardWeek>();
  for (const r of rows) {
    const week = String(r.week ?? '');
    if (!/^\d{4}-W\d{2}$/.test(week)) continue;
    const w: ScorecardWeek = { week, realDomains: nn(r.real_domains), linkedPagesImpressions: nn(r.linked_pages_impressions), linksWon: nn(r.links_won), namedRate: nn(r.named_rate), createdAt: String(r.created_at ?? '') };
    const old = by.get(week);
    if (!old || w.createdAt > old.createdAt) by.set(week, w);
  }
  return [...by.values()].sort((a, b) => a.week.localeCompare(b.week)).slice(-SCORECARD_WEEKS);
}

/** One tile: the latest value, the change since the first measured week of the strip, and the series for a sparkline. */
export function scorecardTile(weeks: readonly ScorecardWeek[], key: ScorecardKey): { value: number | null; change: number | null; series: (number | null)[]; measured: number } {
  const series = weeks.map((w) => w[key]);
  const known = series.filter((v): v is number => v != null);
  const value = series.length ? series[series.length - 1] ?? null : null;
  const first = known[0];
  const comparable = !SCORECARD_TILES.find((t) => t.key === key)?.noChange;
  return { value, change: comparable && value != null && first != null && known.length > 1 ? Math.round(10 * (value - first)) / 10 : null, series, measured: known.length };
}
