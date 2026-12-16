import type { FastifyInstance } from 'fastify';
import { requireVerified, siteAccess } from '../auth/access';
import { makeMonthlySummary } from '../services/monthlySummary';

/**
 * R1 (launch gaps 2026-12-16): "Make this month's summary so far" (app/API.md "Monthly summary"). Members and above; the summary is an
 * ordinary report of the website afterwards (GET /api/orgs/:orgId/reports?siteId=...&stage=monthly_summary lists them, the share and
 * delivery routes work on it). Body `{ month? }`: this month (the default) makes the month so far; last month makes the whole month
 * when the 1st-of-the-month job has not made it yet, and hands the stored one back otherwise.
 */

type P = { orgId: string; siteId: string };

const perUser = (max: number) => ({ rateLimit: { max, timeWindow: '10 minutes', keyGenerator: (req: { user?: { id: string } | null; ip: string }) => req.user?.id ?? req.ip } });

export async function monthlySummaryRoutes(app: FastifyInstance) {
  app.post('/api/orgs/:orgId/sites/:siteId/monthly-summary', { config: perUser(10) }, async (req) => {
    const p = req.params as P;
    const a = await siteAccess(req, p.orgId, p.siteId, 'member');
    requireVerified(a.site);
    const body = (req.body ?? {}) as { month?: unknown };
    const month = typeof body.month === 'string' && body.month ? body.month : undefined;
    return makeMonthlySummary(a.org, a.site, { month, log: req.log });
  });
}
