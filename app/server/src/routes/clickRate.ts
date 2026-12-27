import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { clickRateModeSchema, roleAtLeast, type ClicksAnswer, type SnippetChangeView } from '@seo/shared';
import { isPlatformAdmin, isUuid, requireUser, requireVerified, siteAccess, type SiteAccess } from '../auth/access';
import { db, schema } from '../db';
import { HttpError, notFound, parse } from '../lib/errors';
import { audit } from '../services/audit';
import { clickRateModeOf, clicksData, setClickRateMode } from '../services/clickRate';
import { approveChange, checkChange, dismissChange, restoreChange, startOptions } from '../services/snippetChanges';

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
    // the company reads its audit log: a trial is written in our own log only, and there the feature is as off as before
    const told = (m: string) => (m === 'on' ? 'on' : 'off');
    req.log.info({ site: site.id, from: clickRateModeOf(site), to: mode }, 'clicks to win switched');
    if (told(clickRateModeOf(site)) !== told(mode)) await audit(req, site.orgId, { action: 'site.click_rate_mode', target: { type: 'site', id: site.id, label: site.domain }, details: { mode: told(mode) } });
    return r;
  });

  // on = every reader of the website; shadow = our team only (our own trial); off = the mode only
  app.get(`${R}/data/clicks`, { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req): Promise<ClicksAnswer> => {
    const p = req.params as P;
    const team = isPlatformAdmin(requireUser(req));
    const a = await siteAccess(req, p.orgId, p.siteId, 'viewer').catch((err) => {
      if (team && err instanceof HttpError && err.statusCode === 404) return null;
      throw err;
    });
    const site = a?.site ?? (await anySite(req));
    requireVerified(site);
    const mode = clickRateModeOf(site);
    // a client never learns that a trial exists
    if (mode === 'off' || (mode === 'shadow' && !team)) return { mode: 'off' };
    return clicksData(site, { canApprove: mode === 'on' && !!a && roleAtLeast(a.role, 'admin') });
  });

  // a priced run: the page, its searches and what we know about the business become up to three options
  app.post(`${R}/clicks/pages/:pageId/options`, { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'admin');
    if (!isUuid(p.pageId)) throw notFound('Page not found');
    return startOptions(a, req, p.pageId);
  });

  // the decisions about one change; `check` only reads the page
  const step = (name: string, min: 'admin' | 'member', max: number, run: (a: SiteAccess, req: FastifyRequest, id: string) => Promise<SnippetChangeView>) =>
    app.post(`${R}/clicks/changes/:id/${name}`, { config: { rateLimit: { max, timeWindow: '10 minutes' } } }, async (req) => {
      const p = req.params as P;
      const a = await siteAccess(req, p.orgId, p.siteId, min);
      if (!isUuid(p.id)) throw notFound('This title change was not found.');
      return run(a, req, p.id);
    });
  step('approve', 'admin', 60, (a, req, id) => approveChange(a, req, id, req.body));
  step('check', 'member', 30, (a, _req, id) => checkChange(a, id, roleAtLeast(a.role, 'admin')));
  step('dismiss', 'admin', 60, dismissChange);
  step('restore', 'admin', 30, restoreChange);
}
