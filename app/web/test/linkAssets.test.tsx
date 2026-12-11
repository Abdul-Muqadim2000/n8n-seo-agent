import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { linkAssetView, type DataReportRow, type Me, type Org, type Role, type Site } from '@seo/shared';
import { TooltipProvider } from '@/components/ui/overlay';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { ThemeProvider } from '@/lib/theme';
import { DataReport, ToolPlan } from '@/pages/site/_components/links/assets';
import { text } from './renderReport';

// R3-P6 (backlinks round 3, items 6 and 8): the data report card (charts with their sample sizes and methods, the draft, the press summary,
// pitch lines) and the free tool plan card. A held draft asks the person to confirm they read the reasons; pitches only once it is live;
// a viewer sees no buttons. Synthetic data.

const site = { id: 's1', orgId: 'o1', domain: 'assets.example', verifiedAt: '2026-10-01T00:00:00.000Z', trackingStatus: 'active' } as Site;
const org = { id: 'o1', name: 'Assets Co', role: 'owner', kind: 'standard' } as Org;
const me = { user: { id: 'u1', email: 'owner@assets.example', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;
const ds = JSON.stringify([{ id: 'named_by_engine', title: 'How often each AI assistant names you', chart: 'bar', unit: '%', n: 60, n_label: '60 answers to buyer questions', method: 'Answers between two dates. Assistants with fewer than 8 answers are left out.', enough: true, rows: [{ label: 'ChatGPT', key: 'chatgpt', value: 40, k: 8, n: 20 }] },
  { id: 'share_of_names', title: 'Who the answers name', chart: 'share', unit: '%', n: 90, n_label: '90 times a provider was named', method: 'Other providers are shown without their names.', enough: true, rows: [{ label: 'You', key: 'self', value: 15, k: 14, n: 90 }, { label: 'Provider A', key: 'p0', value: 50, k: 45, n: 90 }] }]);
const report = (o: Partial<DataReportRow> = {}) => linkAssetView({ key: 'site_assets-example:data_report:2026-12', site_id: 'site_assets-example', domain: 'assets.example', kind: 'data_report', month: '2026-12', status: 'draft', title: 'How AI assistants answer buyer questions',
  datasets_json: ds, method_text: 'Method. Other providers are not named.', page_md: '## What we found\n\nIn all, 60 answers were read.', press_summary: 'A new reading of AI answers found that 23% named the business.',
  pitches_json: JSON.stringify([{ figure: 'F1', value: '23%', says: 'share of all 60 answers that named you', hook: 'Only 23% of AI answers named a local partner.', for: ['itp.example'] }]),
  prospects_json: JSON.stringify([{ domain: 'itp.example', page_url: 'https://itp.example/tech', page_title: 'Tech', from_type: 'press' }]), ...o });
const tool = (o: Partial<DataReportRow> = {}) => linkAssetView({ key: 'site_assets-example:tool_plan:2026-12', site_id: 'site_assets-example', domain: 'assets.example', kind: 'tool_plan', month: '2026-12', status: 'draft', title: 'CRM cost estimator',
  tool_json: JSON.stringify({ keyword: 'crm implementation cost', volume: 320, service: 'CRM', tool_name: 'CRM cost estimator', intro: 'A rough range for your own project.', outline: ['What it covers', 'Your inputs', 'How it works'],
    assumptions: [{ name: 'Hourly rate', bracket: '[your hourly rate]' }], code_html: '<html><body>[your hourly rate]</body></html>', linkers: [{ domain: 'smeadvisor.example', url: 'https://smeadvisor.example/tools', via: 'links to a ranking page' }], cost: { dfs_requests: 3, dfs_usd_cap: 0.0618, dfs_usd: 0.04 } }), ...o });

function render(role: Role, node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return text(renderToString(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <MemoryRouter>
            <OrgContext.Provider value={{ me, org, role, sites: [site], can: makeCan(role) }}>
              <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
            </OrgContext.Provider>
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  ));
}

describe('the data report card (R3-P6 item 6)', () => {
  it('charts carry their sample size and method; the press summary and the pitch line show; Approve for a member', () => {
    const t = render('member', <DataReport v={report()} />);
    expect(t).toMatch(/How often each AI assistant names you/);
    expect(t).toMatch(/60 answers to buyer questions/);
    expect(t).toMatch(/fewer than 8 answers are left out/);
    expect(t).toMatch(/Provider A/);
    expect(t).toMatch(/A new reading of AI answers/);
    expect(t).toMatch(/Only 23% of AI answers named a local partner/);
    expect(t).toMatch(/Ready for your review/);
    expect(t).toMatch(/Approve/);
    expect(t).not.toMatch(/Make a pitch/);
    expect(t).not.toMatch(/—|“|”|\.\.\./);
  });
  it('a held draft shows the reasons and asks to confirm they were read', () => {
    const t = render('owner', <DataReport v={report({ status: 'needs_edit', reason_code: 'stray_number', reason_text: 'The page has a number that is not from your data: 45%.' })} />);
    expect(t).toMatch(/Check this before you approve/);
    expect(t).toMatch(/45%/);
    expect(t).toMatch(/I read the reasons above and checked the text/);
  });
  it('once it is live at an address, each site of a pitch line gets Make a pitch', () => {
    const t = render('owner', <DataReport v={report({ status: 'published', published_url: 'https://assets.example/ai-answers-report' })} />);
    expect(t).toMatch(/Make a pitch/);
    expect(t).toMatch(/Live on your website/);
  });
  it('a skipped month says why, with no charts and no buttons', () => {
    const t = render('owner', <DataReport v={report({ status: 'skipped', reason_text: 'Only 12 AI answers in the last 30 days. A report needs at least 30.' })} />);
    expect(t).toMatch(/needs at least 30/);
    expect(t).not.toMatch(/Approve/);
  });
  it('a viewer sees the report without any button', () => {
    const t = render('viewer', <DataReport v={report()} />);
    expect(t).toMatch(/How AI assistants answer buyer questions/);
    expect(t).not.toMatch(/Approve|Dismiss/);
  });
});

describe('the free tool plan card (R3-P6 item 8)', () => {
  it('the search, monthly searches, outline, the values the owner fills, the sites likely to link', () => {
    const t = render('member', <ToolPlan v={tool()} />);
    expect(t).toMatch(/crm implementation cost/);
    expect(t).toMatch(/320/);
    expect(t).toMatch(/Your inputs/);
    expect(t).toMatch(/\[your hourly rate\]/);
    expect(t).toMatch(/smeadvisor\.example/);
    expect(t).toMatch(/We plan one at a time/);
    expect(t).not.toMatch(/—|“|”|\.\.\./);
  });
});
