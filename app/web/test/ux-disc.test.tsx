import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { Me, Org, Recommendation, Site, SiteTask } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { DetailsDisclosure, explainerPref, OnceExplainer, splitFirstSentence, splitHowWeCheck } from '@/components/insight/once';
import { SiteTaskRow } from '@/components/site/SiteTasks';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { prefKey } from '@/lib/user-prefs';
import { ThemeProvider } from '@/lib/theme';
import { RecommendationItem } from '@/pages/site/_components/recommendations';
import { text } from './renderReport';

// UX review 2026-11-28, UX-3 (progressive disclosure): show-once explainers, one "Details" toggle per recommendation, the check part of a
// site step folded. The Node test environment has no window: a small localStorage stub stands in for the browser where a test needs one.

const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'example.com', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', timezone: 'UTC', autopilotLevel: 2 } as Site;
const org: Org = { id: ORG, name: 'Example', slug: 'example', industry: '', size: '', website: '', monthlyBudgetUsd: 0, disabled: false, onboardingStep: 'done', onboardedAt: '2026-10-01T00:00:00.000Z', createdAt: '2026-10-01T00:00:00.000Z', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@example.com', name: 'Owner', mfaEnabled: false }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={['/o/c1/sites/s1/recommendations']}>
              <OrgContext.Provider value={{ me, org, role: 'owner', sites: [site], can: makeCan('owner') }}>
                <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
              </OrgContext.Provider>
            </MemoryRouter>
          </GuideProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

/** a browser with this storage (no document: the components only read localStorage) */
function withStorage(store: Record<string, string>) {
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => void (store[k] = v),
      removeItem: (k: string) => void delete store[k],
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => true,
  };
}
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

/** the markup without the closed (inert) panels: what a person sees before opening anything */
function visible(html: string): string {
  let out = html;
  for (;;) {
    const at = out.indexOf('inert=""');
    if (at < 0) return out;
    const start = out.lastIndexOf('<div', at);
    let depth = 0;
    let i = start;
    const re = /<div\b|<\/div>/g;
    re.lastIndex = start;
    let m: RegExpExecArray | null;
    while ((m = re.exec(out))) {
      depth += m[0] === '</div>' ? -1 : 1;
      i = re.lastIndex;
      if (depth === 0) break;
    }
    out = out.slice(0, start) + out.slice(i);
  }
}
const chars = (html: string) => text(html).trim().length;

const explainer = (
  <OnceExplainer id="ladder-how" title="How a keyword ladder works" summary="Six steps, easy pages first.">
    <p>Plan, write, publish, check, climb, win.</p>
  </OnceExplainer>
);

describe('OnceExplainer', () => {
  it('the first time: open, with a "Got it" button', () => {
    const html = render(explainer);
    const t = text(html);
    expect(t).toContain('How a keyword ladder works');
    expect(t).toContain('Plan, write, publish, check, climb, win.');
    expect(t).toContain('Got it');
    expect(html).toContain('aria-label="Got it, hide how a keyword ladder works"');
    expect(html).not.toContain('inert');
    expect(html).not.toContain('aria-expanded');
  });

  it('once dismissed: a small link that opens it again, the panel closed but still in the markup', () => {
    withStorage({ [prefKey(null, explainerPref('ladder-how'))]: 'true' });
    const html = render(explainer);
    const link = html.match(/<button[^>]*data-explainer-link="ladder-how"[^>]*>/)?.[0] ?? '';
    expect(link).toContain('aria-expanded="false"');
    const controls = link.match(/aria-controls="([^"]+)"/)?.[1] ?? '';
    expect(controls).not.toBe('');
    expect(html).toMatch(new RegExp(`id="${controls}"[^>]*inert=""`));
    // every word is still reachable (inside the closed panel), none of it in the default view but the link
    expect(text(html)).toContain('Plan, write, publish, check, climb, win.');
    const v = text(visible(html));
    expect(v).toContain('How a keyword ladder works');
    expect(v).not.toContain('Plan, write, publish');
  });

  it('simplify off: always open, no "Got it", even when dismissed before', () => {
    withStorage({ 'alv.flags': JSON.stringify({ simplify: false }), [prefKey(null, explainerPref('ladder-how'))]: 'true' });
    const html = render(explainer);
    expect(text(html)).toContain('Plan, write, publish, check, climb, win.');
    expect(text(html)).not.toContain('Got it');
    expect(html).not.toContain('inert');
    expect(html).not.toContain('data-explainer-link');
  });
});

describe('DetailsDisclosure and the text splitters', () => {
  it('collapsed under "Details" with simplify on; the children as they are with it off', () => {
    const on = render(<DetailsDisclosure>How we check it: the daily check.</DetailsDisclosure>);
    expect(on).toMatch(/aria-expanded="false"[^>]*>.*Details/);
    expect(text(on)).toContain('How we check it: the daily check.');
    expect(text(visible(on))).not.toContain('the daily check');
    withStorage({ 'alv.flags': JSON.stringify({ simplify: false }) });
    const off = render(<DetailsDisclosure>How we check it: the daily check.</DetailsDisclosure>);
    expect(text(off)).toContain('How we check it: the daily check.');
    expect(off).not.toContain('aria-expanded');
    expect(off).not.toContain('inert');
  });

  it('splits the first sentence only at a real sentence end, and never changes a word', () => {
    expect(splitFirstSentence('Add a link from your home page. It helps Google find the page sooner.')).toEqual({ first: 'Add a link from your home page.', rest: 'It helps Google find the page sooner.' });
    expect(splitFirstSentence('Use e.g. a 301 redirect on devaicon.com to the 1.5 version.')).toEqual({ first: 'Use e.g. a 301 redirect on devaicon.com to the 1.5 version.', rest: '' });
    expect(splitFirstSentence('Too short. Then the rest of it.')).toEqual({ first: 'Too short. Then the rest of it.', rest: '' });
    expect(splitHowWeCheck('Publish an article on LinkedIn. How we check it: paste its address below.')).toEqual({ what: 'Publish an article on LinkedIn.', check: 'How we check it: paste its address below.' });
    expect(splitHowWeCheck('How we check it: paste its address below.')).toEqual({ what: 'How we check it: paste its address below.', check: '' });
  });
});

const rec: Recommendation = {
  id: 'ai:indexnow',
  category: 'ai',
  priority: 'high',
  title: 'Add the IndexNow key file to your website',
  detail: 'Bing, Copilot and other search engines hear about every new or updated page the same week. It is one small text file at the root of example.com and takes two minutes.',
  action: { label: 'Open the AI page', page: 'ai' },
  rule: { why: 'New pages reach Bing and Copilot answers sooner.', how: 'Upload the file we give you to the root of your website.', guide: 'indexnow-key-file', check: 'We fetch the file from your website', checkWhen: 'every day', canCheckNow: true },
  state: 'open',
  stateAt: '2026-11-20T00:00:00.000Z',
  firstSeenAt: '2026-11-20T00:00:00.000Z',
};

describe('a Recommendations card (UX-3)', () => {
  it('shows the title, one line and the buttons; Why / How / How we check it behind one closed "Details" toggle', () => {
    const html = render(
      <ul>
        <RecommendationItem rec={rec} siteId="s1" />
      </ul>,
    );
    const toggle = html.match(/<button[^>]*aria-expanded="[^"]*"[^>]*>(?:(?!<\/button>).)*Details/)?.[0] ?? '';
    expect(toggle).toContain('aria-expanded="false"');
    expect(toggle).toMatch(/aria-controls="[^"]+"/);
    const v = text(visible(html));
    expect(v).toContain('Add the IndexNow key file to your website');
    expect(v).toContain('Bing, Copilot and other search engines hear about every new or updated page the same week.');
    expect(v).toContain('Open the AI page');
    expect(v).toContain('Not relevant');
    expect(v).not.toContain('Why:');
    expect(v).not.toContain('How we check it');
    expect(v).not.toContain('Recommended since');
    // nothing lost: every part is still in the markup (closed, inert)
    const all = text(html);
    for (const s of ['Why:', 'How to do it:', 'How we check it:', 'It is one small text file at the root of example.com', 'Recommended since']) expect(all).toContain(s);
  });

  it('simplify off: the card as before (full detail, "Recommended since" on the card, the old toggle label)', () => {
    withStorage({ 'alv.flags': JSON.stringify({ simplify: false }) });
    const html = render(
      <ul>
        <RecommendationItem rec={rec} siteId="s1" />
      </ul>,
    );
    const v = text(visible(html));
    expect(v).toContain('It is one small text file at the root of example.com');
    expect(v).toContain('Recommended since');
    expect(v).toContain('Why, how, and how we check it');
  });

  it('default view is shorter (visible characters, before vs after)', () => {
    const card = (
      <ul>
        <RecommendationItem rec={rec} siteId="s1" />
      </ul>
    );
    const after = chars(visible(render(card)));
    withStorage({ 'alv.flags': JSON.stringify({ simplify: false }) });
    const before = chars(visible(render(card)));
    console.log(`[UX-3] Recommendations card visible characters: before ${before}, after ${after}`);
    expect(after).toBeLessThan(before);
  });
});

describe('a site step (UX-3)', () => {
  const task: SiteTask = {
    key: 'ai_rank:L12:p:aip_1', kind: 'ai_rank', state: 'todo', reopened: false, doneAt: null, lastCheck: null, severity: 'info',
    title: 'A LinkedIn article by a named person', detail: 'A named person on your team writes about the topic. How we check it: paste its address below.', values: [], guide: 'ai-rank-earned-mention', guideVars: {}, skipped: null,
    address: { required: true, label: 'The address of your LinkedIn article', value: '' },
  };
  it('what to do and the buttons stay in view; the check part folds under "Details"', () => {
    const html = render(
      <ul>
        <SiteTaskRow task={task} />
      </ul>,
    );
    const v = text(visible(html));
    expect(v).toContain('A named person on your team writes about the topic.');
    expect(v).toContain("I've done it, check now");
    expect(v).toContain('Skip');
    expect(v).not.toContain('paste its address below');
    expect(text(html)).toContain('How we check it: paste its address below.');
  });
});

describe('splitFirstSentence never cuts after an abbreviation (review 2026-11-28)', () => {
  it('keeps "e.g. Google", "approx. 40", "No. 1", "vs. Ahrefs" and a numbered "1. Open" in the first sentence', () => {
    for (const t of ['Compare your page with the leaders, e.g. Google Business listings. Then fix it.', 'Your page gets approx. 40 visits a month from this search. Then fix it.', 'The guide ranks No. 1 for its brand search today. Then fix it.', 'Your link profile trails the leaders vs. Ahrefs data today. Then fix it.', 'Do these steps in order now: 1. Open the page. Then fix it.']) {
      const { first, rest } = splitFirstSentence(t);
      expect(rest).toBe('Then fix it.');
      expect(first + ' ' + rest).toBe(t);
    }
  });
});
