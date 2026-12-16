import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { LADDER_ID_RE, lookAfterSchema, rankDecisionSchema, rankModeSchema } from '@seo/shared';
import { isPlatformAdmin, isUuid, requireUser, requireVerified, siteAccess } from '../auth/access';
import { db, schema } from '../db';
import { HttpError, notFound, parse } from '../lib/errors';
import { audit } from '../services/audit';
import { takeAcknowledge } from '../services/consistency';
import { decide, listPageVersions, pageVersionFile, rankStatesData, setLookAfter, setRankMode, skipPlanned } from '../services/rankProtect';

// RANK PROTECTION A2 (2026-12-15, n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md C10): the switch (platform admins), Look after
// (owner / admin), the client's decisions (member) and the read of the keyword states. Everything reads the engine's states; the app writes
// only its decisions (seo_rank_decisions) and, through Site Admin, the switch rows.

type P = { orgId: string; siteId: string; ladderId?: string; id?: string };
const R = '/api/orgs/:orgId/sites/:siteId';
const lists = { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } };
const writes = { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } };

/** a website of the company, for a platform admin who may not be a member of it (as the AI ranking and KI switches) */
async function adminSite(req: FastifyRequest) {
  const user = requireUser(req);
  if (!isPlatformAdmin(user)) throw new HttpError(403, 'Only our team can switch rank protection on or off for a website.', 'forbidden');
  const p = req.params as P;
  if (!isUuid(p.orgId) || !isUuid(p.siteId)) throw notFound('Website not found');
  const site = await db.query.sites.findFirst({ where: and(eq(schema.sites.id, p.siteId), eq(schema.sites.orgId, p.orgId)) });
  if (!site) throw notFound('Website not found');
  requireVerified(site);
  return { user, site };
}

export async function rankProtectRoutes(app: FastifyInstance) {
  // the switch: off / shadow (trial: the engine computes, nobody sees it) / on. Platform admins only, audited.
  app.patch(`${R}/rank/mode`, { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req) => {
    const { user, site } = await adminSite(req);
    const body = parse(rankModeSchema, req.body ?? {});
    const r = await setRankMode(site, body.mode, user.email, body.readCap);
    await audit(req, site.orgId, { action: 'site.rank_mode', target: { type: 'site', id: site.id, label: site.domain }, details: { mode: body.mode, ...(body.readCap !== undefined ? { readCap: body.readCap } : {}) } });
    return r;
  });

  // "Look after this ladder": owner / admin, only while rank protection is on, offered once the main keyword earned its top-10 place
  app.patch(`${R}/ladders/:ladderId/look-after`, writes, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(a.site);
    if (!LADDER_ID_RE.test(String(p.ladderId ?? ''))) throw notFound('Keyword ladder not found');
    const body = parse(lookAfterSchema, req.body ?? {});
    const r = await setLookAfter(a.site, String(p.ladderId), body, a.user.email, a.org);
    await audit(req, a.site.orgId, { action: 'site.rank_look_after', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId: r.ladderId, on: r.on, cap: r.cap } });
    return r;
  });

  // the client's decision on a fallen search (member); a refresh starts the page run (credits, warnings: `acknowledge` as any run)
  app.post(`${R}/rank/decision`, writes, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    const { acknowledge, rest } = takeAcknowledge(req.body);
    const body = parse(rankDecisionSchema, rest ?? {});
    return decide(a, body, { acknowledge, req });
  });

  // C7.3 (review M8): "Skip it": a member skips a refresh Look after planned, before it starts; the fall's decision card opens instead
  app.post(`${R}/rank/planned/:id/skip`, writes, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    if (!isUuid(p.id)) throw notFound('Planned refresh not found');
    return skipPlanned(a, String(p.id), req);
  });

  // C11 (SEO review M5): the stored copies of the website's pages, taken before each refresh we ran, and the download of one (member)
  app.get(`${R}/rank/page-versions`, lists, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    const url = typeof (req.query as { url?: unknown })?.url === 'string' ? String((req.query as { url: string }).url).slice(0, 2000) : undefined;
    return { versions: await listPageVersions(a.site, { url }) };
  });
  app.get(`${R}/rank/page-versions/:id`, lists, async (req, reply) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    if (!isUuid(p.id)) throw notFound('Page copy not found');
    const f = await pageVersionFile(a.site, String(p.id));
    // the client's own HTML: downloaded, never rendered on our origin
    return reply
      .header('content-type', 'text/html; charset=utf-8')
      .header('content-disposition', `attachment; filename="${f.filename}"`)
      .header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "sandbox; default-src 'none'")
      .send(f.html);
  });

  // the keyword states: on = every reader of the website; shadow = platform admins only (our own trial); off = mode only
  app.get(`${R}/data/rank-states`, lists, async (req) => {
    const user = requireUser(req);
    const p = req.params as P;
    let site;
    if (isPlatformAdmin(user)) {
      if (!isUuid(p.orgId) || !isUuid(p.siteId)) throw notFound('Website not found');
      site = await db.query.sites.findFirst({ where: and(eq(schema.sites.id, p.siteId), eq(schema.sites.orgId, p.orgId)) });
      if (!site) throw notFound('Website not found');
    } else site = (await siteAccess(req, p.orgId, p.siteId, 'viewer')).site;
    requireVerified(site);
    const admin = isPlatformAdmin(user);
    const d = await rankStatesData(site, { admin });
    // a client never learns that a trial exists
    if (!admin && d.mode !== 'on') return { mode: 'off' as const, killed: false, unread: false, states: [], refreshCredits: null, lookAfter: [] };
    return d;
  });
}
