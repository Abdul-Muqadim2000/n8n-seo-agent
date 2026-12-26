import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { clickRateModeSchema } from '@seo/shared';
import { isPlatformAdmin, isUuid, requireUser, requireVerified } from '../auth/access';
import { db, schema } from '../db';
import { HttpError, notFound, parse } from '../lib/errors';
import { audit } from '../services/audit';
import { setClickRateMode } from '../services/clickRate';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S): the switch (platform admins), the reading (viewer), the title and description changes
// (owner / admin decide, a member may ask us to look at the page). Nothing here changes a customer's page.

type P = { orgId: string; siteId: string; pageId?: string; id?: string };
const R = '/api/orgs/:orgId/sites/:siteId';

/** a website of the company, for a platform admin who may not be a member of it (as the rank protection switch) */
async function adminSite(req: FastifyRequest) {
  if (!isPlatformAdmin(requireUser(req))) throw new HttpError(403, 'Only our team can switch Clicks to win on or off for a website.', 'forbidden');
  return anySite(req);
}
async function anySite(req: FastifyRequest) {
  const p = req.params as P;
  if (!isUuid(p.orgId) || !isUuid(p.siteId)) throw notFound('Website not found');
  const site = await db.query.sites.findFirst({ where: and(eq(schema.sites.id, p.siteId), eq(schema.sites.orgId, p.orgId)) });
  if (!site) throw notFound('Website not found');
  requireVerified(site);
  return site;
}

export async function clickRateRoutes(app: FastifyInstance) {
  app.patch(`${R}/clicks/mode`, { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req) => {
    const site = await adminSite(req);
    const { mode } = parse(clickRateModeSchema, req.body ?? {});
    const r = await setClickRateMode(site, mode);
    await audit(req, site.orgId, { action: 'site.click_rate_mode', target: { type: 'site', id: site.id, label: site.domain }, details: { mode } });
    return r;
  });
}
