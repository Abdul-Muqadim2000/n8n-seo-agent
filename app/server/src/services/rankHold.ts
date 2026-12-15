import { cycleNorm, LRU } from '@seo/shared';

// Rank protection's cadence hold (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C8), the app's copy of the engine's rule
// (n8n/seo-agent/v5/code/Cadence_Plan.js, the RANK PROTECTION blocks; the switch and the keys are the engine kit's RST, v5/code/_rank_state.js).
// The kit's generated app copy does not exist yet, so the few [stable] RST rules this needs are mirrored here word for word (mode, urlKey, the held
// and fell states). Both sides run every case of ONE file, n8n/seo-agent/harness/rank_hold_cases.json (harness scenarios_rp_cadence.js there,
// server/test/rankHold.test.ts here): a disagreement is a defect on one side.
//
// The rule (owner: nothing that ranked is rewritten without the client's yes), per website from its seo_rank_protect `_site` row:
// - on: a pick is HELD (a suggestion with the reason) when its page (existing page, or a ladder page's planned address; host-agnostic) is the
//   target, the holder or the site's ranking page of a search the website EARNED (seo_keyword_state earned, any state), or its keyword is such a
//   search (LRU.sameSearch in the website's market); every pick of a ladder whose main keyword fell (slipping / lost) with no decision of the client
//   in that fall's episode (seo_rank_decisions; snooze / remind is no decision) waits, new rungs included. Exempt: an item the client approved for
//   this cycle. The keyword states could not be read: no existing page is rewritten on its own.
// - shadow: the same rule marks the item (`rpWouldBlock`) and holds nothing. off (no row, or an unread switch): nothing changes.
// - the kill switch (seo_cache rp:kill; unread = killed, RST.killed) never lifts a hold: the plan only says so (`killed`).

type Row = Record<string, unknown>;
const S = (v: unknown) => (v == null ? '' : String(v)).trim();
const lc = (v: unknown) => S(v).toLowerCase();
const normD = (x: unknown) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');

export type RankHoldMode = 'off' | 'shadow' | 'on';
/** RST.siteKey */
export const rankSiteKey = (siteId: string) => `${S(siteId)}|_site`;
/** RST.modeOf: '' and anything else is off */
export const rankModeOf = (v: unknown): RankHoldMode => {
  const m = lc(v);
  return m === 'shadow' || m === 'on' ? m : 'off';
};
/** RST.mode: the website's `_site` row (an error row is no row); null (the table could not be read) = off */
export function rankHoldMode(rows: Row[] | null | undefined, siteId: string): RankHoldMode {
  if (!Array.isArray(rows)) return 'off';
  const r = rows.find((x) => x && !x.error && S(x.key) === rankSiteKey(siteId));
  return r ? rankModeOf(r.mode) : 'off';
}
/** RST.urlKey: no scheme, no www., host lower-cased (port and a trailing dot dropped), no query / fragment / trailing slash; '' without a scheme */
export function rankUrlKey(url: unknown): string {
  const m = S(url).match(/^https?:\/\/([^/?#]+)([^?#]*)/i);
  if (!m) return '';
  const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, '');
  const path = m[2].replace(/\/+$/, '');
  return (host + path).slice(0, 300);
}
/** RST.killed: null (unread) or any error row = killed; else the rp:kill row's value */
export const rankHoldKilled = (rows: Row[] | null | undefined): boolean =>
  rows == null || !Array.isArray(rows) || rows.some((r) => r && r.error) || rows.some((r) => r && S(r.key) === 'rp:kill' && /^(1|true|on|yes)$/i.test(S(r.value)));
/** RST.FELL: a confirmed fall */
export const RANK_FELL_STATES = ['slipping', 'lost'] as const;
const fell = (state: unknown) => (RANK_FELL_STATES as readonly string[]).includes(S(state));
const RP_UNDECIDED = new Set(['snooze', 'remind']);

/** What the cadence mirror needs (CadenceInput.rankProtect): the switch rows, the keyword states (null = could not be read), the decisions */
export interface RankHoldInput {
  switchRows?: Row[] | null;
  states?: Row[] | null;
  decisions?: Row[] | null;
  /** the seo_cache rp:kill rows (null = could not be read = killed); absent = not read (reported as not killed) */
  killRows?: Row[] | null;
}
export type RankHoldCode = 'rank_fell' | 'rank_page' | 'rank_search' | 'rank_unread';
export interface RankHoldHit {
  code: RankHoldCode;
  /** the earned search the hold protects ('' when the states could not be read) */
  search: string;
  state: string;
  url: string;
}
/** the item as the rule reads it */
export interface RankHoldItem {
  keyword: string;
  source: string;
  existingPageUrl?: string;
  targetUrl?: string;
  ladderId?: string;
  approved?: boolean;
}
export interface RankHold {
  mode: RankHoldMode;
  /** the kill switch is on (or could not be read): reported only, every hold stays */
  killed: boolean;
  /** the keyword states could not be read */
  unread: boolean;
  /** the ladders whose main keyword fell with no decision of the client in its episode (ladder id -> the head's state row) */
  fell: Map<string, Row>;
  rule: (p: RankHoldItem) => RankHoldHit | null;
}

/** The website's hold (the engine's rpMode / rpMine / rpByUrl / rpFell / rpRule). `isHead(row)`: the state row is its ladder's main keyword. */
export function rankHoldOf(input: RankHoldInput | undefined, o: { siteId: string; domain: string; market: string; ladders: { ladder_id?: unknown; rung?: unknown; keyword?: unknown }[] }): RankHold {
  const mode = rankHoldMode(input?.switchRows ?? null, o.siteId);
  const raw = input?.states === undefined ? [] : input.states;
  const unread = raw === null || raw.some((r) => r && r.error);
  const earned = (raw ?? []).filter((r) => r && !r.error && S(r.key) && (r.earned === true || /^(true|1|yes)$/i.test(S(r.earned))));
  const mine = mode === 'off' ? [] : earned.filter((r) => S(r.site_id) === o.siteId || normD(r.domain) === normD(o.domain));
  const byUrl = new Map<string, Row>();
  for (const r of mine)
    for (const u of [r.target_url, r.holder_url, r.site_url]) {
      const k = rankUrlKey(u);
      if (k && !byUrl.has(k)) byUrl.set(k, r);
    }
  const decisions = (input?.decisions ?? []).filter((d) => d && S(d.state_key));
  const decided = (r: Row) => decisions.some((d) => S(d.state_key) === S(r.key) && S(d.episode) === S(r.episode) && !RP_UNDECIDED.has(lc(d.choice)));
  const isHead = (r: Row) => Number(r.rung) === 4 || o.ladders.some((l) => S(l.ladder_id) === S(r.ladder_id) && Number(l.rung) === 4 && cycleNorm(S(l.keyword)) === cycleNorm(S(r.keyword)));
  const fellL = new Map<string, Row>();
  for (const r of mine) {
    const lid = S(r.ladder_id);
    if (lid && !fellL.has(lid) && fell(r.state) && isHead(r) && !decided(r)) fellL.set(lid, r);
  }
  const rule = (p: RankHoldItem): RankHoldHit | null => {
    if (mode === 'off' || !p || p.approved) return null;
    const lid = S(p.ladderId);
    if (lid && fellL.has(lid)) {
      const r = fellL.get(lid)!;
      return { code: 'rank_fell', search: S(r.keyword), state: S(r.state), url: '' };
    }
    for (const u of [p.existingPageUrl, p.source === 'ladder' ? p.targetUrl : '']) {
      const k = rankUrlKey(u);
      const r = k ? byUrl.get(k) : undefined;
      if (r) return { code: 'rank_page', search: S(r.keyword), state: S(r.state), url: String(u) };
    }
    const r = mine.find((x) => LRU.sameSearch(p.keyword, String(x.keyword ?? ''), o.market));
    if (r) return { code: 'rank_search', search: S(r.keyword), state: S(r.state), url: String(p.existingPageUrl || '') };
    if (unread && S(p.existingPageUrl)) return { code: 'rank_unread', search: '', state: '', url: String(p.existingPageUrl) };
    return null;
  };
  const killed = input && 'killRows' in input ? rankHoldKilled(input.killRows) : false;
  return { mode, killed, unread, fell: fellL, rule };
}

/** the hold's reason, word for word the engine's (Cadence_Plan.js rankWhy) */
export function rankHoldWhy(h: Pick<RankHoldHit, 'code' | 'search' | 'url'>): string {
  if (h.code === 'rank_fell') return `; the main keyword "${h.search}" of this ladder dropped in Google, so the ladder's pages wait until you choose what to do about it on the ladder's page`;
  if (h.code === 'rank_page') return `; ${h.url} ranks in Google for "${h.search}", so it is not rewritten on its own: it is only suggested`;
  if (h.code === 'rank_search') return `; your website already ranks in Google for "${h.search}", so a page for it is not written on its own: it is only suggested`;
  return `; we could not read which of your pages rank in Google this week, so ${h.url} is not rewritten on its own: it is only suggested`;
}

/**
 * The Pipeline's reads for the hold: the switch row first; only a website that is `on` reads its keyword states and decisions (off and shadow plan
 * exactly as before, the shadow marks are the engine's). A failed switch read is off; a failed state read is "could not be read" (no existing page is
 * rewritten on its own); a failed decisions read is "no decision" (a fallen ladder keeps waiting).
 */
export async function rankHoldRowsFor(siteId: string, read: { switchRows: () => Promise<Row[]>; states: () => Promise<Row[]>; decisions: () => Promise<Row[]>; kill: () => Promise<Row[]> }): Promise<RankHoldInput | undefined> {
  const sw = await read.switchRows().catch(() => null);
  if (rankHoldMode(sw, siteId) !== 'on') return undefined;
  const [states, decisions, killRows] = await Promise.all([read.states().catch(() => null), read.decisions().catch(() => [] as Row[]), read.kill().catch(() => null)]);
  return { switchRows: sw, states, decisions, killRows };
}
