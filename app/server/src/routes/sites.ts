import { and, asc, eq, isNotNull, ne } from 'drizzle-orm';
import { audit } from '../services/audit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  adminActionSchema,
  aiImportSchema,
  aiPilotStartSchema,
  aiCoverageActionSchema,
  aiPromptDeleteSchema,
  createSiteSchema,
  LINK_IMPORT_COLUMNS,
  LEGACY_CSV_BEFORE,
  isNamedToolSource,
  linkImportSchema,
  siteAdminMonitorsBody,
  aiRankBody,
  aiRankPaidChange,
  aiRankMayChange,
  AI_RANK_ROLLOUT_NOTE,
  parseLinkImport,
  importTargetHosts,
  importAgainstLedger,
  type BacklinkRow,
  n8nSiteId,
  countryOf,
  LADDER_ID_RE,
  type Warning,
  safeJson,
  updateSiteSchema,
  roleAtLeast,
  VERIFICATION_META_NAME,
  VERIFICATION_TXT_PREFIX,
  verifySiteSchema,
  type AdminAction,
  type AdminResult,
  type AiGrowthRow,
  type AiImportSummary,
  type AiPilotState,
  type AuditAction,
  type IndexNowCheck,
  type GoogleConnection,
  type LinkImportSummary,
  type Site,
  type SiteVerificationInfo,
  type VerificationMethod,
  type VerifyResult,
} from '@seo/shared';
import { isPlatformAdmin, orgAccess, requireVerified, siteAccess } from '../auth/access';
import { G_COOKIE, googleAuthUrl } from '../auth/google';
import { config } from '../config';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';
import { randomToken } from '../lib/crypto';
import { badRequest, conflict, HttpError, notFound, parse } from '../lib/errors';
import { deleteRows, ensureColumns, ensureTable, insertRows, invalidateSite, siteAdmin, siteRows, updateRows } from '../n8n/client';
import { acknowledgeOnSite, checkIntegration, checkSettings, checkWrite, consistencySite, ladderMarkets, recordOverride, redirectTarget, siteApiOf, standingWarnings, takeAcknowledge } from '../services/consistency';
import { invalidateForecast } from '../services/billing';
import { assertGa4ForDomain, findGscProperty, gscOwnerCheck, listGa4Properties } from '../services/google';
import { assertEngineIdFree, clearGa4OnEngine, ENGINE_ID_TAKEN, syncGa4ToEngine } from '../services/engineSite';
import { routeSiteToApp } from '../services/runs';
import { fetchPublicText, verify } from '../services/verify';
import { checkIndexnowStep } from '../services/siteTasks';
import { invalidateKi } from '../services/ki';
import { engineIdIsOwn, purgeEngineHistory } from '../services/enginePurge';
import { settingsDeclaredPart, syncSettingsCompetitors } from '../services/kiData';
import { deleteAiPrompts, importAiReport } from '../services/aiWave2';
import { aiPilotState, startAiPilot } from '../services/aiPilot';
import { AiCoverageError, aiCoverageView, applyAiCoverage, type AiCoverageView } from '../services/aiCoverage';
import { checkBingAccess } from '../services/bingCheck';

export function toSite(s: SiteRow): Site {
  return {
    id: s.id,
    orgId: s.orgId,
    domain: s.domain,
    n8nSiteId: n8nSiteId(s.domain),
    country: s.country,
    business: s.business,
    customers: s.customers,
    goal: s.goal,
    tone: s.tone,
    cta: s.cta,
    businessFacts: s.businessFacts,
    competitors: s.competitors,
    brandNames: s.brandNames,
    keywords: s.keywords,
    ga4PropertyId: s.ga4PropertyId,
    gscProperty: s.gscProperty,
    blogsPerWeek: s.blogsPerWeek,
    verifiedAt: s.verifiedAt?.toISOString() ?? null,
    verificationMethod: (s.verificationMethod as VerificationMethod | null) ?? null,
    trackingStatus: s.trackingStatus as Site['trackingStatus'],
    trackingStartedAt: s.trackingStartedAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    timezone: s.timezone,
    services: s.services,
    cycleWeekday: s.cycleWeekday ?? null,
    autopilotLevel: (s.autopilotLevel === 1 || s.autopilotLevel === 3 ? s.autopilotLevel : 2) as Site['autopilotLevel'],
  };
}

async function verifiedElsewhere(domain: string, orgId: string): Promise<boolean> {
  const row = await db.query.sites.findFirst({ where: and(eq(schema.sites.domain, domain), isNotNull(schema.sites.verifiedAt), ne(schema.sites.orgId, orgId)) });
  return !!row;
}

type P = { orgId: string; siteId: string };

/** The unique index a Postgres error broke (postgres-js names it `constraint_name`, PGlite `constraint`), or null. */
function uniqueViolation(err: unknown): string | null {
  const e = err as { code?: string; constraint_name?: string; constraint?: string; cause?: { code?: string; constraint_name?: string; constraint?: string } };
  const x = e?.code === '23505' ? e : e?.cause?.code === '23505' ? e.cause : null;
  return x ? String(x.constraint_name ?? x.constraint ?? '') : null;
}

/** Marks the site verified and points the domain's stored n8n delivery (site row, ladders) at this company. */
async function markVerified(site: SiteRow, method: VerificationMethod, gscProperty?: string | null) {
  let s: SiteRow;
  try {
    [s] = await db
      .update(schema.sites)
      .set({ verifiedAt: new Date(), verificationMethod: method, ...(gscProperty ? { gscProperty } : {}), updatedAt: new Date() })
      .where(eq(schema.sites.id, site.id))
      .returning();
  } catch (err) {
    // two companies verifying at the same moment: the unique indexes decide, and the loser is told why in plain words
    const c = uniqueViolation(err);
    if (c === 'sites_verified_engine_id_idx') throw conflict(ENGINE_ID_TAKEN, 'engine_id_taken');
    if (c != null) throw conflict(`${site.domain} is already verified by another company on this platform.`, 'domain_claimed');
    throw err;
  }
  const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.id, site.orgId) });
  if (org) await routeSiteToApp(org, s).catch(() => undefined);
}

/** Called by the Google OAuth callback: is the signed-in admin's Google account an owner of the domain in Search Console? */
export async function verifyWithGoogle(req: FastifyRequest, orgId: string, siteId: string, userAccessToken: string): Promise<'verified' | 'already' | 'claimed' | 'not_owner' | 'failed'> {
  let a;
  try {
    a = await siteAccess(req, orgId, siteId, 'admin');
  } catch {
    return 'failed';
  }
  if (a.site.verifiedAt) return 'already';
  if (await verifiedElsewhere(a.site.domain, a.org.id)) return 'claimed';
  try {
    await assertEngineIdFree(a.site.domain, a.site.id);
  } catch {
    return 'claimed';
  }
  const r = await gscOwnerCheck(userAccessToken, a.site.domain);
  if (!r.owner) return 'not_owner';
  try {
    await markVerified(a.site, 'search_console', r.property);
  } catch (err) {
    if (err instanceof HttpError && err.statusCode === 409) return 'claimed';
    throw err;
  }
  await audit(req, a.org.id, { action: 'site.verified', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { method: 'search_console' } });
  return 'verified';
}

/**
 * Stops everything the SEO engine runs for a domain and deletes its history there (CR17-B, client report 2026-11-17 C1): the engine's
 * Site Admin `delete` (site row, weekly runs, and with the domain every history table of ladder_common.SITE_PURGE), then the app's own
 * pass over the same list as the backstop (services/enginePurge.ts). Whether the tables keyed only by the engine site id are this
 * website's is read first, before the engine's delete removes the rows that tell. Never throws.
 */
async function stopInEngine(site: SiteRow, log: FastifyRequest['log']) {
  const idSafe = await engineIdIsOwn(site, log);
  try {
    // FX-SERVER (review R5 M5): the engine's own delete honours the same reading: with purge_ids false, Site Admin deletes no row keyed only
    // by the engine site id (another website's), only the rows that name this domain (engine build section 200, Admin Action purge_id)
    await siteAdmin({ action: 'delete', domain: site.domain, site_id: n8nSiteId(site.domain), purge_ids: idSafe, request_id: `app-delete-${site.id}` });
  } catch (err) {
    log.warn({ err: String(err), domain: site.domain }, 'n8n site delete failed');
  }
  await purgeEngineHistory(site.domain, log, { idSafe });
  invalidateKi(site.domain);
  invalidateSite(site.domain);
}

// CR17-B (2026-11-17): the per-area lists (AI, Index coverage, KI tables cleared on delete: A12, X16, KI E2) are one list now,
// ladder_common.SITE_PURGE, run by purgeEngineHistory in stopInEngine above (every table, not three groups of them).
export { stopInEngine };

/** A13: the audit details of a Site Admin change: counts and ids only (a question text can carry a customer's competitive framing). */
export function adminAuditDetails(a: AdminAction, affected: number | null | undefined): Record<string, unknown> {
  const base = { affected: affected ?? null };
  switch (a.action) {
    case 'ai_prompts':
      return { ...base, added: a.add.length, edited: a.edit.length, removed: a.remove.length, enabled: a.enable.length, pinned: a.pin.length, unpinned: a.unpin.length, accepted: (a.accept ?? []).length, retired: (a.retire ?? []).length,
        ids: [...a.edit.map((e) => e.promptId), ...a.remove, ...a.enable, ...a.pin, ...a.unpin, ...(a.accept ?? []), ...(a.retire ?? [])].slice(0, 20) };
    case 'monitors': {
      const m = a.monitors as Record<string, unknown>;
      const changed = Object.keys(m).filter((k) => m[k] !== undefined);
      return { ...base, changed, ...(m.aiPromptsMax !== undefined ? { aiPromptsMax: m.aiPromptsMax } : {}), ...(Array.isArray(m.aiEngines) ? { aiEngines: (m.aiEngines as unknown[]).map(String) } : {}),
        ...(m.aiPulse !== undefined ? { aiPulse: m.aiPulse } : {}), ...(m.aiPulseMode !== undefined ? { aiPulseMode: m.aiPulseMode } : {}), ...(m.aiPulsePerWeek !== undefined ? { aiPulsePerWeek: m.aiPulsePerWeek } : {}),
        ...(m.aiVisibility !== undefined ? { aiVisibility: m.aiVisibility } : {}), ...(a.competitors ? { competitors: a.competitors.length } : {}),
        // AIR (2026-11-06): which AI-ranking settings were changed and to what (no personal data in them)
        ...(a.aiRank && Object.keys(a.aiRank).length ? { aiRank: a.aiRank } : {}) };
    }
    case 'cadence':
      return { ...base, pagesPerWeek: a.pagesPerWeek };
    case 'prospect':
      return { ...base, prospectDomain: a.prospectDomain, type: a.type, ...(a.status ? { status: a.status } : {}) };
    case 'unpublish':
      return { ...base, keyword: a.keyword };
    case 'content_groups':
      return { ...base, groups: Array.isArray(a.contentGroups) ? a.contentGroups.length : null };
    default:
      return base;
  }
}

/**
 * MKT (2026-10-27, mismatch audit M2): the engine measures the website in its main country. Site Admin `market` updates the engine's site
 * row (country, location code, language) from the engine's own COUNTRIES table; nothing else changes (rank history and past rows keep the
 * market they were measured in, the next weekly check starts a new baseline). True when the engine row was updated.
 */
export async function syncMarket(site: SiteRow, req: FastifyRequest | null): Promise<boolean> {
  const c = countryOf(site.country);
  if (!c) throw badRequest('The website has no main country to measure in', { country: 'Choose a country' });
  const r = await siteAdmin({ action: 'market', domain: site.domain, site_id: n8nSiteId(site.domain), country: c.name, request_id: `app-market-${site.id}-${Date.now().toString(36)}` });
  if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not change the market.', 'admin_failed');
  invalidateSite(site.domain);
  if (!r.affected) return false;
  await audit(req, site.orgId, { action: 'site.market_synced', target: { type: 'site', id: site.id, label: site.domain }, details: { country: c.name, locationCode: c.code } });
  return true;
}

export async function siteRoutes(app: FastifyInstance) {
  // ---------- MKT (2026-10-27): the website's standing warnings and their two answers ----------
  app.get('/api/orgs/:orgId/sites/:siteId/consistency', async (req): Promise<{ warnings: Warning[]; acknowledged: Warning[] }> => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'viewer');
    return standingWarnings(a.org, a.site);
  });

  // "Continue anyway" on a standing warning: kept quiet on the website until the facts in its id change
  app.post('/api/orgs/:orgId/sites/:siteId/consistency/acknowledge', async (req): Promise<{ acknowledged: string[] }> => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'admin');
    const { acknowledge } = takeAcknowledge(req.body);
    const { warnings } = await standingWarnings(a.org, a.site);
    const hit = warnings.filter((w) => w.tone === 'warning' && acknowledge.includes(w.id));
    if (!hit.length) throw badRequest('None of these warnings is open on this website any more', { acknowledge: 'Unknown warning' });
    const all = await acknowledgeOnSite(a.site, hit.map((w) => w.id));
    await recordOverride(req, a.org.id, { ids: hit.map((w) => w.id), codes: [...new Set(hit.map((w) => w.code))], target: { type: 'site', id: a.site.id, label: a.site.domain }, what: 'site.standing' });
    return { acknowledged: all };
  });

  // Accept on "Your weekly checks still measure <country>": the engine measures the website's main country from now on
  app.post('/api/orgs/:orgId/sites/:siteId/market/sync', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req): Promise<{ ok: true; country: string }> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    if (!(await syncMarket(site, req))) throw new HttpError(409, 'The SEO engine does not track this website yet: start weekly tracking first (it measures your main country).', 'not_tracked');
    return { ok: true, country: site.country };
  });

  // Accept on "Your ladder ... is tracked in <country>": the ladder's rows move to the website's main country (history stays)
  app.post('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId/market', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req): Promise<{ ok: true; country: string }> => {
    const p = req.params as P & { ladderId: string };
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    if (!LADDER_ID_RE.test(String(p.ladderId ?? ''))) throw notFound('Ladder not found');
    const c = countryOf(site.country);
    if (!c) throw badRequest('The website has no main country to measure in', { country: 'Choose a country' });
    const ok = await updateRows('ladders', [{ columnName: 'ladder_id', condition: 'eq', value: p.ladderId }, { columnName: 'domain', condition: 'eq', value: site.domain }], { country: c.name, location_code: c.code, language_code: c.lang });
    if (!ok) throw new HttpError(502, 'The SEO engine could not move the ladder.', 'admin_failed');
    invalidateSite(site.domain);
    await audit(req, site.orgId, { action: 'site.ladder_market_moved', target: { type: 'site', id: site.id, label: site.domain }, details: { ladderId: p.ladderId, country: c.name } });
    return { ok: true, country: c.name };
  });

  // G5: the client portal lists the workspace's websites
  app.get('/api/orgs/:orgId/sites', async (req) => {
    const a = await orgAccess(req, (req.params as P).orgId, 'client_viewer');
    const rows = await db.query.sites.findMany({ where: eq(schema.sites.orgId, a.org.id), orderBy: asc(schema.sites.createdAt) });
    return rows.map(toSite);
  });

  app.post('/api/orgs/:orgId/sites', async (req) => {
    const a = await orgAccess(req, (req.params as P).orgId, 'admin');
    const { acknowledge } = takeAcknowledge(req.body);
    const body = parse(createSiteSchema, req.body);
    // a website that cannot be added is said first: asking "check this first" about a duplicate, then refusing it, wastes the person's answer
    const mine = await db.query.sites.findFirst({ where: and(eq(schema.sites.orgId, a.org.id), eq(schema.sites.domain, body.domain)) });
    if (mine) throw conflict(`${body.domain} is already one of your websites.`, 'site_exists');
    if (await verifiedElsewhere(body.domain, a.org.id))
      throw conflict(`${body.domain} is already verified by another company on this platform. If it is yours, contact Alaventra support.`, 'domain_claimed');
    // one engine site id, one website: foo.co.uk is refused while foo-co.uk is verified or tracked (and the other way round)
    await assertEngineIdFree(body.domain);
    // MKT (2026-10-27, mismatch audit M5): a description about other markets than the main country is said before the website is added
    // MKT I7: and an address that sends every visitor to another domain (one request, followed redirects; unreachable = not judged)
    const redirectTo = await redirectTarget(body.domain);
    const chk = checkWrite('site_update', body as unknown as Record<string, unknown>, { site: null, redirectTo }, acknowledge);
    const [site] = await db
      .insert(schema.sites)
      .values({
        orgId: a.org.id,
        domain: body.domain,
        country: body.country,
        business: body.business,
        customers: body.customers,
        goal: body.goal,
        tone: body.tone,
        cta: body.cta,
        businessFacts: body.businessFacts,
        competitors: body.competitors,
        brandNames: body.brandNames,
        ...(body.services ? { services: body.services } : {}),
        ...(body.timezone ? { timezone: body.timezone } : {}),
        ...(chk.ids.length ? { acknowledgedWarnings: chk.ids } : {}),
        verificationToken: randomToken(18),
      })
      .returning();
    await audit(req, a.org.id, { action: 'site.added', target: { type: 'site', id: site.id, label: site.domain } });
    await recordOverride(req, a.org.id, { ...chk, target: { type: 'site', id: site.id, label: site.domain }, what: 'site.added', values: { country: site.country } });
    return toSite(site);
  });

  app.get('/api/orgs/:orgId/sites/:siteId', async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'client_viewer');
    return toSite(site);
  });

  app.patch('/api/orgs/:orgId/sites/:siteId', async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    const { acknowledge } = takeAcknowledge(req.body);
    const body = parse(updateSiteSchema, req.body);
    // MKT (2026-10-27, mismatch audit M2 / M5): what the save changes about the website's market, before it is saved. A description about
    // other markets than the main country needs an answer (Accept: that country; Continue anyway: kept quiet on the website until the facts
    // change); a new main country of a tracked website is announced with what moves and what stays.
    const isTracked = !!site.verifiedAt && ['active', 'paused'].includes(site.trackingStatus);
    const marketFields = (['country', 'business', 'customers', 'businessFacts', 'services', 'cta'] as const).some((k) => body[k] !== undefined);
    const countryChanged = !!body.country && countryOf(body.country)?.iso !== countryOf(site.country)?.iso;
    const chk = marketFields
      ? checkWrite(
          'site_update',
          body as unknown as Record<string, unknown>,
          { site: consistencySite(site), siteApi: siteApiOf(site), tracked: isTracked, ladders: countryChanged && isTracked ? await ladderMarkets(site.domain) : [] },
          [...acknowledge, ...(site.acknowledgedWarnings ?? [])],
        )
      : { warnings: [] as Warning[], ids: [] as string[], codes: [] as string[] };
    const newIds = chk.ids.filter((id) => !(site.acknowledgedWarnings ?? []).includes(id));
    if (body.ga4PropertyId) {
      requireVerified(site);
      await assertGa4ForDomain(body.ga4PropertyId, site.domain);
    }
    const patch = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
    let [s] = await db
      .update(schema.sites)
      .set({ ...patch, ...(newIds.length ? { acknowledgedWarnings: [...new Set([...(site.acknowledgedWarnings ?? []), ...newIds])] } : {}), updatedAt: new Date() })
      .where(eq(schema.sites.id, site.id))
      .returning();
    if (newIds.length) await recordOverride(req, s.orgId, { ids: newIds, codes: chk.codes, target: { type: 'site', id: s.id, label: s.domain }, what: 'site.updated', values: { country: s.country } });
    // MKT (M2): a new main country moves every weekly check of a tracked website at once (Site Admin `market`). Rank history and past
    // rows stay; a failure is logged and the save stands (the website pages then offer "Measure in <country>").
    if (countryChanged && isTracked) {
      const synced = await syncMarket(s, req).catch((err) => {
        req.log.warn({ site: s.domain, err: String((err as Error)?.message ?? err) }, 'market not sent to the engine');
        return false;
      });
      if (synced) s = (await db.query.sites.findFirst({ where: eq(schema.sites.id, s.id) })) ?? s;
    }
    // 2026-10-28: a GA4 property saved here is one Google just confirmed for this domain (assertGa4ForDomain above): it counts as a live
    // check (the newer of it and the weekly report decides everywhere, shared ga4ConnectionState) and goes to the engine's site row at once,
    // which used to learn it only from a later "Track my site" (devaicon.com: "GA4 off" in every weekly report while the panel said Connected).
    // Clearing it removes the app's claim only: the engine may still detect a property itself.
    const ga4Sent = !!req.body && typeof req.body === 'object' && Object.hasOwn(req.body, 'ga4PropertyId');
    if (ga4Sent && body.ga4PropertyId !== undefined) {
      [s] = await db
        .update(schema.sites)
        .set(s.ga4PropertyId ? { ga4CheckedAt: new Date(), ga4Readable: true } : { ga4CheckedAt: null, ga4Readable: null })
        .where(eq(schema.sites.id, s.id))
        .returning();
      if (s.ga4PropertyId) await syncGa4ToEngine(s, req.log);
      // cleared: the engine forgets the id the app had sent (one it detected itself stays)
      else if (site.ga4PropertyId) await clearGa4OnEngine(s, site.ga4PropertyId, req.log);
    }
    // P1 (2026-10-20, rehearsal §4 item 1): the engine writes no page before the business facts are on ITS site row (the Content Cadence
    // reads them there, and the weekly pages carry them). Changed facts of a tracked website go to the engine at once (Site Admin `facts`);
    // a website the engine does not track yet gets them with "Track my site". A failure is logged, the save stands: the next track re-sends.
    // D1 (2026-10-21): only when the request itself carries the facts (a GA4 ID or keyword save never clears them in the engine)
    const factsSent = !!req.body && typeof req.body === 'object' && Object.hasOwn(req.body, 'businessFacts');
    if (factsSent && body.businessFacts !== undefined && s.businessFacts !== site.businessFacts && s.verifiedAt && ['active', 'paused'].includes(s.trackingStatus))
      await siteAdmin({ action: 'facts', domain: s.domain, site_id: n8nSiteId(s.domain), business_facts: s.businessFacts.slice(0, 2000), fact_answers: Object.fromEntries(Object.entries(s.factAnswers ?? {}).map(([k, f]) => [k, { decision: f.decision, text: f.text }])), request_id: `app-facts-${s.id}-${Date.now().toString(36)}` }).catch((err) =>
        req.log.warn({ site: s.domain, err: String((err as Error)?.message ?? err) }, 'business facts not sent to the engine'),
      );
    return toSite(s);
  });

  app.delete('/api/orgs/:orgId/sites/:siteId', async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    // a verified owner leaves: nothing keeps running or reporting for the domain, and its engine history goes (CR17-B)
    if (site.verifiedAt) await stopInEngine(site, req.log);
    await db.delete(schema.sites).where(eq(schema.sites.id, site.id));
    invalidateSite(site.domain);
    await audit(req, site.orgId, { action: 'site.deleted', target: { type: 'site', id: site.id, label: site.domain }, details: { wasVerified: !!site.verifiedAt } });
    return { ok: true };
  });

  // ---------- ownership ----------
  app.get('/api/orgs/:orgId/sites/:siteId/verification', async (req): Promise<SiteVerificationInfo> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId);
    return {
      verified: !!site.verifiedAt,
      verifiedAt: site.verifiedAt?.toISOString() ?? null,
      method: (site.verificationMethod as VerificationMethod | null) ?? null,
      token: site.verificationToken,
      dnsRecord: { type: 'TXT', host: site.domain, value: VERIFICATION_TXT_PREFIX + site.verificationToken },
      metaTag: `<meta name="${VERIFICATION_META_NAME}" content="${site.verificationToken}">`,
      serviceAccountEmail: config.serviceAccount.email || null,
      claimedElsewhere: await verifiedElsewhere(site.domain, site.orgId),
    };
  });

  app.post('/api/orgs/:orgId/sites/:siteId/verify', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req): Promise<VerifyResult> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    const { method } = parse(verifySiteSchema, req.body);
    if (site.verifiedAt) return { verified: true, method: (site.verificationMethod as VerificationMethod) ?? method, message: 'Already verified.' };
    if (method === 'search_console')
      throw badRequest('Search Console ownership is checked with your own Google account: use "Verify with Google" (or a DNS record or meta tag).', undefined, 'use_google');
    if (await verifiedElsewhere(site.domain, site.orgId)) throw conflict(`${site.domain} is already verified by another company on this platform.`, 'domain_claimed');
    await assertEngineIdFree(site.domain, site.id);
    const r = await verify(method, site.domain, site.verificationToken);
    if (r.verified) await markVerified(site, method);
    await audit(req, site.orgId, { action: r.verified ? 'site.verified' : 'site.verify_failed', outcome: r.verified ? 'success' : 'failure', target: { type: 'site', id: site.id, label: site.domain }, details: { method } });
    return { verified: r.verified, method, message: r.message };
  });

  // v4.12 (AI_GROWTH_SPEC.md): is the IndexNow key file in place? The AI growth loop sends new pages through IndexNow once it is (it checks
  // every Monday); this answers at once after the owner uploads the file. Only the site's own host, https, a few bytes.
  app.post('/api/orgs/:orgId/sites/:siteId/ai/indexnow/check', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req): Promise<IndexNowCheck> => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId);
    const { site } = a;
    requireVerified(site);
    // site tasks (2026-10-28, app/docs/SITE_TASKS.md): a member's check is the IndexNow step's "check now", stored and audited; the answer keeps
    // this route's shape for pages opened before the deploy. A viewer still gets the answer, nothing is stored.
    if (roleAtLeast(a.role, 'member')) {
      const t = await checkIndexnowStep(a, req);
      if (t) return { verified: t.verified, keyUrl: t.keyUrl, status: t.verified ? 200 : 0, message: t.verified ? 'The file is in place: from the next AI growth run every new or updated page is sent through IndexNow too.' : t.message };
    }
    const g = (await siteRows<AiGrowthRow>('aiGrowth', site.domain, { sortBy: 'checked_at:desc', max: 1 }))[0];
    const keyUrl = String(safeJson<Record<string, Record<string, unknown>>>(g?.submitted_json ?? '', {}).indexnow?.key_url ?? '');
    const m = keyUrl.match(/^https:\/\/([^/]+)\/([a-f0-9]{32})\.txt$/);
    if (!m) throw notFound('No IndexNow key yet: the first weekly AI growth run of this website makes it.');
    const host = m[1].toLowerCase();
    if (host !== site.domain && host !== `www.${site.domain}`) throw badRequest('The key file must be on your own website.');
    const r = await fetchPublicText(keyUrl, 4096).catch(() => null);
    const verified = !!r && r.status === 200 && r.text.trim() === m[2];
    return {
      verified,
      keyUrl,
      status: r?.status ?? 0,
      message: verified
        ? 'The file is in place: from the next AI growth run every new or updated page is sent through IndexNow too.'
        : !r
          ? 'The file could not be fetched (no answer from the website).'
          : r.status === 200
            ? 'The address answers, but the file does not contain only the key.'
            : `The address answers ${r.status}: the file is not there yet.`,
    };
  });

  // "Verify with Google": sign in with the Google account that owns the domain in Search Console (read-only scope)
  app.get('/api/orgs/:orgId/sites/:siteId/verify/google', async (req, reply) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    const nextRaw = (req.query as { next?: string }).next;
    const back = nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') && !/[\\\s]/.test(nextRaw) ? nextRaw : `/o/${p.orgId}/sites/${p.siteId}/settings/verification`;
    if (!config.google.enabled) return reply.redirect(`${back}${back.includes('?') ? '&' : '?'}google=disabled`);
    if (site.verifiedAt) return reply.redirect(`${back}${back.includes('?') ? '&' : '?'}google=already`);
    const { url, state, verifier } = googleAuthUrl({ searchConsole: true });
    reply.setCookie('g_state', state, G_COOKIE);
    reply.setCookie('g_verifier', verifier, G_COOKIE);
    reply.setCookie('g_next', back, G_COOKIE);
    reply.setCookie('g_intent', `verify:${p.orgId}:${p.siteId}`, G_COOKIE);
    return reply.redirect(url);
  });

  app.get('/api/orgs/:orgId/sites/:siteId/google', async (req): Promise<GoogleConnection> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    const out: GoogleConnection = {
      serviceAccountEmail: config.serviceAccount.email || null,
      configured: config.serviceAccount.enabled,
      gsc: { connected: false, property: null, permissionLevel: null, error: null },
      ga4: { connected: !!site.ga4PropertyId, properties: [], selected: site.ga4PropertyId || null, error: null },
    };
    if (!config.serviceAccount.enabled) return out;
    const [gsc, ga4] = await Promise.allSettled([findGscProperty(site.domain), listGa4Properties(site.domain)]);
    if (gsc.status === 'fulfilled') {
      if (gsc.value) out.gsc = { connected: true, property: gsc.value.property, permissionLevel: gsc.value.permissionLevel, error: null };
      // Google answered (access or no access): every screen compares this with the latest weekly report and takes the newer
      // (gscConnectionState). A failed call records nothing, so an outage never reads as "not connected".
      await db
        .update(schema.sites)
        .set({ gscCheckedAt: new Date(), gscReadable: !!gsc.value, ...(gsc.value && site.gscProperty !== gsc.value.property ? { gscProperty: gsc.value.property } : {}) })
        .where(eq(schema.sites.id, site.id));
    } else out.gsc.error = String((gsc.reason as Error)?.message ?? gsc.reason);
    if (ga4.status === 'fulfilled') {
      // the service account sees every company's properties: only show the ones that measure this domain (and the chosen one)
      out.ga4.properties = ga4.value.filter((x) => x.matchesDomain || x.id === site.ga4PropertyId);
      out.ga4.connected = !!site.ga4PropertyId && ga4.value.some((x) => x.id === site.ga4PropertyId);
      // Google answered for the chosen property: recorded like the Search Console check above (no property chosen: nothing to claim)
      if (site.ga4PropertyId) await db.update(schema.sites).set({ ga4CheckedAt: new Date(), ga4Readable: out.ga4.connected }).where(eq(schema.sites.id, site.id));
    } else out.ga4.error = String((ga4.reason as Error)?.message ?? ga4.reason);
    return out;
  });

  // ---------- link uploads (v4.10): Search Console Links exports and other tools' backlink CSVs -> seo_link_imports ----------
  // The Search Console API has no links: the export is the only way to bring Google's own sample in. The latest upload of each kind
  // replaces the previous one; the Backlink Monitor merges it into its ledger on the next run and checks the pages itself.
  app.post('/api/orgs/:orgId/sites/:siteId/backlinks/import', { bodyLimit: 16 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req): Promise<LinkImportSummary> => {
    const p = req.params as P;
    const { site, org } = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(site);
    const input = parse(linkImportSchema, req.body);
    let parsed;
    try {
      parsed = parseLinkImport(input.csv, site.domain);
    } catch (err) {
      throw badRequest((err as Error).message);
    }
    // MKT I3 (2026-10-27): a file whose "linked to" column is another website's would credit its links to this one
    await checkIntegration(req, { org, site }, { kind: 'link_import', targets: importTargetHosts(input.csv) });
    const now = new Date().toISOString();
    const importId = `imp_${Date.now().toString(36)}`;
    const siteId = n8nSiteId(site.domain);
    await ensureTable('linkImports', LINK_IMPORT_COLUMNS);
    // launch gaps B1 (2026-12-16): the export's DR and link type need two newer columns; an older table gets them here, and when n8n cannot
    // add them the links are still saved, without those two fields
    const have = await ensureColumns('linkImports', LINK_IMPORT_COLUMNS.filter((c) => c.name === 'dr' || c.name === 'rel'));
    const detailsSaved = !!have && have.has('dr') && have.has('rel');
    // what the file adds to the list the monitor keeps (a failed read: the counts are left out, never guessed)
    const ledger = await siteRows<BacklinkRow>('backlinks', site.domain, { max: 20000 }).catch(() => null);
    const vs = ledger ? importAgainstLedger(parsed.rows, ledger) : null;
    // one slot per tool: a Semrush upload no longer replaces the Ahrefs one (rows stored before 2026-12-16 as `csv` keep theirs)
    await deleteRows('linkImports', [
      { columnName: 'site_id', condition: 'eq', value: siteId },
      { columnName: 'source', condition: 'eq', value: parsed.source },
    ]);
    // launch-gaps review L2: the shared slot of before the per-tool slots (every tool's upload was `csv`) is what this upload replaces too
    if (isNamedToolSource(parsed.source))
      await deleteRows('linkImports', [
        { columnName: 'site_id', condition: 'eq', value: siteId },
        { columnName: 'source', condition: 'eq', value: 'csv' },
        { columnName: 'imported_at', condition: 'lt', value: LEGACY_CSV_BEFORE },
      ]);
    for (let i = 0; i < parsed.rows.length; i += 500)
      await insertRows(
        'linkImports',
        parsed.rows.slice(i, i + 500).map(({ dr, rel, ...r }) => ({ site_id: siteId, domain: site.domain, import_id: importId, source: parsed.source, ...r, ...(detailsSaved ? { dr, rel } : {}), imported_at: now })),
      );
    invalidateSite(site.domain);
    req.log.info({ site: site.domain, source: parsed.source, rows: parsed.rows.length, newDomains: vs?.newDomains ?? null, detailsSaved }, 'link import');
    return {
      source: parsed.source,
      tool: parsed.tool,
      label: parsed.label,
      rows: parsed.rows.length,
      domains: parsed.domains,
      total: parsed.total,
      skipped: parsed.skipped,
      duplicates: parsed.duplicates,
      setAside: parsed.setAside,
      newDomains: vs ? vs.newDomains : null,
      knownDomains: vs ? vs.knownDomains : null,
      knownBySource: vs?.knownBySource ?? {},
      withDr: parsed.withDr,
      withRel: parsed.withRel,
      detailsSaved,
      importedAt: now,
    };
  });

  // ---------- client report 2026-11-11 (N45): "Check Bing now" on the Backlinks page ----------
  // The engine reads Bing through one account's key; a client who added the site to their own Bing account is told at once whether that
  // account can see it yet (GetUserSites, free), instead of waiting for the next weekly run. Nothing is stored; the next run reads the links.
  app.post('/api/orgs/:orgId/sites/:siteId/backlinks/bing/check', { config: { rateLimit: { max: 12, timeWindow: '1 hour' } } }, async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(site);
    try {
      const out = await checkBingAccess(site.domain);
      req.log.info({ site: site.domain, inAccount: out.inAccount, verified: out.verified }, 'bing check');
      return out;
    } catch (err) {
      throw new HttpError(503, (err as Error).message, 'bing_unavailable');
    }
  });

  // ---------- W2-A (2026-10-23): the owner's AI report uploads -> seo_ai_imports (WAVE2_CONTRACTS.md §5) ----------
  // Bing Webmaster Tools' AI Performance and Search Console's AI features have no API: the export is the only way in. The engine reads
  // the table (W2-E3); a file for another website is refused by the parser.
  app.post('/api/orgs/:orgId/sites/:siteId/ai/import', { bodyLimit: 16 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req): Promise<AiImportSummary> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(site);
    const input = parse(aiImportSchema, req.body);
    const out = await importAiReport(site, input);
    await audit(req, site.orgId, { action: 'site.ai_import', target: { type: 'site', id: site.id, label: site.domain }, details: { source: out.source, rows: out.rows, from: out.days.from, to: out.days.to, skipped: out.skipped, replaced: out.replaced ?? 0 } });
    req.log.info({ site: site.domain, source: out.source, rows: out.rows }, 'ai import');
    return out;
  });

  // ---------- W2-FIX (2026-10-23): the AI repeat pilot, priced first, started only on an explicit confirmation (services/aiPilot.ts) ----------
  // Admins and owners only (it spends up to $4 of search data once), company-scoped through siteAccess, CSRF like every cookie POST.
  app.get('/api/orgs/:orgId/sites/:siteId/ai/pilot', async (req): Promise<AiPilotState> => {
    const p = req.params as P;
    const { org, site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    return aiPilotState(org, site);
  });
  app.post('/api/orgs/:orgId/sites/:siteId/ai/pilot', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req) => {
    const p = req.params as P;
    const { org, user, site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    const { confirm } = parse(aiPilotStartSchema, req.body ?? {});
    const r = await startAiPilot(org, user, site, confirm);
    await audit(req, site.orgId, { action: confirm ? 'site.ai_pilot_run' : 'site.ai_pilot_quote', target: { type: 'site', id: site.id, label: site.domain }, details: { requestId: r.requestId, ...(r.priceUsd != null ? { priceUsd: r.priceUsd } : {}) } });
    return { ok: true, requestId: r.requestId, confirm: r.confirm };
  });

  // ---------- CR1201-COV (client report 2026-12-01, issue 3): the AI visibility page's question coverage section (services/aiCoverage.ts) ----------
  // Read by anyone who can see the website; a choice by admins and owners (it changes what the weekly AI check asks), audited with ids only.
  app.get('/api/orgs/:orgId/sites/:siteId/ai/coverage', async (req): Promise<AiCoverageView | null> => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'viewer');
    return aiCoverageView(site);
  });
  app.post('/api/orgs/:orgId/sites/:siteId/ai/coverage', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    const a = parse(aiCoverageActionSchema, req.body ?? {});
    try {
      const r = await applyAiCoverage(site, a);
      await audit(req, site.orgId, { action: 'site.ai_coverage', target: { type: 'site', id: site.id, label: site.domain }, details: { choice: a.action, topic: a.topic, ...('donor' in a ? { donor: a.donor } : {}), retired: r.retired } });
      return { ok: true, retired: r.retired };
    } catch (e) {
      if (e instanceof AiCoverageError) throw new HttpError(e.status, e.message, e.code);
      throw e;
    }
  });

  // W2-A: delete questions from the AI panel (bulk). The engine's Site Admin only switches questions off; a delete removes the rows of
  // this domain only. Admins only, in the audit log with the count and ids (never the question texts).
  app.post('/api/orgs/:orgId/sites/:siteId/ai/prompts/delete', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req) => {
    const p = req.params as P;
    const { site } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    const { ids } = parse(aiPromptDeleteSchema, req.body);
    // R-A7: kept as tombstones (status off) so the engine never asks them again; R-A16: what was done is audited even when some failed
    const r = await deleteAiPrompts(site, ids);
    await audit(req, site.orgId, {
      action: 'site.ai_prompts_deleted',
      target: { type: 'site', id: site.id, label: site.domain },
      outcome: r.failed.length ? 'failure' : 'success',
      details: { requested: ids.length, deleted: r.deleted, failed: r.failed.length, ids: r.ids.slice(0, 20) },
    });
    if (r.failed.length) throw new HttpError(502, `${r.deleted} of ${r.deleted + r.failed.length} questions were deleted; the SEO engine did not save the other ${r.failed.length}. Try again in a minute.`);
    return { ok: true, deleted: r.deleted };
  });

  // ---------- Site Admin (n8n) ----------
  app.post('/api/orgs/:orgId/sites/:siteId/admin', async (req): Promise<AdminResult> => {
    const p = req.params as P;
    const { site, org, role, user } = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(site);
    const { acknowledge } = takeAcknowledge(req.body);
    const a = parse(adminActionSchema, req.body);
    // MKT (2026-10-27, mismatch audit S1 / S2 / S7 / C1): weekly pages that will write nothing, more than the waiting limit lets through,
    // switched off under a ladder that still has pages, or schedules the credits cannot pay for. M7: the own market added as an extra one.
    if (a.action === 'cadence')
      await checkSettings(req, { org, site, role }, { setting: 'cadence', pagesPerWeek: a.pagesPerWeek }, { schedule: { blogsPerWeek: a.pagesPerWeek }, revert: { pagesPerWeek: site.blogsPerWeek ?? 0 } });
    if (a.action === 'monitors') await checkSettings(req, { org, site, role }, { setting: 'monitors', aiMarkets: a.monitors.aiMarkets }, { schedule: { monitors: a.monitors } });
    // MKT (2026-10-27, mismatch audit M7): a question added to the AI panel that asks about another market than the website's
    if (a.action === 'ai_prompts' && a.add.length) {
      const chk = checkWrite('ai_questions', { add: a.add }, { site: consistencySite(site), siteApi: siteApiOf(site) }, [...acknowledge, ...(site.acknowledgedWarnings ?? [])]);
      await recordOverride(req, site.orgId, { ids: chk.ids, codes: chk.codes, target: { type: 'site', id: site.id, label: site.domain }, what: 'ai_questions', values: { added: a.add.length } });
    }
    const base = { domain: site.domain, site_id: n8nSiteId(site.domain), request_id: `app-${a.action}-${Date.now().toString(36)}` };
    let body: Record<string, unknown>;
    switch (a.action) {
      case 'pause':
      case 'resume':
        body = { ...base, action: a.action };
        break;
      case 'cadence':
        body = { ...base, action: 'cadence', pages_per_week: a.pagesPerWeek };
        break;
      case 'unpublish':
        body = { ...base, action: 'unpublish', keyword: a.keyword };
        break;
      case 'monitors': {
        // Site Admin keeps a field when it is '' : a single space clears a list (shared siteAdminMonitorsBody, the body the harness replays)
        // AIR (2026-11-06): the AI-ranking settings travel in the same body, only the ones the person changed (aiRankBody); the paid reads
        // (fan-out searches, the AI mention database, the independent search index) only from a platform admin
        if (aiRankPaidChange(a.aiRank) && !isPlatformAdmin(user)) throw new HttpError(403, 'Only a platform admin can change the paid AI ranking readings.', 'forbidden');
        // RC-4 (review C, 2026-11-06): until the owner opens AI ranking to clients (AI_RANK_OPEN_TO_CLIENTS), only a platform admin sets the
        // mode (Trial / On) and the reserved slot; a company owner or admin sees it read-only
        if (a.aiRank && Object.keys(a.aiRank).length && !aiRankMayChange(a.aiRank, isPlatformAdmin(user))) throw new HttpError(403, `${AI_RANK_ROLLOUT_NOTE} Until then only our team can switch it on.`, 'forbidden');
        // FX-LINKS (review R2 L4): only the declared part of the one list is stored as the website's own list (Competitors page choices stay there)
        body = { ...base, action: 'monitors', monitors: { ...siteAdminMonitorsBody(a.monitors, a.competitors ? await settingsDeclaredPart(site, a.competitors) : a.competitors), ...aiRankBody(a.aiRank) } };
        break;
      }
      case 'prospect':
        body = { ...base, action: 'prospect', prospect_domain: a.prospectDomain, type: a.type, ...(a.status ? { status: a.status } : {}), ...(a.note !== undefined ? { note: a.note } : {}), ...(a.contactEmail ? { contact_email: a.contactEmail } : {}) };
        break;
      case 'ai_prompts':
        // G6 (2026-10-18): the panel manager, the engine's field names (AI_Prompt_Rows_Admin.js)
        body = { ...base, action: 'ai_prompts', add: a.add, remove: a.remove, enable: a.enable, pin: a.pin, unpin: a.unpin, accept: a.accept, retire: a.retire,   // AI-FOCUS: accept / retire
          edit: a.edit.map((e) => ({ prompt_id: e.promptId, ...(e.prompt ? { prompt: e.prompt } : {}), ...(e.keyword ? { keyword: e.keyword } : {}), ...(e.persona !== undefined ? { persona: e.persona } : {}), ...(e.cluster !== undefined ? { cluster: e.cluster } : {}),
            ...(e.stage ? { stage: e.stage } : {}), ...(e.market ? { market: e.market } : {}), ...(e.pinned !== undefined ? { pinned: e.pinned } : {}) })) };
        break;
      case 'content_groups':
        body = { ...base, action: 'content_groups', content_groups: a.contentGroups };
        break;
    }
    const r = await siteAdmin(body);
    if (!r.ok) throw new HttpError(502, r.error || 'The SEO engine could not apply the change.', 'admin_failed');
    // CR17-F: Site settings shows THE one competitor list; a Competitors page choice taken off it goes to the watchlist (or the union brings it
    // back), and a domain typed in that was marked not a competitor is chosen again
    if (a.action === 'monitors' && a.competitors) await syncSettingsCompetitors(site, a.competitors, a.competitorsShown);   // TR28-D H8
    // A13: who changed the panel or the monitors, and what in numbers (ids and counts, never the question texts)
    await audit(req, site.orgId, { action: `site.admin.${a.action}` as AuditAction, target: { type: 'site', id: site.id, label: site.domain }, details: adminAuditDetails(a, r.affected) });
    if (r.affected === 0 && (a.action === 'pause' || a.action === 'resume')) throw new HttpError(409, 'The SEO engine does not track this website yet: start weekly tracking first.', 'not_tracked');
    if (r.affected === 0 && a.action === 'content_groups') throw new HttpError(409, 'The SEO engine does not track this website yet: start weekly tracking first, then set its content groups.', 'not_tracked');
    if (r.affected === 0 && a.action === 'unpublish') throw notFound(`No page for "${a.keyword}" is recorded for ${site.domain}.`);
    if (r.affected === 0 && a.action === 'prospect') throw notFound(`${a.prospectDomain} is not in the link-prospect list.`);
    // mirror what the app shows about the site
    const patch: Partial<SiteRow> = {};
    // a person's pause / resume replaces the credit guard's (it never resumes what a person paused)
    if (a.action === 'pause') Object.assign(patch, { trackingStatus: 'paused', creditsPausedAt: null, creditsPausedReason: null });
    if (a.action === 'resume') Object.assign(patch, { trackingStatus: 'active', creditsPausedAt: null, creditsPausedReason: null });
    if (a.action === 'cadence') patch.blogsPerWeek = a.pagesPerWeek;
    if (a.action === 'monitors') {
      if (a.competitors) patch.competitors = a.competitors;
      if (a.monitors.brandNames) patch.brandNames = a.monitors.brandNames;
    }
    if (Object.keys(patch).length) await db.update(schema.sites).set({ ...patch, updatedAt: new Date() }).where(eq(schema.sites.id, site.id));
    invalidateSite(site.domain);
    invalidateForecast(site.orgId); // the schedules' credit forecast follows the settings
    return { ok: true, action: a.action, affected: r.affected, error: null };
  });
}
