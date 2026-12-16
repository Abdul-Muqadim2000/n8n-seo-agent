import type { FastifyInstance } from 'fastify';
import { AI_EXPORT_KINDS, aiExportFileName, aiFilterFrom, boardWithoutDismissNotes, clientSafePayload, isClientRole, stripHookSecrets, withoutDismissNote, type AiExportKind, type Role } from '@seo/shared';
import { and, eq } from 'drizzle-orm';
import { isPlatformAdmin, isUuid, requireUser, requireVerified, siteAccess } from '../auth/access';
import { db, schema } from '../db';
import { HttpError, notFound } from '../lib/errors';
import { aiAnswersPage, aiCsvStream, aiImportsOverview, aiQuestionHistory } from '../services/aiWave2';
import { aiData, aiRankShadowData, alertsData, backlinksData, contentData, rankingsData, searchData, settingsData, technicalData } from '../services/data';
import { requestRecheck } from '../services/pageWatch';
import { markAlertFixed, markAlertSeen } from '../services/alerts';
import { navSwitchesData } from '../services/navSwitches';
import { ladderDetailData, pipelineData } from '../services/pipeline';
import { loadBundle, overviewData, recommendQueue } from '../services/recommendations';
import { annotateRecommendationsCms } from '../services/cms/service';
import { checkRecommendation, dismissRecommendation, recommendationBoard, restoreRecommendation, todoRecommendations } from '../services/recommendationStates';

type P = { orgId: string; siteId: string };

/** Dashboards: n8n Data Tables of a verified domain only (the tables are keyed by domain, not by company). */
export async function dataRoutes(app: FastifyInstance) {
  const guard = async (req: Parameters<typeof siteAccess>[0], min: Role = 'viewer') => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, min);
    requireVerified(a.site);
    return a;
  };
  // G5 (WHITE_LABEL.md §4): the dashboards of the client portal, open to client people, without a cost figure in them
  const portal = (req: Parameters<typeof siteAccess>[0]) => guard(req, 'client_viewer');
  // S2-10: the engine rows behind a dashboard may carry the company's callback address (its hook token): never served, to anybody
  const shown = <T,>(role: Role, data: T): T => (isClientRole(role) ? clientSafePayload(data) : stripHookSecrets(data));

  app.get('/api/orgs/:orgId/sites/:siteId/data/overview', async (req) => {
    const a = await portal(req);
    return shown(a.role, await overviewData(a.org, a.site));
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/search', async (req) => {
    const a = await portal(req);
    return shown(a.role, await searchData(a.org, a.site));
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/rankings', async (req) => {
    const a = await portal(req);
    return shown(a.role, await rankingsData(a.site, a.org));
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/content', async (req) => {
    const a = await guard(req);
    return contentData(a.org, a.site);
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/technical', async (req) => {
    const a = await portal(req);
    const auditId = (req.query as { auditId?: string }).auditId;
    return shown(a.role, await technicalData(a.org, a.site, auditId && auditId.length < 80 ? auditId : undefined));
  });
  // G11 (2026-10-13, FIX_PLAN): "I fixed this" on a technical finding. The engine's daily key-page watch judges that one finding again on
  // the website's key pages the next morning and writes the answer back on the finding row, days instead of waiting for the next monthly
  // audit. Nothing is claimed here: the app only records the request.
  app.post('/api/orgs/:orgId/sites/:siteId/technical/findings/recheck', { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } }, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    const b = (req.body ?? {}) as { auditId?: unknown; findingKey?: unknown };
    return requestRecheck(a.site.domain, String(b.auditId ?? ''), String(b.findingKey ?? ''));
  });

  // W2-A (2026-10-23): the page gets the runs, the latest run's summary and each question's result per engine; its answers page in
  // below. The filter bar's dimensions (engine, topic, buyer role, market, stage, dates) come in the query and scope `scope`.
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai', async (req) => {
    const a = await portal(req);
    const filter = aiFilterFrom(req.query as Record<string, unknown>);
    const any = Object.values(filter).some(Boolean);
    // R-A9 (review 2026-10-23): the web and this API deploy separately. A web that pages the answers (/data/ai/answers) asks for the summary
    // (`answers=summary`); a web from before that reads them here, so without the flag they are still sent (remove one release later).
    const summary = String((req.query as Record<string, unknown>).answers ?? '') === 'summary';
    // FX-C RC-1: a platform admin also gets the AI ranking plan's raw memo and its provider cost; every other viewer the client's words
    return shown(a.role, await aiData(a.org, a.site, { answers: summary ? 'summary' : true, filter: any ? filter : null, admin: isPlatformAdmin(a.user) }));
  });
  // AIR (2026-11-06, DESIGN.md §2.H item 7): the AI-ranking shadow comparison, platform admins only (it is our own check of the plan before it
  // acts: AI ranking's choices beside the current logic's, week by week). Never shown to a client, whatever their role.
  // RC-12 (review C, 2026-11-06): read-only, so a platform admin reads it for any client company, a member of it or not; anybody else
  // (members included) gets 403
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai/rank-shadow', async (req) => {
    const user = requireUser(req);
    if (!isPlatformAdmin(user)) throw new HttpError(403, 'Only a platform admin can see the AI ranking trial.', 'forbidden');
    const p = req.params as P;
    if (!isUuid(p.orgId) || !isUuid(p.siteId)) throw notFound('Website not found');
    const site = await db.query.sites.findFirst({ where: and(eq(schema.sites.id, p.siteId), eq(schema.sites.orgId, p.orgId)) });
    if (!site) throw notFound('Website not found');
    return aiRankShadowData(site);
  });
  // W2-A: one page of a run's answers (the latest, or `run`), filtered, with the filter's rates and ranges
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai/answers', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req) => {
    const a = await portal(req);
    const q = req.query as Record<string, string | undefined>;
    return shown(a.role, await aiAnswersPage(a.site, { filter: aiFilterFrom(q), run: q.run, result: q.result, text: q.q, promptId: q.promptId, page: Number(q.page), pageSize: Number(q.pageSize) }));
  });
  // W2-A: one question across the stored runs
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai/questions/:promptId', async (req) => {
    const a = await portal(req);
    const id = String((req.params as P & { promptId: string }).promptId ?? '');
    if (!id || id.length > 120) throw notFound('Question not found');
    return shown(a.role, await aiQuestionHistory(a.site, id));
  });
  // W2-A: the owner's AI report uploads so far (per source)
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai/imports', async (req) => {
    const a = await guard(req);
    return { sources: await aiImportsOverview(a.site) };
  });
  // W2-A: CSV downloads, streamed, company-scoped (the site access above decided the domain); not in the client portal
  app.get('/api/orgs/:orgId/sites/:siteId/data/ai/export', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const a = await guard(req);
    const q = req.query as Record<string, unknown>;
    const kind = (AI_EXPORT_KINDS as readonly string[]).includes(String(q.kind)) ? (String(q.kind) as AiExportKind) : null;
    if (!kind) throw notFound('Unknown download');
    const body = await aiCsvStream(a.org, a.site, kind, aiFilterFrom(q));
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="${aiExportFileName(kind, a.site.domain)}"`)
      .header('cache-control', 'no-store')
      .send(body);
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/backlinks', async (req) => {
    const a = await portal(req);
    return shown(a.role, await backlinksData(a.org, a.site));
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/alerts', async (req) => {
    const a = await guard(req);
    return alertsData(a.site);
  });
  // CR17-D (client report 2026-11-17, F5): "Mark as seen" on one alert ({ id }). Members and above; written to the audit log. Only ack_by /
  // ack_at are written on that alert's row; the engine's daily watch keeps the mark and resolves the alert when its condition is gone.
  app.post('/api/orgs/:orgId/sites/:siteId/data/alerts/seen', { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } }, async (req) => {
    const a = await guard(req, 'member');
    return markAlertSeen(a, req, req.body);
  });
  // launch gaps 2026-12-16 (A2): "Mark as fixed" ({ id }) on an alert nothing re-checks (Search Console e-mails, check-ins, page watch events).
  // Members and above; written to the audit log. An alert the daily page watch closes by itself is refused (409).
  app.post('/api/orgs/:orgId/sites/:siteId/data/alerts/fixed', { config: { rateLimit: { max: 60, timeWindow: '10 minutes' } } }, async (req) => {
    const a = await guard(req, 'member');
    return markAlertFixed(a, req, req.body);
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/settings', async (req) => {
    const a = await guard(req);
    return settingsData(a.org, a.site);
  });
  // CR26 fix round (review M6): the four switches the sidebar's "Off" marks read, not the whole settings
  app.get('/api/orgs/:orgId/sites/:siteId/data/switches', async (req) => {
    const a = await guard(req);
    return { monitors: await navSwitchesData(a.site) };
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/pipeline', async (req) => {
    const a = await guard(req);
    return pipelineData(a.org, a.site);
  });
  app.get('/api/orgs/:orgId/sites/:siteId/data/ladders/:ladderId', async (req) => {
    const a = await guard(req);
    const ladderId = String((req.params as P & { ladderId: string }).ladderId ?? '');
    if (!ladderId || ladderId.length > 80) throw notFound('Keyword ladder not found');
    return ladderDetailData(a.org, a.site, ladderId);
  });
  // CR17-H (client report 2026-11-17, Q4): the list is the To do tab of the board below (what is not waiting for Google, resolved or
  // dismissed), each item with its state, the date it was first recommended, its rule (why / how / how we check it) and its issue
  const recInputs = async (req: Parameters<typeof siteAccess>[0], a: Awaited<ReturnType<typeof portal>>) => {
    const x = await loadBundle(a.org, a.site);
    // site tasks: a step done or skipped on the website is not recommended again; open ones carry their check button
    const tasks = a.site.verifiedAt ? await import('../services/siteTasks').then((m) => m.siteTasksOf(a.org, a.site, req.log)).catch(() => undefined) : undefined;
    // FX-SERVER (review R3 L2): the queue before one card per issue; the states are decided per item, then the tabs fold
    const queue = recommendQueue(a.site, x, tasks);
    // launch gaps 2026-12-16 (A2): "Publish the page" cards get the Pipeline's CMS action (staff only: client people never send to the CMS)
    return { x, tasks, recs: isClientRole(a.role) ? queue : await annotateRecommendationsCms(a.org.id, a.site.id, queue) };
  };
  app.get('/api/orgs/:orgId/sites/:siteId/recommendations', async (req) => {
    const a = await portal(req);
    const { x, tasks, recs } = await recInputs(req, a);
    const list = await todoRecommendations(a.org, a.site, x, tasks, recs);
    // FX-SERVER (review R3 L5): an agency's client people see that an item was dismissed and why, never the staff's free-text note
    return shown(a.role, isClientRole(a.role) ? list.map(withoutDismissNote) : list);
  });
  app.get('/api/orgs/:orgId/sites/:siteId/recommendations/board', async (req) => {
    const a = await portal(req);
    const { x, tasks, recs } = await recInputs(req, a);
    const board = await recommendationBoard(a.org, a.site, x, tasks, recs);
    return shown(a.role, isClientRole(a.role) ? boardWithoutDismissNotes(board) : board);
  });
  const member = async (req: Parameters<typeof siteAccess>[0]) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    return a;
  };
  app.post('/api/orgs/:orgId/sites/:siteId/recommendations/dismiss', { config: { rateLimit: { max: 120, timeWindow: '10 minutes' } } }, async (req) => {
    const a = await member(req);
    return { recommendation: await dismissRecommendation(a, req, req.body) };
  });
  app.post('/api/orgs/:orgId/sites/:siteId/recommendations/restore', { config: { rateLimit: { max: 120, timeWindow: '10 minutes' } } }, async (req) => {
    const a = await member(req);
    return { recommendation: await restoreRecommendation(a, req, req.body) };
  });
  app.post('/api/orgs/:orgId/sites/:siteId/recommendations/check', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req) => {
    const a = await member(req);
    return { recommendation: await checkRecommendation(a, req, req.body) };
  });
}
