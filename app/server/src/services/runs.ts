import { and, asc, desc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import {
  deliveredImageNames,
  aiJoinedOf,
  isKiRunMode,
  ladderMarket,
  kiNoResultOf,
  creditRate,
  withAiRankCredits,
  buildN8nPayload,
  cleanDomain,
  compactBody,
  cycleNorm,
  estimateRunCost,
  estimateRunMinutes,
  aiRunPanelOfRow,
  aiOnDemandRunCost,
  aiPanelQuoteBody,
  AI_PANEL_VALUE,
  type AiRunPanel,
  type MonitorsRow,
  IDEMPOTENCY,
  isCycleRequestId,
  isOwnWrittenPage,
  type ContentLogRow,
  MODES,
  n8nSiteId,
  ladderPrefsSchema,
  LADDER_ID_RE,
  normKeyword,
  roleAtLeast,
  urlOnDomain,
  urlOnHost,
  type ModeId,
  type LadderPrefs,
  type LadderRow,
  type JoinedRunResult,
  type LadderSettingsRow,
  type SitePageRow,
  LRU,
  type Report,
  type ReportFile,
  type Role,
  type Run,
  type RunCredits,
  type RunInput,
  type SiteContext,
  holdOf,
  PAGE_SLOT_STAGE,
  PAGE_WAITING,
  PAGE_WRITING,
  stripHookSecrets,
  assertPagePlan,
  ladderAddress,
  type PagePlan,
  type PagePlanSources,
} from '@seo/shared';
import { requireVerified, type OrgAccess } from '../auth/access';
import { config } from '../config';
import { db, schema } from '../db';
import type { OrgRow, ReportRow, RunRow, SiteRow, UserRow } from '../db/schema';
import { safeEqual } from '../lib/crypto';
import { badRequest, conflict, forbidden, HttpError, notFound } from '../lib/errors';
import { insertRows, invalidateSite, rows as n8nRows, siteRows, startRun, updateRows } from '../n8n/client';
import { assertGa4ForDomain } from './google';
import { extractFiles, shownFileKind } from './files';
import { applyLadderPrefs, archiveReplacedLadder, markLadderWon } from './ladderSettings';
import { deliverReport } from './reportDelivery';
import { emitForCallback, emitRunsFailed } from './webhooks';
import { engineCostTable } from './engineCost';
import { heldQuote, noPageQuote, verdictAdvisedAgainst } from './runCredits';
import { settingsRow } from './admin/settings';
import { assertBudget, assertPlatformCapacity, lockCompany } from './spend';
import { assertCredits, siteForecasts } from './billing';
import { customerError } from '../lib/customerError';
import { suspendedError } from '../auth/session';
import { engineCostEstimate, ledgerCost, stageOf, summarize, titleFor } from './summaries';
import { siteReadiness } from './readiness';
import { siteAutomation } from './ladders';
import { assertConsistent, recordOverride, runWarnings } from './consistency';
import { isPagePlanRun, sitePagePlan } from './pagePlan';
import { assertKiRunAllowed, invalidateKi, isKiStage, kiReportConds, kiTrialOf } from './ki';
import type { FastifyRequest } from 'fastify';
import type { Warning } from '@seo/shared';
import { publishedAtCopy, publishedDraftAddresses } from './twoPages';

/**
 * R100: what the engine will reserve for this request, its own rolling figures (`engineCostTable`), the shipped table only when
 * n8n cannot be read. The budget check holds this number, so it must be the engine's, not a mirror of its defaults.
 */
export const estimateCost = async (input: RunInput, site?: Pick<SiteRow, 'domain'> | null): Promise<number> => {
  const values: Record<string, unknown> = { ...(input as unknown as Record<string, unknown>) };
  delete values[AI_PANEL_VALUE];   // the panel is the server's to read, never a client's to send
  // A2 (2026-10-23): an on-demand AI visibility run asks the website's whole panel on every engine, so it is quoted from that panel
  if (input.mode === 'ai_visibility' && site) {
    const panel = await aiPanelForQuote(site.domain);
    if (panel) values[AI_PANEL_VALUE] = panel;
  }
  return estimateRunCost(input.mode, values, (await engineCostTable()).calibration);
};

/**
 * The website's panel as the engine will ask it (its monitors row: size and engines; no row = the engine's default panel), or null when
 * the engine cannot be read, in which case the shipped table row stays the quote.
 */
export async function aiPanelForQuote(domain: string): Promise<AiRunPanel | null> {
  try {
    const rows = await siteRows<MonitorsRow>('monitors', domain, { max: 5 });
    // W2-FIX (2026-10-23, app review R-A1): size, engines AND the owner's stored options (incl. the buyer roles), shared aiRunPanelOfRow
    return aiRunPanelOfRow(rows[0] ?? null);
  } catch {
    return null;
  }
}
export const etaFor = (input: RunInput): number => estimateRunMinutes(input.mode, input as unknown as Record<string, unknown>);

/**
 * 2026-10-27: the title and main heading of the page that was written, read from its report (the newest content report of this website
 * with the engine request id the person picked, else with the keyword typed), for "I published it". Null when no report carries them.
 */
export async function draftMeta(orgId: string, siteId: string, requestId: string, keyword: string): Promise<{ title: string; h1: string; images: string[] } | null> {
  const R = schema.reports;
  const byId = /^[A-Za-z0-9:_.-]{1,120}$/.test(requestId || '')
    ? sql`(${R.requestId} = ${requestId} or ${R.payload}->>'request_id' = ${requestId})`
    : null;
  const kw = String(keyword || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const byKw = kw ? sql`lower(${R.payload}->>'keyword') = ${kw}` : null;
  const match = byId ?? byKw;
  if (!match) return null;
  const row = await db.query.reports.findFirst({ where: and(eq(R.orgId, orgId), eq(R.siteId, siteId), eq(R.stage, 'content'), match), orderBy: desc(R.receivedAt) });
  const meta = row?.payload && typeof row.payload.meta === 'object' && row.payload.meta ? (row.payload.meta as Record<string, unknown>) : {};
  const t = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : '');
  const title = t(meta.title), h1 = t(meta.h1);
  // client reports 2026-11-16: the file names of the images delivered with the page (the publish check says whether they are on it)
  const images = deliveredImageNames((row?.payload ?? {}) as Record<string, unknown>);
  return title || h1 || images.length ? { title, h1, images } : null;
}

export function runTitle(input: RunInput, site: SiteRow | null): string {
  const dom = site?.domain;
  switch (input.mode) {
    case 'verdict':
      return `Verdict: ${input.keyword}`;
    case 'keyword':
      return `${input.receiveContent ? 'Page' : 'Keyword report'}: ${input.keyword}`;
    case 'ladder':
      return `Ladder: ${input.keyword}`;
    case 'published':
      return `Publish check: ${input.keyword}`;
    case 'case_study':
      return `Case study: ${input.service}`;
    case 'audit':
      return `${input.reportType === 'full' ? 'Full SEO report' : 'Technical audit'}${dom ? ` · ${dom}` : ''}`;
    case 'discover':
      return `Keyword discovery${dom ? ` · ${dom}` : input.business ? ` · ${input.business.slice(0, 40)}` : ''}`;
    default:
      return `${MODES[input.mode].title}${dom ? ` · ${dom}` : ''}`;
  }
}

export function siteContext(site: SiteRow): SiteContext {
  return {
    domain: site.domain,
    country: site.country,
    business: site.business,
    customers: site.customers,
    goal: site.goal,
    tone: site.tone,
    cta: site.cta,
    businessFacts: site.businessFacts,
    competitors: site.competitors,
    brandNames: site.brandNames,
    ga4PropertyId: site.ga4PropertyId,
    timezone: site.timezone,
    services: site.services,
    // H3 (2026-10-28): the business facts answered on written pages travel with every page run (business_facts_kv, stored_fact_keys)
    factAnswers: site.factAnswers ?? {},
  };
}

export function callbackUrl(org: OrgRow): string {
  return `${config.callbackBaseUrl}/api/hooks/n8n/${org.hookToken}`;
}

// the company's spend (runs + keyword checks) and the locked budget check live in spend.ts
export { monthSpend, monthStart } from './spend';

/**
 * What a role may ask for: a new ladder's Auto / Manual and its place in the order (`ladderPrefs`) are ladder settings, so admins
 * only, a member's choices are dropped and the website's defaults apply, as for any ladder.
 */
export function inputForRole(input: RunInput, role: Role, opts: { planOnly?: boolean } = {}): RunInput {
  if (input.mode === 'ladder' && (input.ladderPrefs || input.ladderMode) && !roleAtLeast(role, 'admin'))
    // MKT D1 (2026-10-27): a member who approves a keyword suggestion may start it Manual ("Plan it without writing a page", the safe Accept
    // of the new-ladder warning): it writes and charges less, never more. Any other start mode stays an admin's ladder setting.
    return { ...input, ladderPrefs: undefined, ladderMode: opts.planOnly && input.ladderMode === 'manual' && !input.ladderPrefs ? 'manual' : undefined };
  return input;
}

/**
 * Keyword-first (SCHEDULING_KEYWORDS_PLAN.md §5.1 R-K1 / §14.5): who chose a new ladder's keyword and the mode it starts in. A person
 * never sends `system_announced` (only the server's level-3 announcement starts such a ladder); none = the person typed it. The start
 * mode is the admin's "Auto / Manual" choice of the flow (`ladderPrefs.mode`) when no `ladderMode` is given.
 */
/** The website's default ladder mode (its `_site` settings row); null when n8n cannot be read (then nothing is decided from it). */
async function siteDefaultMode(domain: string): Promise<'auto' | 'manual' | null> {
  const rows = await siteRows<LadderSettingsRow>('ladderSettings', domain, { max: 500 }).catch(() => null);
  return rows ? siteAutomation(rows).defaultMode : null;
}

export function ladderChoice(input: RunInput, auto: boolean): RunInput {
  if (input.mode !== 'ladder') return input;
  const chosenBy = input.chosenBy === 'system_announced' && !auto ? 'client_typed' : (input.chosenBy ?? (auto ? 'system_announced' : 'client_typed'));
  return { ...input, chosenBy, ladderMode: input.ladderMode ?? input.ladderPrefs?.mode };
}

export interface CreateRunOptions {
  /** 'auto': started by "Choose keywords for me" on the owner's behalf (its title says so; its reports count as automatic) */
  startedBy?: 'person' | 'auto';
  /** G4: the API key that asks (stored on the run; the run is still the key creator's, `a.user`) */
  apiKeyId?: string | null;
  /** G4: the caller's Idempotency-Key and the hash of its request, checked under the company lock, before the budget */
  idempotency?: { key: string; hash: string } | null;
  /** keyword-first: the keyword proposal this ladder run starts (kept on the run's input, so a restart can find the run it made) */
  proposalId?: string;
  /**
   * D3 (research/start): the website's one free keyword research at setup. The run holds and is charged nothing (quoted at 0 credits,
   * which caps every charge of it at 0) and skips the company's own credit and budget checks; the platform's daily ceiling still applies.
   * Only services/research.ts passes it, after claiming the domain's grant.
   */
  free?: boolean;
  /**
   * MKT (2026-10-27, mismatch audit §2.2): the warning ids the caller answered with "Continue anyway" (the form's ticks, the API's
   * `acknowledge`). Every start is checked here, whatever path it came by; an unanswered warning is a 409 `confirm_needed`.
   */
  acknowledge?: string[];
  /** the warnings the caller already computed for this exact input (the API's dry run); recomputed when absent */
  warnings?: Warning[];
  /** the request, for the audit row of a "Continue anyway" */
  req?: FastifyRequest | null;
  /** CR23-R2 (PLAN D7, review M1): only the "Plan it again" route: the ladder a ladder run's plan replaces. A caller's own `replacesLadder`
   *  is never trusted (dropped); this one is kept on the run's input BEFORE the start and sent to the engine as replaces_ladder */
  replacesLadder?: string;
}

/** CR23: the run's warnings with the page plan's own (a separate page chosen on purpose, another page than the ladder's, a page of another
 *  search), each id once (the API's dry run computed them already). Pure. */
export function withPlanWarnings(warnings: readonly Warning[], plan: readonly Warning[]): Warning[] {
  const seen = new Set(warnings.map((w) => w.id));
  return [...warnings, ...plan.filter((w) => !seen.has(w.id) && (seen.add(w.id), true))];
}

/** G4: the run an Idempotency-Key named in the last 24 hours, if any. */
export async function findIdempotentRun(orgId: string, key: string): Promise<RunRow | null> {
  return (
    (await db.query.runs.findFirst({
      where: and(eq(schema.runs.orgId, orgId), eq(schema.runs.idempotencyKey, key), gt(schema.runs.createdAt, new Date(Date.now() - IDEMPOTENCY.hours * 3_600_000))),
      orderBy: desc(schema.runs.createdAt),
    })) ?? null
  );
}

/** G4: the same Idempotency-Key with a different request. 422, like Stripe: the key names one request, never two. */
export const idempotencyMismatch = () =>
  new HttpError(422, 'This Idempotency-Key was already used for a different request in the last 24 hours. Use a new key for a new run.', 'idempotency_mismatch');

export async function createRun(a: OrgAccess, input: RunInput, opts: CreateRunOptions = {}): Promise<RunRow> {
  return (await createRunWithMeta(a, input, opts)).run;
}

/**
 * `createRun`, and whether the run is a replay of an earlier request with the same Idempotency-Key (nothing new was started), and the
 * engine's HTTP answer to the start (`engineStatus`: 202 accepted, a 4xx refusal, a 5xx, or 0 when no answer arrived; null on a replay).
 */
export async function createRunWithMeta(a: OrgAccess, input: RunInput, opts: CreateRunOptions = {}): Promise<{ run: RunRow; replayed: boolean; engineStatus?: number | null }> {
  const { org, user } = a;
  const auto = opts.startedBy === 'auto';
  if (org.disabled) throw forbidden('This company is disabled. Contact the platform administrator.');
  // admin panel: a suspended person starts nothing, through the app, an API key or MCP (their keys act as them), or auto-start
  if (user.suspendedAt) throw suspendedError();
  if (config.requireEmailVerification && !user.emailVerifiedAt) throw forbidden('Verify your e-mail address before starting runs (check your inbox, or resend the link from your account page).');

  let site: SiteRow | null = null;
  if (input.siteId) {
    site = (await db.query.sites.findFirst({ where: and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, org.id)) })) ?? null;
    if (!site) throw badRequest('Choose one of your websites', { siteId: 'Unknown website' });
    // results are stored under the domain in n8n: only the verified owner may run against it
    requireVerified(site);
  } else if (MODES[input.mode].siteBound) {
    throw badRequest('Choose a website', { siteId: 'Required' });
  }
  // the SEO engine accepts an existing page only on the domain itself (www or not), not on a subdomain
  if (site && input.mode === 'keyword' && input.existingPageUrl && !urlOnHost(input.existingPageUrl, site.domain))
    throw badRequest(`The existing page must be on ${site.domain} (not a subdomain)`, { existingPageUrl: `Must be a page on ${site.domain}` });
  // a GA4 property is read with the shared service account: it must measure this site
  if (site && input.mode === 'track' && input.ga4PropertyId) await assertGa4ForDomain(input.ga4PropertyId, site.domain);
  if (site && input.mode === 'published' && !urlOnDomain(input.publishedUrl, site.domain))
    throw badRequest(`The published page must be on ${site.domain}`, { publishedUrl: `Must be a page on ${site.domain}` });
  // KI (2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md §1): Competitors / Keyword research only on a website switched On, or in
  // Trial for a platform admin (403 / 409 before anything is quoted, locked or started). FX-A: a Trial run is our team's own check, so it
  // is quoted and charged 0 credits to the client company, like the free setup research (the platform's daily ceiling still applies), and
  // marked `input.kiTrial` so every list hides it from anyone who is not a platform admin (services/ki.ts)
  const kiRun = await assertKiRunAllowed(input, site, user);
  const free = !!opts.free || kiRun.trial;
  input = ladderChoice(inputForRole(input, a.role, { planOnly: !!opts.proposalId }), auto);
  // CR23-R2 (review M1 / L5): the ladder a re-plan replaces comes from the route only, and is on the input before anything starts (the stored run
  // input, the warnings that leave that ladder out, the engine's body)
  if (input.mode === 'ladder') input = { ...input, replacesLadder: opts.replacesLadder || undefined };

  // P1 (2026-10-20, rehearsal §4 item 1): an Auto ladder start on a website without its author profile or business facts keeps its plan, and
  // the engine holds the first page (Ladder Plan, v5/code/_readiness.js) until both are on file: the run is quoted for the plan alone, and
  // the run says so. A Manual start writes nothing anyway. A caller's own `pagesHeld` is never trusted. Unreadable profile = not decided here.
  // KW-APP D8 (2026-10-21, live run): a Manual ladder, asked for or the website's default (the engine's own fallback, Ladder_Plan.js ownMode),
  // writes nothing at start, so it is quoted for the plan alone ('manual'); it was quoted 99 credits and charged 23.73.
  if (input.mode === 'ladder') {
    const manual = input.ladderMode === 'manual' || (!input.ladderMode && site ? (await siteDefaultMode(site.domain)) === 'manual' : false);
    const held = site && !manual ? await siteReadiness(site) : null;
    input = { ...input, pagesHeld: manual ? 'manual' : held && !held.ready ? 'profile' : undefined };
  }
  // MKT (2026-10-27): the one mismatch mechanism. The forms' duplicate warnings and the market checks hold the start until every warning is
  // answered: accepted (the caller resends the corrected request) or acknowledged by id ("Continue anyway", recorded on the run and in the
  // audit log). An automatic start sends no acknowledgement, so it stops here and its caller turns it into a "Needs you" item. A repeat of a
  // request with the same Idempotency-Key is answered from its run, whatever the warnings say now.
  const replay = opts.idempotency ? await findIdempotentRun(org.id, opts.idempotency.key).catch(() => null) : null;
  // CR23 (techand.ai 2026-11-23, PLAN.md D3): the ONE page plan of every page run on a website, whatever the caller sent. A typed keyword
  // (Coming up, the form, an AI question, the API) that is the same search as a ladder rung is written as that ladder page (linked, tracked,
  // marked "writing"); a rung the plan improves carries the page it improves (the ladder's Write now sent none and the engine wrote a new
  // page at the address of a live page); a separate page only with the person's acknowledged choice. Ladder rows that cannot be read: 503,
  // before anything is quoted or charged.
  let pagePlan: Awaited<ReturnType<typeof sitePagePlan<Extract<RunInput, { mode: 'keyword' }>>>> | null = null;
  // review L2: a repeat of an earlier request (same Idempotency-Key) is answered from its run: no plan, no read that could refuse it
  if (site && !replay && input.mode === 'keyword' && isPagePlanRun(site, input)) {
    pagePlan = await sitePagePlan(site, input);
    input = pagePlan.input;
    // review M6: the plan's page is checked like a typed one, before anything is quoted (the engine refuses a page off the website's host)
    if (input.mode === 'keyword' && input.existingPageUrl && !urlOnHost(input.existingPageUrl, site.domain))
      throw badRequest(`The existing page must be on ${site.domain} (not a subdomain)`, { existingPageUrl: `Must be a page on ${site.domain}` });
  }

  const warnings = replay
    ? []
    : withPlanWarnings(opts.warnings ?? (await runWarnings(org, site, input, { proposal: !!opts.proposalId, auto, role: a.role, pagePlan })), pagePlan?.warnings ?? []);
  const overridden = replay ? { ids: [] as string[], codes: [] as string[] } : assertConsistent(warnings, auto ? [] : (opts.acknowledge ?? []));
  // LADDER PACKAGE (2026-11-09, rule 3): a new keyword ladder is measured in the website's market, or in the market its keyword names, never
  // elsewhere (the engine refuses anything else before it spends: Ladder Duplicate (Words)). A keyword naming places is sent in its own
  // market whatever the form held (market.ladder_named said so); a keyword naming none, sent elsewhere after "Continue anyway" on
  // market.run_country, carries market_ack so the engine measures it where the client chose.
  if (input.mode === 'ladder' && site) {
    const lm = ladderMarket({ keyword: input.keyword, siteCountry: site.country, requested: input.country, marketAck: overridden.codes.includes('market.run_country') });
    if (lm.named.length && !lm.ok && lm.country) input = { ...input, country: lm.country as typeof input.country };
    else if (!lm.ok && !lm.named.length && overridden.codes.includes('market.run_country')) input = { ...input, marketAck: true };
  }
  const estimated = await estimateCost(input, site);
  // the website's first tracking, kept on every re-save: the anchor of its weekly cycle (the engine accepts it within the last 6 days)
  const trackingStartedAt = site && input.mode === 'track' ? (site.trackingStartedAt ?? new Date()) : null;
  const body = compactBody(
    // ENGINE_EMAILS off: n8n gets no address at all, so it e-mails nothing; every result arrives here through the callback
    buildN8nPayload(input, site ? siteContext(site) : null, { callbackUrl: callbackUrl(org), email: config.engineEmails && input.emailCopy ? user.email : '' }),
  );
  if (trackingStartedAt) body.tracking_started_at = trackingStartedAt.toISOString();
  // W2-FIX (2026-10-23, n8n build_v4.py section 149): an on-demand AI visibility check carries the server's quote of the website's whole panel,
  // so the engine's front door reserves that figure (never less than its own table row) instead of its flat estimate
  if (input.mode === 'ai_visibility' && site) {
    const qp = await aiPanelForQuote(site.domain);
    if (qp) body.panel_quote = aiPanelQuoteBody(aiOnDemandRunCost(qp), qp.panel);
  }
  // FX-A (FX-L H4, 2026-11-08): a KI run leaves out the searches the app explicitly advised against for this website (a verdict that
  // said AVOID; never an old keyword check's fit, second review LOGIC N1): `avoid`, appended after the form's
  // fields (the payload key order of the form is unchanged); the engine gates them with code `avoid`
  if (site && isKiRunMode(input.mode)) {
    const avoid = await kiAvoidKeywords(org.id, site.id).catch(() => [] as string[]);
    if (avoid.length) body.avoid = avoid;
  }
  // 2026-10-27 (techand.ai on production): the engine checks that the live page IS the page that was written; the draft's own title and
  // main heading (from its report) are one way it recognises it when the person edited the keyword out of the title
  if (input.mode === 'published' && site) {
    const dm = await draftMeta(org.id, site.id, input.contentRequestId, input.keyword).catch(() => null);
    if (dm?.title) body.draft_title = dm.title;
    if (dm?.h1) body.draft_h1 = dm.h1;
    if (dm?.images.length) body.delivered_images = dm.images;
    // CR23 (client report 2026-11-23, PLAN D5): the live page the written page improves and where it was planned, from the content log
    // and its ladder row (never the browser), so the publish check names a page published elsewhere; after the form's keys
    Object.assign(body, await publishedDraftAddresses(site.domain, input.contentRequestId, input.keyword).catch(() => ({})));
    // CR26 (PLAN O4): "Keep it as a separate page" (the acknowledged page.new_instead) IS the confirmation of a new version published at
    // another address; the engine records it as a page of its own (kept_separate_from): both pages stay, no redirect step is asked (L9)
    if (overridden.codes.includes('page.new_instead')) body.confirm_mismatch = true;
    // CR26 fix round (REVIEW_APP M2): a Re-check of a page already recorded at a COPY of the page it improves runs the check (it only reads the
    // live page), never with a confirmation: the engine refuses to record a copy and says the copy step
    if (publishedAtCopy(input.publishedUrl, body as Record<string, string>)) delete body.confirm_mismatch;
  }
  if (input.mode === 'keyword' && input.ladder && site && !pagePlan) {
    // the ladder's links and, since P2-7, the word count its verdict set for this page (the engine clamps the brief to `ladder_words`)
    const { links, targetWords, targetUrl } = await ladderLinks(site.domain, input.ladder.id, input.ladder.rung, input.keyword);
    body.ladder_links = links;
    if (targetWords) body.ladder_words = targetWords;
    if (targetUrl) body.ladder_target_url = targetUrl;   // R15: the page keeps the URL the ladder planned for it
  }
  // CR23 (PLAN.md D3): a page run's ladder fields and address from its plan, then the invariant on what is sent, before anything is charged
  // (it can only fire on a bug: the plan built this body)
  if (input.mode === 'keyword' && pagePlan) {
    try {
      pagePlanBody(body, input, pagePlan);
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', msg: 'page plan contradicted by the run body', site: site?.domain, keyword: input.keyword, err: String((e as Error).message).slice(0, 300) }));
      throw new HttpError(500, 'This page run was stopped before it started: its page and its address did not agree. Nothing was charged. Please try again, or contact us if it happens again.', 'page_plan');
    }
  }
  // H3 (2026-10-28, H1 open item): a refresh of a page the engine wrote itself (published, in its content log) must not read that page as
  // support for its own claims. Exact key, after everything the fuzzy pick reads; not decided when the log cannot be read.
  if (input.mode === 'keyword' && site) {
    const pageUrl = String(input.existingPageUrl || body.ladder_target_url || '');
    if (pageUrl) {
      const log = pagePlan ? [...pagePlan.src.logs] : await siteRows<ContentLogRow>('contentLog', site.domain, { sortBy: 'started_at:desc', max: 1000 }).catch(() => null);
      if (log) body.existing_page_ours = isOwnWrittenPage(log, pageUrl);
    }
  }
  await siteForecasts(org.id).catch(() => []); // warm the schedules' forecast outside the lock (the credit check reads it)
  // budget checks and the insert under one lock per company, so parallel requests (runs and keyword checks) cannot all pass the same
  // check; the month counts runs and keyword checks, the platform's daily ceiling every company (spend.ts)
  const created = await db.transaction(async (tx) => {
    await lockCompany(tx, org.id);
    // G4: a repeat of an earlier request (same Idempotency-Key within 24 hours) answers that run and starts nothing. Under the lock,
    // so two repeats arriving together cannot both miss each other; before the budget, so a replay is answered even when the
    // budget has since filled up.
    if (opts.idempotency) {
      const prior = await tx.query.runs.findFirst({
        where: and(eq(schema.runs.orgId, org.id), eq(schema.runs.idempotencyKey, opts.idempotency.key), gt(schema.runs.createdAt, new Date(Date.now() - IDEMPOTENCY.hours * 3_600_000))),
        orderBy: desc(schema.runs.createdAt),
      });
      if (prior) {
        if (prior.idempotencyHash !== opts.idempotency.hash) throw idempotencyMismatch();
        return { row: prior, replayed: true };
      }
    }
    // credits (app/docs/CREDITS.md): a company whose credits are enforced is held by its credits (balance, the credits kept for its
    // schedules, its own on-demand limit); the dollar budget is the platform's own guard for the others. Both under the company's lock.
    // D3: the website's one free research at setup skips the company's own checks (the platform's daily ceiling still applies)
    if (free) await assertPlatformCapacity(tx, estimated);
    else if (!org.creditsEnforced) await assertBudget(tx, org, estimated, 'This run');
    else await assertPlatformCapacity(tx, estimated);
    // M4: automatic starts are automatic work (the reserve is kept for them), not on-demand analyses
    const quoted = free ? 0 : await assertCredits(tx, org, estimated, 'This run', { autopilot: auto });
    const [row] = await tx
      .insert(schema.runs)
      .values({
        orgId: org.id,
        siteId: site?.id ?? null,
        userId: user.id,
        mode: input.mode,
        title: auto && input.mode === 'ladder' ? `Started automatically: ${input.keyword}` : auto && input.mode === 'discover' ? `Keyword research refresh${site ? ` · ${site.domain}` : ''}` : auto && isKiRunMode(input.mode) ? `Monthly refresh: ${MODES[input.mode].title}${site ? ` · ${site.domain}` : ''}` : runTitle(input, site),
        status: 'submitting',
        input: { ...input, emailCopy: config.engineEmails && input.emailCopy, ...(auto ? { autoStart: true } : {}), ...(opts.proposalId ? { proposalId: opts.proposalId } : {}), ...(opts.free ? { freeResearch: true } : {}), ...(kiRun.trial ? { kiTrial: true } : {}), ...(overridden.ids.length ? { acknowledged: overridden.ids } : {}) } as unknown as Record<string, unknown>,
        estimatedCostUsd: estimated,
        // a free run is quoted 0 (the cost sync caps every charge of a run at its quote), so it is never charged. D3 (2026-10-21): a quote of
        // 0 is stored as 0, not as "no quote" (null is left for runs from before credits), so any work a 0-quoted run starts is capped too
        quotedCredits: free ? 0 : quoted,
        etaMinutes: etaFor(input),
        apiKeyId: opts.apiKeyId ?? null,
        idempotencyKey: opts.idempotency?.key ?? null,
        idempotencyHash: opts.idempotency?.hash ?? null,
      })
      .returning();
    return { row, replayed: false };
  });
  if (created.replayed) return { run: created.row, replayed: true, engineStatus: null };
  const run = created.row;
  // MKT: every "Continue anyway" is in the audit log, with the codes and the values it went past
  if (overridden.ids.length)
    await recordOverride(opts.req ?? null, org.id, {
      codes: overridden.codes,
      ids: overridden.ids,
      target: { type: 'run', id: run.id, label: run.title },
      what: `run:${input.mode}`,
      actor: { type: 'user', userId: user.id, label: user.email },
      values: { mode: input.mode, ...('country' in input && input.country ? { country: input.country } : {}), ...('keyword' in input && input.keyword ? { keyword: input.keyword } : {}), via: opts.apiKeyId ? 'api_key' : 'app' },
    });

  const res = await startRun(body, org.id);
  if (!res.ok) {
    const [failed] = await db
      .update(schema.runs)
      .set({ status: 'failed', error: res.error, requestId: res.requestId, completedAt: new Date() })
      .where(eq(schema.runs.id, run.id))
      .returning();
    void emitRunsFailed([failed.id]).catch(() => undefined);
    return { run: failed, replayed: false, engineStatus: res.status };
  }
  // B-A6 (2026-10-15): the engine recognised a repeat of a request already running, did not start a second run and did not spend
  // again, and answered with the FIRST run's id. Two of our rows would then carry one request id, and a callback matches the newest
  // of them, so the repeat row would take the result and the original would stay pending for ever. The repeat never existed as a
  // run, so we do not keep a row claiming it did (INVARIANTS Rule 4): we drop ours and hand back the run that is really going.
  if (repeatResolvesToOriginal(res) && res.requestId) {
    // (`res.requestId` is restated for the type checker: `repeatResolvesToOriginal` already proves it is a non-empty string, but a
    // boolean return cannot narrow it, and `eq(column, string | null)` matches no drizzle overload, the server typecheck fails on it.)
    const original = await db.query.runs.findFirst({
      where: and(eq(schema.runs.orgId, org.id), eq(schema.runs.requestId, res.requestId), ne(schema.runs.id, run.id)),
      orderBy: asc(schema.runs.createdAt),
    });
    if (original) {
      await db.delete(schema.runs).where(eq(schema.runs.id, run.id));
      return { run: original, replayed: true, engineStatus: res.status };
    }
    // the first run is not ours (started outside this app, or already cleaned up): keep this row, it is the only one that can
    // receive the callback, but never claim it started work the engine did not do.
  }

  const [accepted] = await db
    .update(schema.runs)
    .set({ status: 'accepted', requestId: res.requestId, acceptedAt: new Date(), etaMinutes: Math.max(run.etaMinutes, res.etaMinutes ?? 0) })
    .where(eq(schema.runs.id, run.id))
    .returning();

  // a page written from the app: the content log (cadence skips it, "waiting to publish", the publish check finds it) and, for a
  // ladder page, the ladder row (no longer "planned"), the same bookkeeping the cadence and the ladder runs do inside n8n
  if (input.mode === 'keyword' && input.receiveContent && site)
    await recordPageInEngine(site, input, accepted.requestId ?? '', pagePlan?.plan ?? null).catch((err) =>
      console.error(JSON.stringify({ level: 'error', msg: 'page bookkeeping in the engine failed', site: site.domain, runId: accepted.id, requestId: accepted.requestId ?? '', keyword: input.keyword, err: String(err).slice(0, 200) })),
    );

  // R3-P5 (item 11): the tagline and the description for brand profiles go straight onto the engine's profile row (the profile run's own
  // step maps its columns one by one and leaves these two alone, so a later run never wipes them); a write that fails is logged
  if (input.mode === 'profile' && site) {
    const pi = input as { tagline?: string; description?: string };
    await import('./brandLinks').then((m) => m.saveProfileBrandTexts(site.domain, { tagline: pi.tagline, description: pi.description })).catch((err) => console.error(JSON.stringify({ level: 'error', msg: 'brand texts not saved', site: site.domain, err: String(err).slice(0, 200) })));
  }

  // a ladder started outside its proposal closes the website's waiting proposal, so the autopilot does not start a second one on top
  if (input.mode === 'ladder' && site && !opts.proposalId) await closeProposalsForLadder(site.id, input.keyword, accepted.id, user.id).catch(() => undefined);

  if (input.mode === 'track' && site) {
    // the site's ladders keep their own delivery address: point them here as well (and drop stored e-mails when engine e-mails are off)
    await routeSiteToApp(org, site).catch(() => undefined);
    await db
      .update(schema.sites)
      .set({
        trackingStatus: 'active',
        trackingStartedAt: trackingStartedAt ?? site.trackingStartedAt ?? new Date(),
        ...(input.timezone ? { timezone: input.timezone } : {}),
        ...(input.services !== undefined ? { services: input.services } : {}),
        // CR17-I (client report 2026-11-17, F8): the lists are what the form sent, an empty list clears them, as the engine stores them
        // (an empty list used to keep the old one here while the engine cleared its own: the app kept counting a keyword the client deleted)
        keywords: input.keywords,
        blogsPerWeek: input.blogsPerWeek,
        ga4PropertyId: input.ga4PropertyId || site.ga4PropertyId,
        competitors: input.competitors,
        brandNames: input.monitors.brandNames,
        updatedAt: new Date(),
      })
      .where(eq(schema.sites.id, site.id));
  }
  return { run: accepted, replayed: false, engineStatus: res.status };
}

/**
 * A ladder started without its proposal (the New keyword ladder page, the ladder tool, the API) decides the website's waiting proposal:
 * the same keyword is recorded as approved, another keyword as swapped for this one (neither is proposed again). Before this, a waiting
 * level-3 announcement still started its own ladder when due, a second ladder the client never chose (devaicon on production,
 * 2026-10-23). A proposal being started at this moment ('starting') is left to its own start.
 */
export async function closeProposalsForLadder(siteId: string, keyword: string, runId: string, userId: string): Promise<number> {
  const open = await db
    .select({ id: schema.keywordProposals.id, keywordNorm: schema.keywordProposals.keywordNorm })
    .from(schema.keywordProposals)
    .where(and(eq(schema.keywordProposals.siteId, siteId), eq(schema.keywordProposals.status, 'pending')));
  let closed = 0;
  for (const p of open) {
    const same = p.keywordNorm === cycleNorm(keyword);
    const done = await db
      .update(schema.keywordProposals)
      .set(
        same
          ? { status: 'approved', runId, decidedAt: new Date(), decidedBy: userId, note: '' }
          : { status: 'swapped', swappedFor: keyword, runId, decidedAt: new Date(), decidedBy: userId, note: `A ladder for "${keyword}" was started instead.` },
      )
      .where(and(eq(schema.keywordProposals.id, p.id), eq(schema.keywordProposals.status, 'pending')))
      .returning({ id: schema.keywordProposals.id });
    closed += done.length;
  }
  return closed;
}

/** B-A6: should this start resolve to a run that is already going, instead of keeping a row of its own?
 *  Only when the engine actually recognised the repeat AND told us which run it belongs to. A missing or false `duplicate`
 *  (an older engine that does not send the field) means the run really started, so we keep our row. */
export function repeatResolvesToOriginal(res: { duplicate?: boolean; requestId: string | null }): boolean {
  return res.duplicate === true && typeof res.requestId === 'string' && res.requestId !== '';
}

/**
 * Prod 2026-11-03 (devaicon.com "banking & financial services technology"): the engine saves a page run's row by website + keyword
 * (Content_Log_Row.js, upsert on site_id + keyword), which updates EVERY row of that keyword. A second run of a keyword (started again
 * after a failure, by the person or automatically) used to insert a second opening row; the engine then wrote its result into both and
 * the Content page listed the page twice. The keyword's existing row is reused, as the engine does; a page already on the website keeps
 * its address and date (the row goes back to waiting only for the new text, which the engine marks written or not ready). Pure.
 */
export function pageRowFor(rows: ContentLogRow[], keyword: string): ContentLogRow | null {
  const k = normKeyword(keyword);
  return rows.filter((r) => r.keyword && normKeyword(r.keyword) === k).sort((a, b) => String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')))[0] ?? null;
}

/**
 * What a new page run writes into the keyword's existing row (pure). A row with no page behind it (a run that failed, was held or is
 * still only `started`) becomes this run's opening row. A row that stands for a page (written, not ready, or on the website) only takes
 * the new run's request id: the page keeps its status, address and dates while the new text is written, so a rewrite that then fails
 * or writes nothing (both close only a `started` row of their own request id) can never mark a page that exists as failed. The engine
 * finds the row by that request id and records the new text when the run finishes.
 */
export function reopenedRow(prior: Pick<ContentLogRow, 'status' | 'published_url'>, opening: Record<string, unknown>): Record<string, unknown> {
  const noPage = ['', 'started', 'failed', 'held'].includes(String(prior.status ?? '')) && !String(prior.published_url ?? '').trim();
  return noPage ? opening : { request_id: opening.request_id };
}

/**
 * The content log's `source` of a page run started in the app (pure). A ladder page is a ladder page. A run that carries an AI target is an
 * AI page (client report 2026-11-16, issue 1, F6 / CONTRACT_ISSUE1.md §2): `ai_refresh` when it improves a page of the website, else
 * `ai_answer`, so AI growth counts it among the month's AI pages and its question is never offered again as a page to write. Otherwise an
 * approved suggestion keeps its kind (R-K5), and anything else is the app's own.
 */
export function pageSourceFor(input: Pick<Extract<RunInput, { mode: 'keyword' }>, 'ladder' | 'aiTarget' | 'existingPageUrl' | 'source'>): string {
  if (input.ladder) return 'ladder';
  if (input.aiTarget?.question) return input.aiTarget.kind === 'refresh' || !!input.existingPageUrl ? 'ai_refresh' : 'ai_answer';
  return input.source && input.source !== 'ladder' ? input.source : 'app';
}

/**
 * The stored question to win a page run writes for (pure): its target row moves to `writing` with the run's request id, as the engine's own
 * marks do for the weekly AI page (CONTRACT_ISSUE1.md §3). Null when the run carries no target id. `core` is what every engine has;
 * `extra` (the reason code and its values) is written separately, so an engine without those columns yet still takes the core update. A
 * question AI already names the business for (`won`) is left as it is.
 */
export function aiTargetWritingUpdate(
  input: Pick<Extract<RunInput, { mode: 'keyword' }>, 'aiTarget' | 'existingPageUrl'>,
  requestId: string,
  domain: string,
  now: string,
): { filters: { columnName: string; condition: 'eq' | 'neq'; value: string }[]; core: Record<string, unknown>; extra: Record<string, unknown> } | null {
  const id = String(input.aiTarget?.targetId ?? '').trim();
  if (!id || !requestId) return null;
  return {
    filters: [
      { columnName: 'domain', condition: 'eq', value: domain },
      { columnName: 'target_id', condition: 'eq', value: id },
      { columnName: 'status', condition: 'neq', value: 'won' },
    ],
    // written_at = when the run started, as the cadence's own mark (AI Target Marks) stamps it: the engine's AI Growth reads it to put a run that
    // never produced a page back in the queue after 14 days (it rewrites updated_at every week, so a row without written_at never left `writing`)
    core: { status: 'writing', request_id: requestId, written_at: now, updated_at: now, reason: `A page for this question is being written (started ${now.slice(0, 10)}).` },
    extra: { reason_code: 'writing', reason_args: JSON.stringify({ date: now.slice(0, 10), ...(input.existingPageUrl ? { page_url: input.existingPageUrl } : {}) }) },
  };
}

async function recordPageInEngine(site: SiteRow, input: Extract<RunInput, { mode: 'keyword' }>, requestId: string, plan: PagePlan | null = null) {
  const now = new Date().toISOString();
  const opening = {
    // R-K5 + client report 2026-11-16: a ladder page, an AI page (ai_answer / ai_refresh), an approved suggestion's kind, else the app's own
    source: pageSourceFor(input),
    page_type: input.pageType,
    existing_page_url: input.existingPageUrl,
    rung: input.ladder?.rung ?? 0,
    ladder_id: input.ladder?.id ?? '',
    request_id: requestId,
    started_at: now,
    status: 'started',
    week: now.slice(0, 10),
    qa_reasons: '',
    // CR23-F: a row reopened after a run that stopped before it wrote no longer carries that run's note
    publish_note: '',
  };
  // AUDIT C-10 (2026-12-12): an unreadable content log was taken as "no row yet" and a second row was inserted for the same keyword. Now
  // nothing is written to the content log when it cannot be read (the run's own callbacks write its row); the failure is logged.
  const rows = await siteRows<ContentLogRow>('contentLog', site.domain, { sortBy: 'started_at:desc', max: 1000, fresh: true }).catch((err) => {
    console.error(JSON.stringify({ level: 'error', msg: 'content log not read: page row not opened', site: site.domain, requestId, keyword: input.keyword, err: String(err).slice(0, 200) }));
    return null;
  });
  const prior = rows ? pageRowFor(rows, input.keyword) : null;
  if (!rows) {
    // not read: neither reopened nor inserted
  } else if (prior?.keyword) {
    await updateRows(
      'contentLog',
      [
        { columnName: 'site_id', condition: 'eq', value: String(prior.site_id || n8nSiteId(site.domain)) },
        { columnName: 'keyword', condition: 'eq', value: String(prior.keyword) },
      ],
      reopenedRow(prior, opening),
    );
  } else {
    await insertRows('contentLog', [{ site_id: n8nSiteId(site.domain), domain: site.domain, keyword: input.keyword, ...opening, published_url: '', published_at: '' }]);
  }
  // client report 2026-11-16 (F6): the question's target is being written by this run (the core first; the reason code only where the
  // engine has the column, never failing the run for it)
  const mark = aiTargetWritingUpdate(input, requestId, site.domain, now);
  if (mark) {
    const ok = await updateRows('aiTargets', mark.filters, mark.core).catch(() => false);
    if (ok) await updateRows('aiTargets', mark.filters, mark.extra).catch(() => false);
  }
  if (input.ladder)
    await updateRows(
      'ladders',
      [
        { columnName: 'ladder_id', condition: 'eq', value: input.ladder.id },
        { columnName: 'keyword', condition: 'eq', value: input.keyword },
      ],
      ladderRowAtStart(plan),
    );
}

/**
 * CR23 (PLAN.md D3): what the ladder row says once its page run starts: `writing`, and, when the person chose a separate page on purpose,
 * the new page's own address and why (the page it would have improved stays live). Pure; tested.
 */
export function ladderRowAtStart(plan: Pick<PagePlan, 'choice' | 'targetUrl' | 'insteadOf'> | null): Record<string, unknown> {
  if (!plan || plan.choice !== 'new' || !plan.insteadOf || !/^https?:\/\/\S+$/i.test(plan.targetUrl)) return { status: 'writing' };
  const p = (u: string) => u.replace(/^https?:\/\/[^/]+/i, '') || '/';
  return { status: 'writing', page_exists: false, target_url: plan.targetUrl, target_why: `you chose a separate page at ${p(plan.targetUrl)}; ${p(plan.insteadOf)} stays live, and the two pages answer the same search` };
}

/**
 * W06-B (2026-10-30, docs/page-quality-2026-10-29/WAVE05.md 3.2, K4 first try): a page run that FAILED wrote no page, but the content-log
 * row recordPageInEngine opened for it kept saying `started`. On "Start it again" the app then told the client "A page for ... was already
 * written ... and is waiting to be published" and counted it among the waiting pages. When the app closes a page run as failed (the
 * engine's failure watcher, a refusal callback, the expiry), that run's own opening row (its request id, its keyword, still `started`) is
 * marked `failed`; a row in any other state is never touched. The engine's failure path marks it too (build section 176); the readers
 * also leave out a `started` row of a failed run (pipeline.ts failedPageRow), so a mark that does not land changes nothing on screen.
 */
export const failedPageReason = (error: string | null | undefined): string => `page run failed: ${String(error || 'the run stopped before the page was written').replace(/\s+/g, ' ').trim()}`.slice(0, 480);

/** The content-log filters of one failed page run's opening row (pure; tested). Null when the run opened no row. */
export function failedPageFilters(run: Pick<RunRow, 'mode' | 'requestId' | 'input'>, domain: string): { columnName: string; condition: 'eq'; value: string }[] | null {
  const input = (run.input ?? {}) as { keyword?: unknown; receiveContent?: unknown };
  const keyword = typeof input.keyword === 'string' ? input.keyword : '';
  if (run.mode !== 'keyword' || !run.requestId || !keyword || input.receiveContent === false || !domain) return null;
  return [
    { columnName: 'site_id', condition: 'eq', value: n8nSiteId(domain) },
    { columnName: 'request_id', condition: 'eq', value: run.requestId },
    { columnName: 'keyword', condition: 'eq', value: keyword },
    { columnName: 'status', condition: 'eq', value: 'started' },
  ];
}

/** W06-B: mark the opening content-log rows of these failed page runs `failed` (best effort; returns how many updates were sent). */
export async function releaseFailedPages(runIds: string[]): Promise<number> {
  if (!runIds.length) return 0;
  const rows = await db
    .select({ id: schema.runs.id, mode: schema.runs.mode, requestId: schema.runs.requestId, input: schema.runs.input, error: schema.runs.error, siteId: schema.runs.siteId })
    .from(schema.runs)
    .where(and(inArray(schema.runs.id, runIds), eq(schema.runs.status, 'failed')));
  let sent = 0;
  for (const r of rows) {
    if (r.mode !== 'keyword' || !r.siteId) continue;
    const site = await db.query.sites.findFirst({ where: eq(schema.sites.id, r.siteId) });
    const filters = site ? failedPageFilters(r, site.domain) : null;
    if (!filters) continue;
    const ok = await updateRows('contentLog', filters, { status: 'failed', qa_reasons: failedPageReason(customerError(r.error)) }).catch(() => false);
    if (ok) sent++;
  }
  return sent;
}

/**
 * R116 (2026-10-16): what an expired run says. The old sentence claimed "the run may have failed in n8n (ops were e-mailed)", but the
 * app cannot know an e-mail was sent: the engine's failure watcher (engineFailures.ts) closes a run whose execution FAILED long before
 * this, so a run that reaches the expiry is one whose execution ended without a word to us (a refusal posted nowhere, a stop, a lost
 * callback). It says what is known and nothing more.
 */
export const STALE_RUN_ERROR =
  'No result arrived from the SEO engine in time, and the engine did not report a failure for this run. It may have been refused or stopped without a report; start it again, or check its execution in n8n.';

/**
 * Prod 2026-11-03 (devaicon.com "privacy policy", run of 2026-10-30): a page run can finish with a report and no page, when its verdict
 * advised against writing it (AVOID; before holds were live, or wherever a run does not hold). The engine leaves the opening row as it
 * is for a report-only run, so it said `started` for days: the Content page listed it as a page waiting to be published and the pile-up
 * warning counted it. The app closes its own opening row like a failed run's (W06-B): no page exists. A held run is not this case (the
 * engine writes `held` itself). Pure: the reason, or null when the report carries a page or is a hold.
 */
export function unwrittenPageReason(run: Pick<RunRow, 'mode'>, stage: string, payload: Record<string, unknown>, held: boolean): string | null {
  if (run.mode !== 'keyword' || stage !== 'content' || held) return null;
  if (String(payload.markdown ?? '').trim().length > 50 || String(payload.html ?? '').trim().length > 50) return null;
  const advised = verdictAdvisedAgainst(payload);
  return `no page was written: ${advised ? 'the keyword check advised against this page, see its report' : 'the run delivered a report without a page'}`;
}

/** Marks the opening content-log row of a page run that finished without a page (best effort). */
export async function closeUnwrittenPage(run: Pick<RunRow, 'mode' | 'requestId' | 'input' | 'siteId'>, reason: string): Promise<boolean> {
  if (!run.siteId) return false;
  const site = await db.query.sites.findFirst({ where: eq(schema.sites.id, run.siteId) });
  const filters = site ? failedPageFilters(run, site.domain) : null;
  if (!filters) return false;
  return updateRows('contentLog', filters, { status: 'failed', qa_reasons: reason.slice(0, 480) }).catch(() => false);
}

/** Runs n8n accepted but never answered: failed after 3 h or 6x their expected time. */
export async function expireStaleRuns(): Promise<number> {
  const rows = await db
    .update(schema.runs)
    .set({
      status: 'failed',
      completedAt: new Date(),
      error: STALE_RUN_ERROR,
    })
    .where(
      and(
        inArray(schema.runs.status, ['submitting', 'accepted', 'running']),
        lt(schema.runs.createdAt, sql`now() - greatest(interval '3 hours', make_interval(mins => ${schema.runs.etaMinutes} * 6))`),
      ),
    )
    .returning({ id: schema.runs.id });
  void emitRunsFailed(rows.map((r) => r.id)).catch(() => undefined);
  void releaseFailedPages(rows.map((r) => r.id)).catch(() => undefined); // W06-B: the page they opened was never written
  return rows.length;
}

export interface LadderPageLink {
  url: string;
  path: string;
  role: string;
  keyword: string;
  planned: boolean;
}

/**
 * What a ladder page run is given besides the keyword: the internal links (as the Content Cadence builds them, the top page and one
 * sibling, or every rung page for the top page itself) and the word target the ladder's verdict set for it.
 *
 * P2-7 (Phase 2 live check, 2026-10-12): the target used to be lost. A "Write now" run never runs the competitor analysis and has no
 * verdict of its own, so the writer invented its own length, run 442 wrote 3,864 words for a page the verdict had set at 2,100 (+84%).
 * `seo_ladders.target_words` stores it; the engine clamps the brief to it (`ladder_words` -> *Parse Brief*).
 * Pure, so the harness-style situations are unit-tested; `ladderLinks` only fetches the rows.
 */
export function ladderPageContext(
  rows: LadderRow[],
  rung: number,
  keyword: string,
  addressOf: (r: LadderRow) => string = (r) => r.target_url,
): { links: LadderPageLink[]; targetWords: number; targetUrl: string } {
  const top = rows.find((r) => Number(r.rung) === 4);
  const links: { url: string; role: string; keyword: string }[] = [];
  // CR17 review R5 (M1): every address is the one the page is (or will be) written at, as the Content Cadence writes it (ladderAddressOf)
  if (rung === 4) for (const r of rows.filter((x) => Number(x.rung) !== 4 && x.target_url).slice(0, 12)) links.push({ url: addressOf(r), role: 'down', keyword: r.keyword });
  else {
    if (top?.target_url && top.keyword !== keyword) links.push({ url: addressOf(top), role: 'top', keyword: top.keyword });
    const sib = rows.find((x) => Number(x.rung) === rung && x.keyword !== keyword && x.target_url);
    if (sib) links.push({ url: addressOf(sib), role: 'sibling', keyword: sib.keyword });
  }
  // this page's own row first (its keyword, else its rung), then the ladder's main page: the verdict's target belongs to the main page
  const k = normKeyword(keyword);
  const mine = rows.find((r) => normKeyword(r.keyword) === k) ?? rows.find((r) => Number(r.rung) === rung);
  const words = Number(mine?.target_words) || Number(top?.target_words) || 0;
  // R15 (re-rating, 2026-10-13): the URL this ladder planned for the page. Exec 521 delivered `service-industry-erp-software-uae` while
  // the row said `/service-industry-erp-software/`, the row's own link map, the siblings' up-links and the Rank Tracker all use the row,
  // so the engine keeps the planned slug (`ladder_target_url` -> *Parse Brief*) instead of publishing at a URL nothing points at.
  const planned = String(mine ? addressOf(mine) : '').trim();
  return {
    links: links.map((l) => ({ ...l, path: l.url.replace(/^https?:\/\/[^/]+/i, '') || '/', planned: true })),
    targetWords: words >= 300 && words <= 6000 ? Math.round(words) : 0,
    targetUrl: /^https?:\/\/\S+$/i.test(planned) ? planned.slice(0, 300) : '',
  };
}

/**
 * CR17 review R5 (M1): the address a ladder row's page is written at, by the Content Cadence's own rule (the engine kit's LRU.folderAddress):
 * a rung planned at the ROOT of a site that keeps that kind of page in a folder goes into the folder (devaicon.com: /ai-app-development is
 * written at /services/ai-app-development). `logs`, `ladders`, `pages`: the website's content log, ladder rows and page inventory (the
 * evidence of LRU.folderFor, built by LRU.folderEvidence as Cadence Plan builds it). Pure: "Write now" and its links use it, so "Write now",
 * the weekly pages and Coming up give one address for one rung.
 */
export function ladderAddressOf(logs: readonly ContentLogRow[], ladders: readonly LadderRow[], pages: readonly SitePageRow[]): (r: LadderRow) => string {
  return ladderAddress(logs, ladders, pages);   // CR23: one copy, shared with the page plan (shared/src/page-plan.ts)
}

/**
 * CR23 (PLAN.md D3): the engine body of a page run with its plan: the ladder's links and word target (from the rows read for the plan), the
 * address the page is written at (`ladder_target_url`: an improved page keeps its own address, a separate page chosen on purpose gets its
 * own), then assertPagePlan on the result. Mutates and returns `body`; throws PagePlanError on a contradiction. Pure (no read).
 */
export function pagePlanBody(
  body: Record<string, unknown>,
  input: { keyword: string; ladder?: { id: string; rung: number } | null },
  pp: { plan: PagePlan; body: { existing_page_url: string; ladder_target_url?: string; page_choice?: 'new' }; src: PagePlanSources },
): Record<string, unknown> {
  if (input.ladder) {
    const { links, targetWords } = ladderLinksFrom(pp.src, input.ladder.id, input.ladder.rung, input.keyword);
    body.ladder_links = links;
    if (targetWords) body.ladder_words = targetWords;
    if (pp.body.ladder_target_url) body.ladder_target_url = pp.body.ladder_target_url;
    else delete body.ladder_target_url;
  }
  assertPagePlan(body, pp.plan);
  return body;
}

/** CR23: the links and word target of a ladder page from rows already read for its page plan (one read, not two). Pure. */
export function ladderLinksFrom(src: PagePlanSources, ladderId: string, rung: number, keyword: string): { links: LadderPageLink[]; targetWords: number; targetUrl: string } {
  const rowsOf = src.ladders.filter((r) => r.ladder_id === ladderId);
  return ladderPageContext(rowsOf, rung, keyword, ladderAddressOf(src.logs, src.ladders, src.pages));
}

async function ladderLinks(domain: string, ladderId: string, rung: number, keyword: string): Promise<{ links: LadderPageLink[]; targetWords: number; targetUrl: string }> {
  const rowsOf = await siteRows<LadderRow>('ladders', domain, { extra: [{ columnName: 'ladder_id', condition: 'eq', value: ladderId }], max: 100, fresh: true }).catch(() => [] as LadderRow[]);
  // the folder evidence: a failed read leaves the address the row holds (the old behaviour), never a guess
  const [allLadders, logs, pages] = await Promise.all([
    siteRows<LadderRow>('ladders', domain, { max: 1000 }).catch(() => null),
    siteRows<ContentLogRow>('contentLog', domain, { max: 1000 }).catch(() => null),
    n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(domain) }], max: 3000 }).catch(() => null),
  ]);
  const addressOf = allLadders && logs && pages ? ladderAddressOf(logs, allLadders, pages) : undefined;
  return ladderPageContext(rowsOf, rung, keyword, addressOf);
}

/** Points every stored delivery address of the site in n8n (site row, ladders) at this company's callback; clears stored e-mails while engine e-mails are off. */
export async function routeSiteToApp(org: OrgRow, site: SiteRow): Promise<void> {
  const data: Record<string, unknown> = { callback_url: callbackUrl(org) };
  if (!config.engineEmails) data.email = '';
  const byDomain = [{ columnName: 'domain', condition: 'eq' as const, value: site.domain }];
  // review S3 (2026-11-12): a table the engine could not be asked about is a failure, never "routed" (the caller names the website)
  const ladders = await updateRows('ladders', byDomain, data);
  const sites = await updateRows('sites', byDomain, data);
  invalidateSite(site.domain);
  if (!ladders || !sites) throw new Error(`the engine's ${!sites ? 'site' : 'ladder'} rows of ${site.domain} could not be updated`);
}

// ---------------- callbacks ----------------

/**
 * The new ladder's settings the person chose in the "New keyword ladder" flow (the run's `ladderPrefs`), when its plan arrives: a
 * ladder_plan callback of that ladder run that planned pages (`planned: false` = refused, nothing to set) with a valid ladder id.
 */
export function ladderPrefsOf(stage: string, body: Record<string, unknown>, run: { mode: string; input: Record<string, unknown> } | null): { ladderId: string; prefs: LadderPrefs } | null {
  if (stage !== 'ladder_plan' || run?.mode !== 'ladder') return null;
  if (body.planned === false || body.planned === 'false') return null;
  const id = typeof body.ladder_id === 'string' ? body.ladder_id.trim() : '';
  if (!LADDER_ID_RE.test(id) || id === '_site') return null;
  const parsed = ladderPrefsSchema.safeParse(run.input?.ladderPrefs);
  if (!parsed.success || (!parsed.data.mode && parsed.data.first !== true)) return null;
  return { ladderId: id, prefs: parsed.data };
}

/**
 * CR23-R2 (client report 2026-11-23, PLAN D7, review M1): "Plan it again" leaves the old ladder exactly as it is until the new plan is saved.
 * The ladder_plan callback of that run that planned a NEW ladder (`planned` not false, a ladder id other than the old one) archives the old
 * ladder (archiveReplacedLadder checks the new ladder's rows are stored; the engine has normally archived it already in the same run). A refused
 * plan, a failed, canceled or expired run: nothing to do, nothing to restore. -> { oldId, newId } or null. Pure.
 */
export function replanArchiveOf(stage: string, body: Record<string, unknown>, run: { mode: string; input: Record<string, unknown> } | null): { oldId: string; newId: string } | null {
  if (stage !== 'ladder_plan' || run?.mode !== 'ladder') return null;
  const oldId = typeof run.input?.replacesLadder === 'string' ? run.input.replacesLadder : '';
  if (!LADDER_ID_RE.test(oldId) || oldId === '_site') return null;
  if (body.planned === false || body.planned === 'false') return null;
  const newId = typeof body.ladder_id === 'string' ? body.ladder_id.trim() : '';
  if (!LADDER_ID_RE.test(newId) || newId === '_site' || newId === oldId) return null;
  return { oldId, newId };
}

/** The ladder a rank-tracker callback reports as won (`won: true`), else null. */
export function wonLadderOf(stage: string, body: Record<string, unknown>): string | null {
  if (stage !== 'rank_tracker' || !(body.won === true || body.won === 'true')) return null;
  const id = typeof body.ladder_id === 'string' ? body.ladder_id.trim() : '';
  return /^[A-Za-z0-9_-]{1,80}$/.test(id) && id !== '_site' ? id : null;
}

/** S5-05: how long a rotated-out token still delivers (a page run may wait 6 h for a slot and run 2 h; a split monitor run longer) */
export const HOOK_TOKEN_GRACE_MS = 48 * 3600_000;

/** the company a callback token belongs to, and whether it is the token before the last rotation (still in its grace period) */
export async function orgByHookTokenMatch(token: string, now = Date.now()): Promise<{ org: OrgRow; previous: boolean } | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const org = await db.query.organizations.findFirst({ where: eq(schema.organizations.hookToken, token) });
  if (org && safeEqual(org.hookToken, token)) return { org, previous: false };
  // the token before the last rotation, for the runs that were already on their way when it was rotated
  const prev = await db.query.organizations.findFirst({ where: eq(schema.organizations.previousHookToken, token) });
  if (!prev?.previousHookToken || !safeEqual(prev.previousHookToken, token)) return null;
  return prev.hookTokenRotatedAt && now - prev.hookTokenRotatedAt.getTime() < HOOK_TOKEN_GRACE_MS ? { org: prev, previous: true } : null;
}

export async function orgByHookToken(token: string, now = Date.now()): Promise<OrgRow | null> {
  return (await orgByHookTokenMatch(token, now))?.org ?? null;
}

/**
 * Review S3 (2026-11-12): a callback still arriving on the previous token means some engine row of that website still carries the old
 * address (a ladder plan that started before the rotation writes its new seo_ladders rows with the address of its own request, and the
 * Rank Tracker then posts to it). That website's engine rows are pointed at the current address again, at most once an hour per website,
 * so nothing is lost when the grace period ends. -> true when it re-routed.
 */
const healedAt = new Map<string, number>();
export async function healHookRouting(org: OrgRow, domainRaw: unknown, now = Date.now()): Promise<boolean> {
  const domain = cleanDomain(domainRaw);
  if (!domain) return false;
  const key = `${org.id}|${domain}`;
  if (now - (healedAt.get(key) ?? 0) < 3600_000) return false;
  healedAt.set(key, now);
  const site = await db.query.sites.findFirst({ where: and(eq(schema.sites.orgId, org.id), eq(schema.sites.domain, domain)) });
  if (!site?.verifiedAt) return false;
  try {
    await routeSiteToApp(org, site);
    return true;
  } catch {
    healedAt.delete(key);
    return false;
  }
}

/**
 * S5-05 (prod review 2026-11-12): a new hook token for the company. The engine learns the callback address only from its rows (seo_sites,
 * seo_ladders: `routeSiteToApp`, as saving tracking does), so every verified website of the company is pointed at the new address; the old
 * token keeps delivering for HOOK_TOKEN_GRACE_MS. A website whose rows could not be updated is named: its Overview shows "reports go
 * elsewhere" with the button that routes them again (data.ts `reportsToThisApp`).
 */
export async function rotateHookToken(org: OrgRow, newToken: string, now = Date.now()): Promise<{ org: OrgRow; sitesUpdated: number; sitesFailed: string[] }> {
  // review S4 (2026-11-12): a second renewal inside the grace period would end the first one's grace for runs still on their way
  const settled = org.hookTokenRotatedAt ? org.hookTokenRotatedAt.getTime() + HOOK_TOKEN_GRACE_MS : 0;
  if (settled > now)
    throw conflict(`The last renewal is still settling: runs started before it may still report to the old address. Try again after ${new Date(settled).toISOString().slice(0, 16).replace('T', ' ')} UTC.`, 'hook_rotation_settling');
  // and two renewals at the same moment: only the one that still sees the token it read wins (the other is told, nothing changed)
  const [next] = await db
    .update(schema.organizations)
    .set({ hookToken: newToken, previousHookToken: org.hookToken, hookTokenRotatedAt: new Date(now) })
    .where(and(eq(schema.organizations.id, org.id), eq(schema.organizations.hookToken, org.hookToken)))
    .returning();
  if (!next) throw conflict('The address is being renewed right now. Reload the page and check before trying again.', 'hook_rotation_in_progress');
  const sites = await db.query.sites.findMany({ where: eq(schema.sites.orgId, org.id) });
  let sitesUpdated = 0;
  const sitesFailed: string[] = [];
  for (const s of sites.filter((x) => x.verifiedAt)) {
    try {
      await routeSiteToApp(next!, s);
      sitesUpdated++;
    } catch {
      sitesFailed.push(s.domain);
    }
  }
  return { org: next!, sitesUpdated, sitesFailed };
}

/** `deliverReport` wants a logger; a callback has no request logger to hand, so delivery notes go to the process log. */
const deliveryLog = {
  info: (o: object, msg: string) => console.log(JSON.stringify({ level: 'info', msg, ...o })),
  error: (o: object, msg: string) => console.error(JSON.stringify({ level: 'error', msg, ...o })),
};

/** Stages only a schedule produces. Their callbacks reuse the request id of the run that set the work up (the ladder plan, the
 *  tracking setup), so a run row is found for them although that run did none of the work. */
export const SCHEDULED_STAGES: readonly string[] = ['rank_tracker', 'content_cadence', 'console_alert', 'cycle_preview', 'index_coverage'];

/** A report a schedule produced (a weekly or daily run, or a job of the website's cycle), as opposed to one the matched app run produced. */
export const isScheduledCallback = (stage: string, body: Record<string, unknown>): boolean =>
  body.on_demand === false || SCHEDULED_STAGES.includes(stage) || String(body.trigger ?? '') === 'cycle' || isCycleRequestId(body.request_id);

/**
 * D-3 (re-rating 2026-10-17): whether a callback's spend belongs to the run row it matched. A scheduled report never does: the Rank
 * Tracker's weekly run (exec 785, $0.116) posted one report per ladder with the request id of the run that planned each ladder, and
 * every one of them was added to that old run, the 2026-10-08 "Ladder: peppol uae" run went 0.1185 -> 0.1905 -> 0.3065. A run's
 * cost counts once, on the run that spent it.
 */
export const callbackCostCountsForRun = (stage: string, body: Record<string, unknown>): boolean => !isScheduledCallback(stage, body);

/**
 * How one callback moves its run (pure, so it is tested without a database). A `rejected` callback closes the run as failed with the
 * engine's own sentence, R116: an on-demand monitor the run guard refused after its "started" note now posts exactly that
 * (`{stage:'rejected', status:'rejected', error, request_id}`), so the customer reads why instead of waiting for a report that never
 * comes. A final stage completes it; anything else marks an accepted run as running. A completed run is never reopened.
 */
/**
 * Rehearsal 2026-10-20 (real engine): a ladder plan that came back with nothing because Google's live results could not be read
 * (`planned: false`, `refusal.reason: 'serp_unchecked'`, after the engine's three attempts) delivered nothing the client can use. The
 * client is not charged for the provider's outage. Returns the customer sentence, or null when the run delivered something.
 */
export function noResultOf(stage: string, body: Record<string, unknown>): string | null {
  // KI (2026-11-08, CONTRACTS.md §4): a refused or failed Competitors / Keyword research answer delivered nothing: failed, not charged
  const ki = kiNoResultOf(stage, body);
  if (ki) return ki;
  if (stage !== 'ladder_plan') return null;
  const planned = !(body.planned === false || body.planned === 'false');
  const refusal = body.refusal && typeof body.refusal === 'object' ? (body.refusal as { reason?: unknown }) : null;
  if (planned || !refusal || refusal.reason !== 'serp_unchecked') return null;
  return "Google's results could not be read right now (our search data provider did not answer), so nothing was planned and no credits were used. Please try again later.";
}

export function runOutcome(
  runStatus: string,
  finalStages: readonly string[],
  stage: string,
  body: Record<string, unknown>,
): { status?: string; error?: string | null; completedAt?: Date; lastStage?: string } {
  if (stage === 'rejected' || String(body.status ?? '').toLowerCase() === 'rejected') {
    if (runStatus === 'completed' || runStatus === 'joined') return {};
    // W2-A (WAVE2_CONTRACTS.md §6, engine F2 E17): an on-demand AI check that met the website's open run is part of that run, not a
    // failure. R-A3 (review 2026-10-23): it is closed in its own state, `joined` (never `failed`, so no `run.failed` reaches a
    // customer's webhook, Slack, Teams or tracker), with nothing charged (the open run carries its own charge); its result is the open
    // run's report (runJoinedResult). The sentence stays in `error` for the screens that print it (toRun / toRunV1 say what it is).
    // The same for a check the engine answers with the week it already stored ('already_measured', engine fix round R-E1).
    const joined = aiJoinedOf(body);
    if (joined) return { status: 'joined', error: joined.note, completedAt: new Date(), lastStage: joined.lastStage };
    const why = typeof body.error === 'string' && body.error.trim() ? body.error.trim() : typeof body.validation_error === 'string' && body.validation_error.trim() ? body.validation_error.trim() : 'Rejected by the SEO engine';
    return { status: 'failed', error: why, completedAt: new Date() };
  }
  if (finalStages.includes(stage)) {
    // rehearsal 2026-10-20: a final answer that delivered nothing because the external data could not be read ends the run as failed,
    // so the cost sync charges it nothing (and returns what it already took, step 6); the engine's own spend stays recorded
    const noResult = noResultOf(stage, body);
    if (noResult) return runStatus === 'failed' ? {} : { status: 'failed', error: noResult, completedAt: new Date() };
    return runStatus === 'completed' ? {} : { status: 'completed', completedAt: new Date(), error: null };
  }
  if (runStatus === 'accepted' || runStatus === 'submitting') return { status: 'running' };
  return {};
}

/** what older n8n builds appended to "no access" errors: other customers' Search Console properties */
const SEEN_PROPERTIES = / \(it can see: [^)]*\)/g;

/**
 * AUDIT D-4 (2026-12-12): removes `re` from every string (and key) of a JSON value. It replaces `JSON.parse(JSON.stringify(v).replace(re,
 * ''))`, which held the body, its whole text and the re-parsed copy at once (callbacks reach 40 MB) and could cut across a string's end in
 * the text form.
 */
export function scrubJsonStrings(v: unknown, re: RegExp): unknown {
  if (typeof v === 'string') return v.replace(re, '');
  if (Array.isArray(v)) return v.map((x) => scrubJsonStrings(x, re));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k.replace(re, '')] = scrubJsonStrings(x, re);
    return out;
  }
  return v;
}

export async function ingestCallback(
  org: OrgRow,
  body: Record<string, unknown>,
): Promise<{ reportId: string; runId: string | null; stage: string; ladderWon?: boolean; prefsApplied?: boolean }> {
  const stage = stageOf(body);
  const requestId = body.request_id != null && body.request_id !== '' ? String(body.request_id) : null;
  // P1 (2026-11-12): a page run in line for a writing slot (or starting after it waited) is not a report: nothing is stored, delivered or announced
  if (stage === PAGE_SLOT_STAGE) return ingestPageSlot(org, body, requestId);
  const { callback_url: _cb, ...rest } = body; // the callback URL carries the company's hook token: never stored
  const { payload: raw, files } = extractFiles(rest);
  // older n8n builds listed other customers' Search Console properties in "no access" errors: never stored
  // S2-10 (prod review 2026-11-12): nor any callback / hook address the engine echoed deeper in the body (`state_before.callback_url`)
  const payload0 = stripHookSecrets(scrubJsonStrings(raw, SEEN_PROPERTIES) as Record<string, unknown>);
  // FX-C RC-1: the AI ranking plan's raw spend becomes credits on its client view (customers see credits, never the provider's dollars)
  const payload = payload0.ai_rank && typeof payload0.ai_rank === 'object' ? withAiRankCredits(payload0, await settingsRow().then((x) => creditRate(x)).catch(() => null)) : payload0;

  const domain = cleanDomain(body.domain);
  const site = domain ? ((await db.query.sites.findFirst({ where: and(eq(schema.sites.orgId, org.id), eq(schema.sites.domain, domain)) })) ?? null) : null;
  // a job of the website's cycle (`cyc_<site>_<date>_<job>`, the Cycle Dispatcher's) belongs to no app run: it is a scheduled report of the website
  const run = requestId && !isCycleRequestId(requestId)
    ? ((await db.query.runs.findFirst({ where: and(eq(schema.runs.orgId, org.id), eq(schema.runs.requestId, requestId)), orderBy: desc(schema.runs.createdAt) })) ?? null)
    : null;

  const status = String(body.status ?? (stage === 'rejected' ? 'rejected' : 'completed'));
  const trial = kiTrialOf(stage, body, run);
  // W05-B: a page run held for the client's OK used only the check: it is quoted as the check, not as a written page
  const heldRun = !!run && run.mode === 'keyword' && stage === 'content' && holdOf(payload)?.held === true && !payload.html;
  // TR28-C (H2): a page run that finished without a page (and was not held) is never charged a page: runCredits.ts noPageQuote
  const noPage = run ? unwrittenPageReason(run, stage, payload, heldRun) : null;
  const heldSettings = heldRun || noPage ? await settingsRow().catch(() => null) : null;
  let closedFailed = null as string | null; // W06-B: the run this callback closed as failed (its opening content-log row is no page)
  const stored = await db.transaction(async (tx) => {
    const [rep] = await tx
      .insert(schema.reports)
      .values({
        orgId: org.id,
        runId: run?.id ?? null,
        siteId: site?.id ?? run?.siteId ?? null,
        stage,
        status,
        title: run?.mode === 'verdict' && stage === 'content' ? `Verdict: ${String(body.keyword ?? '')}` : titleFor(stage, body),
        requestId,
        // weekly reports reuse the request id of the run that set tracking up: they are scheduled all the same; a ladder started by
        // "Choose keywords for me" is automatic too (it shows among the Pipeline's automatic runs)
        scheduled: !run || isScheduledCallback(stage, body) || run.input?.autoStart === true,
        // FX-A: every report of our team's Trial check carries the one mark the lists read (`summary.trial`)
        summary: trial ? { ...summarize(stage, body), trial: true } : summarize(stage, body),
        payload,
      })
      .returning({ id: schema.reports.id, title: schema.reports.title, receivedAt: schema.reports.receivedAt, scheduled: schema.reports.scheduled });
    if (files.length)
      await tx.insert(schema.files).values(
        files.map((f) => ({ id: f.id, orgId: org.id, reportId: rep.id, field: f.field, kind: f.kind, fileName: f.fileName, mimeType: f.mimeType, size: f.size, data: f.data })),
      );

    if (run) {
      const info = MODES[run.mode as ModeId];
      // increments in SQL: several callbacks of one run (ladder pages) may arrive at the same moment
      const patch: Record<string, unknown> = { reportCount: sql`${schema.runs.reportCount} + 1`, lastStage: stage };
      // B-R3: whatever the engine says about money replaces what the app guessed. `ledgerCost` is what the run reported spending
      // (search data + the model calls it priced), `engineCostEstimate` its own calibrated reservation with the sentence behind it.
      // D-3: a schedule's spend (and its reservation) is not this run's
      const ownSpend = callbackCostCountsForRun(stage, body);
      const cost = ownSpend ? ledgerCost(body) : null;
      if (cost != null) {
        patch.actualCostUsd = sql`coalesce(${schema.runs.actualCostUsd}, 0) + ${cost.usd}`;
        if (cost.estimated) patch.actualCostEstimated = true;
        if (cost.partial) patch.actualCostPartial = true;
      }
      const engineEstimate = ownSpend ? engineCostEstimate(body) : null;
      if (engineEstimate != null) {
        patch.engineCostEstimateUsd = engineEstimate.usd;
        if (engineEstimate.basis) patch.engineCostBasis = engineEstimate.basis.slice(0, 500);
      }
      // AUDIT C-3 (2026-12-12): `run` was read before this transaction. Two callbacks of one run can be processed at once (a progress
      // notice and the final report); the non-final one, deciding from its stale `accepted`, wrote `running` over the `completed` the
      // final one had just committed, and three hours later the stale-run sweep failed a delivered run and refunded it. The status is
      // re-read here under a row lock, so the two callbacks take turns and each decides from what the other wrote. NO KEY UPDATE, not
      // UPDATE: the report insert above already holds FOR KEY SHARE on this row (its foreign key), which FOR UPDATE conflicts with, so
      // two callbacks deadlocked and Postgres dropped one report (callbackRace.pg.test.ts). NO KEY UPDATE still serialises them.
      const [locked] = await tx.select({ status: schema.runs.status }).from(schema.runs).where(eq(schema.runs.id, run.id)).for('no key update');
      const current = locked?.status ?? run.status;
      Object.assign(patch, runOutcome(current, info?.finalStages ?? [], stage, body));
      if (patch.status === 'failed' && current !== 'failed') closedFailed = run.id; // W06-B
      if (heldRun && heldSettings) patch.quotedCredits = heldQuote(run.quotedCredits ?? null, heldSettings);
      const unwrittenQuote = noPage && heldSettings ? noPageQuote(run, verdictAdvisedAgainst(payload), heldSettings) : null;
      if (unwrittenQuote != null) patch.quotedCredits = run.quotedCredits == null ? unwrittenQuote : Math.min(run.quotedCredits, unwrittenQuote);
      await tx.update(schema.runs).set(patch).where(eq(schema.runs.id, run.id));
    }
    if (site && (stage === 'site_tracker_setup' || stage === 'site_tracker') && site.trackingStatus === 'not_started')
      await tx.update(schema.sites).set({ trackingStatus: 'active', trackingStartedAt: new Date() }).where(eq(schema.sites.id, site.id));
    // keyword-first: "Track my site" reports the cycle it made or kept; the website keeps its weekday for the screens
    const cyc = stage === 'site_tracker_setup' && body.cycle && typeof body.cycle === 'object' ? (body.cycle as Record<string, unknown>) : null;
    const wd = cyc && cyc.cycle_weekday !== '' && cyc.cycle_weekday != null ? Number(cyc.cycle_weekday) : NaN;
    if (site && Number.isInteger(wd) && wd >= 0 && wd <= 6 && wd !== site.cycleWeekday) await tx.update(schema.sites).set({ cycleWeekday: wd }).where(eq(schema.sites.id, site.id));
    return rep;
  });
  const reportId = stored.id;
  if (domain) invalidateSite(domain);
  if (domain && isKiStage(stage)) invalidateKi(domain);   // KI (A1): the KI pages read the new rows at once
  if (closedFailed) void releaseFailedPages([closedFailed]).catch(() => undefined);
  const unwritten = run && !closedFailed ? noPage : null;
  if (run && unwritten) void closeUnwrittenPage(run, unwritten).catch(() => undefined);
  // B-R1: push it. `deliverReport` decides for itself whether this report may leave the app (a page that failed its quality gate,
  // a refused plan or evidence the engine could not read is held with its reason), and a delivery that goes wrong is logged, never
  // allowed to lose the callback we have just stored.
  void deliverReport(org.id, reportId, deliveryLog).catch(() => undefined);
  // G4: the company's event webhooks (run.completed / report.ready / alert.raised / audit.finding.new / rank.changed ...), derived from
  // this callback after it is stored, like delivery, an event that goes wrong never loses the callback
  // KI (A1, FX-A): a Trial run is our team's own check, for platform admins only: no event leaves the app for it (deliverReport skips it too)
  if (!trial) void emitForCallback(org, site, { id: reportId, title: stored.title, stage, status, receivedAt: stored.receivedAt, scheduled: stored.scheduled, runId: run?.id ?? null }, payload, run).catch(() => undefined);
  // the rank tracker says a ladder is won (main keyword top 3 in 4 checks): its settings row says so, so the cadence stops writing it
  // and the app keeps showing Won once the tracker stops checking it (not for a ladder the person paused)
  let ladderWon: boolean | undefined;
  const wonId = wonLadderOf(stage, body);
  if (wonId && site?.verifiedAt) ladderWon = await markLadderWon(site, wonId).catch(() => false);
  // the plan of a ladder started in the "New keyword ladder" flow: its Auto / Manual and "write it first" (n8n wrote the settings row
  // with the website's defaults just before this callback; refused plans have no row and get nothing)
  let prefsApplied: boolean | undefined;
  const prefs = ladderPrefsOf(stage, body, run);
  if (prefs && site?.verifiedAt) prefsApplied = await applyLadderPrefs(site, prefs.ladderId, prefs.prefs).catch(() => false);
  // CR23-R2: the plan of a re-plan is saved: the ladder it replaces is archived now (never before)
  const replaced = replanArchiveOf(stage, body, run);
  if (replaced && site?.verifiedAt) await archiveReplacedLadder(site, replaced.oldId, replaced.newId).catch((err) => deliveryLog.error({ err: String(err), ladderId: replaced.oldId }, 'replaced ladder not archived'));
  // keyword-first: the "Coming up" plan is kept (and e-mailed once a week); a cadence report may make a queued ladder active (its keyword
  // is checked again when it was planned long ago); a won or finished ladder makes room for the next keyword. None of it may lose the
  // callback just stored, so each is logged and swallowed.
  if (site?.verifiedAt) void afterCallback(org, site, stage, payload, reportId).catch((err) => deliveryLog.error({ err: String(err), stage }, 'keyword-first follow-up failed'));
  // site tasks (app/docs/SITE_TASKS.md): new engine readings of the website's steps (IndexNow file, AI crawlers, broken pages) are stored
  if (site?.verifiedAt) void import('./siteTasks').then((m) => (m.SITE_TASK_STAGES.has(stage) ? m.afterSiteTaskCallback(org, site, { warn: deliveryLog.error }) : undefined)).catch((err) => deliveryLog.error({ err: String(err), stage }, 'site tasks could not be stored'));
  // R3-P5 (item 7): a new journalist request on the website's topics raises one alert per request (never twice for the same request)
  if (site?.verifiedAt && stage === 'link_builder' && !trial) void import('./brandLinks').then((m) => m.afterLinkBuilderCallback(site, payload)).catch((err) => deliveryLog.error({ err: String(err), stage }, 'journalist request alerts could not be stored'));
  // RANK PROTECTION A2 (C7, C9.4, C9.6): after the weekly site report (which writes the keyword states), Look after acts within its limits,
  // then the new decision cards open and `rank.decision_needed` is sent once per card. Off / shadow / killed: nothing.
  if (site?.verifiedAt && stage === 'site_tracker' && !trial) void import('./rankProtect').then((m) => m.afterSiteTracker(org, site, { warn: deliveryLog.error })).catch((err) => deliveryLog.error({ err: String(err), stage }, 'rank protection follow-up failed'));
  return { reportId, runId: run?.id ?? null, stage, ...(ladderWon !== undefined ? { ladderWon } : {}), ...(prefsApplied !== undefined ? { prefsApplied } : {}) };
}

/** the run statuses a page-slot callback may still move (a finished or failed run keeps its stage) */
const SLOT_ACTIVE = ['submitting', 'accepted', 'running'];

/**
 * P1 (2026-11-12, prod review S1-01): the engine writes at most two pages at once, and a page run that finds both slots taken waits in line
 * (`stage: page_slot`, `slot: 'waiting'`, with the pages ahead and an estimate in minutes), then says `slot: 'started'` when it writes. The
 * app's run (matched by request id, like every callback) shows "Waiting for a writing slot" and its expected time grows to the time already
 * spent plus the engine's estimate, so the watcher never takes a run in line for an overdue one and the expiry never closes it. A cycle's or
 * the cadence's page (no app run) changes nothing. No report row, no delivery, no event.
 */
export async function ingestPageSlot(org: OrgRow, body: Record<string, unknown>, requestId: string | null): Promise<{ reportId: string; runId: string | null; stage: string }> {
  const none = { reportId: '', runId: null, stage: PAGE_SLOT_STAGE };
  if (!requestId || isCycleRequestId(requestId)) return none;
  const run = await db.query.runs.findFirst({ where: and(eq(schema.runs.orgId, org.id), eq(schema.runs.requestId, requestId)), orderBy: desc(schema.runs.createdAt) });
  if (!run || !SLOT_ACTIVE.includes(run.status)) return { ...none, runId: run?.id ?? null };
  const waiting = String(body.slot ?? '') !== 'started';
  const patch: { lastStage: string; etaMinutes?: number } = { lastStage: waiting ? PAGE_WAITING : PAGE_WRITING };
  const eta = Number(body.eta_minutes);
  if (Number.isFinite(eta) && eta > 0) {
    const since = Math.max(0, (Date.now() - (run.acceptedAt ?? run.createdAt).getTime()) / 60_000);
    patch.etaMinutes = Math.max(run.etaMinutes ?? 0, Math.ceil(since + Math.min(eta, 24 * 60)));
  }
  await db
    .update(schema.runs)
    .set(patch)
    .where(and(eq(schema.runs.id, run.id), inArray(schema.runs.status, SLOT_ACTIVE)));
  return { ...none, runId: run.id };
}

/** The keyword-first follow-ups of a callback (services/autopilot.ts), loaded lazily: that module imports this one. */
async function afterCallback(org: OrgRow, site: SiteRow, stage: string, payload: Record<string, unknown>, reportId: string): Promise<void> {
  const m = await import('./autopilot');
  await m.afterCallback(org, site, stage, payload, reportId);
}

// credits of a run: services/runCredits.ts (re-exported here for the routes)
export { chargesByRun, creditsForRuns, reportCredits, runCreditsOf, type RunCharge } from './runCredits';

// ---------------- serializers ----------------

export function toRun(r: RunRow, extra: { siteDomain?: string | null; userName?: string | null; apiKeyName?: string | null; credits: RunCredits }): Run {
  return {
    apiKeyName: r.apiKeyId ? (extra.apiKeyName ?? 'an API key') : null,
    id: r.id,
    orgId: r.orgId,
    siteId: r.siteId,
    siteDomain: extra.siteDomain ?? null,
    userId: r.userId,
    userName: extra.userName ?? null,
    mode: r.mode as ModeId,
    title: r.title,
    status: r.status as Run['status'],
    requestId: r.requestId,
    // credits: an engine refusal naming a dollar balance or a provider reads as a capacity limit (the raw text stays in the database)
    // R-A3: a joined run did not fail; its sentence is a note, not an error
    error: r.status === 'joined' ? null : customerError(r.error),
    note: r.status === 'joined' ? (r.error ?? null) : null,
    credits: extra.credits,
    etaMinutes: r.etaMinutes,
    input: r.input as unknown as RunInput,
    createdAt: r.createdAt.toISOString(),
    acceptedAt: r.acceptedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    reportCount: r.reportCount,
    lastStage: r.lastStage,
  };
}

export function toReport(r: Pick<ReportRow, 'id' | 'runId' | 'siteId' | 'stage' | 'status' | 'title' | 'summary' | 'receivedAt' | 'scheduled'>, files: ReportFile[], siteDomain: string | null = null): Report {
  return {
    id: r.id,
    runId: r.runId,
    siteId: r.siteId,
    siteDomain,
    stage: r.stage,
    status: r.status,
    // D-13: pulse reports stored before 2026-10-18 are titled "AI pulse alert" even on a day with no alert
    title: r.stage === 'ai_pulse' && r.summary?.alerts === 0 ? r.title.replace(/^AI pulse alert\b/, 'AI pulse') : r.title,
    summary: r.summary,
    receivedAt: r.receivedAt.toISOString(),
    scheduled: r.scheduled,
    files,
  };
}

export async function filesFor(reportIds: string[]): Promise<Map<string, ReportFile[]>> {
  const m = new Map<string, ReportFile[]>();
  if (!reportIds.length) return m;
  const rows = await db
    .select({ id: schema.files.id, reportId: schema.files.reportId, kind: schema.files.kind, fileName: schema.files.fileName, mimeType: schema.files.mimeType, size: schema.files.size, field: schema.files.field })
    .from(schema.files)
    .where(inArray(schema.files.reportId, reportIds));
  for (const f of rows) {
    const list = m.get(f.reportId) ?? [];
    list.push({ id: f.id, kind: shownFileKind(f), fileName: f.fileName, mimeType: f.mimeType, size: f.size, field: f.field });
    m.set(f.reportId, list);
  }
  return m;
}

export async function reportsList(orgId: string, opts: { siteId?: string; runId?: string; stages?: string[]; limit?: number; before?: Date; viewer?: UserRow | null }): Promise<Report[]> {
  // FX-A: a Trial report only for a platform admin who asks (`viewer`); every other caller (Overview, Pipeline, dashboards) never sees one
  const conds = [eq(schema.reports.orgId, orgId), ...kiReportConds(opts.viewer ?? null)];
  if (opts.siteId) conds.push(eq(schema.reports.siteId, opts.siteId));
  if (opts.runId) conds.push(eq(schema.reports.runId, opts.runId));
  if (opts.stages?.length) conds.push(inArray(schema.reports.stage, opts.stages));
  if (opts.before) conds.push(lt(schema.reports.receivedAt, opts.before));
  const rows = await db
    .select({
      id: schema.reports.id,
      runId: schema.reports.runId,
      siteId: schema.reports.siteId,
      stage: schema.reports.stage,
      status: schema.reports.status,
      title: schema.reports.title,
      summary: schema.reports.summary,
      receivedAt: schema.reports.receivedAt,
      scheduled: schema.reports.scheduled,
      domain: schema.sites.domain,
    })
    .from(schema.reports)
    .leftJoin(schema.sites, eq(schema.reports.siteId, schema.sites.id))
    .where(and(...conds))
    .orderBy(desc(schema.reports.receivedAt))
    .limit(Math.min(opts.limit ?? 50, 200));
  const fm = await filesFor(rows.map((r) => r.id));
  return rows.map((r) => toReport(r, fm.get(r.id) ?? [], r.domain));
}

/** The engine's id of the open run a `joined` run was joined to, from the callback that closed it (its stored payload's `open_run`). */
export function joinedOpenRunOf(payload: Record<string, unknown> | null | undefined): { openRunId: string; expectedFinish: string | null } | null {
  // the open run (reason 'open_run'), or the run whose stored week answered the check (reason 'already_measured': `stored_week`)
  const pick = (k: string) => (payload && payload[k] && typeof payload[k] === 'object' ? (payload[k] as Record<string, unknown>) : null);
  const o = pick('open_run') ?? pick('stored_week');
  const id = o && typeof o.run_id === 'string' ? o.run_id.trim() : '';
  if (!id) return null;
  return { openRunId: id, expectedFinish: typeof o!.expected_finish === 'string' && o!.expected_finish ? o!.expected_finish : null };
}

/**
 * R-A3 (review 2026-10-23): what a `joined` run delivered. Its own callback (stage `rejected`, reason `open_run`) names the open run's
 * engine id; that run's report arrives later on its own request (a schedule's or another caller's), as an `ai_visibility` report of the
 * same website whose payload carries the same `run_id`. Found at read time, so the joined run shows the report as soon as it exists.
 */
export async function runJoinedResult(orgId: string, run: Pick<RunRow, 'id' | 'siteId' | 'status' | 'createdAt'>): Promise<JoinedRunResult | null> {
  if (run.status !== 'joined') return null;
  const own = await db.query.reports.findFirst({
    where: and(eq(schema.reports.orgId, orgId), eq(schema.reports.runId, run.id), eq(schema.reports.stage, 'rejected')),
    orderBy: desc(schema.reports.receivedAt),
  });
  const open = joinedOpenRunOf(own?.payload);
  if (!open) return null;
  const rep = run.siteId
    ? await db.query.reports.findFirst({
        where: and(
          eq(schema.reports.orgId, orgId),
          eq(schema.reports.siteId, run.siteId),
          eq(schema.reports.stage, 'ai_visibility'),
          sql`(${schema.reports.payload}->>'run_id' = ${open.openRunId} or ${schema.reports.payload}->'vis_row'->>'run_id' = ${open.openRunId})`,
        ),
        orderBy: desc(schema.reports.receivedAt),
      })
    : undefined;
  return { ...open, reportId: rep?.id ?? null, reportTitle: rep?.title ?? null, receivedAt: rep?.receivedAt?.toISOString() ?? null };
}

/**
 * FX-A (FX-L H4; second review LOGIC N1): the website's searches the app explicitly advised against, at most 200, lower case: a keyword
 * verdict (or a page run's verdict) that said AVOID. NEVER the old keyword checks' "fit 0" / navigational answers: those carry the pre-KI
 * fit mistakes KI replaces (devaicon's "open edx provider" was checked fit 0 five times from business text that never named Open edX), and
 * importing them would gate a business's own niche. Newest first; read from the app's own reports (no engine call).
 */
export const KI_AVOID_MAX = 200;
export async function kiAvoidKeywords(orgId: string, siteId: string): Promise<string[]> {
  const verdicts = await db
    .select({ keyword: sql<string>`coalesce(${schema.reports.payload}->>'keyword', '')` })
    .from(schema.reports)
    .where(and(eq(schema.reports.orgId, orgId), eq(schema.reports.siteId, siteId), eq(schema.reports.stage, 'content'), sql`upper(trim(coalesce(${schema.reports.payload}->>'verdict', ''))) = 'AVOID'`))
    .orderBy(desc(schema.reports.receivedAt))
    .limit(KI_AVOID_MAX);
  const out = new Set<string>();
  for (const r of verdicts) {
    const k = String(r.keyword ?? '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
    if (k) out.add(k);
  }
  return [...out].slice(0, KI_AVOID_MAX);
}

/** Latest report of a stage for a site, with its payload (dashboards read the rich weekly reports). */
export async function latestReport(orgId: string, siteId: string, stages: string[]): Promise<{ report: Report; payload: Record<string, unknown> } | null> {
  const row = await db.query.reports.findFirst({
    where: and(eq(schema.reports.orgId, orgId), eq(schema.reports.siteId, siteId), inArray(schema.reports.stage, stages), ...kiReportConds(null)),
    orderBy: desc(schema.reports.receivedAt),
  });
  if (!row) return null;
  const fm = await filesFor([row.id]);
  return { report: toReport(row, fm.get(row.id) ?? []), payload: row.payload };
}

/**
 * CR26 (client report 2026-11-26, INV_A A1): the newest rank report of EVERY ladder of the website. The Rank Tracker sends one report per
 * ladder in the same run, so `latestReport` kept one of them (the newest by microseconds) and the other ladders' next steps never became a
 * recommendation (devaicon's Pakistan ladder, techand's CRM ladder).
 * CR26 fix round (REVIEW_APP L4): the newest report PER LADDER, whenever it arrived within RANK_REPORT_DAYS of the newest one (a later report
 * of one ladder, or the keyword-list report, no longer hides the others' cards until the next weekly run; a ladder the tracker stopped
 * reporting falls off after two weekly cycles). Bounded: one light read of ids and ladder ids, then the payloads of at most RANK_LADDERS_MAX
 * reports.
 */
export const RANK_REPORT_DAYS = 15;
const RANK_LADDERS_MAX = 20;
export async function latestRankReports(orgId: string, siteId: string): Promise<{ report: Report; payload: Record<string, unknown> }[]> {
  const R = schema.reports;
  const where = and(eq(R.orgId, orgId), eq(R.siteId, siteId), inArray(R.stage, ['rank_tracker']), ...kiReportConds(null));
  const light = await db
    .select({ id: R.id, receivedAt: R.receivedAt, ladderId: sql<string | null>`${R.payload}->>'ladder_id'` })
    .from(R)
    .where(where)
    .orderBy(desc(R.receivedAt))
    .limit(400);
  if (!light.length) return [];
  const ms = (v: unknown) => Date.parse(String(v instanceof Date ? v.toISOString() : v));
  const newest = ms(light[0].receivedAt);
  const pick: string[] = [];
  const seen = new Set<string>();
  for (const r of light) {
    const at = ms(r.receivedAt);
    if (Number.isFinite(newest) && Number.isFinite(at) && newest - at > RANK_REPORT_DAYS * 864e5) break;
    const lid = String(r.ladderId ?? '').trim();
    if (!lid || seen.has(lid)) continue;
    seen.add(lid);
    pick.push(r.id);
    if (pick.length >= RANK_LADDERS_MAX) break;
  }
  if (!pick.length) return [];
  const rows = await db.query.reports.findMany({ where: and(eq(R.orgId, orgId), inArray(R.id, pick)), orderBy: desc(R.receivedAt) });
  return rows.map((row) => ({ report: toReport(row, []), payload: row.payload }));
}

export async function getRunOrThrow(orgId: string, runId: string): Promise<RunRow> {
  const run = await db.query.runs.findFirst({ where: and(eq(schema.runs.orgId, orgId), eq(schema.runs.id, runId)) });
  if (!run) throw notFound('Run not found');
  return run;
}
