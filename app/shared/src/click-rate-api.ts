import { z } from 'zod';
import type { ClickChange, PageState, Snippet, SnippetContext, SnippetIssue, TestResult } from './click-rate';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md S and W): the answers of the server, as the web shows them.
// Base: /api/orgs/:orgId/sites/:siteId
//   GET    /data/clicks                      viewer   ClicksAnswer (exactly { mode: 'off' } for a client while off or in shadow)
//   PATCH  /clicks/mode                      platform admin   { mode }
//   POST   /clicks/pages/:pageId/options     admin    starts the priced options run -> ClickPage
//   POST   /clicks/changes/:id/approve       admin    approveSnippetSchema -> SnippetChangeView
//   POST   /clicks/changes/:id/check         member   reads the live page now -> SnippetChangeView
//   POST   /clicks/changes/:id/dismiss       admin    -> SnippetChangeView
//   POST   /clicks/changes/:id/restore       admin    a new change with the earlier text -> SnippetChangeView

export const CLICK_RATE_MODES = ['off', 'shadow', 'on'] as const;
export type ClickRateMode = (typeof CLICK_RATE_MODES)[number];
export const clickRateModeSchema = z.object({ mode: z.enum(CLICK_RATE_MODES) });

export const CLICK_CAUSES = ['two_pages', 'other_brand', 'crowded', 'google_other_title', 'intent', 'weak_text', 'none', 'not_checked'] as const;
export type ClickCause = (typeof CLICK_CAUSES)[number];

export const SNIPPET_STATUSES = ['writing', 'proposed', 'approved', 'live', 'testing', 'done', 'dismissed', 'failed'] as const;
export type SnippetStatus = (typeof SNIPPET_STATUSES)[number];
/** a page has at most one change in one of these */
export const SNIPPET_OPEN: readonly SnippetStatus[] = ['writing', 'proposed', 'approved', 'live', 'testing'];

export interface SnippetOption extends Snippet {
  reason: string;
  recommended: boolean;
  /** warnings only: an option with an error is never offered */
  issues: SnippetIssue[];
}
export interface SnippetChangeView {
  id: string;
  url: string;
  status: SnippetStatus;
  before: Snippet;
  options: SnippetOption[];
  chosen: Snippet | null;
  approvedAt: string | null;
  /** the person's name, or e-mail without one; null for an account that is gone */
  approvedBy: string | null;
  liveAt: string | null;
  /** the live page as last read; null = not read yet */
  lastCheck: {
    at: string;
    found: 'new_text' | 'old_text' | 'other_text' | 'unread';
    title: string;
    /** the approved parts that are not on the page yet, when the title is ('description', 'h1') */
    missing?: ('description' | 'h1')[];
  } | null;
  crawledAt: string | null;
  /** the first day the result can be read; null until the test started */
  resultFrom: string | null;
  result: (TestResult & { days: number; before: { clicks: number }; after: { clicks: number } }) | null;
  restoresId: string | null;
  error: string | null;
  createdAt: string;
  /**
   * What the server checks an edited text against when it is approved (stored with the options, never read again), so the editor can run
   * checkSnippet with `before` as `current` and say the same. Only for `proposed` and only for owners and admins; else null.
   */
  check?: Omit<SnippetContext, 'current'> | null;
}
export interface ClickPage {
  id: string;
  url: string;
  title: string;
  state: PageState;
  /** what this row asks for; a `ranking` row links to the work that exists for it */
  kind: 'snippet' | 'ranking';
  mainSearch: string;
  position: number;
  /** the times shown and the clicks of the searches a title can win: not the company's own name, not other companies, places 1 to 20 */
  impressions: number;
  clicks: number;
  /** every click Google counted for the page in the period */
  allClicks: number;
  /** modelled */
  usualClicks: number;
  /** modelled, per 28 days */
  clicksToWin: number;
  cause: ClickCause;
  /** plain sentences, each with its date when it comes from a stored reading */
  evidence: string[];
  searches: { query: string; clicks: number; impressions: number; position: number }[];
  /** why nothing can be started now ("Google is still reading the last change"), null = free to act */
  hold: string | null;
  change: SnippetChangeView | null;
  /** the finished change after which people clicked this page less (a clean test), when nothing came after it: its earlier text can go back */
  wentDown?: string | null;
}
export interface ClicksData {
  mode: Exclude<ClickRateMode, 'off'>;
  /** why there is no reading: '' when there is one */
  empty: '' | 'not_connected' | 'expired' | 'first_reading' | 'no_data';
  period: { start: string; end: string } | null;
  previous: { start: string; end: string } | null;
  fetchedAt: string | null;
  /** the last reading failed and an older one is shown */
  stale: boolean;
  /** the last reading failed because Google no longer lets us read the website: a person has to connect it again */
  accessLost?: boolean;
  change: ClickChange | null;
  /** clicks Google reports without naming the search, 0-1 */
  hiddenShare: number | null;
  /** impressions on page 3 and deeper, 0-1 */
  deepShare: number | null;
  /** times shown (impressions) in the current period, counted and never called lost clicks; aiAnswers null = Google did not tell us */
  notWinnable: { prompts: number; otherBrand: number; aiAnswers: number | null };
  pages: ClickPage[];
  finished: SnippetChangeView[];
  /** all clean finished changes judged as one; null with fewer than two */
  together: (TestResult & { pages: number }) | null;
  optionsCredits: number;
  /** false for viewers and members */
  canApprove: boolean;
}
/** GET /data/clicks: nothing else is said while it is off, or in shadow to anyone but our team */
export type ClicksAnswer = { mode: 'off' } | ClicksData;

/**
 * What a page asks of the person now, null = nothing. The ONE count behind the tab, Recommendations and Needs you: `options` = ask for a new
 * title, `undo` = its last new title went down, `approve` = options wait for a decision, `publish` = the approved text, or a part of it, is not
 * on the page yet. Ranking rows link to work that has its own cards, a page on hold asks for nothing.
 */
export type ClickStage = 'options' | 'undo' | 'approve' | 'publish';
/** The new title is live, Google has not read it yet, and other approved parts are missing: they can still be added before the test starts. */
export const partsMissing = (c: Pick<SnippetChangeView, 'status' | 'lastCheck'> | null | undefined): ('description' | 'h1')[] => (c?.status === 'live' && c.lastCheck?.found === 'new_text' ? (c.lastCheck.missing ?? []) : []);
/** What the title of this change is to the reader: the earlier one comes back, or only the other parts are new. */
export const titleWord = (c: Pick<SnippetChangeView, 'restoresId' | 'chosen' | 'before'>): 'new title' | 'earlier title' | 'title' =>
  c.restoresId ? 'earlier title' : c.chosen && c.chosen.title.trim() === c.before.title.trim() ? 'title' : 'new title';
export function clickStage(p: Pick<ClickPage, 'kind' | 'hold' | 'change' | 'wentDown'>): ClickStage | null {
  if (p.change?.status === 'proposed') return p.hold && !p.change.restoresId ? null : 'approve';
  if (p.change?.status === 'approved' || partsMissing(p.change).length) return 'publish';
  if (p.change && SNIPPET_OPEN.includes(p.change.status)) return null;
  return p.kind === 'snippet' && !p.hold ? (p.wentDown ? 'undo' : 'options') : null;
}

const line = (max: number) => z.string().trim().max(max).refine((s) => !/[<>]/.test(s), 'Plain text only');
export const approveSnippetSchema = z.object({ title: line(200).min(1), description: line(400).min(1), h1: line(200).default('') });
export type ApproveSnippet = z.infer<typeof approveSnippetSchema>;
