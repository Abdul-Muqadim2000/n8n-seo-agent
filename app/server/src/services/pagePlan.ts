// CR23 (techand.ai, 2026-11-23, PLAN.md D3): the server's guarantee for every keyword page run on a website. Whatever the caller sent (the
// ladder's Write now, Coming up, a typed keyword, an AI question, the API or MCP), the run carries the ONE page plan (shared/src/page-plan.ts,
// the engine's SP kit): improve <page> at its own address, or a new page at its planned address, or a separate page the person chose on
// purpose (acknowledged). The rows are the engine's own (ladder rows of every status, the content log, the page inventory); the ladder rows
// are required: when they cannot be read the run is refused with 503 before anything is charged (a run that cannot know whether a ladder
// plans its search would risk a second page for it).
import {
  resolvePagePlan,
  type ContentLogRow,
  type LadderRow,
  type LadderSettingsRow,
  type PagePlanInput,
  type PagePlanSources,
  type ResolvedPagePlan,
  type SitePageRow,
} from '@seo/shared';
import { n8nSiteId } from '@seo/shared';
import type { SiteRow } from '../db/schema';
import { HttpError } from '../lib/errors';
import { rows as n8nRows, siteRows } from '../n8n/client';

export const LADDERS_UNREADABLE =
  'We could not read your keyword ladders just now, so we cannot tell which page this run should write. Nothing was charged: try again in a minute.';

/** the rows the plan reads; `ladders` failing is fatal (503), the content log and the inventory degrade to [] (the engine decides again) */
export interface PagePlanReaders {
  ladders: () => Promise<LadderRow[]>;
  logs: () => Promise<ContentLogRow[]>;
  pages: () => Promise<SitePageRow[]>;
  settings: () => Promise<LadderSettingsRow[]>;
}

export const engineReaders = (domain: string): PagePlanReaders => ({
  ladders: () => siteRows<LadderRow>('ladders', domain, { max: 2000, fresh: true }),
  logs: () => siteRows<ContentLogRow>('contentLog', domain, { sortBy: 'started_at:desc', max: 1000 }),
  pages: () => n8nRows<SitePageRow>('pages', { filters: [{ columnName: 'site_id', condition: 'eq', value: n8nSiteId(domain) }], max: 3000 }),
  settings: () => siteRows<LadderSettingsRow>('ladderSettings', domain, { max: 500 }),
});

/** The website's rows for the plan. Throws 503 when the ladder rows cannot be read. */
export async function pagePlanSources(read: PagePlanReaders): Promise<PagePlanSources> {
  const [ladders, logs, pages, settings] = await Promise.all([
    read.ladders().catch(() => null),
    read.logs().catch(() => [] as ContentLogRow[]),
    read.pages().catch(() => [] as SitePageRow[]),
    read.settings().catch(() => [] as LadderSettingsRow[]),
  ]);
  if (!ladders) throw new HttpError(503, LADDERS_UNREADABLE, 'ladders_unreadable');
  const inactive = new Set(settings.filter((s) => ['archived', 'deleted'].includes(String(s.status ?? '').trim().toLowerCase())).map((s) => String(s.ladder_id)));
  return { ladders, logs, pages, inactive };
}

/** Is this run a page run the plan applies to (a keyword run on a website that writes a page)? */
export const isPagePlanRun = (site: Pick<SiteRow, 'domain'> | null, input: { mode: string; receiveContent?: boolean }): boolean =>
  !!site && input.mode === 'keyword' && input.receiveContent !== false;

/** The plan for one page run, read and resolved. `now` for tests. */
export async function sitePagePlan<T extends PagePlanInput>(
  site: Pick<SiteRow, 'domain' | 'country'>,
  input: T,
  read: PagePlanReaders = engineReaders(site.domain),
  now = Date.now(),
): Promise<ResolvedPagePlan<T> & { src: PagePlanSources }> {
  const src = await pagePlanSources(read);
  // the site's own form of its address (www or not), from a page it has; else the bare domain
  const seen = [...src.pages.map((p) => String(p.url ?? '')), ...src.logs.map((l) => String(l.published_url ?? ''))].find((u) => /^https?:\/\/[^/]+/i.test(u)) ?? '';
  const home = (seen.match(/^https?:\/\/[^/?#]+/i) ?? [`https://${site.domain}`])[0];
  // review M1: the run's own market (the form's country), else the website's
  const market = String((input as { country?: unknown }).country ?? '') || String(site.country ?? '');
  return { ...resolvePagePlan(input, { ...src, domain: site.domain, market, home, now }), src: { ...src, domain: site.domain } };
}
