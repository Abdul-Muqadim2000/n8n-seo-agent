// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"; PLAN D7): the data of a ladder's "Ways forward" panel. The rules are
// shared and pure (app/shared/src/ladder-ways.ts); this module only reads what they need: the website's ladder rows, content log, page
// inventory and AI questions (every search the website already has), its keyword research (KI, current run, only when the website is On and
// the kill switch is off), the ladder's own plan, the fit gate's context, when the main page was last published or improved, and the weekly
// rank check's own proposal for a stuck ladder (G32 `replan`, which the app never read before).

import { and, desc, eq, sql } from 'drizzle-orm';
import {
  COUNTRIES,
  ladderCandidates,
  n8nSiteId,
  newRungAddress,
  sameSearchIn,
  SP,
  waysForwardOf,
  type AiTargetRow,
  type CandidateKi,
  type ContentLogRow,
  type FitContext,
  type LadderDetail,
  type LadderRow,
  type LadderWaysForward,
  type SitePageRow,
} from '@seo/shared';
import { db, schema } from '../db';
import type { OrgRow, SiteRow } from '../db/schema';
import { rows as n8nRows, siteRows } from '../n8n/client';
import { competitorsOf, servicesOf, type CadenceSiteRow } from './cadence';
import { kiData, kiMarketFor, kiState } from './kiData';
import { settleIndexFacts } from './settleInputs';
import type { PlanInfo } from './ladders';
import { openReplanRun } from './ladderReplan';

const S = (v: unknown) => (v == null ? '' : String(v).trim());
const isoOf = (c: unknown) => COUNTRIES.find((x) => x.name.toLowerCase() === S(c).toLowerCase() || x.iso === S(c).toUpperCase())?.iso ?? '';

/** The website's current keyword research rows as candidates (On and not killed only; [] otherwise). */
export async function kiCandidates(site: SiteRow): Promise<CandidateKi[]> {
  const st = await kiState(site, null).catch(() => null);
  if (!st || st.mode !== 'on' || st.killed) return [];
  const data = await kiData(site);
  const m = kiMarketFor(data, undefined);
  return data.keywords
    .filter((k) => !m || k.market === m)
    .map((k) => ({ keyword: k.keyword, gate: k.gate, verdict: k.verdict, stage: k.stage, isHead: k.isHead, volume: k.volume, kd: k.kd, pageAction: k.pageAction, pageUrl: k.pageUrl, market: k.market }));
}

/** The keyword research's row for one search (its stage and its page action), for "Add to this ladder"; null when there is none. */
export async function candidateKiOf(site: SiteRow, keyword: string): Promise<CandidateKi | null> {
  const iso = isoOf(site.country);
  return (await kiCandidates(site)).find((k) => sameSearchIn(k.keyword, keyword, iso)) ?? null;
}

/** The weekly rank check's re-plan proposal for this ladder (its latest report), when it made one. */
async function trackerProposal(org: OrgRow, site: SiteRow, ladderId: string): Promise<LadderWaysForward['proposal']> {
  const R = schema.reports;
  const row = (
    await db
      .select({ replan: sql<unknown>`${R.payload}->'replan'` })
      .from(R)
      .where(and(eq(R.orgId, org.id), eq(R.siteId, site.id), eq(R.stage, 'rank_tracker'), sql`${R.payload}->>'ladder_id' = ${ladderId}`))
      .orderBy(desc(R.receivedAt))
      .limit(1)
      .catch(() => [] as { replan: unknown }[])
  )[0];
  const rp = (row?.replan ?? null) as { stuck?: unknown; headline?: unknown; reason?: unknown; options?: unknown } | null;
  if (!rp || rp.stuck !== true || !Array.isArray(rp.options) || !rp.options.length) return null;
  return {
    headline: S(rp.headline),
    reason: S(rp.reason),
    options: (rp.options as Record<string, unknown>[]).slice(0, 4).map((o) => ({ action: S(o.action), title: S(o.title), detail: S(o.detail) })),
  };
}

/** The ways forward of one ladder (null unless it has no pages left or is stuck). Reads are cached; a failed read leaves that part out. */
export async function ladderWaysForward(org: OrgRow, site: SiteRow, d: LadderDetail, plans: readonly PlanInfo[]): Promise<LadderWaysForward | null> {
  if (d.status !== 'no_pages_left' && d.status !== 'stuck') return null;
  const dom = site.domain;
  const [ladders, logs, pages, aiTargets, engineSite, mons, ki, proposal] = await Promise.all([
    siteRows<LadderRow>('ladders', dom, { max: 1000 }).catch(() => [] as LadderRow[]),
    siteRows<ContentLogRow>('contentLog', dom, { sortBy: 'started_at:desc', max: 1000 }).catch(() => [] as ContentLogRow[]),
    n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(dom) }], max: 3000 }).catch(() => [] as SitePageRow[]),
    siteRows<AiTargetRow>('aiTargets', dom, { max: 100 }).catch(() => [] as AiTargetRow[]),
    siteRows<CadenceSiteRow>('sites', dom, { max: 3 }).then((r) => r[0] ?? null).catch(() => null),
    siteRows<Record<string, unknown>>('monitors', dom, { max: 3 }).catch(() => [] as Record<string, unknown>[]),
    kiCandidates(site).catch(() => [] as CandidateKi[]),
    trackerProposal(org, site, d.id).catch(() => null),
  ]);
  const iso = isoOf(site.country) || isoOf(d.country);
  const services = servicesOf(engineSite, site.services);
  const heads = [...new Set(ladders.map((r) => S(r.head_keyword)).filter(Boolean))];
  const fit: FitContext = {
    own_domain: dom,
    competitors: competitorsOf(engineSite, (mons[0] ?? null) as Parameters<typeof competitorsOf>[1], site.competitors),
    protect: [...heads, ...services],
    topics: [...new Set([...heads, ...ladders.map((r) => S(r.keyword)), ...services].filter(Boolean))],
    topic_label: 'what this website sells and the keywords you chose',
    market: iso || undefined,
  };
  // every search the website already has a page or a plan for: ladder rows of any ladder in any state (a left-out page is never suggested
  // again), our pages, the AI questions it writes pages for
  const taken = [...ladders.map((r) => S(r.keyword)), ...logs.filter((l) => S(l.status) !== 'failed').map((l) => S(l.keyword)), ...aiTargets.map((t) => S((t as { keyword?: unknown }).keyword))];
  const plan = plans.filter((p) => p.ladderId === d.id).flatMap((p) => p.keywords);
  const candidates = ladderCandidates({
    head: d.head,
    market: iso,
    taken,
    ki,
    plan,
    fit,
    address: (keyword, pageType, k) => newRungAddress({ domain: dom, keyword, pageType, ladders, logs, pages, ki: k, market: iso }),
  });
  const main = d.pages.find((p) => p.rung >= 4);
  const changed = main
    ? logs
        .filter((l) => sameSearchIn(S(l.keyword), main.keyword, iso) && S(l.published_at))
        .map((l) => S(l.published_at))
        .sort()
        .pop() ?? ''
    : '';
  // CR23 fix round (REVIEW_APP M4): the main page is the page the one consolidation keeps for its search (never an address a merge step redirects)
  const consolidation = SP.consolidation({ pages: pages as unknown as Record<string, unknown>[], logs: logs as unknown as Record<string, unknown>[], ladders: ladders as unknown as Record<string, unknown>[], market: iso });
  // CR26 fix round (REVIEW_APP H1): the settle rule gets what the engine reads: every content-log row, the ladder rows and Index coverage's
  // facts (the bounded read shared with the Pipeline; late = the 28-day floor for this load)
  const indexRows = await settleIndexFacts(dom, logs, ladders).catch(() => null);
  const wf = waysForwardOf({ ladder: { status: d.status, head: d.head, country: d.country, pages: d.pages }, candidates, mainChangedAt: changed || main?.publishedAt || '', proposal, consolidation, settle: { logs: logs as unknown as object[], ladders: ladders as unknown as object[], index_rows: indexRows ?? [] } });   // CR26: SP.settle by the main page's address
  // CR23-R2: a re-plan still going is shown (not offered a second time); the old ladder stays as it is until its plan is saved
  const open = wf ? await openReplanRun(org.id, site.id, d.id).catch(() => null) : null;
  return wf && open ? { ...wf, replanRunId: open.id } : wf;
}
