/**
 * Rank protection (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md): shared row types and constants.
 * Columns mirror ladder_common.py RANK_PROTECT_COLS / READINGS_COLS / KEYWORD_STATE_COLS / RANK_DECISIONS_COLS (one source: change both).
 */

/** only platform admins switch rank protection for a website until the owner opens it (like AI_RANK_OPEN_TO_CLIENTS) */
export const RANK_PROTECT_OPEN_TO_CLIENTS = false;

export const RANK_PROTECT_MODES = ['off', 'shadow', 'on'] as const;
export type RankProtectMode = (typeof RANK_PROTECT_MODES)[number];

/** '' in the table = off */
export function rankProtectModeOf(v: unknown): RankProtectMode {
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'shadow' || s === 'on' ? s : 'off';
}

export type RankState = 'new' | 'climbing' | 'holding' | 'won' | 'watch' | 'slipping' | 'lost' | 'volatile' | 'recovering' | 'parked';
export const RANK_STATES: readonly RankState[] = ['new', 'climbing', 'holding', 'won', 'watch', 'slipping', 'lost', 'volatile', 'recovering', 'parked'];
/** states in which nothing rewrites the page by itself and the parallel advice is suppressed (CONTRACTS C8, C9.5) */
export const RANK_HELD_STATES: readonly RankState[] = ['watch', 'slipping', 'lost', 'recovering', 'parked'];

export type RankChoice = 'leave' | 'refresh' | 'replan' | 'stop' | 'snooze' | 'remind';
export const RANK_CHOICES: readonly RankChoice[] = ['leave', 'refresh', 'replan', 'stop', 'snooze', 'remind'];

/** seo_rank_protect: key '<site_id>|_site' (switch) or '<site_id>|<ladder_id>' (Look after) */
export interface RankProtectRow {
  key: string; site_id: string; domain: string; ladder_id: string; mode: string; read_cap: number | null;
  look_after: boolean | null; look_after_cap: number | null; look_after_since: string; look_after_by: string;
  updated_at: string; updated_by: string;
}

/** seo_rank_readings: one clean reading of a protected search (engine-only writer) */
export interface RankReadingRow {
  key: string; site_id: string; domain: string; ladder_id: string; keyword: string; location_code: number | null;
  checked_at: string; site_position: number | null; site_url: string; target_url: string; target_position: number | null;
  own_json: string; n: number | null; clean: boolean | null; top10_json: string; src: string; failed: string;
  /** fix-kit2 (2026-12-16): the reading's top 20 (D7 tells a page new to the results from one that sat at #11-#20) and the AI Overview its
   *  answer carried ('cited' | 'present' | ''). Rows stored before then have neither column (or an empty one): read with rankReadingTops */
  top20_json?: string; aio?: string;
}

/** seo_rank_readings exactly as the engine defines it (ladder_common.py READINGS_COLS, in order) */
export const RANK_READINGS_COLUMNS = [
  'key', 'site_id', 'domain', 'ladder_id', 'keyword', 'location_code', 'checked_at', 'site_position', 'site_url', 'target_url', 'target_position',
  'own_json', 'n', 'clean', 'top10_json', 'src', 'failed', 'top20_json', 'aio',
] as const satisfies readonly (keyof RankReadingRow)[];

/** one result of a stored reading's top list: the site (domain, no www), its kind ('' when not stored) and its place */
export interface RankReadingTop { domain: string; kind: string; p: number }

const topHost = (u: unknown) => {
  const m = String(u ?? '').toLowerCase().match(/^(?:[a-z][a-z0-9+.-]*:\/\/)?([^/?#:\s]+)/);
  return m ? m[1]!.replace(/^www\./, '').replace(/\.$/, '') : '';
};
const topList = (v: unknown): RankReadingTop[] | null => {
  let t: unknown = v;
  if (typeof v === 'string') {
    if (!v.trim()) return null;
    try {
      t = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(t) || !t.length) return null;
  return t
    .map((x, i) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const p = Number(o.p);
      return typeof x === 'string'
        ? { domain: topHost(x), kind: '', p: i + 1 }
        : { domain: topHost(o.domain ?? o.d ?? o.url ?? o.u ?? o.host), kind: String(o.kind ?? o.k ?? '').trim(), p: Number.isFinite(p) && p > 0 ? p : i + 1 };
    })
    .filter((x) => x.domain);
};

/**
 * RP fix-app4: a stored reading's results, read safely whatever its age (the engine kit's topOf): `top10` always (empty when it has none),
 * `top20` only when the reading stored one (null for rows from before 2026-12-16, an empty or unreadable column), and `aio` ('cited' |
 * 'present' | '': none stored, or not a known value). Pure; never throws.
 */
export function rankReadingTops(row: Partial<RankReadingRow> | Record<string, unknown> | null | undefined): { top10: RankReadingTop[]; top20: RankReadingTop[] | null; aio: '' | 'cited' | 'present' } {
  const r = (row ?? {}) as Record<string, unknown>;
  const aio = String(r.aio ?? '').trim().toLowerCase();
  return {
    top10: (topList(r.top10_json) ?? []).slice(0, 10),
    top20: topList(r.top20_json)?.slice(0, 20) ?? null,
    aio: aio === 'cited' || aio === 'present' ? aio : '',
  };
}

/** seo_keyword_state: one row per site x keyword x market (engine-only writer) */
export interface KeywordStateRow {
  key: string; site_id: string; domain: string; keyword: string; location_code: number | null; ladder_id: string;
  rung: number | null; target_url: string; holder_url: string; site_url: string; displaced: boolean | null; earned: boolean | null;
  state: string; state_since: string; prev_state: string; hold_reason: string; episode: string; episode_at: string;
  band: string; baseline: number | null; baseline_src: string; site_position: number | null; target_position: number | null;
  g_position: number | null; g_impressions: number | null; g_days: number | null; g_prev_position: number | null; g_prev_impressions: number | null;
  share: number | null; share_prev: number | null; diagnosis: string; diagnosis_sure: string; diagnosis_json: string;
  choices_json: string; incident: string; tier: number | null; action: string; action_at: string; action_ref: string;
  outcome: string; outcome_at: string; attempts: number | null; events_json: string; basis_json: string;
  mode: string; updated_at: string;
}

/** seo_rank_decisions: key '<state key>|<episode>' (app-only writer) */
export interface RankDecisionRow {
  key: string; site_id: string; domain: string; state_key: string; episode: string; choice: string;
  until: string; by: string; at: string; request_id: string; credits: number | null; note: string;
}

/** seo_rank_decisions exactly as the engine defines it: the app creates the table with these columns when it is missing */
export const RANK_DECISIONS_COLUMNS = [
  { name: 'key', type: 'string' }, { name: 'site_id', type: 'string' }, { name: 'domain', type: 'string' },
  { name: 'state_key', type: 'string' }, { name: 'episode', type: 'string' }, { name: 'choice', type: 'string' },
  { name: 'until', type: 'string' }, { name: 'by', type: 'string' }, { name: 'at', type: 'string' },
  { name: 'request_id', type: 'string' }, { name: 'credits', type: 'number' }, { name: 'note', type: 'string' },
] as const;
