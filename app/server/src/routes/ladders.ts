import type { FastifyInstance } from 'fastify';
import { LADDER_ID_RE, ladderKeywordAddSchema, ladderOrderSchema, ladderSettingsSchema, parseRunInput, siteAutomationSchema, type LadderCard, type SiteAutomation } from '@seo/shared';
import { requireVerified, siteAccess } from '../auth/access';
import { conflict, notFound, parse, validationError } from '../lib/errors';
import { addKeywordToLadder, archiveLadder, deleteLadder, reorderLadders, updateLadderSettings, updateSiteAutomation } from '../services/ladderSettings';
import { createRunWithMeta } from '../services/runs';
import { finishedReplans, openReplanRun, replanIdempotency } from '../services/ladderReplan';
import { candidateKiOf } from '../services/ladderWays';
import { mirrorAutopilotLevel } from '../services/autopilot';
import { audit } from '../services/audit';
import { invalidateForecast } from '../services/billing';
import { ladderCards } from '../services/pipeline';
import { checkLadderAdd, checkSettings, takeAcknowledge } from '../services/consistency';
import { closeProposalsAdded } from '../services/autoStart';

type P = { orgId: string; siteId: string; ladderId?: string };

/**
 * The person's controls over a website's keyword ladders and its pipeline defaults (PIPELINE_FEATURE_SPEC.md §6-7), written to
 * n8n's seo_ladder_settings. Admins of a verified website only; a ladder that is not one of the domain's is a 404.
 */
/** RANK PROTECTION fix round (review M4): the fallen search a re-plan answers (`rankDecision: { state_key, episode }`), or null */
function rankDecisionRefOf(body: unknown): { state_key: string; episode: string } | null {
  const r = body && typeof body === 'object' ? (body as { rankDecision?: unknown }).rankDecision : null;
  if (!r || typeof r !== 'object') return null;
  const sk = String((r as Record<string, unknown>).state_key ?? '').trim();
  const ep = String((r as Record<string, unknown>).episode ?? '').trim();
  return sk && ep && sk.length <= 400 && ep.length <= 120 ? { state_key: sk, episode: ep } : null;
}

export async function ladderRoutes(app: FastifyInstance) {
  const guard = async (req: Parameters<typeof siteAccess>[0]) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'admin');
    requireVerified(a.site);
    return a;
  };
  const ladderIdOf = (req: { params: unknown }) => {
    const id = String((req.params as P).ladderId ?? '');
    if (!LADDER_ID_RE.test(id)) throw notFound('Keyword ladder not found');
    return id;
  };
  const limit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

  // Auto / Manual, Pause / Resume of one ladder -> its card as it is now
  app.patch('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId', limit, async (req): Promise<LadderCard> => {
    const a = await guard(req);
    const ladderId = ladderIdOf(req);
    const body = parse(ladderSettingsSchema, req.body);
    // MKT S5 (2026-10-27): a ladder switched to Auto or resumed while the limit is full waits as Queued: said before it is saved
    await checkSettings(req, a, { setting: 'ladder', ladderId, ...(body.mode ? { mode: body.mode } : {}), ...(body.status ? { status: body.status } : {}) });
    const moved = await updateLadderSettings(a.site, ladderId, body);
    // S3-06: who changed a ladder's status, from what to what
    if (moved.from !== moved.to)
      await audit(req, a.org.id, { action: 'site.ladder_status_changed', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId, from: moved.from, to: moved.to } });
    const card = (await ladderCards(a.org, a.site)).find((c) => c.id === ladderId);
    if (!card) throw notFound('Keyword ladder not found');
    return card;
  });

  // the new priority order (every ladder once) -> the cards in that order
  app.put('/api/orgs/:orgId/sites/:siteId/ladders/order', limit, async (req): Promise<LadderCard[]> => {
    const a = await guard(req);
    const { ladderIds } = parse(ladderOrderSchema, req.body);
    await reorderLadders(a.site, ladderIds);
    return ladderCards(a.org, a.site);
  });

  // removes the ladder's pages, settings and rank checks in n8n (written pages stay in the content log and the reports)
  app.delete('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId', limit, async (req, reply) => {
    const a = await guard(req);
    await deleteLadder(a.site, ladderIdOf(req));
    return reply.status(204).send();
  });

  // keyword-first "Add to my ladder": one more planned page of the ladder -> the ladder's card
  app.post('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId/keywords', limit, async (req): Promise<LadderCard> => {
    const a = await guard(req);
    const ladderId = ladderIdOf(req);
    const { keyword, from } = parse(ladderKeywordAddSchema, req.body);
    // MKT D4 (2026-10-27): checked like a new page (another ladder's search, a live page, a search nobody can win, another market or script)
    await checkLadderAdd(req, a, keyword, ladderId);
    // CR23-L: a search from the keyword research carries its stage and its page action (the address it improves)
    await addKeywordToLadder(a.site, ladderId, keyword, await candidateKiOf(a.site, keyword).catch(() => null), from);
    // MKT D2: the keyword of a waiting suggestion added to a ladder instead of starting its own ladder closes the suggestion
    await Promise.resolve()
      .then(() => closeProposalsAdded(a.site.id, keyword, ladderId, a.user.id))
      .catch(() => 0);
    await audit(req, a.org.id, { action: 'site.ladder_keyword_added', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId, keyword } });
    const card = (await ladderCards(a.org, a.site)).find((c) => c.id === ladderId);
    if (!card) throw notFound('Keyword ladder not found');
    return card;
  });

  // CR23-L (client report 2026-11-23, PLAN D7) "Stop here": the ladder is archived (no new pages; its live pages keep their weekly rank check)
  app.post('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId/archive', limit, async (req): Promise<LadderCard> => {
    const a = await guard(req);
    const ladderId = ladderIdOf(req);
    const { from } = await archiveLadder(a.site, ladderId);
    if (from !== 'archived')
      await audit(req, a.org.id, { action: 'site.ladder_status_changed', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId, from, to: 'archived' } });
    const card = (await ladderCards(a.org, a.site)).find((c) => c.id === ladderId);
    if (!card) throw notFound('Keyword ladder not found');
    return card;
  });

  // CR23-L (PLAN D7) "Plan it again from your keyword research": a ladder run for the same main keyword in the ladder's market. CR23-R2 (review
  // M1 / M2): the old ladder is NOT archived here; the run names it (`replacesLadder`, on the input before the start), the engine leaves it out of
  // its duplicate checks and archives it in the run that stores the new plan, and the app makes sure of it when the plan arrives. A refused start,
  // a refused plan or a run that dies leaves the old ladder exactly as it was. An archived ladder is not planned again (start a new ladder).
  // One re-plan at a time per ladder, charged once: a second request while one is going answers with that run; two at the same moment share one
  // Idempotency-Key (services/ladderReplan.ts). The warnings ("Check this first") and the price are the run's own.
  app.post('/api/orgs/:orgId/sites/:siteId/ladders/:ladderId/replan', limit, async (req): Promise<{ runId: string; replayed?: true }> => {
    const a = await guard(req);
    const ladderId = ladderIdOf(req);
    const card = (await ladderCards(a.org, a.site)).find((c) => c.id === ladderId);
    if (!card) throw notFound('Keyword ladder not found');
    if (card.status === 'won') throw conflict('This keyword ladder is won: its main keyword holds the top 3, so there is nothing to plan again.', 'ladder_won');
    if (card.archived) throw conflict('This keyword ladder is archived, so it is not planned again. Start a new keyword ladder to work on this search again.', 'ladder_archived');
    const { acknowledge, rest } = takeAcknowledge(req.body);
    const rankRef = rankDecisionRefOf(rest);
    const open = await openReplanRun(a.org.id, a.site.id, ladderId);
    if (open) {
      if (rankRef && open.requestId)
        await import('../services/rankProtect').then((m) => m.recordReplan(a.site, a.user.id, rankRef, String(open.requestId))).catch((err) => req.log.warn({ err: String(err) }, 'rank decision for the re-plan not stored'));
      return { runId: open.id, replayed: true };
    }
    const parsed = parseRunInput({ mode: 'ladder', siteId: a.site.id, keyword: card.head, country: card.country || a.site.country, chosenBy: 'client_typed', ladderPrefs: { mode: card.mode } });
    if (!parsed.success) throw validationError(parsed.error);
    const idempotency = replanIdempotency(ladderId, await finishedReplans(a.org.id, ladderId));
    const { run, replayed } = await createRunWithMeta(a, parsed.data, { acknowledge, req, replacesLadder: ladderId, idempotency });
    // RANK PROTECTION fix round (review M4): "Plan it again" on a fallen search is stored now that its re-plan run started, never before
    if (rankRef && run.status !== 'failed' && run.requestId)
      await import('../services/rankProtect').then((m) => m.recordReplan(a.site, a.user.id, rankRef, String(run.requestId))).catch((err) => req.log.warn({ err: String(err) }, 'rank decision for the re-plan not stored'));
    if (replayed) return { runId: run.id, replayed: true };
    await audit(req, a.org.id, { action: 'site.ladder_replanned', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { ladderId, status: card.status, runId: run.id } });
    return { runId: run.id };
  });

  // the website's defaults (the '_site' row) -> the settings as they are now. keyword-first: `autopilotLevel` (1-3) is written to the
  // engine's `_site` row (which decides) and mirrored on the website; a change is in the audit log and the forecast follows it.
  app.patch('/api/orgs/:orgId/sites/:siteId/automation', limit, async (req): Promise<SiteAutomation> => {
    const a = await guard(req);
    const body = parse(siteAutomationSchema, req.body);
    // MKT S3 / S4 / C1 (2026-10-27): a limit below what is writing, full autopilot with Manual new ladders, a lower level that stops
    // the pages of ladders we started, a level whose schedules the credits cannot pay for
    const levelBefore = (a.site.autopilotLevel === 1 || a.site.autopilotLevel === 3 ? a.site.autopilotLevel : 2) as 1 | 2 | 3;
    await checkSettings(
      req,
      a,
      { setting: 'automation', ...body },
      body.autopilotLevel != null && body.autopilotLevel !== levelBefore ? { schedule: { autopilotLevel: body.autopilotLevel }, revert: { autopilotLevel: levelBefore } } : {},
    );
    const out = await updateSiteAutomation(a.site, body, req.log);
    if (body.autopilotLevel != null && body.autopilotLevel !== a.site.autopilotLevel) {
      await mirrorAutopilotLevel(a.site, body.autopilotLevel);
      invalidateForecast(a.org.id);
      await audit(req, a.org.id, { action: 'site.autopilot_level_changed', target: { type: 'site', id: a.site.id, label: a.site.domain }, details: { before: a.site.autopilotLevel, after: body.autopilotLevel } });
      // an open keyword proposal follows the level (an announcement at 3, a suggestion below); never fails the change itself
      const level = body.autopilotLevel;
      void import('../services/autoStart').then((m) => m.relevelProposals(a.org, a.site, level, req.log)).catch((err) => req.log.warn({ err: String(err) }, 'keyword proposals not updated'));
    }
    return out;
  });
}
