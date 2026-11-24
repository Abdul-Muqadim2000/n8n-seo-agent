import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import type { LadderDetail, LadderPage, LadderWaysForward } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import { ThemeProvider } from '@/lib/theme';
import { WaysForwardView, type WaysForwardActions } from '@/pages/site/_components/pipeline/ways-forward';
import { LADDER_STATUS } from '@/pages/site/_components/pipeline/common';

// CR23-L (client report 2026-11-23, techand.ai "the CRM ladder is stuck"): the ladder page of a ladder with no pages left shows what was left
// out and why, and four ways forward (add supporting pages with their address, improve the main page, plan it again, stop here).
const T = 'https://www.techand.ai';
const tell = /[—–‘’“”…]/;
const strip = (h: string) => h.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const page = (o: Partial<LadderPage>): LadderPage => ({ keyword: 'crm service provider', rung: 4, pageNo: 5, pageType: 'Service Page', state: 'published', targetUrl: `${T}/crm-service-provider-uae`, publishedUrl: `${T}/crm-service-provider-uae`, position: 0, previousPosition: 0, bestPosition: null, history: [], writtenAt: null, publishedAt: '2026-11-18T10:30:16Z', runId: null, reportId: null, volume: null, kd: null, supporting: [], ...o });
const ladder = { id: 'lad_mw0goinsniv1', head: 'crm service provider', status: 'no_pages_left' as const, country: 'United Arab Emirates', pages: [page({})] } satisfies Pick<LadderDetail, 'id' | 'head' | 'status' | 'country' | 'pages'>;
const WF: LadderWaysForward = {
  leftOut: [
    { keyword: 'what is a crm company', kind: 'stopped', reason: 'our check advised against this page (AVOID, score 22)' },
    { keyword: 'crm service module', kind: 'set_aside', reason: 'a product feature search, not a step towards choosing a CRM partner: not a search for this ladder' },
  ],
  candidates: [
    { keyword: 'dynamics crm partner in uae', source: 'research', volume: 90, kd: 20, stage: 'hire', action: 'improve', url: `${T}/dynamics-365-crm-uae`, why: '' },
    { keyword: 'microsoft dynamics crm vs erp', source: 'research', volume: 40, kd: 10, stage: 'compare', action: 'new', url: `${T}/insights/microsoft-dynamics-crm-vs-erp`, why: '' },
  ],
  candidatesNote: 'From your keyword research: searches on this ladder\'s topic that no page of your website covers yet, people comparing or choosing first.',
  improveMain: null,
  mainChangedAt: '2026-11-18T10:30:16Z',
  replan: { keyword: 'crm service provider', country: 'United Arab Emirates' },
  proposal: null,
};
const noop = () => undefined;
const acts = (admin: boolean): WaysForwardActions => ({ admin, onAdd: noop, onImprove: noop, onReplan: noop, onArchive: noop });
const render = (wf: LadderWaysForward, admin = true) =>
  renderToString(
    <ThemeProvider>
      <TooltipProvider>
        <GuideProvider>
          <MemoryRouter>
            <WaysForwardView ladder={ladder} wf={wf} actions={acts(admin)} />
          </MemoryRouter>
        </GuideProvider>
      </TooltipProvider>
    </ThemeProvider>,
  );

describe('Ways forward on the ladder page', () => {
  it('what was left out and why, the searches to add with their address, and the four ways forward', () => {
    const html = render(WF);
    const t = strip(html);
    expect(t).toContain('Nothing is left to write in this ladder, so it cannot climb further on its own plan.');
    expect(t).toContain('Our check advised against it what is a crm company : our check advised against this page (AVOID, score 22)');
    expect(t).toContain('Not the right search crm service module : a product feature search');
    expect(t).toContain('dynamics crm partner in uae 90 searches a month · people ready to choose a provider · improves /dynamics-365-crm-uae');
    expect(t).toContain('a new page at /insights/microsoft-dynamics-crm-vs-erp');
    expect((t.match(/Add to this ladder/g) ?? []).length).toBe(2);
    for (const s of ['Add supporting pages', 'Improve the main page now', 'Plan it again from your keyword research', 'Stop here']) expect(t).toContain(s);
    // the main page was published 5 days before: not offered again yet
    expect(t).toMatch(/Your main page was published or improved on .+ Give Google a few weeks to read it again/);
    expect(t).not.toContain('Improve the main page (about');
    expect(t).not.toMatch(tell);
  });

  it('a main page that can be improved gets its button; a viewer reads without buttons', () => {
    const t = strip(render({ ...WF, mainChangedAt: '', improveMain: { keyword: 'crm service provider', url: `${T}/crm-service-provider-uae`, position: 0, pageType: 'Service Page' } }));
    expect(t).toMatch(/Your main page \/crm-service-provider-uae is live and not in the top 50 yet\./);
    expect(t).toMatch(/Improve the main page \(about .+\)/);
    const v = strip(render(WF, false));
    expect(v).not.toContain('Add to this ladder');
    expect(v).not.toContain('Plan it again (about');
    expect(v).toContain('An admin of your company can choose one of these.');
  });

  it('no candidates: the honest note', () => {
    expect(strip(render({ ...WF, candidates: [], candidatesNote: 'No keyword research is on file for this website, so there is nothing to suggest yet. Type your own search, or plan the ladder again.' }))).toContain('No keyword research is on file for this website');
  });

  // CR23-R2 (review M1 / M3 copy): the panel says what the server does: the ladder stays as it is until the new plan is saved
  it('plan it again: this ladder stays as it is until the new plan is saved; while a new plan is being made it is not offered twice', () => {
    const t = strip(render(WF));
    expect(t).toContain('This ladder stays as it is until the new plan is saved; then it is archived');
    expect(t).toContain('If no new plan can be made, nothing changes here.');
    expect(t).not.toMatch(/archived when the new plan arrives/);
    const going = strip(render({ ...WF, replanRunId: 'run-1' }));
    expect(going).toContain('A new plan is being made. This ladder is archived when it is saved.');
    expect(going).not.toMatch(/Plan it again \(about|>Plan it again</);
    expect((going.match(/Plan it again/g) ?? []).length).toBe(1);   // the step title only, no button
    expect(going).not.toMatch(tell);
  });

  it('the status badge has words for "No pages left"', () => {
    expect(LADDER_STATUS.no_pages_left.label).toBe('No pages left');
    expect(LADDER_STATUS.no_pages_left.hint).not.toMatch(tell);
  });
});
