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
  fallTitleOf,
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
import { LadderRankProtection, LookAfterControl, RankDecisionCard, RankingsProtection, RankStateOfKeyword } from '@/pages/site/_components/rank-protect';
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
    const h = html(<RankDecisionCard view={view({ suggested: null, refreshWait: { blocked: 'update', until: '2026-12-29T00:00:00Z' } })} refreshCredits={42} />, { role: 'member' });
    expect(text(h)).toMatch(/Google is rolling out an update, so a refresh now could not be judged\. You can choose it after/);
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
    expect(rankEventText({ kind: 'outcome', outcome: 'back_up' })).toBe('Back up after the refresh.');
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
