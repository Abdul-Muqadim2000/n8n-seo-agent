import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { CLOUDFLARE, classifyUserAgent, type AiAnswerRow } from '@seo/shared';
import {
  buildQuery,
  classifyGqlError,
  cloudflareSetupOf,
  groupsFrom,
  groupsToLines,
  limitsFrom,
  linesOf,
  planQuery,
  readWindow,
  setCloudflareFetch,
  setCloudflarePacing,
  QueryPacer,
  listZones,
  zoneNameCandidates,
  dropCoveredHours,
  AUTH_FAILURES_TO_STOP,
  RECONNECT_MESSAGE,
  pushedRecently,
  settingsQuery,
  zonesForDomain,
} from '../src/services/crawlers/cloudflare';
import { edgeClientAddress, lineParser, parseJsonLine, type LogRecord } from '../src/services/crawlers/parse';
import { joinAiCitations } from '../src/services/crawlers/analytics';

// C1 (launch gaps 2026-12-16): the Cloudflare pull's pure parts. Fixtures follow the answer shapes documented by Cloudflare (see each
// fixture's _source): the groups become the same JSON lines a push sends and are read by the same parser as an uploaded log.

const fx = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/cloudflare/${f}`, import.meta.url), 'utf8'));
const ZONE = '0123456789abcdef0123456789abcdef';

const records = (lines: string[]): LogRecord[] => {
  const parse = lineParser('json');
  return lines.map((l) => {
    const r = parse(l.trim());
    if (r.kind !== 'record') throw new Error(`not a record: ${l}`);
    return r.rec;
  });
};

describe('Cloudflare settings and query plan', () => {
  it('reads the dataset limits of a zone from the Settings node', () => {
    const l = limitsFrom(fx('settings_free.json').data);
    expect(l).toMatchObject({ enabled: true, maxDuration: 86400, maxPageSize: 10000, notOlderThan: 2678400, maxNumberOfFields: 30 });
    expect(l.fields).toContain('dimensions_clientRequestPath');
  });

  it('asks only for what the zone lists, and says in plain words what is missing', () => {
    const plan = planQuery(limitsFrom(fx('settings_free.json').data));
    expect(plan.dims).toEqual(['datetimeHour', 'userAgent', 'clientRequestPath', 'clientRequestHTTPHost', 'edgeResponseStatus', 'clientRequestHTTPMethodName']);
    expect(plan.bytes).toBe(true);
    expect(plan.missing.join(' ')).toMatch(/address/);
    expect(plan.missing.join(' ')).toMatch(/verified-bot/);
    expect(plan.missing.join(' ')).not.toMatch(/Status codes/);
  });

  it('with an address the verified-bot label is not reported missing; without a field list only the documented fields are asked', () => {
    const full = planQuery({ fields: ['dimensions_edgeResponseStatus', 'dimensions_clientIP', 'sum_edgeResponseBytes'], maxNumberOfFields: 30 });
    expect(full.dims).toContain('clientIP');
    expect(full.missing.join(' ')).not.toMatch(/verified-bot/);
    const none = planQuery({ fields: [], maxNumberOfFields: 30 });
    expect(none.dims).toEqual(['datetimeHour', 'userAgent', 'clientRequestPath', 'clientRequestHTTPHost']);
    expect(none.missing.length).toBe(3);
  });

  it('keeps within the field budget', () => {
    const p = planQuery({ fields: ['dimensions_edgeResponseStatus', 'dimensions_clientIP', 'dimensions_verifiedBotCategory', 'sum_edgeResponseBytes'], maxNumberOfFields: 7 });
    // 4 required + count + bytes = 6: one optional fits
    expect(p.dims).toHaveLength(5);
    expect(p.dims[4]).toBe('edgeResponseStatus');
  });

  it('builds the documented query: eyeball requests, user-agent filter, whole hours', () => {
    const q = buildQuery(ZONE, Date.UTC(2026, 11, 15, 0), Date.UTC(2026, 11, 16, 0), planQuery({ fields: [], maxNumberOfFields: 30 }), 5000);
    expect(q).toContain(`zoneTag: "${ZONE}"`);
    expect(q).toContain('httpRequestsAdaptiveGroups(limit: 5000');
    expect(q).toContain('requestSource: "eyeball"');
    expect(q).toContain('datetime_geq: "2026-12-15T00:00:00Z"');
    expect(q).toContain('datetime_leq: "2026-12-15T23:59:59Z"');
    expect(q).toContain('{ userAgent_like: "%GoogleOther%" }');
    expect(q).toContain('sum { edgeResponseBytes }');
    expect(settingsQuery(ZONE)).toContain('settings { httpRequestsAdaptiveGroups { enabled availableFields');
  });

  it('every crawler we recognise passes the user-agent filter', async () => {
    const { BOTS } = await import('@seo/shared');
    const likes = CLOUDFLARE.uaLike.map((p) => new RegExp('^' + p.replace(/%/g, '.*').replace(/[-]/g, '\\-') + '$'));
    const samples: Record<string, string> = {
      'google-inspectiontool': 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)',
      googleother: 'GoogleOther',
      'google-agent': 'Mozilla/5.0 Google-Agent',
      'google-special': 'AdsBot-Google (+http://www.google.com/adsbot.html)',
      'chatgpt-user': 'Mozilla/5.0 ChatGPT-User/1.0',
      'claude-user': 'Claude-User/1.0',
      'perplexity-user': 'Perplexity-User/1.0',
      'meta-externalfetcher': 'meta-externalfetcher/1.1',
      'meta-externalagent': 'meta-externalagent/1.1',
      bytespider: 'Mozilla/5.0 Bytespider',
      claudebot: 'ClaudeBot/1.0; +claudebot@anthropic.com',
      mj12bot: 'MJ12bot/v1.4.8',
    };
    for (const b of BOTS) {
      const ua = samples[b.key] ?? `Mozilla/5.0 (compatible; ${b.label}/1.0)`;
      expect(classifyUserAgent(ua)?.key, b.key).toBe(b.key);
      expect(likes.some((re) => re.test(ua)), `${b.key}: ${ua}`).toBe(true);
    }
  });
});

describe('Cloudflare groups -> log lines', () => {
  const groups = groupsFrom(fx('adaptive_groups.json').data);

  it('turns each group into one line per request, read by the same parser as a push', () => {
    expect(linesOf(groups)).toBe(6);
    const lines = [...groupsToLines(groups, ZONE)];
    expect(lines).toHaveLength(6);
    const recs = records(lines);
    const gpt = recs.filter((r) => /GPTBot/.test(r.ua));
    expect(gpt).toHaveLength(3);
    expect(gpt[0]).toMatchObject({ host: 'www.techand-example.com', target: '/services/erp', status: 200, ip: '20.171.207.10', bytes: 30000, method: 'GET', edgeVerified: true });
    // spread over the hour, never outside it
    for (const r of gpt) expect(r.at.toISOString().slice(0, 13)).toBe('2026-12-15T13');
    expect(new Set(gpt.map((r) => r.requestId)).size).toBe(3);
    const g = recs.find((r) => /Googlebot/.test(r.ua))!;
    expect(g).toMatchObject({ status: 301, ip: '66.249.66.1', edgeVerified: false });
    // a person's browser passes Cloudflare's filter only when its agent looks like a bot; here it is dropped by the classifier as in a log
    expect(recs.filter((r) => !classifyUserAgent(r.ua))).toHaveLength(2);
  });

  it('gives the same request ids when an hour is pulled again (nothing is counted twice)', () => {
    const a = records([...groupsToLines(groups, ZONE)]).map((r) => r.requestId);
    const b = records([...groupsToLines(groups, ZONE)]).map((r) => r.requestId);
    expect(a).toEqual(b);
    expect(a[0]).toMatch(/^id:cfa:/);
  });

  it('without a status code the line says so and is stored as unknown, not as a success', () => {
    const noStatus = groups.map((g) => ({ ...g, dimensions: { ...g.dimensions, edgeResponseStatus: undefined, clientIP: undefined, verifiedBotCategory: undefined } }));
    const recs = records([...groupsToLines(noStatus, ZONE)]);
    expect(recs.every((r) => r.status === 0 && r.ip === null && !r.edgeVerified)).toBe(true);
  });

  it('stops at the line cap', () => {
    expect([...groupsToLines(groups, ZONE, 4)]).toHaveLength(4);
  });
});

describe('Cloudflare errors in plain words', () => {
  it('sorts GraphQL errors', () => {
    expect(classifyGqlError([{ message: 'not authorized for that account' }]).kind).toBe('scope');
    expect(classifyGqlError([{ message: "zone '…' does not have access to the path" }]).kind).toBe('plan');
    expect(classifyGqlError([{ message: 'unknown field "clientIP"' }]).kind).toBe('field');
    expect(classifyGqlError([{ message: 'rate limiter budget depleted, try again' }]).kind).toBe('rate');
    for (const k of ['scope', 'plan', 'rate'] as const) {
      const e = classifyGqlError([{ message: k === 'scope' ? 'not authorized' : k === 'plan' ? 'does not have access to the path' : 'rate limited' }]);
      expect(e.plain).not.toMatch(/[–—‘’“”…!]/);
    }
  });

  it('finds the zone of a website, www and subdomains included', () => {
    const zones = [
      { id: 'a', name: 'techand-example.com', plan: 'Free Website' },
      { id: 'b', name: 'other.com', plan: 'Pro Website' },
    ];
    expect(zonesForDomain(zones, 'techand-example.com').map((z) => z.id)).toEqual(['a']);
    expect(zonesForDomain(zones, 'www.techand-example.com').map((z) => z.id)).toEqual(['a']);
    expect(zonesForDomain(zones, 'blog.techand-example.com').map((z) => z.id)).toEqual(['a']);
    expect(zonesForDomain(zones, 'xtechand-example.com')).toEqual([]);
  });

  it('shows nothing of a disconnected site', () => {
    expect(cloudflareSetupOf(null)).toMatchObject({ connected: false, zoneName: null, error: '', missing: [] });
    expect(cloudflareSetupOf({ cf_token: 'v1:x', cf_zone_id: ZONE, cf_zone_name: 'techand-example.com', cf_missing: ['a'], cf_error: '' })).toMatchObject({ connected: true, zoneName: 'techand-example.com', missing: ['a'] });
  });
});

describe('reading a window', () => {
  afterEach(() => setCloudflareFetch(undefined));

  it('splits a chunk that fills a whole page, down to one hour', async () => {
    const asked: string[] = [];
    setCloudflareFetch(async (_url, init) => {
      const q = String(JSON.parse(init.body ?? '{}').query);
      const from = /datetime_geq: "([^"]+)"/.exec(q)![1];
      const to = /datetime_leq: "([^"]+)"/.exec(q)![1];
      asked.push(`${from}..${to}`);
      const hours = (Date.parse(to) + 1000 - Date.parse(from)) / 3_600_000;
      // two groups per hour; a page holds 4 rows
      const n = Math.min(4, hours * 2);
      const groups = Array.from({ length: n }, (_, i) => ({ count: 1, dimensions: { datetimeHour: from, userAgent: 'GPTBot/1.2', clientRequestPath: `/p${i}`, clientRequestHTTPHost: 'techand-example.com' } }));
      return new Response(JSON.stringify({ data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: groups }] } }, errors: null }), { status: 200 });
    });
    const limits = { enabled: true, fields: [], maxDuration: 86400, notOlderThan: 2678400, maxPageSize: 4, maxNumberOfFields: 30 };
    const start = Date.UTC(2026, 11, 15, 0);
    const r = await readWindow('t', ZONE, start, start + 4 * 3_600_000, limits, planQuery(limits));
    expect(r.error).toBeNull();
    expect(r.through).toBe(start + 4 * 3_600_000);
    // 4h full -> 2h + 2h full -> four single hours with 2 rows each
    expect(r.groups).toHaveLength(8);
    expect(r.cut).toBe(false);
    expect(asked.length).toBe(7);
  });

  it('stops at a failure and says where the data is complete', async () => {
    let calls = 0;
    setCloudflareFetch(async () => {
      calls++;
      if (calls === 2) return new Response(JSON.stringify({ data: null, errors: [{ message: 'not authorized for that zone' }] }), { status: 200 });
      return new Response(JSON.stringify({ data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: [] }] } } }), { status: 200 });
    });
    const limits = { enabled: true, fields: [], maxDuration: 86400, notOlderThan: 2678400, maxPageSize: 5000, maxNumberOfFields: 30 };
    const start = Date.UTC(2026, 11, 10, 0);
    const r = await readWindow('t', ZONE, start, start + 3 * 86_400_000, limits, planQuery(limits));
    expect(r.error?.kind).toBe('scope');
    expect(r.through).toBe(start + 86_400_000);
  });

  it('a refused token is an auth error', async () => {
    setCloudflareFetch(async () => new Response('{}', { status: 403 }));
    const limits = { enabled: true, fields: [], maxDuration: 86400, notOlderThan: 2678400, maxPageSize: 5000, maxNumberOfFields: 30 };
    const r = await readWindow('t', ZONE, 0, 3_600_000, limits, planQuery(limits));
    expect(r.error?.kind).toBe('auth');
  });
});

describe('C1 review fixes (REVIEW_C1_B45.md)', () => {
  afterEach(() => {
    setCloudflareFetch(undefined);
    setCloudflarePacing(undefined);
  });
  const limits = { enabled: true, fields: [], maxDuration: 86400, notOlderThan: 2678400, maxPageSize: 5000, maxNumberOfFields: 30 };
  const empty = () => new Response(JSON.stringify({ data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: [] }] } } }), { status: 200 });

  // C1-1
  it('C1-1: the pull leaves out the hours another source already filled, and only those', () => {
    const h = (hr: number) => ({ count: 3, dimensions: { datetimeHour: `2026-12-15T${String(hr).padStart(2, '0')}:00:00Z`, userAgent: 'GPTBot/1.2', clientRequestPath: '/', clientRequestHTTPHost: 'techand-example.com' } });
    const groups = [h(1), h(2), h(2), h(3)];
    const covered = new Set([Date.UTC(2026, 11, 15, 2)]);
    const r = dropCoveredHours(groups, covered);
    expect(r.kept.map((g) => g.dimensions.datetimeHour)).toEqual(['2026-12-15T01:00:00Z', '2026-12-15T03:00:00Z']);
    expect(r.skippedHours).toBe(1);
    expect(dropCoveredHours(groups, new Set()).kept).toHaveLength(4);
    expect(pushedRecently(new Date(Date.now() - 2 * 86_400_000))).toBe(true);
    expect(pushedRecently(new Date(Date.now() - 8 * 86_400_000))).toBe(false);
    expect(pushedRecently(null)).toBe(false);
    expect(cloudflareSetupOf({ cf_token: 'v1:x', cf_zone_id: ZONE, last_push_at: new Date() }).overlap).toBe(true);
    expect(cloudflareSetupOf({ cf_token: 'v1:x', cf_zone_id: ZONE, last_push_at: null }).overlap).toBe(false);
  });

  // C1-2
  it("C1-2: CF-Connecting-IP is believed only when the address that connected is Cloudflare's", () => {
    // a visitor who sends the header straight to a site that is not behind Cloudflare
    expect(edgeClientAddress('203.0.113.9', '66.249.66.1', null)).toEqual({ ip: '203.0.113.9', proxied: false });
    // behind the site's own load balancer (private), the header is still not believed; the load balancer's forwarded entry is
    expect(edgeClientAddress('10.0.0.5', '66.249.66.1', '66.249.66.1, 198.51.100.7')).toEqual({ ip: '198.51.100.7', proxied: false });
    // really through Cloudflare
    expect(edgeClientAddress('172.70.1.5', '66.249.66.1', null)).toEqual({ ip: '66.249.66.1', proxied: false });
    const forged = parseJsonLine(JSON.stringify({ timestamp: '2026-12-15T10:00:00Z', client_ip: '203.0.113.9', cf_connecting_ip: '66.249.66.1', host: 'techand-example.com', path: '/', status: 200, user_agent: 'Googlebot/2.1' }));
    expect(forged.kind === 'record' && forged.rec.ip).toBe('203.0.113.9');
    const real = parseJsonLine(JSON.stringify({ timestamp: '2026-12-15T10:00:00Z', client_ip: '172.70.1.5', cf_connecting_ip: '66.249.66.1', host: 'techand-example.com', path: '/', status: 200, user_agent: 'Googlebot/2.1' }));
    expect(real.kind === 'record' && real.rec.ip).toBe('66.249.66.1');
  });

  // C1-4
  it('C1-4: the zone is looked up by name, so a token with hundreds of zones still finds it', async () => {
    expect(zoneNameCandidates('www.shop.techand-example.com')).toEqual(['shop.techand-example.com', 'techand-example.com']);
    expect(zoneNameCandidates('techand-example.com')).toEqual(['techand-example.com']);
    const asked: string[] = [];
    setCloudflareFetch(async (url) => {
      asked.push(url);
      const name = new URLSearchParams(url.split('?')[1]).get('name');
      const result = name === 'techand-example.com' ? [{ id: ZONE, name: 'techand-example.com', plan: { name: 'Free Website' } }] : [];
      return new Response(JSON.stringify({ success: true, result }), { status: 200 });
    });
    const z = await listZones('t'.repeat(40), 'shop.techand-example.com');
    expect(z).toEqual([{ id: ZONE, name: 'techand-example.com', plan: 'Free Website' }]);
    expect(asked.every((u) => /\/zones\?name=/.test(u))).toBe(true);
    expect(zonesForDomain(z, 'shop.techand-example.com')).toHaveLength(1);
  });

  // C1-5
  it('C1-5: an authentication error on the GraphQL path is a revoked token, not a missing permission', () => {
    expect(classifyGqlError([{ message: 'Authentication error', extensions: { code: 'authn' } }]).kind).toBe('auth');
    expect(classifyGqlError([{ message: 'Invalid API token' }]).kind).toBe('auth');
    expect(classifyGqlError([{ message: 'not authorized for that zone' }]).kind).toBe('scope');
    expect(classifyGqlError([{ message: 'does not have permission', extensions: { code: 'authz' } }]).kind).toBe('scope');
  });

  it('C1-5: after two refusals of the token in a row the setup says "connect again" and nothing else', () => {
    const base = { cf_token: 'v1:x', cf_zone_id: ZONE, cf_error: 'Cloudflare did not accept the token' };
    expect(AUTH_FAILURES_TO_STOP).toBe(2);
    expect(cloudflareSetupOf({ ...base, cf_auth_failures: 1 })).toMatchObject({ broken: false, error: base.cf_error });
    expect(cloudflareSetupOf({ ...base, cf_auth_failures: 2 })).toMatchObject({ broken: true, error: RECONNECT_MESSAGE });
    expect(RECONNECT_MESSAGE).not.toMatch(/[\u2014\u2013\u201c\u201d]/);
  });

  // C1-6
  it('C1-6: the pacer keeps a token under its query window', async () => {
    let now = 0;
    const waits: number[] = [];
    const p = new QueryPacer(3, 1000, () => now, async (ms) => {
      waits.push(ms);
      now += ms;
    });
    for (let i = 0; i < 3; i++) await p.take('k');
    expect(waits).toEqual([]);
    now = 400;
    await p.take('k');
    expect(waits).toEqual([600]);
    expect(p.used('k')).toBe(1);
    await p.take('other');
    expect(waits).toHaveLength(1);
  });

  it('C1-6: a "slow down" answer is retried after a wait; a spent query budget stops cleanly and says more is to come', async () => {
    const slept: number[] = [];
    setCloudflarePacing(new QueryPacer(1000, 300_000), async (ms) => void slept.push(ms));
    let calls = 0;
    setCloudflareFetch(async () => (++calls === 1 ? new Response('{}', { status: 429 }) : empty()));
    const start = Date.UTC(2026, 11, 10, 0);
    const a = await readWindow('t', ZONE, start, start + 86_400_000, limits, planQuery(limits));
    expect(a.error).toBeNull();
    expect(slept).toEqual([20_000]);
    expect(a.through).toBe(start + 86_400_000);

    setCloudflareFetch(async () => empty());
    const b = await readWindow('t', ZONE, start, start + 5 * 86_400_000, limits, planQuery(limits), 2);
    expect(b).toMatchObject({ error: null, more: true, queries: 2, through: start + 2 * 86_400_000 });

    setCloudflareFetch(async () => new Response('{}', { status: 429 }));
    const c = await readWindow('t', ZONE, start, start + 86_400_000, limits, planQuery(limits));
    expect(c.error?.kind).toBe('rate');
    expect(c.through).toBe(start);
  });

  it('C1-6: the setup says a pull is running', () => {
    expect(cloudflareSetupOf({ cf_token: 'v1:x', cf_zone_id: ZONE }, true).pulling).toBe(true);
    expect(cloudflareSetupOf(null, true).pulling).toBe(false);
  });
});

describe('AI crawler fetches next to AI citations', () => {
  const ans = (o: Partial<AiAnswerRow>): AiAnswerRow => ({ engine: 'chatgpt', checked_at: '2026-12-10T08:00:00Z', cited: false, our_urls: '', cited_urls: '[]', ...o }) as AiAnswerRow;

  it('joins on the path, www and the bare host as one, other hosts ignored, one count per answer', () => {
    const fetches = [
      { path: '/services/erp', bot: 'gptbot', last: '2026-12-14' },
      { path: '/services/erp/', bot: 'claudebot', last: '2026-12-12' },
      { path: '/blog/a', bot: 'perplexitybot', last: '2026-12-01' },
      { path: '/logo.png', bot: 'gptbot', last: '2026-12-14' },
    ];
    const answers = [
      ans({ our_urls: 'https://www.techand-example.com/services/erp https://techand-example.com/services/erp/', cited_urls: JSON.stringify([{ u: 'https://techand-example.com/services/erp', t: 'ERP' }, { u: 'https://rival.com/erp', t: 'x' }]) }),
      ans({ engine: 'perplexity', cited: 'https://techand-example.com/services/erp' as unknown as boolean }),
      ans({ engine: 'gemini', cited_urls: JSON.stringify([{ u: 'https://www.techand-example.com/pricing', t: 'Pricing' }]) }),
      ans({ checked_at: '2026-10-01T00:00:00Z', our_urls: 'https://techand-example.com/blog/a' }),
    ];
    const r = joinAiCitations('techand-example.com', fetches, answers, '2026-11-15T00:00:00Z');
    expect(r.answers).toBe(3);
    const erp = r.pages.find((p) => p.path === '/services/erp')!;
    expect(erp.citations).toBe(2);
    expect(erp.engines).toEqual(['chatgpt', 'perplexity']);
    expect(erp.lastAiFetch).toBe('2026-12-14');
    expect(erp.fetches.map((f) => f.label)).toEqual(['GPTBot', 'ClaudeBot']);
    const pricing = r.pages.find((p) => p.path === '/pricing')!;
    expect(pricing).toMatchObject({ citations: 1, lastAiFetch: null, url: 'https://www.techand-example.com/pricing' });
    const blog = r.pages.find((p) => p.path === '/blog/a')!;
    expect(blog.citations).toBe(0);
    expect(r.pages.some((p) => p.path === '/logo.png')).toBe(false);
    expect(r.pages.some((p) => p.url.includes('rival.com'))).toBe(false);
    // cited pages first
    expect(r.pages[0].path).toBe('/services/erp');
  });
});
