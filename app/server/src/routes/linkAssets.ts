// R3-P6 (backlinks round 3, items 6 and 8): a website's link assets on the Link building page: the monthly data report (its charts, draft
// text, press summary and pitch lines) and the free tool plan. A person approves, adds the address it went live at, or sends the approved
// report to their CMS as a draft. Nothing is published or e-mailed here. Pitches that quote the report go through contract 9's route.
import type { FastifyInstance } from 'fastify';
import { linkAssetActionSchema, linkAssetCmsDraftSchema, linkAssetPublishedSchema, type LinkAssetsData } from '@seo/shared';
import { requireVerified, siteAccess } from '../auth/access';
import { parse } from '../lib/errors';
import { audit } from '../services/audit';
import { linkAssetAct, linkAssetCmsDraft, linkAssetPublished, linkAssets } from '../services/linkAssets';

type P = { orgId: string; siteId: string };

export async function linkAssetRoutes(app: FastifyInstance) {
  app.get('/api/orgs/:orgId/sites/:siteId/link-building/assets', async (req): Promise<LinkAssetsData> => {
    const p = req.params as P; const { site } = await siteAccess(req, p.orgId, p.siteId);
    requireVerified(site);
    return linkAssets(site);
  });

  app.post('/api/orgs/:orgId/sites/:siteId/link-building/assets/action', { config: { rateLimit: { max: 60, timeWindow: '1 hour' } } }, async (req) => {
    const p = req.params as P; const { org, site, user } = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(site);
    const b = parse(linkAssetActionSchema, req.body);
    const asset = await linkAssetAct(site, user.name || user.email, b);
    await audit(req, org.id, { action: `link_asset.${b.action}`, target: { type: 'site', id: site.id, label: site.domain }, details: { key: b.key, kind: asset.kind, status: asset.status, ...(b.confirmReviewed ? { confirmedHeld: true } : {}) } });
    return { ok: true, asset };
  });

  app.post('/api/orgs/:orgId/sites/:siteId/link-building/assets/published', { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } }, async (req) => {
    const p = req.params as P; const { org, site } = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(site);
    const b = parse(linkAssetPublishedSchema, req.body);
    const asset = await linkAssetPublished(site, b.key, b.url);
    await audit(req, org.id, { action: 'link_asset.published', target: { type: 'site', id: site.id, label: site.domain }, details: { key: b.key, kind: asset.kind, url: asset.publishedUrl } });
    return { ok: true, asset };
  });

  // the approved report to the CMS as a DRAFT only (any member may send a draft; publishing it stays in the CMS, with the owner)
  app.post('/api/orgs/:orgId/sites/:siteId/link-building/assets/cms-draft', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req) => {
    const p = req.params as P; const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    const b = parse(linkAssetCmsDraftSchema, req.body);
    const { result, asset } = await linkAssetCmsDraft(a, b.key, b.connectionId, req.log);
    await audit(req, a.org.id, { action: 'link_asset.cms_draft', outcome: result.ok ? 'success' : 'failure', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { key: b.key, connectionId: b.connectionId, remoteStatus: result.status } });
    return { ok: result.ok, message: result.message, notes: result.notes, asset };
  });
}
