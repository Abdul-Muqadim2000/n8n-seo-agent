// B3 (launch gaps 2026-12-16, backlinks spec feature 5): competitors' links. The Backlink Monitor reads the strongest linking sites of each
// chosen competitor from DataForSEO's link index once a month (up to 5 competitors, 100 sites each) and the sites new to them each week
// (up to 3 competitors), and stores one row per website x competitor x linking site in `seo_competitor_links` (engine kit
// n8n/seo-agent/v5/code/_comp_links.js). This module is the one app rule over those rows: which are current, which competitors a site
// links to, the method groups and their labels, the filters, the CSV file and the pitch type "Make a pitch" asks for.
// Honest about the data: it is DataForSEO's index (not Ahrefs'), and no Ahrefs DR is ever shown for a competitor's link (the free DR
// endpoint's licence covers the website's own links only).
import type { DtRow } from './tables';
import type { BacklinkPitch } from './data';
import { csvCell } from './identity';

/** one stored row (the engine's columns, n8n/seo-agent/ladder_common.py COMP_LINKS_COLS) */
export interface CompetitorLinkRow extends DtRow {
  site_id: string; domain: string; competitor: string; ref_domain: string; source_url: string; source_title: string; target_url: string; anchor: string;
  rank: number | null; page_rank: number | null; spam_score: number | null; dofollow: boolean | null; rel: string; first_seen: string; method: string; method_why: string;
  links_to_us: boolean | null; shared_n: number | null; competitors: string; source: string; seen_at: string; read_at: string; new_at: string;
}

export const COMP_LINK_METHODS = ['guest_post', 'resource', 'directory', 'editorial', 'forum', 'other'] as const;
export type CompLinkMethod = (typeof COMP_LINK_METHODS)[number];
/** the same words as the engine's report (CPL.LABEL) */
export const COMP_LINK_METHOD_LABEL: Record<CompLinkMethod, string> = {
  guest_post: 'Guest post',
  resource: 'Resource page',
  directory: 'Directory or list',
  editorial: 'Editorial or news',
  forum: 'Forum or community',
  other: 'Other',
};
/** what each group usually takes to win (shown under the group heading) */
export const COMP_LINK_METHOD_HINT: Record<CompLinkMethod, string> = {
  guest_post: 'They wrote an article for this site. Offer a useful article of your own.',
  resource: 'A page that lists useful links. Ask to be added where you fit.',
  directory: 'A listing or a "best of" list. Most take a submission or a profile.',
  editorial: 'A news or editorial mention. Pitch a story, data or an expert quote.',
  forum: 'A community thread. Take part with real answers; links here are rarely followed.',
  other: 'A link we could not place in a group. Open the page to see how they got it.',
};
export const compLinkMethodOf = (m: unknown): CompLinkMethod => ((COMP_LINK_METHODS as readonly string[]).includes(String(m)) ? (String(m) as CompLinkMethod) : 'other');

/** a stored row older than this (not read again by a monthly or weekly check) has dropped out of the competitor's top sites */
export const COMP_LINKS_CURRENT_DAYS = 40;
/** a row first seen by a weekly check within this many days is "new" */
export const COMP_LINKS_NEW_DAYS = 8;
export const COMP_LINKS_SOURCE_NOTE =
  "From DataForSEO's link index: the strongest 100 linking sites of each competitor, read once a month, and the sites new to them each week. Rank is DataForSEO's, 0 to 1,000. Another tool's index finds other links.";

export interface CompetitorLink {
  competitor: string;
  refDomain: string;
  sourceUrl: string;
  sourceTitle: string;
  targetUrl: string;
  anchor: string;
  /** DataForSEO rank of the linking site (0-1,000) */
  rank: number;
  pageRank: number;
  spamScore: number;
  dofollow: boolean;
  rel: string;
  firstSeen: string;
  method: CompLinkMethod;
  methodWhy: string;
  linksToUs: boolean;
  /** every tracked competitor this site links to (this row's included) */
  competitors: string[];
  sharedN: number;
  /** monthly | weekly: the check that found it first */
  source: string;
  seenAt: string;
  readAt: string;
  newAt: string;
  /** first seen by a weekly check in the last COMP_LINKS_NEW_DAYS days */
  isNew: boolean;
  /** the pitch type "Make a pitch" asks for: a site linking to 2+ competitors is a gap site */
  pitchType: 'gap' | 'comp_new';
  pitch?: BacklinkPitch;
}

export interface CompLinkAlert {
  competitor: string;
  refDomain: string;
  sourceUrl: string;
  method: CompLinkMethod;
  methodLabel: string;
  rank: number;
  rel: string;
  firstSeen: string;
  text: string;
}

export interface CompetitorLinksView {
  links: CompetitorLink[];
  /** the competitors read (the latest check's list, else the ones in the rows) */
  competitors: string[];
  /** the newest read of any row ('' = none) */
  readAt: string;
  /** the latest check that read competitors: its new-link alerts and what each read returned */
  latest: { checkedAt: string; alerts: CompLinkAlert[]; newCount: number; read: { competitor: string; ok: boolean; error: string; rows: number }[] } | null;
}

const s = (v: unknown) => (v == null ? '' : String(v));
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const low = (v: unknown) => s(v).trim().toLowerCase().replace(/^www\./, '');
const ms = (v: unknown) => { const t = Date.parse(s(v)); return Number.isFinite(t) ? t : 0; };

export const compLinkPitchType = (sharedN: number): 'gap' | 'comp_new' => (sharedN >= 2 ? 'gap' : 'comp_new');

/**
 * The current rows as the page shows them: read in the last COMP_LINKS_CURRENT_DAYS days, for a competitor still tracked (when the list is
 * known), one per competitor x linking site (the newest read). Which competitors a site links to is counted again over the current rows and
 * the engine's own list (which also carries the link gap). `ours` is the set of sites that link to us now (the link ledger): a stored row
 * says what was true when it was read.
 */
export function competitorLinksOf(rows: readonly Partial<CompetitorLinkRow>[], o: { now?: number; tracked?: readonly string[]; ours?: ReadonlySet<string> } = {}): CompetitorLink[] {
  const now = o.now ?? Date.now();
  const tracked = new Set((o.tracked ?? []).map(low).filter(Boolean));
  const ours = o.ours ?? new Set<string>();
  const cur = new Map<string, Partial<CompetitorLinkRow>>();
  for (const r of rows) {
    const c = low(r.competitor); const d = low(r.ref_domain);
    if (!c || !d) continue;
    if (tracked.size && !tracked.has(c)) continue;
    const at = ms(r.read_at);
    if (!at || (now - at) / 864e5 > COMP_LINKS_CURRENT_DAYS) continue;
    const k = c + '|' + d; const prev = cur.get(k);
    if (!prev || at > ms(prev.read_at)) cur.set(k, r);
  }
  const by = new Map<string, Set<string>>();
  const add = (d: string, c: string) => { if (!d || !c || (tracked.size && !tracked.has(c))) return; if (!by.has(d)) by.set(d, new Set()); by.get(d)!.add(c); };
  for (const r of cur.values()) {
    const d = low(r.ref_domain); add(d, low(r.competitor));
    for (const c of s(r.competitors).split(',')) add(d, low(c));
  }
  const usBy = new Map<string, boolean>();
  for (const r of cur.values()) { const d = low(r.ref_domain); const prev = usBy.get(d); usBy.set(d, (prev ?? false) || r.links_to_us === true || ours.has(d)); }
  const out: CompetitorLink[] = [];
  for (const r of cur.values()) {
    const d = low(r.ref_domain); const comps = [...(by.get(d) ?? new Set([low(r.competitor)]))].sort();
    const newAt = s(r.new_at); const sharedN = comps.length;
    out.push({
      competitor: low(r.competitor), refDomain: d, sourceUrl: s(r.source_url), sourceTitle: s(r.source_title), targetUrl: s(r.target_url), anchor: s(r.anchor),
      rank: n(r.rank), pageRank: n(r.page_rank), spamScore: n(r.spam_score), dofollow: r.dofollow === true, rel: s(r.rel) || (r.dofollow ? 'follow' : 'nofollow'),
      firstSeen: s(r.first_seen), method: compLinkMethodOf(r.method), methodWhy: s(r.method_why), linksToUs: usBy.get(d) ?? false, competitors: comps, sharedN,
      source: s(r.source), seenAt: s(r.seen_at), readAt: s(r.read_at), newAt,
      isNew: !!newAt && s(r.source) === 'weekly' && (now - ms(newAt)) / 864e5 <= COMP_LINKS_NEW_DAYS, pitchType: compLinkPitchType(sharedN),
    });
  }
  return out.sort((a, b) => b.sharedN - a.sharedN || b.rank - a.rank || a.refDomain.localeCompare(b.refDomain) || a.competitor.localeCompare(b.competitor));
}

export interface CompLinkFilter { competitor?: string; method?: CompLinkMethod | ''; shared?: boolean; notUs?: boolean }
export function filterCompetitorLinks(links: readonly CompetitorLink[], f: CompLinkFilter): CompetitorLink[] {
  const c = low(f.competitor);
  return links.filter((x) => (!c || x.competitor === c) && (!f.method || x.method === f.method) && (!f.shared || x.sharedN >= 2) && (!f.notUs || !x.linksToUs));
}

/** the groups in a fixed order (only the ones with rows) */
export function groupCompetitorLinks(links: readonly CompetitorLink[]): { method: CompLinkMethod; label: string; hint: string; links: CompetitorLink[] }[] {
  return COMP_LINK_METHODS.map((m) => ({ method: m, label: COMP_LINK_METHOD_LABEL[m], hint: COMP_LINK_METHOD_HINT[m], links: links.filter((x) => x.method === m) })).filter((g) => g.links.length > 0);
}

/** every column the page knows (the CSV export) */
export const COMP_LINK_CSV_COLUMNS = ['competitor', 'linking_site', 'their_page', 'page_title', 'links_to', 'anchor', 'method', 'method_why', 'dataforseo_rank', 'dataforseo_page_rank', 'spam_score', 'rel', 'first_seen', 'links_to_you', 'competitors_linked', 'competitors_linked_count', 'found_by', 'first_read', 'last_read', 'new_since'] as const;
export function competitorLinksCsv(links: readonly CompetitorLink[]): string {
  const rows = links.map((x) => [x.competitor, x.refDomain, x.sourceUrl, x.sourceTitle, x.targetUrl, x.anchor, COMP_LINK_METHOD_LABEL[x.method], x.methodWhy, x.rank, x.pageRank, x.spamScore, x.rel, x.firstSeen, x.linksToUs ? 'yes' : 'no', x.competitors.join(' | '), x.sharedN, x.source === 'weekly' ? 'weekly check' : 'monthly check', x.seenAt, x.readAt, x.newAt].map(csvCell).join(','));
  return [COMP_LINK_CSV_COLUMNS.map(csvCell).join(','), ...rows].join('\r\n') + '\r\n';
}

/** the competitor block a backlink snapshot carries (values_json.comp_links; null: that check read no competitor) */
export function compLinksSnapshotOf(v: unknown): { alerts: CompLinkAlert[]; newCount: number; competitors: string[]; read: { competitor: string; ok: boolean; error: string; rows: number }[] } | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const sum = (o.summary && typeof o.summary === 'object' ? o.summary : {}) as Record<string, unknown>;
  const alerts = (Array.isArray(o.alerts) ? o.alerts : []).filter((a): a is Record<string, unknown> => !!a && typeof a === 'object').map((a) => {
    const method = compLinkMethodOf(a.method);
    return { competitor: low(a.competitor), refDomain: low(a.ref_domain), sourceUrl: s(a.source_url), method, methodLabel: COMP_LINK_METHOD_LABEL[method], rank: n(a.rank), rel: s(a.rel), firstSeen: s(a.first_seen), text: s(a.text) };
  }).filter((a) => a.competitor && a.refDomain && a.text);
  const read = (Array.isArray(sum.read) ? sum.read : []).filter((r): r is Record<string, unknown> => !!r && typeof r === 'object').map((r) => ({ competitor: low(r.competitor), ok: r.ok === true, error: s(r.error), rows: n(r.rows) }));
  return { alerts, newCount: n(sum.new_count), competitors: (Array.isArray(sum.competitors) ? sum.competitors : []).map(low).filter(Boolean), read };
}
