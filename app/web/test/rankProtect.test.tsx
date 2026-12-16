import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Me, Org, RankStateView } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { RankProtectModeCard, RankProtectModeEditor } from '@/components/site/RankProtectModeCard';
import { ApiRequestError, CONFIRM_CANCELLED_TEXT } from '@/lib/api';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { qk } from '@/lib/queries';
import {
  baselineSourceText,
  cardPromiseText,
  fallTitleOf,
  backUpHint,
  holdLineOf,
  holdReasonText,
  lookAfterThinText,
  refreshSuggestedText,
  howWeKnowLines,
  plannedRefreshesOf,
  plannedStartText,
  lookAfterLastText,
  lookAfterWhyText,
  plannedRefreshText,
  rankChoiceText,
  rankSeenText,
  headStateOf,
  lookAfterErrorText,
  lookAfterOffer,
  NOT_EARNED_TEXT,
  orderedChoices,
  RANK_CHIPS,
  rankChipOf,
  rankDecisionErrorText,
  rankEventText,
  rankProtectVisible,
  whatWeDidOf,
  type RankStatesResponse,
} from '@/lib/rank-protect';
import { ThemeProvider } from '@/lib/theme';
import { LookAfterPlanned } from '@/pages/site/_components/pipeline/coming-up';
import { groupRankViews, LadderRankProtection, LookAfterControl, RankDecisionCard, RankingsProtection, RankingsProtectionList, RankSearchRow, RankStateOfKeyword, WhatWeDid } from '@/pages/site/_components/rank-protect';
import { text } from './renderReport';

// RANK PROTECTION A3 (2026-12-16, CONTRACTS C7, C9, C10): the chips, the decision card's choices and refusals in plain words, Look after's
// visibility rules, the admin-only switch, and nothing at all when rank protection is off (or a trial) for the client.

const org = { id: 'org-1', name: 'Nova Works', slug: 'nova', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'novaand-demo.com', verifiedAt: '2026-11-01T00:00:00Z', country: 'United Arab Emirates' };
const meOf = (platformAdmin: boolean) => ({ user: { id: 'u1', email: 'o@novaand-demo.com', name: 'Owner' }, orgs: [], platformAdmin }) as unknown as Me;

type Opts = { role?: 'owner' | 'admin' | 'member' | 'viewer'; platformAdmin?: boolean; rank?: RankStatesResponse };
const wrap = (node: ReactNode, o: Opts = {}) => text(html(node, o));
function html(node: ReactNode, o: Opts = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (o.rank) qc.setQueryData(qk.siteData(site.id, 'rank-states'), o.rank);
  const role = o.role ?? 'owner';
  return (
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter>
                <OrgContext.Provider value={{ me: meOf(!!o.platformAdmin), org, role, sites: [], can: makeCan(role) }}>
                  <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
                </OrgContext.Provider>
              </MemoryRouter>
            </GuideProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    )
  );
}

const view = (over: Partial<RankStateView> = {}): RankStateView => ({
  key: 'site_x|ms 365 erp|2784',
  keyword: 'ms 365 erp',
  locationCode: 2784,
  ladderId: 'lad_a',
  rung: 4,
  state: 'slipping',
  stateSince: '2026-12-01',
  holdReason: '',
  episode: 'ep20261201',
  earned: true,
  displaced: false,
  baseline: 4,
  sitePosition: 18,
  targetPosition: 18,
  targetUrl: 'https://novaand-demo.com/ms-365-erp',
  holderUrl: '',
  siteUrl: 'https://novaand-demo.com/ms-365-erp',
  google: { position: 17, impressions: 120, days: 14, prevPosition: 5, prevImpressions: 480 },
  diagnosis: 'D7',
  diagnosisSure: 'sure',
  cause: { publishedAt: '', updateStart: '', updateEnd: '', firstBadAt: '' },
  choices: ['leave', 'refresh', 'replan', 'stop', 'snooze'],
  suggested: 'refresh',
  refreshWait: null,
  lookAfterWhy: 'cap_month',
  incident: '',
  tier: 2,
  action: '',
  actionAt: '',
  outcome: '',
  outcomeAt: '',
  events: [],
  basis: { clean_n: 3 },
  howWeKnow: "3 of our checks of Google's results and Google's own figures agree (about #17 in Search Console over the last 2 weeks, 120 impressions).",
  decision: null,
  needsDecision: true,
  waitUntil: null,
  refreshFailed: null,
  planned: null,
  snapshot: null,
  updatedAt: '2026-12-15T00:00:00Z',
  ...over,
});
const on = (states: RankStateView[], over: Partial<RankStatesResponse> = {}): RankStatesResponse => ({ mode: 'on', killed: false, unread: false, states, refreshCredits: 42, lookAfter: [], ...over });
const BANNED = /[—–‘’“”…]|\.\.\.|\b(D\d|seo_|engine|n8n|dataforseo|episode|look_after|cap_month|slipping|holding|lost)\b/;

describe('chips: one plain word per state', () => {
  it('maps every state to its client chip, unknown to Holding', () => {
    const labels = Object.fromEntries(['new', 'climbing', 'holding', 'won', 'watch', 'volatile', 'slipping', 'lost', 'recovering', 'parked', 'nonsense'].map((s) => [s, rankChipOf({ state: s, outcome: '', outcomeAt: '', decision: null }).label]));
    expect(labels).toEqual({
      new: 'New page', climbing: 'Climbing', holding: 'Holding', won: 'Top 3', watch: 'Unsettled', volatile: 'Unsettled', slipping: 'Slipping', lost: 'No longer found',
      recovering: 'Being watched after a change', parked: 'Resting', nonsense: 'Holding',
    });
    for (const c of Object.values(RANK_CHIPS)) expect(`${c.label} ${c.hint}`).not.toMatch(BANNED);
  });
  it('a judged refresh reads Back up / Not back yet for 8 weeks; a refresh not live yet says so', () => {
    const NOW = Date.parse('2026-12-16T00:00:00Z');
    expect(rankChipOf({ state: 'holding', outcome: 'back_up', outcomeAt: '2026-12-01', decision: null }, NOW).label).toBe('Back up');
    expect(rankChipOf({ state: 'lost', outcome: 'not_back', outcomeAt: '2026-12-01', decision: null }, NOW).label).toBe('Not back yet');
    expect(rankChipOf({ state: 'holding', outcome: 'back_up', outcomeAt: '2026-08-01', decision: null }, NOW).label).toBe('Holding');
    const refresh = { choice: 'refresh', until: '', by: 'client', at: '2026-12-10', requestId: 'r1', credits: 42 };
    expect(rankChipOf({ state: 'slipping', outcome: '', outcomeAt: '', decision: refresh }, NOW).label).toBe('Refresh started, not live yet');
  });
  it('the card title never claims a page is gone', () => {
    expect(fallTitleOf(view())).toBe('"ms 365 erp" fell from about #4 to about #18');
    expect(fallTitleOf(view({ state: 'lost', sitePosition: 0 }))).toBe('"ms 365 erp" is no longer found on Google (it was about #4)');
  });
});

// the first render of a test file loads the whole component tree (cold in a container): room for it
describe('the decision card', { timeout: 60_000 }, () => {
  it('puts the suggested choice first, then the engine order', () => {
    expect(orderedChoices(view())).toEqual(['refresh', 'leave', 'replan', 'stop', 'snooze']);
    expect(orderedChoices(view({ suggested: null }))).toEqual(['leave', 'refresh', 'replan', 'stop', 'snooze']);
    expect(orderedChoices(view({ suggested: 'remind' }))).toEqual(['leave', 'refresh', 'replan', 'stop', 'snooze']);
  });
  it('a member sees the choices with our suggestion, the refresh credits, how we know and what we see', () => {
    const t = wrap(<RankDecisionCard view={view()} refreshCredits={42} />, { role: 'member' });
    expect(t).toContain('"ms 365 erp" fell from about #4 to about #18');
    expect(t).toContain('Nothing on your page is rewritten until you choose what to do.');
    expect(t).toContain('Other websites\' pages moved above yours in our checks.');
    expect(t.indexOf('Refresh the page')).toBeLessThan(t.indexOf('Leave it for now'));
    expect(t).toContain('Our suggestion');
    expect(t).toContain('Quoted at 42 credits');
    expect(t).toContain('How we know');
    expect(t).toContain('Stop working on this search');
    expect(t).not.toMatch(BANNED);
  });
  it('a refresh that must wait says until when and cannot be picked', () => {
    // RP fix-app4: the engine dates an update wait only once the update has ended (RST.freeze until_actions): so it says ended, not "rolling out"
    const h = html(<RankDecisionCard view={view({ suggested: null, refreshWait: { blocked: 'update', until: '2099-12-29T00:00:00Z' } })} refreshCredits={42} />, { role: 'member' });
    expect(text(h)).toMatch(/Google's update ended, and rankings are still settling after it, so a refresh now could not be judged\. You can choose it after/);
    expect(text(h)).not.toContain('rolling out');
    const r = html(<RankDecisionCard view={view({ suggested: null, refreshWait: { blocked: 'update', until: '' } })} refreshCredits={42} />, { role: 'member' });
    expect(text(r)).toContain('Google is rolling out an update, so a refresh now could not be judged. You can choose it once the update ends.');
    expect(h).toMatch(/<button[^>]*role="radio"[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Refresh the page/s);
  });
  it('a viewer reads the choices but cannot choose', () => {
    const h = html(<RankDecisionCard view={view()} refreshCredits={42} />, { role: 'viewer' });
    expect(text(h)).toContain('A member of your team chooses what to do.');
    expect(h).not.toContain('role="radio"');
  });
  it('a page problem asks for the fix first and offers no rewrite', () => {
    const t = wrap(<RankDecisionCard view={view({ diagnosis: 'D1', choices: ['snooze'], suggested: null })} refreshCredits={42} />, { role: 'member' });
    expect(t).toContain('Fixing that comes first; rewriting the page would not help.');
    expect(t).toContain('Open Steps on your website');
    expect(t).not.toContain('Refresh the page');
  });
});

describe('refusals in plain sentences', () => {
  const err = (status: number, code: string, msg = 'server text') => new ApiRequestError(status, msg, {}, code);
  it('maps every answer of the decision route', () => {
    const v = view({ refreshWait: { blocked: 'settle', until: '2026-12-29' } });
    const cases: [ApiRequestError, RegExp][] = [
      [err(409, 'episode_changed'), /has changed since the page was opened\. Reload/],
      [err(409, 'choice_not_offered'), /not offered for this search any more/],
      [err(409, 'already_refreshed'), /already started for this fall/],
      [err(409, 'refresh_waits'), /still reading it\. You can choose a refresh after 2026-12-29/],
      [err(409, 'rank_protect_off'), /not switched on for this website/],
      [err(503, 'states_unread'), /could not read your searches just now/],
      [err(400, 'bad_until'), /within the next 60 days/],
      [err(402, 'credits', 'Not enough credits: 42 needed, 10 left.'), /Not enough credits: 42 needed, 10 left\./],
      [err(404, 'not_found'), /could not find this search any more/],
    ];
    for (const [e, re] of cases) expect(rankDecisionErrorText(e, v), e.code).toMatch(re);
    expect(rankDecisionErrorText(new ApiRequestError(409, CONFIRM_CANCELLED_TEXT, {}, 'confirm_needed'), v)).toBe(CONFIRM_CANCELLED_TEXT);
    for (const [e] of cases) expect(rankDecisionErrorText(e, v)).not.toMatch(/episode_changed|choice_not_offered|refresh_waits|states_unread/);
  });
  it('maps the Look-after answers', () => {
    expect(lookAfterErrorText(err(409, 'not_earned'))).toBe(NOT_EARNED_TEXT);
    expect(lookAfterErrorText(err(409, 'rank_protect_off'))).toMatch(/not switched on for this website yet/);
  });
});

describe('what we did and the log', () => {
  it('says who chose what and when', () => {
    expect(whatWeDidOf(view({ decision: { choice: 'leave', until: '', by: 'client', at: '2026-12-12T10:00:00Z', requestId: '', credits: null } }))?.text).toBe('You left it for now on 2026-12-12.');
    expect(whatWeDidOf(view({ decision: { choice: 'refresh', until: '', by: 'look_after', at: '2026-12-12T10:00:00Z', requestId: 'r1', credits: 42 } }))?.text).toBe('Look after started a refresh of the page on 2026-12-12.');
    expect(whatWeDidOf(view({ decision: { choice: 'snooze', until: '2026-12-26T10:00:00Z', by: 'client', at: '2026-12-12T10:00:00Z', requestId: '', credits: null } }))?.text).toBe('You asked to be reminded on 2026-12-12. We ask again on 2026-12-26.');
    expect(whatWeDidOf(view())).toBeNull();
  });
  it('reads the engine events in plain words', () => {
    expect(rankEventText({ kind: 'state', from: 'holding', to: 'slipping' })).toBe('Now Slipping (was Holding).');
    expect(rankEventText({ kind: 'decision', by: 'look_after', choice: 'refresh' })).toBe('Look after chose: refresh the page.');
    expect(rankEventText({ kind: 'outcome', outcome: 'back_up' })).toBe('Back within the range it held after the refresh.');
    expect(rankEventText({ kind: 'mystery' })).toBe('');
  });
});

describe('Look after this ladder', () => {
  const entry = { ladderId: 'lad_a', on: false, cap: null, since: '', paused: false };
  it('offered only when on and the main keyword earned a top-10 place; on or paused always shows the switch', () => {
    expect(lookAfterOffer({ mode: 'off', head: view(), entry })).toEqual({ kind: 'none' });
    expect(lookAfterOffer({ mode: 'on', head: null, entry })).toEqual({ kind: 'none' });
    expect(lookAfterOffer({ mode: 'on', head: view({ baseline: 4 }), entry })).toEqual({ kind: 'switch', on: false, cap: 1, paused: false });
    expect(lookAfterOffer({ mode: 'on', head: view({ baseline: 14 }), entry })).toEqual({ kind: 'reason', text: NOT_EARNED_TEXT });
    expect(lookAfterOffer({ mode: 'on', head: view({ earned: false }), entry })).toEqual({ kind: 'reason', text: NOT_EARNED_TEXT });
    expect(lookAfterOffer({ mode: 'on', head: view({ baseline: 14 }), entry: { ...entry, on: true, cap: 2 } })).toEqual({ kind: 'switch', on: true, cap: 2, paused: false });
    expect(lookAfterOffer({ mode: 'on', head: view(), entry: { ...entry, paused: true } })).toMatchObject({ kind: 'switch', on: false, paused: true });
  });
  it('the main keyword is rung 4, else the head keyword', () => {
    const states = [view({ key: 'a', rung: 1, keyword: 'erp uae' }), view({ key: 'b', rung: 4, keyword: 'erp' })];
    expect(headStateOf(states, 'lad_a', 'whatever')?.key).toBe('b');
    expect(headStateOf([view({ key: 'c', rung: null, keyword: 'MS 365  ERP' })], 'lad_a', 'ms 365 erp')?.key).toBe('c');
  });
  it('an owner gets the switch with what it does; a member reads it; not earned is a sentence', () => {
    const owner = html(<LookAfterControl ladderId="lad_a" head={view()} entry={entry} canEdit />);
    expect(owner).toContain('role="switch"');
    expect(text(owner)).toContain('we may refresh the page that ranked, at most once a month, and we keep a copy of the page first.');
    const member = html(<LookAfterControl ladderId="lad_a" head={view()} entry={entry} canEdit={false} />, { role: 'member' });
    expect(member).not.toContain('role="switch"');
    expect(text(member)).toContain('An owner or admin of your company can change it.');
    expect(wrap(<LookAfterControl ladderId="lad_a" head={view({ baseline: 25 })} entry={entry} canEdit />)).toContain(NOT_EARNED_TEXT);
    const paused = wrap(<LookAfterControl ladderId="lad_a" head={view()} entry={{ ...entry, paused: true }} canEdit />);
    expect(paused).toContain('Paused');
    expect(paused).toContain('We refreshed the page twice and it did not come back');
  });
});

describe('the admin switch', () => {
  it('renders nothing for anyone who is not a platform admin', () => {
    expect(wrap(<RankProtectModeCard />, { rank: on([view()]) })).toBe('');
  });
  it('a platform admin gets Off / Trial / On and the trial summary', () => {
    const t = wrap(<RankProtectModeCard />, { platformAdmin: true, rank: on([view(), view({ key: 'k2', keyword: 'erp', state: 'holding', needsDecision: false })], { mode: 'shadow' }) });
    expect(t).toContain('Rank protection');
    expect(t).toContain('Trial');
    expect(t).toContain('2 searches: 1 Slipping, 1 Holding. 1 would get a decision card.');
    const ed = wrap(<RankProtectModeEditor start="off" states={[]} killed={false} orgId="org-1" siteId="site-1" domain="novaand-demo.com" />, { platformAdmin: true });
    expect(ed).toContain('Off: everything works as it does today');
  });
});

describe('nothing new when rank protection is off or a trial', () => {
  it('the ladder page panel needs states (the server sends them only when on)', () => {
    expect(wrap(<LadderRankProtection ladderId="lad_a" head="ms 365 erp" states={undefined} />)).toBe('');
    expect(wrap(<LadderRankProtection ladderId="lad_a" head="ms 365 erp" states={[]} />)).toBe('');
    expect(wrap(<LadderRankProtection ladderId="lad_a" head="ms 365 erp" states={[view()]} />, { rank: on([view()], { mode: 'off', states: [] }) })).toBe('');
    const t = wrap(<LadderRankProtection ladderId="lad_a" head="ms 365 erp" states={[view()]} />, { rank: on([view()]) });
    expect(t).toContain("How this ladder's rankings hold");
    expect(t).toContain('Look after this ladder');
    expect(t).toContain('Waiting for your choice');
  });
  it('Rankings shows its list only when on, and the keyword dialog its chip only when on', () => {
    expect(rankProtectVisible({ mode: 'shadow', states: [view()] })).toBe(false);
    expect(rankProtectVisible({ mode: 'on', states: [] })).toBe(false);
    expect(wrap(<RankingsProtection />)).toBe('');
    expect(wrap(<RankingsProtection />, { rank: on([view()], { mode: 'off', states: [] }) })).toBe('');
    expect(wrap(<RankingsProtection />, { rank: on([view()], { mode: 'shadow' }) })).toBe('');
    expect(wrap(<RankingsProtection />, { rank: on([view()]) })).toContain('Searches that ranked');
    expect(wrap(<RankStateOfKeyword keyword="ms 365 erp" />, { rank: on([view()], { mode: 'off', states: [] }) })).toBe('');
    expect(wrap(<RankStateOfKeyword keyword="MS 365 ERP" />, { rank: on([view({ needsDecision: false, state: 'holding' })]) })).toContain('Holding');
  });
});

describe('fix round (REVIEW_APP / REVIEW_SEO 2026-12-15)', { timeout: 60_000 }, () => {
  const fmt = (s: string) => s.slice(0, 10);
  it('M1: a snoozed fall on a ladder says the ladder still waits, and until when', () => {
    const snoozed = view({ needsDecision: false, waitUntil: '2026-12-29T09:00:00.000Z', decision: { choice: 'snooze', until: '2026-12-29T09:00:00.000Z', by: 'client', at: '2026-12-15T10:00:00Z', requestId: '', credits: null } });
    const t = wrap(<ul><RankSearchRow view={snoozed} refreshCredits={42} /></ul>, { role: 'member' });
    expect(t).toContain('We ask again on');
    expect(t).toContain('Until you choose what to do, no new page of this ladder is written.');
    expect(t).not.toMatch(BANNED);
  });
  it('M2: a refresh whose run failed reads "The refresh did not finish" and the choices are back', () => {
    const failed = view({ refreshFailed: { at: '2026-12-14T10:00:00Z', requestId: 'r1' } });
    expect(rankChipOf(failed).label).toBe('The refresh did not finish');
    const t = wrap(<ul><RankSearchRow view={failed} refreshCredits={42} /></ul>, { role: 'member' });
    expect(t).toContain('did not finish, so your page was not rewritten. You can choose again.');
    expect(t).toContain('Refresh the page');
    // a later refresh of the same fall is the newer answer
    expect(rankChipOf({ ...failed, decision: { choice: 'refresh', until: '', by: 'client', at: '2026-12-15', requestId: 'r2', credits: 42 } }).label).toBe('Refresh started, not live yet');
  });
  it('M8: a planned Look-after refresh shows its date and Skip it (member), and no card', () => {
    const planned = view({ needsDecision: false, planned: { id: 'p1', dueAt: '2026-12-18T10:00:00Z' } });
    expect(rankChipOf(planned).label).toBe('Refresh planned');
    const t = wrap(<ul><RankSearchRow view={planned} refreshCredits={42} /></ul>, { role: 'member' });
    expect(t).toContain('Look after plans to refresh /ms-365-erp on');
    expect(t).toContain('Skip it');
    expect(wrap(<ul><RankSearchRow view={planned} refreshCredits={42} /></ul>, { role: 'viewer' })).not.toContain('Skip it');
    expect(plannedRefreshText({ dueAt: '2026-12-18T10:00:00Z', url: 'https://x.example/a' }, fmt)).toBe('Look after plans to refresh /a on 2026-12-18. We keep a copy of the page first. You can skip it until then.');
  });
  it('M3: the searches of one site-wide fall waiting for a choice are shown together', () => {
    const a = view({ key: 'k1', keyword: 'a', incident: '2026-11-05' });
    const b = view({ key: 'k2', keyword: 'b', incident: '2026-11-05' });
    const c = view({ key: 'k3', keyword: 'c', incident: '' });
    expect(groupRankViews([a, b, c]).map((g) => [g.incident, g.views.length])).toEqual([['2026-11-05', 2], ['', 1]]);
    expect(groupRankViews([a, c]).map((g) => g.incident)).toEqual(['', '']);
    expect(wrap(<RankingsProtectionList states={[a, b, c]} refreshCredits={42} />)).toContain('2 searches fell in the same 2 weeks.');
  });
  it('SEO M9: the card says what Look after may do on a Look-after ladder, and the refresh runs on its own now', () => {
    expect(wrap(<RankDecisionCard view={view()} refreshCredits={42} lookAfterOn />, { role: 'member' })).toContain(cardPromiseText(true));
    expect(cardPromiseText(true)).not.toContain('Nothing on your page is rewritten until you choose');
    const body = rankChoiceText('refresh', view()).body;
    expect(body).toContain('as its own run, now (it uses one of your writing slots)');
    expect(body).not.toContain('weekly writing');
    for (const t of [cardPromiseText(true), cardPromiseText(false), body]) expect(t).not.toMatch(BANNED);
  });
  it('SEO M7 / M10: D3o says the change was ours, D5 never says "is rolling out" after it ended', () => {
    const NOW = Date.parse('2026-12-16T00:00:00Z');
    expect(rankSeenText(view({ diagnosis: 'D3o', cause: { publishedAt: '2026-11-10', updateStart: '', updateEnd: '', firstBadAt: '2026-11-24' } }), fmt, NOW)).toBe('We published a new version of this page on 2026-11-10, a few weeks before the fall started on 2026-11-24.');
    const ended = rankSeenText(view({ diagnosis: 'D5', cause: { publishedAt: '', updateStart: '2026-11-11', updateEnd: '2026-11-25', firstBadAt: '' } }), fmt, NOW);
    expect(ended).toBe('A Google update ran from 2026-11-11 to 2026-11-25, around the time of the fall. Rankings move for many websites during an update.');
    expect(rankSeenText(view({ diagnosis: 'D5', cause: { publishedAt: '', updateStart: '2026-12-10', updateEnd: '', firstBadAt: '' } }), fmt, NOW)).toContain('is rolling out since 2026-12-10');
  });
  it('L4 / C11: the stored copy is offered for download only when one was kept', () => {
    const refreshed = view({ needsDecision: false, decision: { choice: 'refresh', until: '', by: 'client', at: '2026-12-15', requestId: 'r1', credits: 42 } });
    expect(wrap(<WhatWeDid view={{ ...refreshed, snapshot: { id: 'v1', at: '2026-12-15' } }} />, { role: 'member' })).toContain('Download the page as it was');
    expect(html(<WhatWeDid view={{ ...refreshed, snapshot: { id: 'v1', at: '2026-12-15' } }} />, { role: 'member' })).toContain('/api/orgs/org-1/sites/site-1/rank/page-versions/v1');
    expect(wrap(<WhatWeDid view={refreshed} />, { role: 'member' })).not.toContain('Download');
    expect(wrap(<WhatWeDid view={{ ...refreshed, snapshot: { id: 'v1', at: '2026-12-15' } }} />, { role: 'viewer' })).not.toContain('Download');
  });
  it('Look after says why it waits (update, settle, the client\'s own edit) and what happened to a planned refresh', () => {
    for (const code of ['update', 'settle', 'client_edit', 'unread', 'incident', 'not_competitor', 'act']) {
      expect(lookAfterWhyText(code)).not.toBe('');
      expect(lookAfterWhyText(code)).not.toMatch(BANNED);
    }
    expect(lookAfterWhyText('client_edit')).toContain('We never write over your own changes');
    expect(lookAfterLastText({ status: 'not_started', reason: 'confirm_needed', at: '2026-12-14' }, fmt)).toContain('warnings a person must check first');
    expect(lookAfterLastText({ status: 'skipped', reason: 'client', at: '2026-12-14' }, fmt)).toBe('The planned refresh was skipped on 2026-12-14.');
    const t = wrap(<LookAfterControl ladderId="lad_a" head={view()} entry={{ ladderId: 'lad_a', on: true, cap: 1, since: '', paused: false, now: 'update', planned: null, last: null }} canEdit />);
    expect(t).toContain('Right now: Google is updating its results, or finished an update in the last days. We wait until rankings have settled after it.');
    const p = wrap(<LookAfterControl ladderId="lad_a" head={view()} entry={{ ladderId: 'lad_a', on: true, cap: 1, since: '', paused: false, now: 'act', planned: { id: 'p1', dueAt: '2026-12-18T10:00:00Z', keyword: 'ms 365 erp', url: 'https://novaand-demo.com/ms-365-erp' }, last: null }} canEdit />);
    expect(p).toContain('Look after plans to refresh /ms-365-erp on');
  });
  it('new refusals read as plain sentences', () => {
    for (const code of ['refresh_planned', 'decisions_unread', 'ladder_archived']) {
      const t = rankDecisionErrorText(new ApiRequestError(409, 'x', {}, code));
      expect(t).not.toBe('x');
      expect(t).not.toMatch(BANNED);
    }
  });
});

describe('fix-app2: the engine\'s newer reasons and words (REVIEW_SEO H5 / M1 / M7, contract C7.3)', { timeout: 60_000 }, () => {
  const fmt = (s: string) => s.slice(0, 10);
  const NOW = Date.parse('2026-12-16T00:00:00Z');
  it('the three newer hold reasons read as plain sentences and never call it a fall', () => {
    for (const r of ['organic_held', 'ai_answer', 'drifting']) {
      const t = holdReasonText(r);
      expect(t).not.toBe('');
      expect(t).not.toMatch(BANNED);
      expect(t).toContain('We keep watching.');
    }
    expect(holdReasonText('organic_held')).toContain('our checks still find your page where it ranked');
    expect(holdReasonText('ai_answer')).toContain('AI Overview');
    expect(holdReasonText('drifting')).toContain('not far enough to call a fall');
    // shown in "How we know" of a search that is watched for that reason
    const t = wrap(<ul><RankSearchRow view={view({ state: 'watch', needsDecision: false, holdReason: 'ai_answer', choices: [], suggested: null })} refreshCredits={42} /></ul>);
    expect(t).toContain('Google also shows an AI Overview for this search now');
  });
  it('D5 follows the engine\'s own word: never "rolling out" once the update ended, also without an end date', () => {
    const d5 = (cause: Partial<RankStateView['cause']>) => rankSeenText(view({ diagnosis: 'D5', cause: { publishedAt: '', updateStart: '2026-12-01', updateEnd: '', firstBadAt: '', ...cause } }), fmt, NOW);
    expect(d5({ updateRolling: true, updateEnded: false })).toContain('is rolling out since 2026-12-01');
    expect(d5({ updateEnd: '2026-12-12', updateRolling: false, updateEnded: true })).toBe('A Google update ran from 2026-12-01 to 2026-12-12, around the time of the fall. Rankings move for many websites during an update.');
    expect(d5({ updateRolling: false, updateEnded: true })).toBe('A Google update ran from 2026-12-01 and has ended, around the time of the fall. Rankings move for many websites during an update.');
    // the engine judged it ended although the stored end date is later than our clock: ended wins
    expect(d5({ updateEnd: '2026-12-20', updateEnded: true })).not.toContain('rolling out');
    // an end date still to come: it runs to that date, never "is rolling out"
    expect(d5({ updateEnd: '2026-12-20', updateRolling: false, updateEnded: false })).toBe('A Google update runs from 2026-12-01 to 2026-12-20, around the time of the fall. Rankings move for many websites during an update.');
    // rows from before the fix (no word from the engine) keep the date rule
    expect(d5({})).toContain('is rolling out since 2026-12-01');
    for (const c of [{ updateRolling: true }, { updateEnded: true }, { updateEnd: '2026-12-20' }]) expect(d5(c)).not.toMatch(BANNED);
  });
  it('"How we know" says where the place it held comes from', () => {
    const line = (baselineSrc: string) => howWeKnowLines(view({ baselineSrc }), fmt).find((l) => l.label === 'Where it ranked before')?.value;
    expect(line('gsc')).toBe("about #4, from Google's own figures");
    expect(line('tracker')).toBe('about #4, from our checks');
    expect(line('seeded')).toBe("about #4, from our earlier checks, which Google's own figures agree with");
    expect(line('')).toBe('about #4');
    expect(baselineSourceText('readings')).toBe('our checks');
    const t = wrap(<ul><RankSearchRow view={view({ needsDecision: false, baselineSrc: 'gsc', choices: [], suggested: null })} refreshCredits={42} /></ul>);
    expect(t).toContain("from Google's own figures");
  });
});

describe('fix-app2: a refresh Look after planned shows in the Pipeline\'s Coming up (C7.3, review M8)', { timeout: 60_000 }, () => {
  const entry = (ladderId: string, dueAt: string, keyword: string) => ({ ladderId, on: true, cap: 1, since: '', paused: false, now: 'act', planned: { id: `p-${ladderId}`, dueAt, keyword, url: `https://novaand-demo.com/${keyword.replace(/ /g, '-')}` }, last: null });
  const data = on([view({ needsDecision: false })], { lookAfter: [entry('lad_b', '2026-12-19T10:00:00Z', 'crm uae'), entry('lad_a', '2026-12-18T10:00:00Z', 'ms 365 erp'), { ladderId: 'lad_c', on: true, cap: 1, since: '', paused: false, planned: null, last: null }] });
  it('the planned refreshes, soonest first, only while rank protection is on', () => {
    expect(plannedRefreshesOf(data).map((p) => [p.keyword, p.dueAt])).toEqual([['ms 365 erp', '2026-12-18T10:00:00Z'], ['crm uae', '2026-12-19T10:00:00Z']]);
    expect(plannedRefreshesOf({ ...data, mode: 'shadow' })).toEqual([]);
    expect(plannedRefreshesOf({ ...data, mode: 'off' })).toEqual([]);
    expect(plannedRefreshesOf(null)).toEqual([]);
  });
  it('its start time, or "shortly" once due', () => {
    const now = Date.parse('2026-12-17T00:00:00Z');
    expect(plannedStartText({ dueAt: '2026-12-18T10:00:00Z' }, (iso) => `on ${iso.slice(0, 10)}`, now)).toBe('Starts on 2026-12-18 unless you skip it. We keep a copy of the page first.');
    expect(plannedStartText({ dueAt: '2026-12-16T10:00:00Z' }, (iso) => iso, now)).toBe('Starts shortly. We keep a copy of the page first.');
  });
  it('Coming up lists them with the page, the start time, a link to the ladder and Skip it (member only)', () => {
    const t = wrap(<LookAfterPlanned />, { role: 'member', rank: data });
    expect(t).toContain('Refreshes Look after planned');
    expect(t).toContain('Refresh /ms-365-erp for "ms 365 erp"');
    expect(t).toContain('Refresh /crm-uae for "crm uae"');
    expect(t).toMatch(/Starts on .*unless you skip it/);
    expect(t).toContain('Open the ladder');
    expect(t).toContain('Skip it');
    expect(t).not.toMatch(BANNED);
    expect(t.indexOf('ms 365 erp')).toBeLessThan(t.indexOf('crm uae'));
    expect(html(<LookAfterPlanned />, { role: 'member', rank: data })).toContain('/pipeline/ladders/lad_a#rank-protection');
    expect(wrap(<LookAfterPlanned />, { role: 'viewer', rank: data })).not.toContain('Skip it');
  });
  it('nothing when none is planned, or rank protection is off or a trial', () => {
    expect(wrap(<LookAfterPlanned />, { rank: on([view()]) })).toBe('');
    expect(wrap(<LookAfterPlanned />, { rank: { ...data, mode: 'off' } })).toBe('');
    expect(wrap(<LookAfterPlanned />, { rank: { ...data, mode: 'shadow' } })).toBe('');
  });
});

// RP fix-app3 (2026-12-16, REVIEW_VERIFY M-2 / L-4, REVIEW_SEO L3 / L6 / M5 / M8)
describe('fix-app3: what a card may and may not say', { timeout: 60_000 }, () => {
  const THIN = 'too rarely to confirm';
  it('M-2: a slipping or lost card with choices never says the fall is not confirmed', () => {
    for (const state of ['slipping', 'lost']) {
      for (const r of ['thin', 'organic_held', 'ai_answer', 'drifting', 'our_check_disagrees', 'lost_unsure', 'demand_down', 'line_only', 'top3_grace', 'settled_lower']) expect(holdLineOf({ state, holdReason: r })).toBe('');
      expect(holdLineOf({ state, holdReason: 'update' })).toContain('before anything is done to the page');
      expect(holdLineOf({ state, holdReason: 'refresh_waiting' })).toBe(holdReasonText('refresh_waiting'));
      const card = wrap(<RankDecisionCard view={view({ state, holdReason: 'thin', sitePosition: state === 'lost' ? 0 : 18 })} refreshCredits={42} />, { role: 'member' });
      expect(card).not.toContain(THIN);
      expect(card).not.toContain('we keep watching');
      const row = wrap(<ul><RankSearchRow view={view({ state, holdReason: 'thin', needsDecision: false })} refreshCredits={42} /></ul>);
      expect(row).not.toContain(THIN);
    }
    // a watched search still says it
    expect(holdLineOf({ state: 'watch', holdReason: 'thin' })).toContain(THIN);
    for (const r of ['thin', 'google_thin']) expect(lookAfterWhyText(r)).not.toContain('confirm');
  });
  it('L3: Back up says "where it ranked before" only when our latest check is there or higher', () => {
    expect(backUpHint({ baseline: 4, sitePosition: 3 })).toBe('After the refresh it is back where it ranked before: #3 in our latest check, about #4 before.');
    expect(backUpHint({ baseline: 4, sitePosition: 9 })).toContain('back within the range it held');
    expect(backUpHint({ baseline: 4, sitePosition: 9 })).not.toContain('where it ranked before:');
    expect(backUpHint({})).not.toContain('came back to where it ranked');
    const NOW = Date.parse('2026-12-10T00:00:00Z');
    expect(rankChipOf({ state: 'holding', outcome: 'back_up', outcomeAt: '2026-12-01', decision: null, baseline: 4, sitePosition: 9 }, NOW).hint).toContain('#9 in our latest check, about #4 before');
    for (const t of [backUpHint({ baseline: 4, sitePosition: 3 }), backUpHint({ baseline: 4, sitePosition: 9 }), backUpHint({})]) expect(t).not.toMatch(BANNED);
  });
  it('M5: a suggested refresh says it rewrites the whole page and that the copy can be downloaded', () => {
    expect(refreshSuggestedText(view())).toContain('rewrites the whole page');
    expect(refreshSuggestedText(view())).toContain('download that copy');
    expect(refreshSuggestedText(view({ suggested: 'leave' }))).toBe('');
    expect(refreshSuggestedText(view({ choices: ['leave'], suggested: 'refresh' }))).toBe('');
    const card = wrap(<RankDecisionCard view={view()} refreshCredits={42} />, { role: 'member' });
    expect(card).toContain('Our suggestion is a refresh. A refresh rewrites the whole page');
    expect(rankChoiceText('refresh', view()).body).toContain('Every true fact on the page is kept');
    expect(wrap(<RankDecisionCard view={view({ suggested: null })} refreshCredits={42} />, { role: 'member' })).not.toContain('Our suggestion is a refresh');
    for (const t of [refreshSuggestedText(view()), rankChoiceText('refresh', view()).body]) expect(t).not.toMatch(BANNED);
  });
  it('M8: Look after on a main keyword Google shows too rarely says it does not act by itself, on the panel and the card', () => {
    const entry = { ladderId: 'lad_a', on: true, cap: 1, since: '', paused: false, now: 'thin', planned: null, last: null };
    const thin = view({ googleThin: true });
    expect(lookAfterThinText(thin)).toContain('to too few people in your market for Look after to act on it by itself');
    expect(lookAfterThinText(view({ googleThin: false }))).toBe('');
    const panel = wrap(<LookAfterControl ladderId="lad_a" head={thin} entry={entry} canEdit />);
    expect(panel).toContain('Look after does not refresh this page on its own');
    expect(panel).not.toContain('Right now:');
    expect(wrap(<LookAfterControl ladderId="lad_a" head={view()} entry={entry} canEdit />)).not.toContain('to too few people');
    const card = wrap(<RankDecisionCard view={thin} refreshCredits={42} lookAfterOn />, { role: 'member' });
    expect(card).toContain('but Google shows this search too rarely for it to refresh the page by itself');
    expect(card).not.toContain('it may plan a refresh');
    expect(wrap(<LadderRankProtection ladderId="lad_a" head="ms 365 erp" states={[thin]} />, { rank: on([thin], { lookAfter: [entry] }) })).not.toContain('Look after may plan a refresh of the main page');
    for (const t of [lookAfterThinText(thin), cardPromiseText(true, true)]) expect(t).not.toMatch(BANNED);
  });
  it('L-3: a cancelled planned refresh says why, in plain words', () => {
    expect(lookAfterLastText({ status: 'cancelled', reason: 'look_after_off', at: '2026-12-16T10:00:00Z' })).toBe('The planned refresh was cancelled on 2026-12-16 because Look after was switched off. Nothing on your page changed.');
    expect(lookAfterLastText({ status: 'cancelled', reason: 'rank_protect_off', at: '' })).toContain('rank protection was switched off');
  });
  it('L-4: Coming up reads no rank states for a website where rank protection is off', () => {
    const data = on([view({ needsDecision: false })], { lookAfter: [{ ladderId: 'lad_a', on: true, cap: 1, since: '', paused: false, planned: { id: 'p1', dueAt: '2026-12-18T10:00:00Z', keyword: 'ms 365 erp', url: 'https://novaand-demo.com/ms-365-erp' }, last: null }] });
    expect(wrap(<LookAfterPlanned rankProtectOn={false} />, { role: 'member', rank: data })).toBe('');
    expect(wrap(<LookAfterPlanned rankProtectOn />, { role: 'member', rank: data })).toContain('Refreshes Look after planned');
  });
});

describe('fix-app4: D7 sure or likely, and an update that has ended', { timeout: 60_000 }, () => {
  const fmt = (s: string) => s.slice(0, 10);
  const NOW = Date.parse('2026-12-16T10:00:00Z');
  const cause = (o: Partial<RankStateView['cause']>) => ({ publishedAt: '', updateStart: '', updateEnd: '', firstBadAt: '', ...o });
  it('D7 sure (our checks read to the top 20): the pages are new to the results', () => {
    expect(rankSeenText(view({ diagnosis: 'D7', diagnosisSure: 'sure', cause: cause({ depth: 20 }) }), fmt, NOW)).toBe('Pages from other websites that were not in the top 20 of our checks before the fall now rank above yours.');
  });
  it('D7 likely (only the top 10 was stored then): says what the checks could not see', () => {
    const t = rankSeenText(view({ diagnosis: 'D7', diagnosisSure: 'likely', cause: cause({ depth: 10 }) }), fmt, NOW);
    expect(t).toBe("Other websites' pages now rank above yours in our checks. They were not in the top 10 before the fall, but those checks did not read further down, so some of them may have been just below and moved up.");
    expect(t).not.toMatch(BANNED);
    const card = wrap(<RankDecisionCard view={view({ diagnosisSure: 'likely', suggested: null, cause: cause({ depth: 10 }) })} refreshCredits={42} />, { role: 'member' });
    expect(card).toContain('those checks did not read further down');
  });
  it('D7 without a depth (a row from before): the plain observation', () => {
    expect(rankSeenText(view({ diagnosis: 'D7', cause: cause({}) }), fmt, NOW)).toBe("Other websites' pages moved above yours in our checks.");
  });
  const ended = { title: 'December 2026 core update', start: '2026-11-20', end: '2026-12-10', status: 'ended' as const, untilActions: '2026-12-17', untilVerdicts: '2026-12-17' };
  it('an update hold after the update ended: ended and settling, with the day we look again; never "rolling out"', () => {
    const t = holdLineOf({ state: 'slipping', holdReason: 'update', update: ended }, fmt, NOW);
    expect(t).toBe("Google's update ended on 2026-12-10. Rankings settle for a week or two after an update, so we wait before anything is done to the page and look again on 2026-12-17.");
    expect(holdLineOf({ state: 'watch', holdReason: 'update', update: null, cause: cause({ updateEnd: '2026-11-30' }) }, fmt, NOW)).toBe("Google's update ended on 2026-11-30. Rankings settle for a week or two after an update, so we wait before we call it a fall.");
    // no fresh read: the engine's stored D5 dates decide
    expect(holdLineOf({ state: 'slipping', holdReason: 'update', cause: cause({ updateEnd: '2026-12-01' }) }, fmt, NOW)).not.toContain('rolling out');
    expect(holdLineOf({ state: 'slipping', holdReason: 'update', update: { ...ended, status: 'rolling', end: '', untilActions: '', untilVerdicts: '' } }, fmt, NOW)).toContain('rolling out');
    const card = wrap(<RankDecisionCard view={view({ holdReason: 'update', update: ended, suggested: null, refreshWait: { blocked: 'update', until: '' } })} refreshCredits={42} />, { role: 'member' });
    expect(card).not.toContain('rolling out');
    expect(card).toContain("Google's update ended on");
    expect(card).not.toMatch(BANNED);
  });
  it('the refusal of a refresh that waits for an ended update says the same', () => {
    const e = new ApiRequestError(409, 'x', {}, 'refresh_waits');
    expect(rankDecisionErrorText(e, { refreshWait: { blocked: 'update', until: '' }, update: ended }, fmt)).toMatch(/^Google's update ended on 2026-12-10, and rankings are still settling after it/);
  });
  it('D5: a fresh read that no update holds any more is never "rolling out"', () => {
    expect(rankSeenText(view({ diagnosis: 'D5', cause: cause({ updateStart: '2026-12-01' }), update: null }), fmt, NOW)).not.toContain('rolling out');
  });
});
