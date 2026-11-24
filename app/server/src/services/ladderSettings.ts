import {
  DEFAULT_AUTOPILOT_LEVEL,
  cycleNorm,
  LADDER_SETTINGS_COLUMNS,
  LADDER_SITE_ROW,
  n8nSiteId,
  COUNTRIES,
  ladderRungRow,
  type CandidateKi,
  type ContentLogRow,
  type LadderPrefs,
  type LadderRow,
  type SitePageRow,
  type LadderSettingsInput,
  type LadderSettingsRow,
  type SiteAutomation,
  type SiteAutomationInput,
} from '@seo/shared';
import type { SiteRow } from '../db/schema';
import { badRequest, conflict, HttpError, notFound } from '../lib/errors';
import { deleteRows, EngineWriteError, ensureTable, insertRows, rows as n8nRows, siteRows, upsertRow } from '../n8n/client';
import { siteAutomation } from './ladders';

// The person's controls over the keyword ladders of a website, written to n8n's seo_ladder_settings (one row per ladder, plus the
// '_site' row with the website's defaults; the Content Cadence reads them every Monday, Cadence_Plan.js). The pure functions
// decide what to write; the async ones read the current rows (fresh), write them and drop the cached reads.
//
// - A ladder row the app creates without a mode keeps mode '' (= the website's default mode applies) and status 'active'.
// - Priorities: a ladder that gets a row needs a priority, or it would jump in the order (ladders with a priority come first). It
//   gets the next number after the existing ones, and so does every ladder without a priority ahead of it in the visible order.
// - The app never writes 'stuck' (n8n would stop writing the ladder; it is display-only) and writes 'won' only from the rank
//   tracker's callback.

export interface SettingsWrite {
  ladderId: string;
  /** the columns to set: only the changed ones for an existing row, the whole row for a new one */
  data: Record<string, unknown>;
  insert: boolean;
}

const COLUMN_NAMES = new Set<string>(LADDER_SETTINGS_COLUMNS.map((c) => c.name));
/** the ISO code of a website's country name ('' when unknown): the market of the same-search rule */
const isoOfCountry = (c: unknown): string => COUNTRIES.find((x) => x.name.toLowerCase() === String(c ?? '').trim().toLowerCase() || x.iso === String(c ?? '').trim().toUpperCase())?.iso ?? '';
const prioOf = (r: LadderSettingsRow | undefined) => (r && Number(r.priority) >= 1 ? Number(r.priority) : Infinity);

/** Only real columns of seo_ladder_settings (n8n refuses unknown ones). */
export function settingsData(d: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(d).filter(([k, v]) => COLUMN_NAMES.has(k) && v !== undefined));
}

function settingsByLadder(settings: LadderSettingsRow[]): Map<string, LadderSettingsRow> {
  return new Map(settings.filter((r) => r.ladder_id && r.ladder_id !== LADDER_SITE_ROW).map((r) => [String(r.ladder_id), r]));
}

/** The website's ladders in the order the cadence serves them: settings priority, then the oldest start, then the id. */
export function ladderOrder(ladders: LadderRow[], settings: LadderSettingsRow[]): string[] {
  const of = settingsByLadder(settings);
  const start = new Map<string, string>();
  for (const r of ladders) {
    if (!r.ladder_id) continue;
    const s = String(r.start_date || '');
    const cur = start.get(r.ladder_id);
    if (cur === undefined || (s && (!cur || s < cur))) start.set(r.ladder_id, s);
  }
  const startOf = (id: string) => start.get(id) || String(of.get(id)?.created_at || '');
  return [...start.keys()].sort((a, b) => prioOf(of.get(a)) - prioOf(of.get(b)) || startOf(a).localeCompare(startOf(b)) || a.localeCompare(b));
}

/** A new ladder row: mode '' follows the website's default. */
function newLadderRow(site: { domain: string }, ladderId: string, ladders: LadderRow[], now: string, extra: Record<string, unknown>): Record<string, unknown> {
  const rows = ladders.filter((r) => r.ladder_id === ladderId);
  const head = rows.find((r) => Number(r.rung) === 4)?.keyword || rows[0]?.head_keyword || '';
  return settingsData({
    ladder_id: ladderId,
    site_id: n8nSiteId(site.domain),
    domain: site.domain,
    head_keyword: head,
    mode: '',
    status: 'active',
    plan_type: '',
    source: 'app',
    opportunities: '',
    auto_start: false,
    chosen_by: '',
    created_at: now,
    updated_at: now,
    ...extra,
  });
}

function write(site: { domain: string }, ladders: LadderRow[], existing: LadderSettingsRow | undefined, ladderId: string, change: Record<string, unknown>, now: string): SettingsWrite {
  return existing
    ? { ladderId, insert: false, data: settingsData({ ...change, updated_at: now }) }
    : { ladderId, insert: true, data: newLadderRow(site, ladderId, ladders, now, change) };
}

/** S3-06: what a client is told when it tries to resume (or pause) an archived ladder */
export const ARCHIVED_LADDER_MESSAGE =
  'This keyword ladder is archived, so it cannot be resumed or paused. Start a new keyword ladder for this search, or contact us if it should come back.';

/** S3-06: a ladder's stored status as the cadence reads it ('' when it has no settings row: active) */
export const ladderStatusOf = (settings: LadderSettingsRow[], ladderId: string): string => String(settingsByLadder(settings).get(ladderId)?.status || '').trim().toLowerCase();

/** Writes for one ladder's mode / status (PATCH .../ladders/:ladderId), with the priorities that keep the order as it is. */
export function ladderSettingsWrites(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; ladderId: string; change: LadderSettingsInput; now: string }): SettingsWrite[] {
  const of = settingsByLadder(o.settings);
  // S3-06 (prod review 2026-11-12): an archived ladder came back as active (a repair undone, nobody knew by whom). Resume and Pause never
  // touch an archived ladder; only its mode can still change.
  if (o.change.status && ladderStatusOf(o.settings, o.ladderId) === 'archived') throw conflict(ARCHIVED_LADDER_MESSAGE, 'ladder_archived');
  const change: Record<string, unknown> = {};
  if (o.change.mode) change.mode = o.change.mode;
  if (o.change.status) change.status = o.change.status;
  const writes = new Map<string, Record<string, unknown>>();
  if (prioOf(of.get(o.ladderId)) === Infinity) {
    const order = ladderOrder(o.ladders, o.settings);
    let next = Math.max(0, ...order.map((id) => prioOf(of.get(id))).filter((p) => p !== Infinity));
    for (const id of order) {
      if (prioOf(of.get(id)) !== Infinity) continue;
      writes.set(id, { priority: ++next });
      if (id === o.ladderId) break;
    }
  }
  writes.set(o.ladderId, { ...(writes.get(o.ladderId) ?? {}), ...change });
  return [...writes.entries()].map(([id, c]) => write(o.site, o.ladders, of.get(id), id, c, o.now));
}

/** Writes for a new order (PUT .../ladders/order): priorities 1..n, only where they change. Every ladder of the website once. */
export function ladderOrderWrites(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; ladderIds: string[]; now: string }): SettingsWrite[] {
  const ids = new Set(o.ladders.filter((r) => r.ladder_id).map((r) => r.ladder_id));
  if (o.ladderIds.length !== ids.size || o.ladderIds.some((id) => !ids.has(id)))
    throw badRequest('List every keyword ladder of this website once, in the new order.', { ladderIds: 'List every keyword ladder of this website once' });
  const of = settingsByLadder(o.settings);
  return o.ladderIds
    .map((id, i) => ({ id, priority: i + 1 }))
    .filter((x) => prioOf(of.get(x.id)) !== x.priority)
    .map((x) => write(o.site, o.ladders, of.get(x.id), x.id, { priority: x.priority }, o.now));
}

/** The write that records a won ladder (rank tracker callback); none when it is paused, archived or already won. */
export function wonWrite(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; ladderId: string; now: string }): SettingsWrite | null {
  const cur = settingsByLadder(o.settings).get(o.ladderId);
  const st = String(cur?.status || '').toLowerCase();
  if (['paused', 'archived', 'won'].includes(st)) return null;
  return write(o.site, o.ladders, cur, o.ladderId, { status: 'won' }, o.now);
}

/** The settings with the writes applied (what n8n holds afterwards). */
function withWrites(settings: LadderSettingsRow[], writes: SettingsWrite[]): LadderSettingsRow[] {
  const out = settings.map((r) => ({ ...r }));
  for (const w of writes) {
    const cur = out.find((r) => r.ladder_id === w.ladderId);
    if (cur) Object.assign(cur, w.data);
    else out.push({ ...(w.data as unknown as LadderSettingsRow) });
  }
  return out;
}

/**
 * Writes for the choices made in the "New keyword ladder" flow, applied when the ladder's plan arrives: `first` moves it to priority 1
 * (the others keep their order behind it), `mode` sets Auto / Manual. One write per ladder.
 */
export function ladderPrefsWrites(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; ladderId: string; prefs: LadderPrefs; now: string }): SettingsWrite[] {
  let settings = o.settings;
  const out = new Map<string, SettingsWrite>();
  const add = (writes: SettingsWrite[]) => {
    for (const w of writes) {
      const prev = out.get(w.ladderId);
      out.set(w.ladderId, prev ? { ...prev, data: { ...prev.data, ...w.data } } : w);
    }
    settings = withWrites(settings, writes);
  };
  if (o.prefs.first) {
    const order = ladderOrder(o.ladders, settings);
    add(ladderOrderWrites({ site: o.site, ladders: o.ladders, settings, ladderIds: [o.ladderId, ...order.filter((id) => id !== o.ladderId)], now: o.now }));
  }
  if (o.prefs.mode) add(ladderSettingsWrites({ site: o.site, ladders: o.ladders, settings, ladderId: o.ladderId, change: { mode: o.prefs.mode }, now: o.now }));
  return [...out.values()];
}

/** The '_site' row for new defaults (PATCH .../automation): the changed columns, or the whole row (current values + change) when new. */
export function automationWrite(o: { site: { domain: string }; settings: LadderSettingsRow[]; change: SiteAutomationInput; now: string }): { data: Record<string, unknown>; insert: boolean; automation: SiteAutomation } {
  const cur = siteAutomation(o.settings);
  const next: SiteAutomation = {
    ...cur,
    ...(o.change.defaultMode ? { defaultMode: o.change.defaultMode } : {}),
    ...(o.change.opportunities ? { opportunities: o.change.opportunities } : {}),
    ...(o.change.maxActiveLadders != null ? { maxActiveLadders: o.change.maxActiveLadders } : {}),
    ...(o.change.maxWaiting != null ? { maxWaiting: o.change.maxWaiting } : {}),
    ...(o.change.autoStartLadders != null ? { autoStartLadders: o.change.autoStartLadders } : {}),
    ...(o.change.autopilotLevel != null ? { autopilotLevel: o.change.autopilotLevel } : {}),
  };
  const cols = { mode: o.change.defaultMode, opportunities: o.change.opportunities, max_active: o.change.maxActiveLadders, max_waiting: o.change.maxWaiting, auto_start: o.change.autoStartLadders, autopilot_level: o.change.autopilotLevel };
  const exists = o.settings.some((r) => r.ladder_id === LADDER_SITE_ROW);
  if (exists) return { insert: false, automation: next, data: settingsData({ ...cols, updated_at: o.now }) };
  return {
    insert: true,
    automation: next,
    data: settingsData({
      ladder_id: LADDER_SITE_ROW,
      site_id: n8nSiteId(o.site.domain),
      domain: o.site.domain,
      head_keyword: '',
      mode: next.defaultMode,
      status: '',
      plan_type: '',
      source: 'app',
      opportunities: next.opportunities,
      auto_start: next.autoStartLadders,
      max_active: next.maxActiveLadders,
      max_waiting: next.maxWaiting,
      autopilot_level: next.autopilotLevel ?? DEFAULT_AUTOPILOT_LEVEL,
      chosen_by: '',
      created_at: o.now,
      updated_at: o.now,
    }),
  };
}

// ---------------- n8n ----------------

const byDomain = (domain: string) => ({ columnName: 'domain', condition: 'eq' as const, value: domain });
const byLadder = (id: string) => ({ columnName: 'ladder_id', condition: 'eq' as const, value: id });

/** The website's ladder rows and settings rows, read fresh (writes must not decide on cached rows). */
async function current(site: SiteRow): Promise<{ ladders: LadderRow[]; settings: LadderSettingsRow[] }> {
  const [ladders, settings] = await Promise.all([
    siteRows<LadderRow>('ladders', site.domain, { max: 2000, fresh: true }),
    siteRows<LadderSettingsRow>('ladderSettings', site.domain, { max: 500, fresh: true }),
  ]);
  return { ladders: ladders.filter((r) => r.ladder_id && r.keyword), settings };
}

/** 404 unless the ladder is one of the website's (seo_ladders rows of its domain). */
export function assertLadderOfSite(ladders: LadderRow[], ladderId: string) {
  if (!ladderId || ladderId === LADDER_SITE_ROW || !ladders.some((r) => r.ladder_id === ladderId)) throw notFound('Keyword ladder not found');
}

/**
 * CR23-L (D13, devaicon.com settings row 12): a ladder archived by the 11-10 repair came back `active` the next day in the same millisecond as
 * another ladder's settings write (a bulk write / reorder). No write of the app may change an archived ladder's status except an explicit
 * archive; its other columns (priority, mode) may still change. CR23-R2 (review M2): there is no way back to active at all any more (the
 * re-plan's restore is gone: a re-plan never archives before its new plan is saved, so it has nothing to put back). Pure.
 */
export function keepArchived(writes: SettingsWrite[], settings: LadderSettingsRow[]): SettingsWrite[] {
  const archived = new Set(settings.filter((r) => String(r.status || '').trim().toLowerCase() === 'archived').map((r) => String(r.ladder_id)));
  return writes.flatMap((w) => {
    if (!archived.has(w.ladderId) || !('status' in w.data) || String(w.data.status).toLowerCase() === 'archived') return [w];
    const data = Object.fromEntries(Object.entries(w.data).filter(([k]) => k !== 'status'));
    return Object.keys(data).some((k) => k !== 'updated_at') ? [{ ...w, insert: false, data }] : [];
  });
}

async function apply(site: SiteRow, writes0: SettingsWrite[], settings: LadderSettingsRow[] = []) {
  const writes = keepArchived(writes0, settings);
  if (!writes.length) return;
  await ensureTable('ladderSettings', LADDER_SETTINGS_COLUMNS);
  // one ladder at a time: n8n's upsert runs in a transaction per call
  // each write drops the table's cached reads, so the next page load sees it
  for (const w of writes) await upsertRow('ladderSettings', [byLadder(w.ladderId), byDomain(site.domain)], w.data);
}

/** -> the ladder's status before and after the change (S3-06: every status change is audited by the caller) */
export async function updateLadderSettings(site: SiteRow, ladderId: string, change: LadderSettingsInput): Promise<{ from: string; to: string }> {
  const cur = await current(site);
  assertLadderOfSite(cur.ladders, ladderId);
  const from = ladderStatusOf(cur.settings, ladderId) || 'active';
  await apply(site, ladderSettingsWrites({ site, ...cur, ladderId, change, now: new Date().toISOString() }), cur.settings);
  return { from, to: change.status ?? from };
}

/**
 * F-KW (plan §5.6): the app's fresh keyword check of a ladder planned 60+ days ago PASSED: `rechecked_at` on its settings row, so the
 * Content Cadence writes its first page. Only this column changes (a new row follows the website's default mode and keeps no priority).
 */
export function recheckedWrite(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; ladderId: string; at: string; now: string }): SettingsWrite {
  return write(o.site, o.ladders, settingsByLadder(o.settings).get(o.ladderId), o.ladderId, { rechecked_at: o.at }, o.now);
}

export async function markLadderRechecked(site: SiteRow, ladderId: string, at: string): Promise<void> {
  const cur = await current(site);
  assertLadderOfSite(cur.ladders, ladderId);
  await apply(site, [recheckedWrite({ site, ...cur, ladderId, at, now: new Date().toISOString() })], cur.settings);
}

export async function reorderLadders(site: SiteRow, ladderIds: string[]): Promise<void> {
  const cur = await current(site);
  await apply(site, ladderOrderWrites({ site, ...cur, ladderIds, now: new Date().toISOString() }), cur.settings);
}

/**
 * CR23-L (PLAN D7, "Stop here"): archives a ladder: no new pages, its live pages keep their weekly rank check. -> the status before (audited by
 * the caller). "Plan it again" never archives up front (CR23-R2): see archiveReplacedLadder.
 */
export async function archiveLadder(site: SiteRow, ladderId: string): Promise<{ from: string }> {
  const cur = await current(site);
  assertLadderOfSite(cur.ladders, ladderId);
  const from = ladderStatusOf(cur.settings, ladderId) || 'active';
  if (from === 'archived') return { from };
  const existing = cur.settings.find((r) => r.ladder_id === ladderId);
  await apply(site, [write(site, cur.ladders, existing, ladderId, { status: 'archived' }, new Date().toISOString())], cur.settings);
  return { from };
}

/**
 * CR23-R2 (client report 2026-11-23, PLAN D7, review M1 / M2): "Plan it again" leaves the old ladder exactly as it is while the new plan is
 * made; the engine archives it in the run that stores the new plan (Ladder Settings Rows, build section 206). When that plan's callback
 * arrives, this makes sure of it (an engine from before section 206, or a write the engine did not finish): the old ladder is archived only
 * when the NEW ladder's rows are stored. A refused plan, a run that died and a plan with no stored rows change nothing, so there is never a
 * status to restore. Owner decision (CR23-R2): the new ladder takes over the replaced ladder's place in the priority order in the same writes
 * (the archived ladder leaves the order; every other ladder keeps its number), as the engine does. -> the writes, or why there are none. Pure.
 */
export function replacedLadderWrites(o: { site: { domain: string }; ladders: LadderRow[]; settings: LadderSettingsRow[]; oldId: string; newId: string; now: string }): SettingsWrite[] | 'new_not_stored' | 'not_of_site' | 'already_archived' {
  if (!o.oldId || o.oldId === o.newId || o.oldId === LADDER_SITE_ROW) return 'not_of_site';
  if (!o.ladders.some((r) => r.ladder_id === o.newId)) return 'new_not_stored';
  if (!o.ladders.some((r) => r.ladder_id === o.oldId)) return 'not_of_site';
  if (ladderStatusOf(o.settings, o.oldId) === 'archived') return 'already_archived';
  const old = o.settings.find((r) => r.ladder_id === o.oldId);
  const place = Number(old?.priority) >= 1 ? Number(old?.priority) : null;
  const writes = [write(o.site, o.ladders, old, o.oldId, { status: 'archived', priority: null }, o.now)];
  const mine = o.settings.find((r) => r.ladder_id === o.newId);
  if (place != null && Number(mine?.priority) !== place) writes.push(write(o.site, o.ladders, mine, o.newId, { priority: place }, o.now));
  return writes;
}

export async function archiveReplacedLadder(site: SiteRow, oldId: string, newId: string): Promise<boolean> {
  const cur = await current(site);
  const w = replacedLadderWrites({ site, ...cur, oldId, newId, now: new Date().toISOString() });
  if (typeof w === 'string') return w === 'already_archived';
  await apply(site, w, cur.settings);
  return true;
}

/** Deletes a keyword ladder in n8n: its pages (seo_ladders), its settings row and its rank checks. Written pages stay in the content log. */
export async function deleteLadder(site: SiteRow, ladderId: string): Promise<void> {
  const cur = await current(site);
  assertLadderOfSite(cur.ladders, ladderId);
  const f = [byDomain(site.domain), byLadder(ladderId)];
  await deleteRows('ladders', f);
  await deleteRows('ladderSettings', f);
  await deleteRows('rankHistory', f);
}

type ErrLog = { error: (o: object, m: string) => void };
const consoleErr: ErrLog = { error: (o, m) => console.error(JSON.stringify({ level: 'error', msg: m, ...o })) };

/**
 * Whether the engine refused a `_site` write because its seo_ladder_settings has no `autopilot_level` column yet (pure). The column is
 * added by the engine's sync_tables.py; until it has run, n8n answers 4xx naming the column (or an unknown column).
 */
export function missingLevelColumn(err: unknown, data: Record<string, unknown>): boolean {
  if (!(err instanceof EngineWriteError) || !('autopilot_level' in data)) return false;
  return err.engineStatus >= 400 && err.engineStatus < 500 && /autopilot_level|column/i.test(err.engineMessage);
}

export const LEVEL_COLUMN_MISSING =
  'Autopilot levels are not switched on in the SEO engine yet, so nothing was changed. Our team has been told. Try again later.';

export async function updateSiteAutomation(site: SiteRow, change: SiteAutomationInput, log: ErrLog = consoleErr): Promise<SiteAutomation> {
  const settings = await siteRows<LadderSettingsRow>('ladderSettings', site.domain, { max: 500, fresh: true });
  const w = automationWrite({ site, settings, change, now: new Date().toISOString() });
  await ensureTable('ladderSettings', LADDER_SETTINGS_COLUMNS);
  try {
    await upsertRow('ladderSettings', [byLadder(LADDER_SITE_ROW), byDomain(site.domain)], w.data);
  } catch (err) {
    // the deploy order: the engine's sync_tables.py adds seo_ladder_settings.autopilot_level; an engine without it refuses the write
    if (missingLevelColumn(err, w.data)) {
      const e = err as EngineWriteError;
      log.error({ site: site.domain, table: e.table, engineStatus: e.engineStatus, engineMessage: e.engineMessage, fix: 'run the engine sync_tables.py (seo_ladder_settings.autopilot_level)' }, 'engine refused autopilot_level: column missing');
      throw new HttpError(503, LEVEL_COLUMN_MISSING, 'engine_not_ready');
    }
    log.error({ site: site.domain, err: String((err as Error)?.message ?? err) }, 'website automation not saved in the engine');
    throw err;
  }
  return w.automation;
}

/** The new ladder's choices from the "New keyword ladder" flow (ladder_plan callback). False when the ladder has no rows (yet). */
export async function applyLadderPrefs(site: SiteRow, ladderId: string, prefs: LadderPrefs): Promise<boolean> {
  const cur = await current(site);
  if (!cur.ladders.some((r) => r.ladder_id === ladderId)) return false;
  await apply(site, ladderPrefsWrites({ site, ...cur, ladderId, prefs, now: new Date().toISOString() }), cur.settings);
  return true;
}

/** Rank tracker callback with `won: true`: the ladder's settings say 'won' (unless the person paused it). */
export async function markLadderWon(site: SiteRow, ladderId: string): Promise<boolean> {
  const cur = await current(site);
  if (!cur.ladders.some((r) => r.ladder_id === ladderId)) return false;
  const w = wonWrite({ site, ...cur, ladderId, now: new Date().toISOString() });
  if (!w) return false;
  await apply(site, [w], cur.settings);
  return true;
}

/**
 * Keyword-first "Add to my ladder" (SCHEDULING_KEYWORDS_PLAN.md §5.3): a search on a ladder's topic becomes one more planned supporting
 * page of that ladder, so the client's own ladder writes it in turn, with the ladder's links, instead of a page of its own. CR23-L (client
 * report 2026-11-23, PLAN D7): the row used to be rung 1, a Guide, with no address, no stage and an exact-words duplicate check; it is now
 * built by the shared rule (ladderRungRow): the rung and page type of its buyer's stage, its address (the research's own page to improve, else
 * a new page in the site's folder) and why, refused when any page of the website is already this search. Pure: the row, or the refusal.
 */
export function ladderKeywordRow(o: {
  site: Pick<SiteRow, 'domain' | 'country'>;
  ladders: LadderRow[];
  ladderId: string;
  keyword: string;
  now: string;
  logs?: ContentLogRow[];
  pages?: SitePageRow[];
  ki?: CandidateKi | null;
  market?: string;
  from?: 'ways_forward';
}): Record<string, unknown> {
  const r = ladderRungRow({ site: o.site, ladders: o.ladders, logs: o.logs ?? [], pages: o.pages ?? [], ladderId: o.ladderId, keyword: o.keyword.trim(), market: o.market, ki: o.ki ?? null, now: o.now, ...(o.from ? { from: o.from } : {}) });
  if ('refused' in r) throw r.code === 'not_found' ? notFound(r.refused) : conflict(r.refused, r.code);
  return r.row;
}

/** POST .../ladders/:ladderId/keywords {keyword}: adds the planned page to the ladder in the engine (with its address, CR23-L). */
export async function addKeywordToLadder(site: SiteRow, ladderId: string, keyword: string, ki: CandidateKi | null = null, from?: 'ways_forward'): Promise<Record<string, unknown>> {
  const [cur, logs, pages] = await Promise.all([
    current(site),
    siteRows<ContentLogRow>('contentLog', site.domain, { max: 1000, fresh: true }),
    n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(site.domain) }], max: 3000 }).catch(() => [] as SitePageRow[]),
  ]);
  const row = ladderKeywordRow({ site, ladders: cur.ladders, ladderId, keyword, now: new Date().toISOString(), logs, pages, ki, market: isoOfCountry(site.country), from });
  const ok = await insertRows('ladders', [row]);
  if (!ok) throw new HttpError(502, 'The SEO engine did not save the page. Try again in a minute.', 'engine_failed');
  return row;
}
