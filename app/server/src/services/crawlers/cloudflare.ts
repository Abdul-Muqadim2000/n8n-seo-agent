import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  CLOUDFLARE,
  CRAWLER_LIMITS,
  cloudflareConnectSchema,
  type CloudflareConnectResult,
  type CloudflareSetup,
} from '@seo/shared';
import type { FastifyBaseLogger } from 'fastify';
import { requireVerified, type SiteAccess } from '../../auth/access';
import { sqlClient } from '../../db';
import { badRequest, HttpError, validationError } from '../../lib/errors';
import { seal, secretsReady, unseal } from '../../lib/secretBox';
import { queueIngest, spool } from './jobs';
import { pgIso } from './pgTime';

/**
 * C1 (launch gaps 2026-12-16): AI and search crawler data from Cloudflare without a log upload. The customer gives a read-only API token
 * (Zone > Analytics > Read and Zone > Zone > Read, https://developers.cloudflare.com/fundamentals/api/reference/permissions/); once a
 * day the server reads the zone's requests grouped by hour, user agent, host and path from the GraphQL Analytics API and feeds them to
 * the same ingest as an uploaded log (spool -> queue -> parse -> verify -> crawler rows), so the Crawlers page has one code path.
 *
 * What the Cloudflare docs say, and what this file relies on (read 2026-12-16):
 *  - Dataset `httpRequestsAdaptiveGroups`: available on Free, Pro, Business and Enterprise zones, at least 31 days kept on every plan;
 *    "query-window limits vary by plan", read from the Settings node (`notOlderThan`, `maxDuration`, `maxPageSize`,
 *    `maxNumberOfFields`, `availableFields`). https://developers.cloudflare.com/analytics/graphql-api/limits/ ,
 *    https://developers.cloudflare.com/analytics/graphql-api/features/discovery/settings/
 *  - Filters on every plan: `requestSource: "eyeball"`, `userAgent_like`, `edgeResponseStatus_geq/_lt`, `clientRequestPath_like`;
 *    dimensions in the documented examples: `datetimeHour`, `userAgent`, `clientRequestPath`, `clientRequestHTTPHost`, metric `count`
 *    and `sum { edgeResponseBytes }`. `botDetectionIds` needs Bot Management. https://developers.cloudflare.com/ai-crawl-control/reference/graphql-api/
 *  - Adaptive datasets are sampled on busy hours and the API returns the estimate (count x sample rate).
 *    https://developers.cloudflare.com/analytics/graphql-api/sampling/
 *  - 300 GraphQL queries per 5 minutes per user. https://developers.cloudflare.com/analytics/graphql-api/limits/#user-limits
 * Not documented for this dataset, so only used when the zone's Settings node lists them: `edgeResponseStatus` (as a dimension),
 * `clientIP`, `verifiedBotCategory` (a Logpush field, https://developers.cloudflare.com/logs/logpush/logpush-job/datasets/zone/http_requests/),
 * `clientRequestHTTPMethodName`. Whatever a zone does not give us is told to the customer in plain words (`missing`).
 */

type CfFetch = (url: string, init: { method?: string; headers: Record<string, string>; body?: string }) => Promise<Response>;
const realFetch: CfFetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
let cfFetch: CfFetch = realFetch;
/** tests: answer Cloudflare from a table */
export function setCloudflareFetch(f: CfFetch | undefined) {
  cfFetch = f ?? realFetch;
}

export type CfErrorKind = 'auth' | 'zone' | 'scope' | 'field' | 'rate' | 'plan' | 'network' | 'other';
export class CloudflareError extends Error {
  constructor(
    readonly kind: CfErrorKind,
    readonly plain: string,
  ) {
    super(plain);
  }
}

const PLAIN: Record<Exclude<CfErrorKind, 'field' | 'other' | 'network'>, string> = {
  auth: 'Cloudflare did not accept the token: it may have been deleted, expired or mistyped. Create a new one and connect again.',
  zone: 'The token cannot see the zone of this website. In Cloudflare, edit the token: Zone Resources must include this domain, and it needs Zone Read.',
  scope: 'Cloudflare refused the analytics query: the token needs the Analytics Read permission on this zone. Edit the token in Cloudflare, add it, then press Pull now.',
  rate: 'Cloudflare asked us to slow down. The next pull tries again by itself.',
  plan: 'Cloudflare does not offer request analytics for this zone on its current plan.',
};

async function rest<T>(token: string, path: string): Promise<T> {
  let res: Response;
  try {
    res = await cfFetch(`${CLOUDFLARE.api}${path}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
  } catch (e) {
    throw new CloudflareError('network', `Cloudflare could not be reached (${String((e as Error).message || e).slice(0, 120)}). The next pull tries again by itself.`);
  }
  const body = (await res.json().catch(() => null)) as { success?: boolean; result?: T; errors?: { code?: number; message?: string }[] } | null;
  if (res.status === 401 || res.status === 403 || body?.errors?.some((e) => e.code === 9109 || e.code === 10000 || e.code === 6003 || e.code === 6111)) throw new CloudflareError('auth', PLAIN.auth);
  if (res.status === 429) throw new CloudflareError('rate', PLAIN.rate);
  if (!res.ok || !body?.success) throw new CloudflareError('other', `Cloudflare answered ${res.status}${body?.errors?.[0]?.message ? `: ${body.errors[0].message.slice(0, 160)}` : ''}.`);
  return body.result as T;
}

interface GqlError {
  message?: string;
  extensions?: { code?: string };
}

/** Sorts a GraphQL error into what the customer can do about it. */
export function classifyGqlError(errs: GqlError[]): CloudflareError {
  const msg = errs.map((e) => `${e.message ?? ''} ${e.extensions?.code ?? ''}`).join('; ');
  // C1-5: a deleted, expired or mistyped token comes back as an authentication error, sometimes with HTTP 200: that is not a missing permission
  if (/authenticat|unauthenticated|\bauthn\b|invalid (api )?token|token (is )?(invalid|expired|revoked|disabled)|invalid request headers/i.test(msg)) return new CloudflareError('auth', PLAIN.auth);
  if (/unknown field|cannot query field|does not have access to the field|not available|unknown argument/i.test(msg)) return new CloudflareError('field', `Cloudflare does not offer a field we asked for on this plan (${msg.slice(0, 160)}).`);
  if (/does not have access to the path/i.test(msg)) return new CloudflareError('plan', PLAIN.plan);
  if (/not authorized|authz|permission|forbidden|access to (the )?(zone|account)/i.test(msg)) return new CloudflareError('scope', PLAIN.scope);
  if (/rate|quota|too many/i.test(msg)) return new CloudflareError('rate', PLAIN.rate);
  return new CloudflareError('other', `Cloudflare refused the query: ${msg.slice(0, 200)}`);
}

/**
 * C1-6: Cloudflare allows 300 GraphQL queries per 5 minutes per user (https://developers.cloudflare.com/analytics/graphql-api/limits/#user-limits).
 * Every query of this server waits for a slot of its token's window (kept below the limit, so a token shared by several websites, an
 * agency token, stays under it too). `now` and `sleep` are injectable for the tests.
 */
export class QueryPacer {
  private seen = new Map<string, number[]>();
  constructor(
    readonly perWindow: number = CLOUDFLARE_PACE.perWindow,
    readonly windowMs: number = CLOUDFLARE_PACE.windowMs,
    private now: () => number = Date.now,
    private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}
  async take(key: string): Promise<void> {
    for (;;) {
      const t = this.now();
      const list = (this.seen.get(key) ?? []).filter((x) => x > t - this.windowMs);
      if (list.length < this.perWindow) {
        list.push(t);
        this.seen.set(key, list);
        return;
      }
      this.seen.set(key, list);
      await this.sleep(Math.max(50, list[0] + this.windowMs - t));
    }
  }
  /** queries counted for a key in the current window */
  used(key: string): number {
    const t = this.now();
    return (this.seen.get(key) ?? []).filter((x) => x > t - this.windowMs).length;
  }
}

export const CLOUDFLARE_PACE = {
  /** below Cloudflare's 300 per 5 minutes, leaving room for the customer's own tools on the same user */
  perWindow: 240,
  windowMs: 5 * 60_000,
  /** queries one pull may spend; a longer backfill carries on in the next hourly sweep */
  maxQueriesPerPull: 120,
  /** a "slow down" answer is retried after these waits, then the pull stops where it is and carries on later */
  backoffMs: [20_000, 60_000],
  /** websites pulled at the same time by the hourly sweep */
  concurrency: 2,
} as const;

let pacer = new QueryPacer();
let backoffSleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms));
/** tests: a pacer with a fake clock, and no real waiting on backoff */
export function setCloudflarePacing(p: QueryPacer | undefined, sleep?: (ms: number) => Promise<void>) {
  pacer = p ?? new QueryPacer();
  backoffSleep = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
}
const tokenKey = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 16);

async function graphql<T>(token: string, query: string): Promise<T> {
  await pacer.take(tokenKey(token));
  let res: Response;
  try {
    res = await cfFetch(`${CLOUDFLARE.api}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ query }) });
  } catch (e) {
    throw new CloudflareError('network', `Cloudflare could not be reached (${String((e as Error).message || e).slice(0, 120)}). The next pull tries again by itself.`);
  }
  if (res.status === 401 || res.status === 403) throw new CloudflareError('auth', PLAIN.auth);
  if (res.status === 429) throw new CloudflareError('rate', PLAIN.rate);
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: GqlError[] | null } | null;
  if (body?.errors?.length) throw classifyGqlError(body.errors);
  if (!res.ok || !body?.data) throw new CloudflareError('other', `Cloudflare answered ${res.status} without data.`);
  return body.data;
}

// ---------------------------------------------------------------- zones

export interface CfZone {
  id: string;
  name: string;
  plan: string;
}

/** The names a website's zone can have: the domain itself and each parent with at least two labels ("a.b.example.com" -> 3 names). */
export function zoneNameCandidates(domain: string): string[] {
  const d = domain.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const labels = d.split('.').filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i + 2 <= labels.length; i++) out.push(labels.slice(i).join('.'));
  return out;
}

/**
 * C1-4: the zones of one website, looked up by name (`GET /zones?name=`), so a token that sees hundreds of zones (an agency or
 * account-wide token) finds this website's zone wherever it would sit in the full list.
 */
export async function listZones(token: string, domain: string): Promise<CfZone[]> {
  const out: CfZone[] = [];
  for (const name of zoneNameCandidates(domain)) {
    const r = await rest<{ id: string; name: string; plan?: { name?: string } }[]>(token, `/zones?name=${encodeURIComponent(name)}&per_page=50`);
    for (const z of r ?? []) if (!out.some((o) => o.id === String(z.id))) out.push({ id: String(z.id), name: String(z.name).toLowerCase(), plan: String(z.plan?.name ?? '') });
  }
  return out;
}

/** The zones a website lives in: the zone named like the domain, or a parent of it (www and subdomains share the apex zone). */
export function zonesForDomain(zones: CfZone[], domain: string): CfZone[] {
  const d = domain.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  return zones.filter((z) => d === z.name || d.endsWith('.' + z.name)).sort((a, b) => b.name.length - a.name.length);
}

// ---------------------------------------------------------------- the dataset's limits on this zone

export interface DatasetLimits {
  enabled: boolean;
  fields: string[];
  /** seconds */
  maxDuration: number;
  /** seconds */
  notOlderThan: number;
  maxPageSize: number;
  maxNumberOfFields: number;
}

export function settingsQuery(zoneId: string): string {
  return `{ viewer { zones(filter: { zoneTag: "${zoneId}" }) { settings { ${CLOUDFLARE.dataset} { enabled availableFields maxDuration maxNumberOfFields maxPageSize notOlderThan } } } } }`;
}

type SettingsAnswer = { viewer?: { zones?: { settings?: Record<string, Partial<DatasetLimits> & { availableFields?: string[] | null } | null> }[] } };

export function limitsFrom(data: SettingsAnswer): DatasetLimits {
  const zone = data.viewer?.zones?.[0];
  if (!zone) throw new CloudflareError('zone', PLAIN.zone);
  const s = zone.settings?.[CLOUDFLARE.dataset];
  const num = (v: unknown, d: number) => (typeof v === 'number' && v > 0 ? v : d);
  return {
    enabled: s ? s.enabled !== false : false,
    fields: Array.isArray(s?.availableFields) ? s!.availableFields!.map(String) : [],
    maxDuration: num(s?.maxDuration, 86_400),
    notOlderThan: num(s?.notOlderThan, 31 * 86_400),
    maxPageSize: num(s?.maxPageSize, CLOUDFLARE.defaultPageSize),
    maxNumberOfFields: num(s?.maxNumberOfFields, 30),
  };
}

export async function datasetLimits(token: string, zoneId: string): Promise<DatasetLimits> {
  return limitsFrom(await graphql<SettingsAnswer>(token, settingsQuery(zoneId)));
}

// ---------------------------------------------------------------- the query

const REQUIRED = ['datetimeHour', 'userAgent', 'clientRequestPath', 'clientRequestHTTPHost'] as const;
/** optional dimensions, most useful first, with what the customer loses without each */
const OPTIONAL: { dim: string; missing: string }[] = [
  { dim: 'edgeResponseStatus', missing: 'Status codes: redirects and errors crawlers hit are not counted from Cloudflare.' },
  { dim: 'clientIP', missing: "The visitor's address: crawlers cannot be proved from their address, so they show as unchecked unless Cloudflare marks them as verified bots." },
  { dim: 'verifiedBotCategory', missing: "Cloudflare's verified-bot label." },
  { dim: 'clientRequestHTTPMethodName', missing: '' },
];

/** a field of the Settings node's list: "dimensions_clientIP", "dimensions.clientIP" or a bare name */
const listed = (fields: string[], name: string) => fields.some((f) => f === name || f.endsWith('_' + name) || f.endsWith('.' + name));

export interface QueryPlan {
  dims: string[];
  bytes: boolean;
  /** plain sentences: what this zone does not give us */
  missing: string[];
}

/**
 * The dimensions to ask for. With the zone's field list: every optional dimension it lists, within its field budget. Without a list
 * (the Settings node returned none): the documented ones only, so the query cannot fail on a field the plan lacks.
 */
export function planQuery(l: Pick<DatasetLimits, 'fields' | 'maxNumberOfFields'>, drop: string[] = []): QueryPlan {
  const dims: string[] = [...REQUIRED];
  const missing: string[] = [];
  const bytes = !l.fields.length || listed(l.fields, 'edgeResponseBytes');
  let budget = l.maxNumberOfFields - dims.length - 1 - (bytes ? 1 : 0);
  for (const o of OPTIONAL) {
    const ok = !!l.fields.length && listed(l.fields, o.dim) && !drop.includes(o.dim) && budget > 0;
    if (ok) {
      dims.push(o.dim);
      budget--;
    } else if (o.missing) missing.push(o.missing);
  }
  // a verified-bot label is only missed when there is no address either (with an address we prove crawlers ourselves)
  const ipKept = dims.includes('clientIP');
  return { dims, bytes, missing: missing.filter((m) => !(ipKept && m.startsWith("Cloudflare's verified-bot"))) };
}

const isoZ = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** One query: the crawler-looking requests of one zone between two whole hours (end exclusive), largest groups first. */
export function buildQuery(zoneId: string, fromMs: number, toMs: number, plan: QueryPlan, limit: number): string {
  const or = CLOUDFLARE.uaLike.map((p) => `{ userAgent_like: "${p}" }`).join(' ');
  return `{ viewer { zones(filter: { zoneTag: "${zoneId}" }) { ${CLOUDFLARE.dataset}(limit: ${limit}, orderBy: [count_DESC], filter: { datetime_geq: "${isoZ(fromMs)}", datetime_leq: "${isoZ(toMs - 1000)}", requestSource: "eyeball", OR: [${or}] }) { count dimensions { ${plan.dims.join(' ')} }${plan.bytes ? ' sum { edgeResponseBytes }' : ''} } } } }`;
}

export interface CfGroup {
  count: number;
  dimensions: Record<string, unknown>;
  sum?: { edgeResponseBytes?: number };
}

type GroupsAnswer = { viewer?: { zones?: Record<string, CfGroup[] | undefined>[] } };

export function groupsFrom(data: GroupsAnswer): CfGroup[] {
  const z = data.viewer?.zones?.[0];
  if (!z) throw new CloudflareError('zone', PLAIN.zone);
  return (z[CLOUDFLARE.dataset] ?? []).filter((g) => g && typeof g.count === 'number' && g.count > 0 && g.dimensions);
}

// ---------------------------------------------------------------- groups -> log lines (the same JSON lines a push sends)

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));

/**
 * Turns Cloudflare's groups into one JSON line per request, in the generic format parse.ts reads, so the pull goes through the very
 * ingest an uploaded log does. A group of N requests becomes N lines spread evenly over its hour, each with a request id built from
 * the group and its number: pulling an hour again (a retry, an overlap) counts nothing twice. Pure: the tests pin it.
 */
export function* groupsToLines(groups: CfGroup[], zoneId: string, maxLines: number = CLOUDFLARE.maxLinesPerPull): Generator<string> {
  let written = 0;
  for (const g of groups) {
    const d = g.dimensions;
    const hour = Date.parse(str(d.datetimeHour));
    if (!Number.isFinite(hour)) continue;
    const n = Math.max(0, Math.floor(g.count));
    const status = Number(d.edgeResponseStatus);
    const ip = str(d.clientIP);
    const verified = str(d.verifiedBotCategory);
    const ua = str(d.userAgent);
    const path = str(d.clientRequestPath) || '/';
    const host = str(d.clientRequestHTTPHost);
    const method = str(d.clientRequestHTTPMethodName) || 'GET';
    const bytes = g.sum?.edgeResponseBytes != null && n ? Math.round(Number(g.sum.edgeResponseBytes) / n) : null;
    const key = createHash('sha256').update([ua, path, host, status, ip, method, verified].join('\u0001')).digest('hex').slice(0, 16);
    for (let i = 0; i < n; i++) {
      if (written >= maxLines) return;
      written++;
      const line: Record<string, unknown> = {
        timestamp: isoZ(hour + Math.floor(((i + 0.5) * 3_600_000) / n)),
        host,
        method,
        path,
        user_agent: ua,
        request_id: `cfa:${zoneId.slice(0, 12)}:${str(d.datetimeHour)}:${key}:${i}`,
      };
      if (Number.isFinite(status) && status >= 100 && status <= 599) line.status = status;
      else line.status_unknown = true;
      if (ip) line.client_ip = ip;
      if (bytes != null && Number.isFinite(bytes)) line.bytes = bytes;
      if (verified) line.VerifiedBotCategory = verified;
      yield JSON.stringify(line) + '\n';
    }
  }
}

export const linesOf = (groups: CfGroup[]) => groups.reduce((s, g) => s + Math.max(0, Math.floor(g.count)), 0);

// ---------------------------------------------------------------- reading a window

const HOUR = 3_600_000;

/**
 * Reads [fromMs, toMs) in chunks the zone allows; a chunk that fills a whole page is split in two (down to one hour), so a busy zone
 * is read completely where Cloudflare lets us. Returns the groups and the end of the last chunk read (a failure stops there, and the
 * next pull starts from it).
 */
export async function readWindow(
  token: string,
  zoneId: string,
  fromMs: number,
  toMs: number,
  limits: DatasetLimits,
  plan: QueryPlan,
  maxQueries: number = CLOUDFLARE_PACE.maxQueriesPerPull,
): Promise<{ groups: CfGroup[]; through: number; cut: boolean; error: CloudflareError | null; more: boolean; queries: number }> {
  const pageSize = Math.min(limits.maxPageSize, 10_000);
  const step = Math.max(HOUR, Math.min(24 * HOUR, Math.floor((limits.maxDuration * 1000) / HOUR) * HOUR));
  const groups: CfGroup[] = [];
  let cut = false;
  let through = fromMs;
  let queries = 0;
  /** C1-6: the per-pull budget is spent: stop after the last whole chunk, the next sweep carries on from there */
  class Budget extends Error {}
  const ask = async (a: number, b: number): Promise<CfGroup[]> => {
    for (let attempt = 0; ; attempt++) {
      if (queries >= maxQueries) throw new Budget();
      queries++;
      try {
        return groupsFrom(await graphql<GroupsAnswer>(token, buildQuery(zoneId, a, b, plan, pageSize)));
      } catch (e) {
        const wait = CLOUDFLARE_PACE.backoffMs[attempt];
        if (!(e instanceof CloudflareError) || e.kind !== 'rate' || wait == null) throw e;
        await backoffSleep(wait);
      }
    }
  };
  const one = async (a: number, b: number): Promise<void> => {
    const got = await ask(a, b);
    if (got.length >= pageSize && b - a > HOUR) {
      const mid = a + Math.floor((b - a) / HOUR / 2) * HOUR;
      await one(a, mid);
      await one(mid, b);
      return;
    }
    if (got.length >= pageSize) cut = true;
    groups.push(...got);
  };
  for (let a = fromMs; a < toMs; a += step) {
    const b = Math.min(toMs, a + step);
    const before = groups.length;
    try {
      await one(a, b);
    } catch (e) {
      // a chunk is used whole or not at all, so the next pull reads it again from its start (request ids keep a re-read from counting twice)
      groups.length = before;
      if (e instanceof Budget) return { groups, through, cut, error: null, more: true, queries };
      return { groups, through, cut, error: e instanceof CloudflareError ? e : new CloudflareError('other', `The pull failed: ${String((e as Error).message || e).slice(0, 160)}`), more: false, queries };
    }
    through = b;
  }
  return { groups, through, cut, error: null, more: false, queries };
}

// ---------------------------------------------------------------- the connection

interface CfRow {
  site_id: string;
  org_id: string;
  domain: string;
  verified_at: Date | null;
  cf_token: string | null;
  cf_zone_id: string | null;
  cf_zone_name: string | null;
  cf_plan: string | null;
  cf_connected_at: Date | string | null;
  cf_last_pull_at: Date | string | null;
  cf_last_ok_at: Date | string | null;
  cf_pulled_through: Date | string | null;
  cf_last_rows: number | null;
  cf_error: string | null;
  cf_missing: unknown;
  cf_auth_failures: number | null;
  last_push_at: Date | string | null;
}

const rowOf = async (siteId: string): Promise<CfRow | null> =>
  (
    await sqlClient<CfRow[]>`
    select ls.site_id, ls.org_id, s.domain, s.verified_at, ls.cf_token, ls.cf_zone_id, ls.cf_zone_name, ls.cf_plan, ls.cf_connected_at, ls.cf_last_pull_at,
           ls.cf_last_ok_at, ls.cf_pulled_through, ls.cf_last_rows, ls.cf_error, ls.cf_missing, ls.cf_auth_failures, ls.last_push_at
    from log_sources ls join sites s on s.id = ls.site_id where ls.site_id = ${siteId}`
  )[0] ?? null;

const missingList = (v: unknown): string[] => {
  const a = typeof v === 'string' ? (() => { try { return JSON.parse(v) as unknown; } catch { return []; } })() : v;
  return Array.isArray(a) ? a.map(String).filter(Boolean) : [];
};

export type CfSetupRow = Partial<CfRow>;

/** C1-5: after this many pulls in a row that Cloudflare refused for the token itself, the daily pull stops until the token is replaced */
export const AUTH_FAILURES_TO_STOP = 2;
export const RECONNECT_MESSAGE = 'Cloudflare no longer accepts the token (it was deleted, expired or changed). Daily pulls are stopped. Press "Replace the token" and paste a new one.';

/** C1-1: a push (Logpush, the Worker or another snippet) arrived in the last 7 days */
export const pushedRecently = (lastPushAt: Date | string | null | undefined, nowMs: number = Date.now()): boolean => {
  const t = lastPushAt ? Date.parse(pgIso(lastPushAt) ?? '') : NaN;
  return Number.isFinite(t) && nowMs - t < 7 * 24 * HOUR;
};
export const OVERLAP_NOTE = 'Your Worker or Logpush already sends this website\'s crawler requests. Hours they cover are skipped in the Cloudflare pull, so no request is counted twice.';

export function cloudflareSetupOf(r: CfSetupRow | null | undefined, pulling = false): CloudflareSetup {
  const connected = !!r?.cf_token && !!r.cf_zone_id;
  const broken = connected && (r!.cf_auth_failures ?? 0) >= AUTH_FAILURES_TO_STOP;
  return {
    connected,
    zoneId: connected ? (r!.cf_zone_id ?? null) : null,
    zoneName: connected ? (r!.cf_zone_name ?? null) : null,
    plan: connected ? (r!.cf_plan || null) : null,
    connectedAt: connected ? pgIso(r!.cf_connected_at ?? null) : null,
    lastPullAt: connected ? pgIso(r!.cf_last_pull_at ?? null) : null,
    lastOkAt: connected ? pgIso(r!.cf_last_ok_at ?? null) : null,
    pulledThrough: connected ? pgIso(r!.cf_pulled_through ?? null) : null,
    lastRows: connected ? (r!.cf_last_rows ?? null) : null,
    error: broken ? RECONNECT_MESSAGE : connected ? (r!.cf_error ?? '') : '',
    missing: connected ? missingList(r!.cf_missing) : [],
    broken,
    pulling: connected && pulling,
    overlap: connected && pushedRecently(r!.last_push_at),
  };
}

export async function cloudflareSetup(siteId: string): Promise<CloudflareSetup> {
  return cloudflareSetupOf(await rowOf(siteId), running.has(siteId));
}

const toBad = (e: unknown) => (e instanceof CloudflareError ? badRequest(e.plain, undefined, `cloudflare_${e.kind}`) : e);

let log: FastifyBaseLogger | null = null;
let jobsOn = false;
/** jobs.ts: the logger, and whether pulls may start in the background (CRAWLER_JOBS) */
export function initCloudflareJobs(logger: FastifyBaseLogger | null, on: boolean) {
  log = logger;
  jobsOn = on;
}

/** Connect (or reconnect) a website: the token is checked against Cloudflare before anything is stored. */
export async function connectCloudflare(a: SiteAccess, body: unknown): Promise<CloudflareConnectResult> {
  requireVerified(a.site);
  const parsed = cloudflareConnectSchema.safeParse(body ?? {});
  if (!parsed.success) throw validationError(parsed.error);
  if (!secretsReady()) throw badRequest('This server cannot store Cloudflare tokens yet (MAILBOX_KEY is not set). Ask the platform administrator to set it.', undefined, 'secrets_unavailable');
  const { token, zoneId } = parsed.data;
  let zones: CfZone[];
  try {
    zones = zonesForDomain(await listZones(token, a.site.domain), a.site.domain);
  } catch (e) {
    throw toBad(e);
  }
  if (!zones.length) throw badRequest(PLAIN.zone, { token: 'This token cannot see the zone of this website' }, 'cloudflare_zone');
  const zone = zoneId ? zones.find((z) => z.id === zoneId) : zones.length === 1 ? zones[0] : null;
  if (zoneId && !zone) throw badRequest('That zone is not one of this website\'s zones. Choose again.', undefined, 'cloudflare_zone');
  if (!zone) return { connected: false, zones };
  let limits: DatasetLimits;
  try {
    limits = await datasetLimits(token, zone.id);
  } catch (e) {
    throw toBad(e);
  }
  if (!limits.enabled) throw badRequest(PLAIN.plan, undefined, 'cloudflare_plan');
  const plan = planQuery(limits);
  const [src] = await sqlClient<{ last_push_at: Date | string | null }[]>`select last_push_at from log_sources where site_id = ${a.site.id}`;
  const warning = pushedRecently(src?.last_push_at) ? OVERLAP_NOTE : undefined;
  await sqlClient`
    insert into log_sources (site_id, org_id, cf_token, cf_zone_id, cf_zone_name, cf_plan, cf_connected_at, cf_connected_by, cf_last_pull_at, cf_last_ok_at,
                             cf_pulled_through, cf_last_rows, cf_error, cf_missing, cf_auth_failures, updated_at)
    values (${a.site.id}, ${a.org.id}, ${seal(token)}, ${zone.id}, ${zone.name}, ${zone.plan}, now(), ${a.user.id}, null, null, null, null, '', ${JSON.stringify(plan.missing)}::jsonb, 0, now())
    on conflict (site_id) do update set cf_token = excluded.cf_token, cf_zone_id = excluded.cf_zone_id, cf_zone_name = excluded.cf_zone_name,
      cf_plan = excluded.cf_plan, cf_connected_at = excluded.cf_connected_at, cf_connected_by = excluded.cf_connected_by, cf_last_pull_at = null,
      cf_last_ok_at = null, cf_pulled_through = case when log_sources.cf_zone_id = excluded.cf_zone_id then log_sources.cf_pulled_through else null end,
      cf_last_rows = null, cf_error = '', cf_missing = excluded.cf_missing, cf_auth_failures = 0, updated_at = now()`;
  if (jobsOn) setImmediate(() => void pullSite(a.site.id).catch((err) => log?.warn({ site: a.site.id, err: String(err) }, 'cloudflare first pull failed')));
  return { connected: true, setup: await cloudflareSetup(a.site.id), ...(warning ? { warning } : {}) };
}

export async function disconnectCloudflare(siteId: string): Promise<void> {
  await sqlClient`
    update log_sources set cf_token = null, cf_zone_id = null, cf_zone_name = null, cf_plan = null, cf_connected_at = null, cf_connected_by = null,
      cf_last_pull_at = null, cf_last_ok_at = null, cf_pulled_through = null, cf_last_rows = null, cf_error = '', cf_missing = null, cf_auth_failures = 0, updated_at = now()
    where site_id = ${siteId}`;
}

export interface PullResult {
  ok: boolean;
  /** requests handed to the ingest */
  requests: number;
  from: string | null;
  to: string | null;
  ingestId: string | null;
  error: string;
}

const running = new Set<string>();
/** C1-6: a pull of this website is running on this server now */
export const isPulling = (siteId: string): boolean => running.has(siteId);

/**
 * C1-1: an hour is counted from one source only. The hours of [fromMs, toMs) that already hold crawler requests from another source
 * (a push from Logpush, the Worker or a snippet, or an uploaded log; a row whose ingest was tidied away counts as another source too)
 * are left out of the Cloudflare pull, so the same request is never stored twice under two request ids.
 */
async function hoursFromOtherSources(siteId: string, fromMs: number, toMs: number): Promise<Set<number>> {
  const rows = await sqlClient<{ hr: Date | string }[]>`
    select distinct date_trunc('hour', h.at) as hr from crawler_hits h left join log_ingests i on i.id = h.ingest_id
    where h.site_id = ${siteId} and h.at >= ${new Date(fromMs).toISOString()} and h.at < ${new Date(toMs).toISOString()}
      and coalesce(i.source, '') <> 'cloudflare'`;
  return new Set(rows.map((r) => Date.parse(pgIso(r.hr) ?? '')).filter((t) => Number.isFinite(t)));
}

/** C1-1: the groups whose hour is not already covered by another source; pure, the tests pin it */
export function dropCoveredHours(groups: CfGroup[], covered: Set<number>): { kept: CfGroup[]; skippedHours: number } {
  if (!covered.size) return { kept: groups, skippedHours: 0 };
  const skipped = new Set<number>();
  const kept = groups.filter((g) => {
    const h = Date.parse(str(g.dimensions.datetimeHour));
    if (Number.isFinite(h) && covered.has(h)) {
      skipped.add(h);
      return false;
    }
    return true;
  });
  return { kept, skippedHours: skipped.size };
}

/**
 * One pull: from where the last one stopped (or `backfillDays` back, within what the zone keeps) to the last whole hour that is at
 * least 15 minutes old (Cloudflare's analytics arrive with a short delay). Everything read goes to the ingest queue in one file.
 */
export async function pullSite(siteId: string, nowMs: number = Date.now()): Promise<PullResult> {
  if (running.has(siteId)) return { ok: false, requests: 0, from: null, to: null, ingestId: null, error: 'A pull is already running for this website.' };
  running.add(siteId);
  try {
    const r = await rowOf(siteId);
    if (!r?.cf_token || !r.cf_zone_id) return { ok: false, requests: 0, from: null, to: null, ingestId: null, error: 'Cloudflare is not connected.' };
    if (!r.verified_at) return { ok: false, requests: 0, from: null, to: null, ingestId: null, error: 'The website is not verified.' };
    await sqlClient`update log_sources set cf_last_pull_at = now() where site_id = ${siteId}`;
    const fail = async (msg: string): Promise<PullResult> => {
      await sqlClient`update log_sources set cf_error = ${msg.slice(0, 500)} where site_id = ${siteId}`;
      return { ok: false, requests: 0, from: null, to: null, ingestId: null, error: msg };
    };
    // C1-5: Cloudflare refused the token itself: counted, and after AUTH_FAILURES_TO_STOP in a row the daily pull stops (one log line)
    const authFail = async (msg: string): Promise<PullResult> => {
      const [u] = await sqlClient<{ n: number }[]>`
        update log_sources set cf_error = ${msg.slice(0, 500)}, cf_auth_failures = cf_auth_failures + 1 where site_id = ${siteId} returning cf_auth_failures as n`;
      if (u && u.n === AUTH_FAILURES_TO_STOP) log?.warn({ site: siteId }, 'cloudflare token refused twice in a row: daily pulls stopped until it is replaced');
      return { ok: false, requests: 0, from: null, to: null, ingestId: null, error: u && u.n >= AUTH_FAILURES_TO_STOP ? RECONNECT_MESSAGE : msg };
    };
    const failOn = (e: unknown) => (e instanceof CloudflareError && e.kind === 'auth' ? authFail(e.plain) : fail(e instanceof CloudflareError ? e.plain : String(e)));
    let token: string;
    try {
      token = unseal(r.cf_token);
    } catch {
      return fail('The stored token can no longer be read on this server. Connect Cloudflare again.');
    }
    let limits: DatasetLimits;
    try {
      limits = await datasetLimits(token, r.cf_zone_id);
    } catch (e) {
      return failOn(e);
    }
    if (!limits.enabled) return fail(PLAIN.plan);
    const end = Math.floor((nowMs - 15 * 60_000) / HOUR) * HOUR;
    const oldest = Math.ceil((nowMs - limits.notOlderThan * 1000) / HOUR) * HOUR + HOUR;
    const through = pgIso(r.cf_pulled_through ?? null);
    let start = through ? Date.parse(through) : end - CLOUDFLARE.backfillDays * 24 * HOUR;
    start = Math.max(start, oldest);
    if (start >= end) {
      await sqlClient`update log_sources set cf_error = '', cf_last_ok_at = now(), cf_auth_failures = 0 where site_id = ${siteId}`;
      return { ok: true, requests: 0, from: null, to: null, ingestId: null, error: '' };
    }
    let plan = planQuery(limits);
    let got = await readWindow(token, r.cf_zone_id, start, end, limits, plan);
    // a field the Settings node listed but the query refused: drop the optional ones and read again (once)
    if (got.error?.kind === 'field' && !got.groups.length) {
      plan = planQuery(limits, ['edgeResponseStatus', 'clientIP', 'verifiedBotCategory', 'clientRequestHTTPMethodName']);
      got = await readWindow(token, r.cf_zone_id, start, end, limits, plan);
    }
    if (got.error?.kind === 'auth') return authFail(got.error.plain);
    const { kept, skippedHours } = got.through > start ? dropCoveredHours(got.groups, await hoursFromOtherSources(siteId, start, got.through)) : { kept: got.groups, skippedHours: 0 };
    const requests = Math.min(linesOf(kept), CLOUDFLARE.maxLinesPerPull);
    let ingestId: string | null = null;
    if (requests > 0) {
      const spooled = await spool(Readable.from(groupsToLines(kept, r.cf_zone_id), { objectMode: false }), CRAWLER_LIMITS.uploadMaxBytes);
      const q = await queueIngest({ orgId: r.org_id, siteId, source: 'cloudflare', fileName: `Cloudflare ${r.cf_zone_name ?? ''}, ${isoZ(start).slice(0, 13)}h to ${isoZ(got.through).slice(0, 13)}h UTC`.slice(0, 200), createdBy: null, spooled });
      ingestId = q.ingest.id;
    }
    const notes = [...plan.missing];
    if (got.cut) notes.push('Some very busy hours had more crawler rows than Cloudflare returns in one answer: the smallest groups of those hours are left out.');
    if (linesOf(kept) > CLOUDFLARE.maxLinesPerPull) notes.push(`More than ${CLOUDFLARE.maxLinesPerPull.toLocaleString('en-US')} crawler requests in one pull: the rest are left out.`);
    if (got.more) notes.push(`The first read is long, so it is done in parts: data up to ${isoZ(got.through).slice(0, 13)}h UTC is in, the rest follows within the hour.`);
    const advanced = got.through > start;
    const error = got.error ? got.error.plain : '';
    const pulledThrough = advanced ? new Date(got.through).toISOString() : (through ?? null);
    if (got.error)
      await sqlClient`update log_sources set cf_error = ${error.slice(0, 500)}, cf_missing = ${JSON.stringify(notes)}::jsonb, cf_pulled_through = ${pulledThrough} where site_id = ${siteId}`;
    else
      await sqlClient`update log_sources set cf_error = '', cf_missing = ${JSON.stringify(notes)}::jsonb, cf_pulled_through = ${pulledThrough}, cf_last_ok_at = now(), cf_last_rows = ${requests}, cf_auth_failures = 0 where site_id = ${siteId}`;
    // C1-6: a backfill that spent its query budget is due again at the next hourly sweep, not in a day
    if (got.more) await sqlClient`update log_sources set cf_last_pull_at = now() - make_interval(hours => ${CLOUDFLARE.pullEveryHours}::int) where site_id = ${siteId}`;
    log?.info({ site: siteId, requests, from: isoZ(start), to: isoZ(got.through), queries: got.queries, skippedHours, more: got.more || undefined, error: error || undefined }, 'cloudflare crawler pull');
    return { ok: !got.error, requests, from: isoZ(start), to: isoZ(got.through), ingestId, error };
  } finally {
    running.delete(siteId);
  }
}

/**
 * The daily pull: every connected, verified website whose last attempt is a day old (claimed in the database, so two servers never pull
 * one site twice), a few at a time (C1-6). A token Cloudflare refused twice in a row is not pulled again until it is replaced (C1-5).
 */
export async function pullDue(): Promise<number> {
  const due = await sqlClient<{ site_id: string }[]>`
    update log_sources set cf_last_pull_at = now() where site_id in (
      select ls.site_id from log_sources ls join sites s on s.id = ls.site_id
      where ls.cf_token is not null and ls.cf_zone_id is not null and s.verified_at is not null
        and ls.cf_auth_failures < ${AUTH_FAILURES_TO_STOP}
        and (ls.cf_last_pull_at is null or ls.cf_last_pull_at < now() - make_interval(hours => ${CLOUDFLARE.pullEveryHours}::int))
      order by ls.cf_last_pull_at nulls first limit 25 for update of ls skip locked)
    returning site_id`;
  const queue = due.map((d) => d.site_id);
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) await pullSite(id).catch((err) => log?.warn({ site: id, err: String(err) }, 'cloudflare crawler pull failed'));
  };
  await Promise.all(Array.from({ length: Math.min(CLOUDFLARE_PACE.concurrency, queue.length) }, worker));
  return due.length;
}

/**
 * "Pull now": refused when the last attempt is a few minutes old or a pull is running; otherwise it starts in the background and
 * answers at once (C1-6): the page shows "Pulling" from the setup and reads the result when the pull is done.
 */
export async function pullNow(siteId: string): Promise<{ started: boolean }> {
  const r = await rowOf(siteId);
  if (!r?.cf_token) throw badRequest('Cloudflare is not connected for this website.', undefined, 'cloudflare_not_connected');
  if (running.has(siteId)) throw new HttpError(409, 'A pull is already running for this website. Its result shows here when it is done.', 'cloudflare_running');
  const last = r.cf_last_pull_at ? Date.parse(pgIso(r.cf_last_pull_at) ?? '') : 0;
  if (last && Date.now() - last < CLOUDFLARE.manualPullMinutes * 60_000) throw new HttpError(429, `The last pull was less than ${CLOUDFLARE.manualPullMinutes} minutes ago. Try again in a few minutes.`, 'cloudflare_too_soon');
  // pullSite marks the site as running before its first await, so the setup returned with this answer already says "Pulling"
  void pullSite(siteId).catch((err) => log?.warn({ site: siteId, err: String(err) }, 'cloudflare manual pull failed'));
  return { started: true };
}
