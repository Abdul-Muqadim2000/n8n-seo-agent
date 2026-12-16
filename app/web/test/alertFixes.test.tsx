import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { ALERT_FIXES, GENERIC_ALERT_FIX, type AlertsData, type ConsoleAlert, type Me, type Org, type Role } from '@seo/shared';
import { GuideProvider } from '@/components/guide';
import { TooltipProvider } from '@/components/ui/overlay';
import AlertsPage from '@/pages/site/AlertsPage';
import { makeCan, OrgContext, SiteContext } from '@/lib/context';
import { qk } from '@/lib/queries';
import { ThemeProvider } from '@/lib/theme';
import { text } from './renderReport';

// Launch gaps 2026-12-16 (A2): every alert says what to do (with its guide), how long it has been open, and how it closes: the page watch
// closes its own ("I fixed it"), a person closes the others ("Mark as fixed").

const org = { id: 'org-1', name: 'Devaicon', slug: 'devaicon', role: 'owner' } as unknown as Org;
const site = { id: 'site-1', domain: 'devaicon.com', country: 'United Arab Emirates', verifiedAt: '2026-11-01T00:00:00Z' };
const me = { user: { id: 'u1', email: 'o@devaicon.com', name: 'Owner' }, orgs: [], platformAdmin: false } as unknown as Me;

function render(node: ReactNode, role: Role = 'owner', alerts?: AlertsData): string {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (alerts) qc.setQueryData(qk.siteData('site-1', 'alerts', ''), alerts);
  return text(
    renderToString(
      <ThemeProvider>
        <QueryClientProvider client={qc}>
          <TooltipProvider>
            <GuideProvider>
              <MemoryRouter>
                <OrgContext.Provider value={{ me, org, role, sites: [site] as never, can: makeCan(role) }}>
                  <SiteContext.Provider value={{ site } as never}>{node}</SiteContext.Provider>
                </OrgContext.Provider>
              </MemoryRouter>
            </GuideProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    ),
  );
}

const alert = (o: Partial<ConsoleAlert>): ConsoleAlert => ({
  id: 'a1', kind: 'page_watch', severity: 'critical', subject: 'Redirects to a page that does not work: devaicon.com/capabilities/intelligent-systems', summary: 'The page now redirects to a gone page.',
  receivedAt: '2026-11-30T05:45:00Z', status: 'new', source: 'page_watch', lastSeenAt: '2026-12-15T05:45:00Z', count: 16, resolvedAt: '', resolution: '', ackAt: '', ackBy: '', ...o,
});

describe('the Alerts page', () => {
  const data: AlertsData = {
    alerts: [
      alert({}),
      alert({ id: '<m1@google.com>', kind: 'manual_action', source: 'mail', subject: 'Manual action on devaicon.com', receivedAt: new Date(Date.now() - 2 * 864e5).toISOString() }),
      alert({ id: 'x3', kind: 'other', source: 'mail', severity: 'medium', subject: 'Something Google said' }),
    ],
    checkins: [],
    checkinDue: false,
  } as unknown as AlertsData;

  it('shows the step for each alert, the general line for an unknown one, and how long a critical one has been open', () => {
    const t = render(<AlertsPage />, 'owner', data);
    expect(t).toContain(`What to do: ${ALERT_FIXES.page_redirect_bad!.text}`);
    expect(t).toContain(`What to do: ${ALERT_FIXES.manual_action!.text}`);
    expect(t).toContain(`What to do: ${GENERIC_ALERT_FIX}`);
    expect(t).toMatch(/Open for \d+ days/);
    expect(t).toContain('open for 2 days');
  });

  it('the page watch alert offers "I fixed it"; the e-mails offer "Mark as fixed"; a viewer gets neither', () => {
    const t = render(<AlertsPage />, 'owner', data);
    expect(t.match(/I fixed it/g)?.length).toBe(1);
    expect(t.match(/Mark as fixed/g)?.length).toBe(2);
    const v = render(<AlertsPage />, 'viewer', data);
    expect(v).not.toContain('I fixed it');
    expect(v).not.toContain('Mark as fixed');
    expect(v).toContain('What to do:');
  });

  it('a resolved alert shows its resolution, no step and no age', () => {
    const t = render(<AlertsPage />, 'owner', { ...data, alerts: [alert({ status: 'resolved', resolvedAt: '2026-12-10T05:45:00Z', resolution: 'Marked as fixed by your team.' })] });
    expect(t).not.toContain('What to do:');
    expect(t).not.toMatch(/open for/i);
  });
});
