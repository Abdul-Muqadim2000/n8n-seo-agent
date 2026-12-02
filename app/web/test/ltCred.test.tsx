import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { autopilotRows, formatCredits, type Me, type MonitorSettings, type Org, type ProfileFields, type Site } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { DEFAULT_MONITORS, MonitoringCost } from '@/components/site/MonitorSettingsFields';
import { LevelChoices } from '@/components/site/AutopilotLevel';
import { completeProfile, ProfileForm, profileChecks } from '@/components/site/ProfileForm';
import { needsCheck } from '@/components/site/StoredFacts';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { kiCompetitorsHeadline, type KiComp } from '@/lib/ki';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import { toCredits } from '@/lib/credits';
import ToolsPage from '@/pages/tools/ToolsPage';
import { VerdictForm } from '@/pages/tools/_components/forms/research';
import { text } from './renderReport';

// Launch test 2026-12-01 (failed production checks, cluster "credits and settings"): devaicon.com shapes, anonymised.

const ORG = 'c1';
const site: Site = { id: 's1', orgId: ORG, domain: 'devaicon.com', country: 'United Arab Emirates', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active', autopilotLevel: 2 } as Site;
const org: Org = { id: ORG, name: 'Devaicon', slug: 'devaicon', onboardingStep: 'done', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@example.com', name: 'Owner', mfaEnabled: false }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, seed: (qc: QueryClient) => void = () => undefined) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, enabled: false } } });
  seed(qc);
  return renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <GuideProvider>
            <MemoryRouter initialEntries={['/o/c1/tools']}>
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

// ---------------------------------------------------------------- TR-C1: one monthly figure on Pipeline, Credits and Website settings
// production 2026-12-01: devaicon's monitors (every AI engine, 10 questions, pulse, growth, backlinks, link builder, audit), 2 pages a
// week, level 2, three keyword ladders. Pipeline and Credits: about 644 credits a month; settings: 1,398 with "Rank checks: Off".
const DEVAICON: MonitorSettings = {
  ...DEFAULT_MONITORS,
  aiVisibility: true,
  aiEngines: ['chatgpt', 'perplexity', 'gemini', 'claude', 'ai_overview', 'ai_mode'],
  aiPromptsMax: 10,
  aiPulse: true,
  aiGrowth: true,
  aiPagesPerMonth: 2,
  backlinks: true,
  linkBuilder: true,
  auditMonthly: true,
  auditPages: 200,
} as MonitorSettings;
const PLAN = { level: 2 as const, writing: true, ranking: true };
const MEASURED = { monthly: 644, rows: { site_report: 7, ai_visibility: 120, ai_pulse: 10, ai_growth: 8, backlinks: 40, link_builder: 15, rank_tracker: 6, audit: 5, blog_posts: 430 } };

describe('Website settings, Tracking & monitors: the same monthly figure as the Pipeline and Credits pages (TR-C1)', () => {
  it('shows the measured month, not the price list, and rank checks on for a website with ladders', () => {
    const t = text(render(<MonitoringCost monitors={DEVAICON} blogsPerWeek={2} plan={PLAN} measured={MEASURED} saved={{ monitors: DEVAICON, blogsPerWeek: 2 }} />));
    const priceList = toCredits(autopilotRows(DEVAICON, 2, PLAN).reduce((x, r) => x + r.usd, 0));
    expect(t).toContain('644');
    expect(t).not.toContain(formatCredits(priceList, { unit: false }));
    expect(t).toMatch(/Rank checks[^|]*?6 credits/);
    expect(t).toContain('the same figure as your Pipeline and Credits pages');
  });

  it('a change not saved yet moves the figure by that row only', () => {
    const off = { ...DEVAICON, backlinks: false };
    const t = text(render(<MonitoringCost monitors={off} blogsPerWeek={2} plan={PLAN} measured={MEASURED} saved={{ monitors: DEVAICON, blogsPerWeek: 2 }} />));
    expect(t).toContain('604');
    expect(t).toContain('a change you have not saved yet is priced from the price list');
  });

  it('the autopilot level picker reads the same month at the saved level', () => {
    const t = text(render(<LevelChoices value={2} onChange={() => undefined} monitors={DEVAICON} pagesPerWeek={2} writing ranking measured={MEASURED} current={2} />));
    expect(t).toContain('About 644 credits a month');
  });

  it('while the ladders load, no figure priced without them (the 1,398 with "Rank checks: Off")', () => {
    const t = text(render(<MonitoringCost monitors={DEVAICON} blogsPerWeek={2} loading measured={null} saved={{ monitors: DEVAICON, blogsPerWeek: 2 }} />));
    expect(t).not.toMatch(/\d[\d,]* credits \/ month/);
    expect(t).not.toContain('Off');
  });
});

// ---------------------------------------------------------------- UX-8: one credit wording on Run an analysis and the forms
describe('Run an analysis: one figure per tool, "about N" for a quote, "from N" for a minimum (UX-8)', () => {
  it('the tool cards never show two figures or a bare one', () => {
    const t = text(render(<ToolsPage />));
    expect(t).not.toContain('with the page');
    expect(t).not.toMatch(/full report \d/);
    // every credit figure on the cards reads "about N credits" or "from N credits"
    for (const m of t.matchAll(/(\S+) (\d[\d,]*) credits?\b/g)) expect(['about', 'from'], m[0]).toContain(m[1]);
  });

  it('the verdict form says its price one way ("about N credits"), and the meter does not repeat it', () => {
    const html = render(<VerdictForm initialSiteId="s1" prefill={{ siteId: "s1", keyword: "software development in dubai" }} />, (qc) =>
      qc.setQueryData([...qk.org(ORG), 'billing'], { enforced: true, limits: { onDemandMonthly: null }, onDemandAvailable: 500, usage: { total: 10 }, month: { autopilotUsed: 0, onDemandUsed: 10 }, costPerOutcome: [], reservedForAutopilot: 0 }),
    );
    const t = text(html);
    const figures = [...t.matchAll(/(\S+) (\d[\d,]*) credits?\b/g)].filter((m) => !/available|left|month/.test(t.slice(m.index!, m.index! + m[0].length + 25)));
    expect(figures.length).toBeGreaterThan(0);
    for (const m of figures) expect(m[1], m[0]).toBe('about');
    expect(t).not.toMatch(/This one: /);
  });
});

// ---------------------------------------------------------------- TR-D3: a stored profile that mixes two countries says so on load
const MIXED: ProfileFields = completeProfile({
  author: { name: 'A. Author', jobTitle: 'Founder', bio: 'Bio', credentials: 'Twenty years', url: 'https://devaicon.com/about', sameAs: ['https://www.linkedin.com/in/x'] },
  businessName: 'Devaicon',
  phone: '+971 50 000 0000',
  openingHours: 'Mo-Fr 09:00-18:00',
  logoUrl: 'https://devaicon.com/logo.png',
  address: { street: 'Business Center, Publishing City Free Zone', city: 'Sharjah', region: '', postalCode: '', country: 'Pakistan' },
} as unknown as ProfileFields);

describe('Business profile: Sharjah, Pakistan and a +971 phone (TR-D3)', () => {
  it('the fields carry the save\'s own message when the form opens, nothing changed', () => {
    const t = text(render(<ProfileForm profile={MIXED} onSubmit={async () => undefined} />));
    expect(t).toContain('Sharjah is in United Arab Emirates, not Pakistan.');
    expect(t).toContain('This is a United Arab Emirates number, and the address is in Pakistan.');
  });

  it('readiness is not 100% while the address contradicts itself', () => {
    const checks = profileChecks(MIXED as never);
    expect(checks.filter((c) => !c.done).map((c) => c.label)).toEqual(['City, country and phone of one office']);
    const one = profileChecks({ ...MIXED, address: { ...MIXED.address, country: 'United Arab Emirates' } } as never);
    expect(one.length).toBe(11);
    expect(one.every((c) => c.done)).toBe(true);
  });
});

// ---------------------------------------------------------------- TR-D1: the headline counts every competitor followed
const comp = (domain: string, score: number): KiComp => ({ domain, score, cls: 'direct', status: 'chosen' }) as unknown as KiComp;

describe('Competitors headline (TR-D1)', () => {
  it('five chosen: says five, names the three closest', () => {
    const rows = [comp('a.com', 90), comp('b.com', 80), comp('c.com', 70), comp('d.com', 60), comp('e.com', 50)];
    const h = kiCompetitorsHeadline(rows, null);
    expect(h).toBe('You follow 5 competitors; the 3 closest are a.com, b.com and c.com.');
    expect(h).not.toContain('3 main');
  });
});

// ---------------------------------------------------------------- TR-D2: a button stored as an answer is flagged
describe('Business details answers (TR-D2)', () => {
  it('"Start a Project" kept as how a first engagement starts asks for a check; a real answer does not', () => {
    expect(needsCheck({ decision: 'answer', text: 'Start a Project' })).toBe(true);
    expect(needsCheck({ decision: 'answer', text: 'A free 30-minute call, then a fixed quote.' })).toBe(false);
    expect(needsCheck({ decision: 'general', text: '' })).toBe(false);
  });
});
