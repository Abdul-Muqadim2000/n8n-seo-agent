import { and, desc, eq, isNotNull, ne } from 'drizzle-orm';
import { cleanDomain, impactFromClicks, pageKey, partsMissing, readableDate, titleWord, type NeedsYouItem, type Recommendation, type ScoreInput } from '@seo/shared';
import { config } from '../config';
import { db, schema } from '../db';
import type { SiteRow } from '../db/schema';
import { clickRateModeOf, clickWork, type ClickAction, type ClickWork } from './clickRate';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S9): the pages that ask for a new title, as cards in Recommendations, in Needs you and in the
// weekly digest. All of them are made from the same list as the tab (clickRate.ts clickWork), so their numbers are the tab's numbers.

const TAB = 'search?tab=clicks';
/** the tab, open at this page */
const tabAt = (p: { id: string }) => `${TAB}&page=${encodeURIComponent(p.id)}`;
const count = (n: number) => Math.round(n).toLocaleString('en-US');
const clicks = (n: number) => `${count(n)} ${Math.round(n) === 1 ? 'click' : 'clicks'}`;
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
/** the card id of a page: one card, whatever it asks for now */
export const clickCardId = (url: string) => `click:${pageKey(url)}`;

const wordsOf = ({ stage, page: p }: ClickAction): { title: string; detail: string; label: string } => {
  const c = p.change;
  const missing = partsMissing(c).map((m) => (m === 'h1' ? 'main heading' : 'description')).join(' and ');
  if (missing) return { title: `Add the approved ${missing} to ${short(p.url)}`, label: 'See the text to use', detail: `The ${titleWord(c!)} is on the page, the approved ${missing} not yet. Add it before Google reads the page again, then let us check.` };
  if (stage === 'undo')
    return { title: `Put the earlier title of ${short(p.url)} back`, label: 'See the page', detail: 'People clicked this page less often after its last new title, compared with your pages that did not change. The earlier text is kept here and costs nothing to put back.' };
  // the look at the moment of the approval finds the earlier title: that is not news
  const seen = c?.lastCheck && c.lastCheck.found !== 'unread' && c.lastCheck.at !== c.approvedAt ? c.lastCheck : null;
  if (stage === 'publish')
    return { title: `Put the ${c!.restoresId ? 'earlier title back' : 'new title'} on ${short(p.url)}`, label: 'See the text to use', detail: `You approved "${c!.chosen!.title}". ${seen ? `On ${readableDate(seen.at)} the page still had another title. ` : ''}Change it on your website, then let us check the page.` };
  if (stage === 'approve')
    return c!.restoresId
      ? { title: `Approve the earlier title of ${short(p.url)}`, label: 'Read it', detail: 'You asked for the earlier text of this page. Approve it, then put it back on your website.' }
      : { title: `Choose a new title for ${short(p.url)}`, label: 'Read the options', detail: `${c!.options.length === 1 ? 'One option is' : `${c!.options.length} options are`} ready. Choose one, or change the words first. Nothing changes on your website until you put it there.` };
  return { title: `Get a new title for ${short(p.url)}`, label: 'See the page', detail: `The searches a title can win brought it ${clicks(p.clicks)} in 28 days${p.allClicks > p.clicks ? ` (${clicks(p.allClicks)} from Google in all)` : ''}. Pages at the same places usually earn about ${count(p.usualClicks)}. A clearer title and description can win some of them.` };
};

export function clickRecommendations(work: ClickWork | null | undefined): { rec: Recommendation; score: ScoreInput }[] {
  return (work?.actions ?? []).map((a) => {
    const { title, detail, label } = wordsOf(a);
    const p = a.page;
    return {
      rec: {
        id: clickCardId(p.url), category: 'search', priority: 'medium', title, detail,
        evidence: `searches a title can win: place ${p.position} · shown ${count(p.impressions)} times · ${clicks(p.clicks)} in 28 days`,
        action: { label, page: tabAt(p) },
      },
      score: {
        impact: impactFromClicks((p.clicksToWin * 30) / 28), confidence: 'modelled', effort: a.stage === 'options' ? 'hour' : 'minutes',
        basis: `about ${count(p.clicksToWin)} more clicks in 28 days if the page earned what its places usually earn (an estimate)`,
      },
    };
  });
}

/** Only what waits for the person: options to choose from, and an approved text that is not on the page. */
export function clickNeedsYou(work: ClickWork | null | undefined): NeedsYouItem[] {
  return (work?.actions ?? []).flatMap((a): NeedsYouItem[] => {
    if (a.stage === 'options' || a.stage === 'undo') return [];
    const { title, detail, label } = wordsOf(a);
    const c = a.page.change!.chosen;
    return [{
      id: clickCardId(a.page.url), kind: a.stage === 'approve' ? 'click_approve' : 'click_publish', severity: 'info', title, detail, action: { label, page: tabAt(a.page) },
      ...(a.stage === 'publish' ? { guideVars: { pageUrl: a.page.url, newTitle: c!.title, newDescription: c!.description } } : {}),
    }];
  });
}

/** The weekly digest: one line per website with options waiting for a decision. Empty for a company with no website that is on. */
export async function clickDecisionBlock(orgId: string): Promise<{ site: string; title: string; detail: string; url: string }[]> {
  const sites = await db.select().from(schema.sites).where(and(eq(schema.sites.orgId, orgId), eq(schema.sites.clickRateMode, 'on'), isNotNull(schema.sites.verifiedAt), ne(schema.sites.trackingStatus, 'paused')));
  const out: { site: string; title: string; detail: string; url: string }[] = [];
  for (const site of sites.slice(0, 20)) {
    const waiting = ((await clickWork(site).catch(() => null))?.actions ?? []).filter((a) => a.stage === 'approve');
    if (waiting.length)
      out.push({
        site: cleanDomain(site.domain), title: waiting.length === 1 ? 'New title waits for you' : `New titles for ${waiting.length} pages wait for you`,
        detail: `${waiting.slice(0, 3).map((a) => short(a.page.url)).join(', ')}${waiting.length > 3 ? ` and ${waiting.length - 3} more` : ''}. Nothing changes until you choose.`,
        url: `${config.appUrl}/o/${orgId}/sites/${site.id}/${TAB}`,
      });
  }
  return out;
}

/** The monthly summary's rows: titles seen live on their page, and what became of them. Undefined: the website is not on, or none. */
export async function clickTitlesForSummary(site: SiteRow) {
  if (clickRateModeOf(site) !== 'on') return undefined;
  const C = schema.snippetChanges;
  const rows = await db.select().from(C).where(and(eq(C.orgId, site.orgId), eq(C.siteId, site.id), isNotNull(C.liveAt))).orderBy(desc(C.liveAt)).limit(300);
  return rows.length
    ? rows.map((c) => ({ url: c.url, title: c.chosen?.title ?? '', liveAt: c.liveAt!.toISOString(), doneAt: c.status === 'done' ? c.updatedAt.toISOString() : '', verdict: c.verdict, clean: c.clean === true }))
    : undefined;
}

/**
 * Page Watch says "The title changed to X". When X is the text this company approved here, the alert says that it was expected. One read,
 * and only for a website that is on; what the alert found stays in it.
 */
export async function expectedTitles<T extends { id: string; subject: string; summary: string }>(site: SiteRow, alerts: T[]): Promise<T[]> {
  const about = (a: T) => /:title_changed:/.test(a.id) || /^title changed/i.test(a.subject);
  if (clickRateModeOf(site) !== 'on' || !alerts.some(about)) return alerts;
  const C = schema.snippetChanges;
  const rows = await db.select({ url: C.url, chosen: C.chosen, approvedAt: C.approvedAt }).from(C).where(and(eq(C.orgId, site.orgId), eq(C.siteId, site.id), isNotNull(C.approvedAt))).orderBy(desc(C.approvedAt)).limit(300);
  return alerts.map((a) => {
    const hit = about(a) && rows.find((r) => r.chosen?.title && a.summary.includes(`changed to "${r.chosen.title}"`) && `${a.subject} ${a.summary}`.toLowerCase().includes(short(r.url).toLowerCase()));
    return hit ? { ...a, expected: true, summary: `Expected: you approved this title on ${readableDate(hit.approvedAt!.toISOString())}. ${a.summary}` } : a;
  });
}
