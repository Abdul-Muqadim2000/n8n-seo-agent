import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ClickPage, ClicksData, Me, Org, Role, SearchData, SnippetChangeView } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ClickRateModeCard, ClickRateModeEditor } from '@/components/site/ClickRateModeCard';
import { api } from '@/lib/api';
import {
  CAUSE_TEXT,
  changeParts,
  checkDraft,
  clicksAnswer,
  clicksNotes,
  cutNotes,
  cutTitle,
  developerMail,
  estimated,
  inOrder,
  lastCheckText,
  openLabel,
  startsOpen,
  notWinnableRows,
  oneAtATime,
  resultText,
  rowSentence,
  togetherText,
  visibleClicks,
  type ClicksAnswer,
} from '@/lib/click-rate';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import SearchPage from '@/pages/site/SearchPage';
import { ClicksTab } from '@/pages/site/_components/clicks';
import { SnippetPreview } from '@/pages/site/_components/snippet-change';
import { text } from './renderReport';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md W): the tab exists only where it is on (trial = platform admins), every state of a change
// reads right for each role, a price stands before the click, an estimate says it is one, and no sentence claims a title caused a result.

const org = { id: 'org-1', name: 'Acme', slug: 'acme', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'acme.example', verifiedAt: '2026-11-01T00:00:00Z', country: 'United Kingdom' };
const URL1 = 'https://acme.example/services/crm';

const page = (over: Partial<ClickPage> = {}): ClickPage => ({
  id: 'p1',
  url: URL1,
  title: 'CRM services',
  state: 'low',
  kind: 'snippet',
  mainSearch: 'crm setup',
  position: 3.2,
  impressions: 2400,
  clicks: 9,
  allClicks: 215,
  usualClicks: 31,
  clicksToWin: 17.4,
  cause: 'weak_text',
  evidence: ['The page has no description (read on 20 Dec 2026).'],
  searches: [
    { query: 'crm setup', clicks: 6, impressions: 1500, position: 3 },
    { query: 'crm consultants', clicks: 0, impressions: 400, position: 4.4 },
  ],
  hold: null,
  change: null,
  ...over,
});
const change = (over: Partial<SnippetChangeView> = {}): SnippetChangeView => ({
  id: 'c1',
  url: URL1,
  status: 'proposed',
  before: { title: 'CRM setup services', description: 'We do CRM.', h1: 'CRM setup' },
  options: [
    { title: 'CRM setup for small teams | Acme', description: 'What a CRM setup includes, step by step.', h1: '', reason: 'It names who the page is for.', recommended: false, issues: [] },
    { title: 'CRM setup: steps, timing and what you get', description: 'See what we set up in 14 days and what we need from you.', h1: 'CRM setup, step by step', reason: 'It says what the reader gets.', recommended: true, issues: [{ code: 'h1_apart', level: 'warning', detail: 'A server note.' }] },
  ],
  chosen: null,
  approvedAt: null,
  approvedBy: null,
  liveAt: null,
  lastCheck: null,
  crawledAt: null,
  resultFrom: null,
  result: null,
  restoresId: null,
  error: null,
  createdAt: '2026-12-20T10:00:00Z',
  ...over,
});
const chosen = { title: 'CRM setup for small teams | Acme', description: 'What a CRM setup includes, step by step.', h1: '' };
const approved = (over: Partial<SnippetChangeView> = {}) => change({ status: 'approved', chosen, approvedAt: '2026-12-21T10:00:00Z', approvedBy: 'Sam Lee', ...over });
const result = (over: Partial<NonNullable<SnippetChangeView['result']>> = {}): SnippetChangeView['result'] => ({ verdict: 'up', change: 0.24, range: [0.03, 0.49], clean: true, reasons: [], days: 28, before: { clicks: 40 }, after: { clicks: 52 }, ...over });

const data = (over: Partial<ClicksData> = {}): ClicksData => ({
  mode: 'on',
  empty: '',
  period: { start: '2026-11-26', end: '2026-12-23' },
  previous: { start: '2026-10-29', end: '2026-11-25' },
  fetchedAt: '2026-12-26T06:00:00Z',
  stale: false,
  change: { clicks: { prev: 31, cur: 64 }, impressions: { prev: 5000, cur: 15000 }, parts: { shown: 36.2, place: -4.1, clicked: 0.9, unnamed: 0 }, main: 'shown', mixOnly: true },
  hiddenShare: 0.43,
  deepShare: 0.62,
  notWinnable: { prompts: 320, otherBrand: 85, aiAnswers: null },
  pages: [page()],
  finished: [],
  together: null,
  optionsCredits: 12,
  canApprove: true,
  ...over,
});

type Opts = { role?: Role; platformAdmin?: boolean; clicks?: ClicksAnswer; at?: string; search?: SearchData };
function html(node: ReactNode, o: Opts = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (o.clicks) qc.setQueryData(qk.siteData(site.id, 'clicks'), o.clicks);
  if (o.search) qc.setQueryData(qk.siteData(site.id, 'search', ''), o.search);
  const role = o.role ?? 'owner';
  const me = { user: { id: 'u1', email: 'o@acme.example', name: 'Owner' }, orgs: [], platformAdmin: !!o.platformAdmin } as unknown as Me;
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={[o.at ?? '/o/org-1/sites/site-1/search']}>
              <OrgContext.Provider value={{ me, org, role, sites: [], can: makeCan(role) }}>
                <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
              </OrgContext.Provider>
            </MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
const tab = (d: Partial<ClicksData>, o: Opts = {}) => text(html(<ClicksTab d={data(d)} />, o)).replace(/\s+/g, ' ');
const withChange = (c: SnippetChangeView, d: Partial<ClicksData> = {}, o: Opts = {}) => tab({ pages: [page({ change: c })], ...d }, o);
/** the <button> tags whose text contains `label` */
const buttons = (h: string, label: string) => [...h.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]).filter((b) => text(b).includes(label));

const BANNED = /[—–‘’“”…]|\.\.\.|\b(n8n|seo_|dataforseo|claude|haiku|opus|webhook|modelled|snippet|CTR|dispersion|undefined|NaN)\b|\[object/i;
const CAUSED = /\b(because of|thanks to|due to) (the|your) new (title|text)|title (brought|won|earned|caused)|lost clicks|clicks (you )?lost/i;

const searchData = { snapshot: null, metrics: [], queries: [], trends: [], connection: {}, dataBreaks: [], annotations: [], lineage: [], changeTests: [], actions: [] } as unknown as SearchData;

describe('who sees the tab', () => {
  const at = '/o/org-1/sites/site-1/search?tab=clicks';
  it('off, a client in trial, and a server without the feature: the page is what it was, to the byte', () => {
    const before = html(<SearchPage />, { search: searchData });
    expect(before).not.toMatch(/Clicks to win|role="tablist"/);
    expect(before).toContain('No search data yet');
    expect(html(<SearchPage />, { search: searchData, clicks: { mode: 'off' } })).toBe(before);
    expect(html(<SearchPage />, { search: searchData, clicks: data({ mode: 'shadow' }) })).toBe(before);
    // a kept link to the tab opens the page itself
    expect(html(<SearchPage />, { search: searchData, clicks: { mode: 'off' }, at })).toBe(before);
  });
  it('trial: a platform admin sees it, marked as a trial', () => {
    const t = text(html(<SearchPage />, { search: searchData, clicks: data({ mode: 'shadow' }), platformAdmin: true, at }));
    expect(t).toContain('Clicks to win');
    expect(t).toContain('Trial: only platform admins see this tab');
  });
  it('on: everyone, a viewer too; the first tab is still the page itself', () => {
    for (const role of ['owner', 'member', 'viewer', 'client_viewer'] as const) {
      const h = html(<SearchPage />, { search: searchData, clicks: data(), role });
      expect(h, role).toContain('role="tablist"');
      expect(text(h), role).toContain('No search data yet');
      expect(text(h), role).not.toContain('Trial');
    }
    expect(text(html(<SearchPage />, { search: searchData, clicks: data(), at }))).toContain('Where your next clicks can come from');
  });
  it('a link straight to the tab waits for its answer', () => {
    expect(html(<SearchPage />, { search: searchData, at })).toContain('aria-label="Loading"');
  });
  it('visibleClicks', () => {
    expect(visibleClicks(undefined, true)).toBeNull();
    expect(visibleClicks({ mode: 'off' }, true)).toBeNull();
    expect(visibleClicks(data({ mode: 'shadow' }), false)).toBeNull();
    expect(visibleClicks(data(), false)).not.toBeNull();
  });
});

describe('why clicks moved', () => {
  const c = (over: object) => ({ change: { ...data().change!, ...over } }) as Pick<ClicksData, 'change'>;
  it('names the main reason, both ways', () => {
    expect(clicksAnswer(data()).title).toBe('Clicks rose from 31 to 64, mainly because Google showed your pages more often');
    expect(clicksAnswer(c({ clicks: { prev: 64, cur: 31 }, main: 'place' })).title).toBe('Clicks fell from 64 to 31, mainly because your pages were shown lower on the results page');
    expect(clicksAnswer(c({ clicks: { prev: 64, cur: 31 }, main: 'clicked' })).title).toContain('clicked your pages less often at the same places');
  });
  it('a click rate that fell while clicks did not is not a loss', () => {
    expect(clicksAnswer(data()).detail).toContain('no clicks were lost');
  });
  it('small moves, no clicks and no earlier period claim no reason', () => {
    expect(clicksAnswer(c({ clicks: { prev: 31, cur: 34 }, main: 'steady', mixOnly: false }))).toEqual({ title: 'Clicks held steady: 31, then 34', detail: 'A difference this small can be chance.' });
    expect(clicksAnswer(c({ clicks: { prev: 300, cur: 200 }, main: 'unnamed', mixOnly: false })).title).toContain('searches that Google does not name brought fewer');
    expect(clicksAnswer(c({ clicks: { prev: 300, cur: 200 }, main: 'unclear', mixOnly: false, parts: null }))).toEqual({ title: 'Clicks fell from 300 to 200', detail: 'Google names too few of the searches behind them to say why.' });
    expect(clicksAnswer(c({ clicks: { prev: 0, cur: 0 }, main: 'no_clicks', parts: null })).title).toBe('Google sent no clicks in either period');
    expect(clicksAnswer(c({ clicks: { prev: 0, cur: 5 }, main: 'no_clicks', parts: null })).title).toBe('Your first clicks from Google: 5');
    expect(clicksAnswer(c({ clicks: { prev: 5, cur: 0 }, main: 'no_clicks', parts: null })).title).toContain('No clicks from Google');
    expect(clicksAnswer({ change: null }).title).toContain('no earlier period');
  });
  it('shows both dated periods, page 3 and deeper, the clicks Google does not name, and the split as an estimate', () => {
    const t = tab({});
    expect(t).toContain('26 Nov to 23 Dec 2026 , compared with 29 Oct to 25 Nov 2026');
    expect(t).toContain('62% of the times Google showed your pages were on page 3 or deeper');
    expect(t).toContain('more showings there do not bring clicks');
    expect(t).toContain('Google does not say which search brought 43% of your clicks');
    expect(t).toContain('How often your pages were shown about +36 clicks');
    expect(t).toContain('Estimates: the split uses');
  });
  it('says nothing about page 3 or hidden searches when there is nothing to say', () => {
    expect(clicksNotes({ deepShare: 0.3, hiddenShare: 0 })).toEqual([]);
    expect(clicksNotes({ deepShare: null, hiddenShare: null })).toEqual([]);
    expect(changeParts({ change: null })).toEqual([]);
  });
});

describe('the list', () => {
  it('a row: what to do, clicks now, the estimate marked as one, position, main search, evidence, searches and cause', () => {
    const t = tab({});
    for (const s of ['Give this page a title and description that more people click', 'CRM services', '/services/crm', 'Clicks now 9', 'Could win about 17 more (estimate)', 'Average position 3.2', 'Main search crm setup', 'The page has no description (read on 20 Dec 2026).', CAUSE_TEXT.weak_text, 'crm consultants', 'usually earns about 31 clicks in 28 days (estimate); for the same searches this page got 9. Counting every search, also those for your own name, it got 215.'])
      expect(t).toContain(s);
  });
  it('5 rows, then "Show all"', () => {
    const pages = Array.from({ length: 7 }, (_, i) => page({ id: `p${i}`, url: `https://acme.example/n${i}`, title: `Page number ${i}` }));
    const t = tab({ pages });
    expect(t).toContain('Page number 4');
    expect(t).not.toContain('Page number 5');
    expect(t).toContain('Show all 7 pages');
  });
  it('no page stands out', () => {
    expect(tab({ pages: [] })).toContain('No page stands out');
  });
  it('a page shown too low leads to the work that exists, with no options to buy', () => {
    const p = page({ kind: 'ranking', state: 'ranking', position: 14.3, cause: 'none' });
    const h = html(<ClicksTab d={data({ pages: [p] })} />, { role: 'member' });
    const t = text(h).replace(/\s+/g, ' ');
    expect(t).toContain('Move this page higher for "crm setup": people rarely get as far as place 14');
    for (const s of ['Improve the page', 'Plan a keyword ladder', 'Link building', 'Pages in Google']) expect(t).toContain(s);
    expect(t).not.toMatch(/Write 3 options|12 credits/);
    expect(h).toContain('/o/org-1/sites/site-1/pipeline/new?keyword=crm+setup');
    expect(h).toContain('/o/org-1/sites/site-1/links');
    expect(h).toContain('/o/org-1/sites/site-1/indexing');
    // a viewer cannot start work, a client of an agency does not have those pages
    expect(tab({ pages: [p] }, { role: 'viewer' })).not.toMatch(/Improve the page|Plan a keyword ladder/);
    expect(tab({ pages: [p] }, { role: 'client_viewer' })).not.toMatch(/Link building|Pages in Google/);
  });
  it('estimates', () => {
    expect([estimated(0), estimated(0.4), estimated(17.4)]).toEqual(['none', 'fewer than 1', 'about 17']);
    expect(rowSentence(page({ change: change({ status: 'testing' }) }))).toContain('Nothing to do now');
  });
});

describe('write 3 options', () => {
  it('the exact price stands beside the button', () => {
    expect(tab({})).toMatch(/Write 3 options 12 credits · nothing changes on your website/);
  });
  it('without the right to approve: no button, who can, and the price', () => {
    for (const role of ['viewer', 'member'] as const) {
      const h = html(<ClicksTab d={data({ canApprove: false })} />, { role });
      expect(buttons(h, 'Write 3 options')).toEqual([]);
      expect(text(h).replace(/\s+/g, ' ')).toContain('An owner or admin of Acme can have 3 options written for this page (12 credits).');
    }
  });
  it('a hold disables the button and says why', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ hold: 'Google is still reading the last change.' })] })} />);
    expect(buttons(h, 'Write 3 options')[0]).toMatch(/ disabled=""/);
    expect(text(h)).toContain('Google is still reading the last change.');
    expect(buttons(html(<ClicksTab d={data()} />), 'Write 3 options')[0]).not.toMatch(/ disabled=""/);
  });
  it('running: said to screen readers too, and nothing to click', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ change: change({ status: 'writing', options: [] }) })] })} />);
    expect(text(h)).toContain('We are writing the options');
    // said by the row's own region, which is there before the news (a region that arrives with its text is not read out)
    expect(h).toMatch(/<p role="status"/);
    expect(buttons(h, 'Write 3 options')).toEqual([]);
  });
  it('failed: the reason and another try, with the price', () => {
    const t = withChange(change({ status: 'failed', options: [], error: 'We could not read the page. Nothing was charged.' }));
    for (const s of ['The options could not be written', 'We could not read the page. Nothing was charged.', 'Try again: write 3 options', '12 credits']) expect(t).toContain(s);
    expect(withChange(change({ status: 'failed', options: [] }))).toContain('Nothing was charged for it.');
  });
  it('a dismissed or finished change leaves the page free for a new round', () => {
    expect(withChange(change({ status: 'dismissed' }))).toContain('Write 3 options');
    expect(withChange(change({ status: 'done' }))).toContain('Its result is under "Finished changes"');
  });
});

describe('one request at a time', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('a double click sends one request; after it ends the next click works, also after a refusal', async () => {
    const calls: string[] = [];
    let ok = true;
    vi.stubGlobal('fetch', async (path: string) => {
      calls.push(path);
      await new Promise((r) => setTimeout(r, 5));
      return new Response(JSON.stringify(ok ? page() : { error: 'No' }), { status: ok ? 200 : 409 });
    });
    const send = oneAtATime((id: string) => api(`/api/orgs/org-1/sites/site-1/clicks/pages/${id}/options`, { method: 'POST', body: {} }).catch(() => undefined));
    await Promise.all([send('p1'), send('p1')]);
    expect(calls).toEqual(['/api/orgs/org-1/sites/site-1/clicks/pages/p1/options']);
    ok = false;
    await send('p1');
    await send('p1');
    expect(calls).toHaveLength(3);
  });
});

describe('choose, edit and approve', () => {
  it('options as Google may show them, the recommended one picked with its reason, and the approval', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ change: change() })] })} />);
    const t = text(h).replace(/\s+/g, ' ');
    for (const s of ['2 options, as Google may show them', 'acme.example &gt; services &gt; crm', 'Recommended', 'Why we recommend it: It says what the reader gets.', 'Main heading on the page: CRM setup, step by step', 'A server note.', 'Edit option 2 before you approve it', 'Keep my current text', 'On the page now', 'Approving changes nothing on your website'])
      expect(t).toContain(s);
    expect(buttons(h, 'Approve option 2')[0]).not.toMatch(/ disabled=""/);
    const radios = [...h.matchAll(/<input type="radio"[^>]*>/g)].map((m) => m[0]);
    expect(radios.map((r) => /checked/.test(r))).toEqual([false, true]);
  });
  it('a viewer and a member see the options and who approves, and nothing to approve or edit with', () => {
    for (const role of ['viewer', 'member', 'client_viewer'] as const) {
      const h = html(<ClicksTab d={data({ canApprove: false, pages: [page({ change: change() })] })} />, { role });
      expect(text(h)).toContain('CRM setup for small teams');
      expect(text(h).replace(/\s+/g, ' ')).toContain('An owner or admin of Acme can edit and approve one of these.');
      expect(h).not.toMatch(/type="radio"|<textarea|Approve option|Keep my current text/);
    }
  });
  it('a hold stops the approval and says why', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ change: change(), hold: 'This page is being looked after.' })] })} />);
    expect(buttons(h, 'Approve option')[0]).toMatch(/ disabled=""/);
    expect(text(h)).toContain('This page is being looked after.');
  });
  it('the cut is a note on the phone and on the computer, never an error', () => {
    const long = { title: 'CRM setup for small and growing teams with training, migration, reporting and support included', description: 'word '.repeat(40).trim() };
    const [shown, rest] = cutTitle(long.title, 'desktop');
    expect(shown + rest).toBe(long.title);
    expect(rest.startsWith(' ')).toBe(true);
    const notes = cutNotes(long).join(' ');
    expect(notes).toContain('On a computer');
    expect(notes).toMatch(/on a phone/i);
    expect(notes).toContain('cut the end of the description');
    expect(checkDraft({ ...long, h1: '' }, change(), page()).errors).toEqual([]);
    expect(cutNotes({ title: 'CRM setup', description: 'Short.' })).toEqual([]);
    const h = html(<SnippetPreview url={URL1} text={long} device="phone" />);
    expect(text(h).replace(/\s+/g, ' ')).toContain('reporting');   // nothing of the text is hidden
    expect(h).toContain('decoration-dashed');
  });
  it('server text is text, never HTML', () => {
    const o = change().options[0]!;
    const h = html(<ClicksTab d={data({ pages: [page({ title: '<img src=x>', change: change({ options: [{ ...o, reason: '<b>bold</b>' }] }) })] })} />);
    expect(h).not.toMatch(/<img src="?x|<b>bold/);
    expect(h).toContain('&lt;b&gt;bold');
  });
});

describe('the live checks of an edited text', () => {
  const check = (t: Partial<typeof chosen>) => checkDraft({ ...chosen, ...t }, change(), page());
  it('an option as offered passes', () => {
    expect(check({})).toEqual({ errors: [], warnings: [], onApprove: [], fields: {} });
  });
  it('stops an empty title, bait, the same text and a lost search word', () => {
    expect(check({ title: '' }).errors).toEqual(['The title is empty.']);
    expect(check({ title: 'CRM setup: you won\'t believe it' }).errors.join()).toContain('clickbait');
    expect(checkDraft({ title: 'CRM setup services', description: 'We do CRM.', h1: '' }, change(), page()).errors.join()).toContain('same as the text on the page now');
    expect(check({ title: 'Help for small teams' }).errors.join()).toContain('no longer says');
  });
  it('a number it cannot look up is left to the server, not called wrong', () => {
    const r = check({ description: 'Ready in 30 days.' });
    expect(r.errors).toEqual([]);
    expect(r.onApprove[0]).toContain('"30 days" is new. When you approve, we look it up');
    // 14 is in an option the server already checked
    expect(check({ description: 'Ready in 14 days.' }).onApprove).toEqual([]);
  });
  it('with what the server checks against, the answer is final: known numbers pass, others and taken titles stop', () => {
    const c = { ...change(), check: { pageText: 'CRM setup in 30 days for small teams', facts: '', brandNames: ['Acme'], otherTitles: ['CRM prices'], mainSearch: 'crm setup', clickedSearches: ['crm setup'] } };
    expect(checkDraft({ ...chosen, description: 'Ready in 30 days.' }, c, page())).toMatchObject({ errors: [], onApprove: [] });
    expect(checkDraft({ ...chosen, description: 'Ready in 45 days.' }, c, page()).errors.join()).toContain('"45 days" is not on the page');
    expect(checkDraft({ title: 'CRM prices', description: 'What it costs.', h1: '' }, { ...c, before: { title: 'Prices', description: '', h1: '' } }, page()).errors.join()).toContain('already has this title');
  });
  it('the earlier text goes back word for word whatever it says; edited, it is checked', () => {
    const old = { title: 'Best CRM 2019', description: 'The best.', h1: '' };
    const c = { ...change(), restoresId: 'x', options: [{ ...old, reason: '', recommended: true, issues: [] }], check: { pageText: 'CRM', facts: '', brandNames: [], otherTitles: [], mainSearch: 'crm setup', clickedSearches: [] } };
    expect(checkDraft(old, c, page()).errors).toEqual([]);
    expect(checkDraft({ ...old, description: 'The best in 2020.' }, c, page()).errors.length).toBeGreaterThan(0);
  });
  it('a new title without its description is not called finished', () => {
    const r = lastCheckText({ at: '2026-12-20T00:00:00Z', found: 'new_text', title: 'x', missing: ['description', 'h1'] }, '20 Dec');
    expect(r.tone).toBe('warning');
    expect(r.text).toContain('not the approved description and main heading');
  });
  it('each error names its field', () => {
    const c = change();
    const p = page();
    expect(checkDraft({ ...chosen, description: '' }, c, p).fields).toEqual({ description: expect.any(String) });
    expect(Object.keys(checkDraft({ ...chosen, title: "You won't believe this CRM setup" }, c, p).fields)).toEqual(['title']);
    expect(Object.keys(checkDraft({ ...chosen, description: 'x '.repeat(300) }, c, p).fields)).toContain('description');
    expect(checkDraft(chosen, c, p).fields).toEqual({});
  });
  it('refuses more than the server takes', () => {
    expect(check({ description: 'word '.repeat(90) }).errors.join()).toContain('too long');
  });
});

describe('approved: put it on the website', () => {
  it('copy buttons, the e-mail to the developer, the guide and the check', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ change: approved() })] })} />);
    const t = text(h).replace(/\s+/g, ' ');
    for (const s of ['Approved on 21 Dec 2026 by Sam Lee.', 'Copy title', 'Copy description', 'Copy both', 'Send to my developer', 'Show me how', 'It is live, check now', 'Do not use this text', 'We also look by ourselves once a day.']) expect(t).toContain(s);
    expect(t).not.toContain('Copy heading');
    const mail = decodeURIComponent(developerMail(URL1, approved().before, { ...chosen, h1: 'A new heading' }));
    for (const s of ['mailto:?subject=', URL1, chosen.title, chosen.description, 'A new heading']) expect(mail).toContain(s);
    expect(h).toContain('href="mailto:?subject=');
  });
  it('a member can check, a viewer cannot; neither can put the text aside', () => {
    const c = approved();
    const member = withChange(c, { canApprove: false }, { role: 'member' });
    expect(member).toContain('It is live, check now');
    expect(member).not.toContain('Do not use this text');
    expect(withChange(c, { canApprove: false }, { role: 'viewer' })).not.toMatch(/check now|Do not use/);
  });
  it('a hold does not stop looking at the live page', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ change: approved(), hold: 'Wait.' })] })} />);
    expect(buttons(h, 'It is live, check now')[0]).not.toMatch(/ disabled=""/);
  });
  it('what the last check found, with its time', () => {
    const at = '2026-12-22T09:30:00Z';
    const say = (found: 'new_text' | 'old_text' | 'other_text' | 'unread') => lastCheckText({ at, found, title: 'CRM | Acme Ltd' }, '22 Dec 2026, 09:30');
    expect(say('new_text')).toEqual({ tone: 'good', text: 'We read the page on 22 Dec 2026, 09:30 and found the approved text.' });
    expect(say('old_text').text).toContain('still had the text from before');
    expect(say('other_text').text).toContain('"CRM | Acme Ltd"');
    expect(say('unread').text).toContain('we cannot say which text is on it');
    expect(withChange(approved({ lastCheck: { at, found: 'old_text', title: 'x' } }))).toContain('We read the page on 22 Dec 2026');
  });
  it('an earlier text being put back says so', () => {
    expect(withChange(approved({ restoresId: 'c0' }))).toContain('The earlier text is ready to go back on the page.');
    expect(withChange(approved({ restoresId: 'c0' }))).toContain('Put the earlier title and description back on your website');
    const t = withChange(change({ restoresId: 'c0', options: [{ ...change().options[0]!, recommended: true }] }));
    for (const s of ['Approve the earlier title and description, then put them back on your website', 'The earlier text, as Google may show it', 'Approve the earlier text', 'Keep the text of today']) expect(t).toContain(s);
    expect(t).not.toMatch(/Recommended|Option 1|One option passed/);
  });
  it('the look at the moment of the approval is no news, a later one is', () => {
    const at = '2026-12-21T10:00:00Z';
    expect(withChange(approved({ lastCheck: { at, found: 'old_text', title: 'x' } }))).toContain('Your website still has the earlier text, as it should');
    expect(withChange(approved({ lastCheck: { at: '2026-12-22T09:30:00Z', found: 'old_text', title: 'x' } }))).toContain('it still had the text from before');
  });
});

describe('live and being measured', () => {
  it('waits for Google, then names the day the result can be read', () => {
    const live = withChange(approved({ status: 'live', liveAt: '2026-12-22T10:00:00Z' }));
    expect(live).toContain('The new text is on the page since 22 Dec 2026. We are waiting for Google to read the page again.');
    expect(live).toContain('The date of the result shows here once Google has read the page.');
    expect(live).toContain('Ask Google to read it sooner');
    const testing = withChange(approved({ status: 'testing', liveAt: '2026-12-22T10:00:00Z', crawledAt: '2026-12-24T10:00:00Z', resultFrom: '2027-01-24' }));
    expect(testing).toContain('Google read the page on 24 Dec 2026.');
    expect(testing).toContain('The result can be read from 24 Jan 2027.');
    for (const t of [live, testing]) expect(t).not.toMatch(/check now|Copy both|Do not use/);
  });
  it('the title is live and the description is not: still to do, with the text and the check, until Google has read the page', () => {
    const lastCheck = { at: '2026-12-22T10:00:00Z', found: 'new_text' as const, title: chosen.title, missing: ['description' as const] };
    const c = approved({ status: 'live', liveAt: '2026-12-22T10:00:00Z', lastCheck });
    const t = withChange(c);
    for (const s of ['The new title is on the page. Add the approved description too', 'Copy description', 'Send to my developer', 'I added it, check now']) expect(t).toContain(s);
    expect(t).not.toMatch(/Nothing to do now|Do not use this text/);
    expect(startsOpen(page({ change: c }))).toBe(true);
    const testing = withChange({ ...c, status: 'testing', crawledAt: '2026-12-24T10:00:00Z', resultFrom: '2027-01-24' });
    expect(testing).toContain('leave it as it is until the result is here');
    expect(testing).not.toMatch(/check now|Add it too/);
  });
  it('the earlier text can go back while the new one is live or measured, for who may approve', () => {
    for (const status of ['live', 'testing'] as const) {
      expect(withChange(approved({ status }))).toContain('Put the earlier text back');
      expect(withChange(approved({ status }), { canApprove: false }, { role: 'member' })).not.toContain('Put the earlier text back');
      expect(withChange(approved({ status, restoresId: 'c0' }))).not.toContain('Put the earlier text back');
    }
  });
});

describe('finished changes', () => {
  const done = (r: SnippetChangeView['result'], over: Partial<SnippetChangeView> = {}) => approved({ id: 'c9', url: 'https://acme.example/old', status: 'done', liveAt: '2026-11-01T00:00:00Z', result: r, ...over });
  it('each verdict in plain words, with its range', () => {
    const t = (r: Parameters<typeof result>[0]) => tab({ finished: [done(result(r))] });
    const up = t({});
    for (const s of ['Up', 'people clicked this page 24% more often at the same places', '(range: between +3% and +49%)', '40 clicks in the 28 days before, 52 in the 28 days after.', 'It does not prove that the new text caused it.', 'Put the earlier text back']) expect(up).toContain(s);
    expect(t({ verdict: 'down', change: -0.3, range: [-0.5, -0.1] })).toContain('30% less often');
    expect(t({ verdict: 'no_clear_change', change: 0.02, range: [-0.12, 0.15] })).toContain('No clear change');
    expect(t({ verdict: 'not_enough_data', change: 0.1, range: [-0.3, 0.6] })).toContain('The real change could be anywhere between -30% and +60%.');
    const not = t({ verdict: 'not_tested', change: null, range: null });
    expect(not).toContain('When we last read the results page, Google did not show the new title');
    expect(not).not.toContain('in the 28 days before');
    expect(resultText({ verdict: 'not_enough_data', change: null, range: null })).toBe('There were too few clicks to say.');
    expect(resultText({ verdict: 'not_enough_data', change: null, range: null, lacking: 'pages' })).toMatch(/Too few of your other pages stayed unchanged/);
    expect(resultText({ verdict: 'not_enough_data', change: null, range: null, lacking: 'shown' })).toMatch(/Google did not show this page at a place where a title can win clicks/);
    expect(t({ notes: ['On 1 Dec 2026 Google showed "Pricing".'] })).toContain('On 1 Dec 2026 Google showed "Pricing".');
  });
  it('not a clean test, with the reasons', () => {
    const t = tab({ finished: [done(result({ clean: false, reasons: ['The page was rewritten on 9 Dec 2026.'] }))] });
    expect(t).toContain('Not a clean test');
    expect(t).toContain('The page was rewritten on 9 Dec 2026.');
  });
  it('together stands above the list, and only when there is one', () => {
    const t = tab({ finished: [done(result())], together: { ...result()!, pages: 3 } });
    expect(t).toContain('Taken together, the 3 pages with a clean test were clicked 24% more often after their changes');
    expect(t.indexOf('Taken together')).toBeLessThan(t.indexOf('Put the earlier text back'));
    expect(tab({ finished: [done(result())] })).not.toContain('Taken together');
    expect(togetherText({ verdict: 'not_enough_data', change: null, range: null, pages: 2 })).toContain('do not have enough clicks yet');
    expect(togetherText({ verdict: 'not_enough_data', change: 0.01, range: [-0.3, 0.45], pages: 2 })).toContain('do not tell us yet whether the changes helped: the real change could be anywhere between -30% and +45%');
  });
  it('putting the earlier text back: owner and admin, and not while another change of the page is open', () => {
    expect(tab({ finished: [done(result())], canApprove: false }, { role: 'viewer' })).not.toContain('Put the earlier text back');
    const h = html(<ClicksTab d={data({ pages: [page({ change: approved() })], finished: [done(result(), { url: URL1 })] })} />);
    expect(buttons(h, 'Put the earlier text back')[0]).toMatch(/ disabled=""/);
    expect(text(h)).toContain('Another change of this page is still open.');
  });
});

describe('a title after which people clicked less', () => {
  const down = approved({ id: 'c7', status: 'done', liveAt: '2026-11-01T00:00:00Z', result: result({ verdict: 'down', change: -0.3, range: [-0.5, -0.1] }) });
  it('the way back is the page\'s first action, before three more options for credits', () => {
    const t = tab({ pages: [page({ wentDown: 'c7' })] });
    expect(t).toContain('Put the earlier title and description back: people clicked this page less after its last new title');
    expect(t.indexOf('Put the earlier text back')).toBeGreaterThan(-1);
    expect(t.indexOf('Put the earlier text back')).toBeLessThan(t.indexOf('Write 3 options'));
    expect(openLabel(page({ wentDown: 'c7' }))).toBe('See why, and put it back');
    expect(tab({ pages: [page({ wentDown: 'c7' })], canApprove: false }, { role: 'viewer' })).not.toContain('Put the earlier text back');
  });
  it('a hold stops new texts, not the way back', () => {
    const hold = 'We are looking after this page because its place in Google fell.';
    const h = html(<ClicksTab d={data({ pages: [page({ wentDown: 'c7', hold })] })} />);
    expect(buttons(h, 'Put the earlier text back')[0]).not.toMatch(/ disabled=""/);
    expect(buttons(h, 'Write 3 options')[0]).toMatch(/ disabled=""/);
    expect(text(h)).toContain('No new text can be written for this page now');
    const back = html(<ClicksTab d={data({ pages: [page({ hold, change: change({ restoresId: 'c7', options: [{ ...change().options[0]!, recommended: true }] }) })] })} />);
    expect(buttons(back, 'Approve the earlier text')[0]).not.toMatch(/ disabled=""/);
    expect(text(back)).not.toContain('Nothing can be started for this page now');
  });
  it('stands first among the finished ones', () => {
    const up = approved({ id: 'c8', status: 'done', result: result() });
    expect(inOrder([up, down]).map((c) => c.id)).toEqual(['c7', 'c8']);
    expect(inOrder([up, { ...down, restoresId: 'c1' }]).map((c) => c.id)).toEqual(['c8', 'c7']);
  });
  it('a hold does not stop the way back; once asked for, it says where to go on', () => {
    const h = html(<ClicksTab d={data({ pages: [page({ hold: 'Wait until 3 Jan 2027.' })], finished: [down] })} />);
    expect(buttons(h, 'Put the earlier text back')[0]).not.toMatch(/ disabled=""/);
    const made = tab({ pages: [page({ change: change({ id: 'c9', restoresId: 'c7' }) })], finished: [down] });
    expect(made).toContain('Approve it in the list above, then put it on your website. Go to the page');
    expect(made).not.toContain('Put the earlier text back');
  });
});

describe('a link to one page', () => {
  const pages = Array.from({ length: 8 }, (_, i) => page({ id: `p${i}`, url: `https://acme.example/p${i}` }));
  const at = (id: string) => html(<ClicksTab d={data({ pages })} />, { at: `/o/org-1/sites/site-1/search?tab=clicks&page=${id}` });
  it('opens the list and the row it names, and only that', () => {
    expect(at('p7')).toContain('id="page-p7"');
    expect(buttons(at('p7'), 'Close').filter((b) => /aria-controls="click-page-/.test(b)).map((b) => /click-page-(\w+)/.exec(b)![1])).toEqual(['p7']);
    expect(at('p1')).not.toContain('id="page-p7"');
    expect(at('gone')).toBe(html(<ClicksTab d={data({ pages })} />));
  });
  it('every row has one heading that can take the focus and one place that says what is new', () => {
    const h = html(<ClicksTab d={data()} />);
    expect(h.match(/tabindex="-1"/gi)).toHaveLength(1);
    expect(h.match(/role="status"/g)).toHaveLength(1);
  });
});

describe('what no title can win', () => {
  it('counts and explains, without calling it a loss', () => {
    const t = tab({});
    for (const s of ['Times shown that no title can win', 'Requests that read like a brief to an AI assistant 320', 'Searches for another company 85', 'Not reported', 'They are not clicks you lost.']) expect(t).toContain(s);
    expect(notWinnableRows({ prompts: 1, otherBrand: 1, aiAnswers: 0 })[2]!.count).toBe('0');
    expect(tab({ notWinnable: { prompts: 0, otherBrand: 0, aiAnswers: null } })).not.toContain('no title can win');
  });
});

describe('no reading, an old one, an error', () => {
  const none = { period: null, previous: null, change: null, hiddenShare: null, deepShare: null, pages: [], fetchedAt: null } as const;
  it('every empty case says what fills it, and who can act gets the action', () => {
    const nc = tab({ ...none, pages: [], empty: 'not_connected' });
    for (const s of ['Search Console is not connected', 'Connect Search Console', 'Show me how']) expect(nc).toContain(s);
    expect(tab({ ...none, pages: [], empty: 'not_connected' }, { role: 'viewer' })).not.toContain('Connect Search Console');
    expect(tab({ ...none, pages: [], empty: 'expired' })).toContain('We cannot read Search Console for the whole website');
    expect(tab({ ...none, pages: [], empty: 'first_reading' })).toContain('The first reading is on its way');
    expect(tab({ ...none, pages: [], empty: 'no_data' })).toContain('Google has no search figures for this website yet');
    expect(nc).not.toContain('Where your next clicks can come from');
  });
  it('a stale reading shows its date', () => {
    expect(tab({ stale: true })).toMatch(/The last reading of Google's figures did not work You see the reading of 26 Dec 2026/);
  });
  it('access that was lost asks for it, also while an older reading is shown', () => {
    const t = tab({ stale: true, accessLost: true });
    for (const s of ['We cannot read Search Console for the whole website', 'You see the reading of 26 Dec 2026', 'Connect it again']) expect(t).toContain(s);
    expect(t).not.toContain('We try again by ourselves');
    expect(tab({ stale: true, accessLost: true }, { role: 'viewer' })).not.toContain('Connect it again');
  });
  it('a refresh that failed keeps the figures and offers another try', () => {
    const t = text(html(<ClicksTab d={data()} q={{ isError: true, error: new Error('Cannot reach the server.'), refetch: (async () => ({})) as never }} />));
    for (const s of ['These figures could not be refreshed', 'Cannot reach the server.', 'Try again', 'Where your next clicks can come from']) expect(t).toContain(s);
  });
});

describe('the Off / Trial / On switch', () => {
  it('platform admins only, and nothing while the server does not answer', () => {
    expect(html(<ClickRateModeCard />, { clicks: { mode: 'off' } })).toBe(html(null));
    expect(html(<ClickRateModeCard />, { platformAdmin: true })).toBe(html(null));
    const t = text(html(<ClickRateModeCard />, { clicks: { mode: 'off' }, platformAdmin: true }));
    for (const s of ['Clicks to win', 'Off', 'Trial', 'On', 'nobody sees the tab']) expect(t).toContain(s);
  });
  it('says what a trial shows to whom', () => {
    expect(text(html(<ClickRateModeEditor start="shadow" orgId="org-1" siteId="site-1" domain="acme.example" />))).toContain('only platform admins see the tab');
  });
});

describe('copy', () => {
  it('no internal names, no typographic tells, no claim that a title caused anything, in any state', () => {
    const states = [
      tab({}),
      tab({ mode: 'shadow', stale: true }),
      ...(['writing', 'proposed', 'approved', 'live', 'testing', 'failed', 'done', 'dismissed'] as const).map((status) => withChange(approved({ status }))),
      tab({ pages: [page({ kind: 'ranking' })], finished: (['up', 'down', 'no_clear_change', 'not_enough_data', 'not_tested'] as const).map((verdict, i) => approved({ id: `f${i}`, url: `https://acme.example/f${i}`, status: 'done', result: result({ verdict }) })), together: { ...result()!, pages: 2 } }),
      ...(['not_connected', 'expired', 'first_reading', 'no_data'] as const).map((empty) => tab({ empty })),
      ...Object.values(CAUSE_TEXT),
      text(html(<ClickRateModeCard />, { clicks: { mode: 'off' }, platformAdmin: true })),
    ];
    for (const s of states) {
      expect(s).not.toMatch(BANNED);
      expect(s.replace('They are not clicks you lost.', '')).not.toMatch(CAUSED);
    }
  });
});
