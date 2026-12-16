import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ArrowRight, CalendarCheck, CalendarPlus } from 'lucide-react';
import { summaryMonthLabel, summaryMonthOf, summaryPreviousMonth, type Report, type Site } from '@seo/shared';
import { useOrgCtx } from '@/lib/context';
import { paths } from '@/lib/paths';
import { useMakeMonthlySummary, useReports } from '@/lib/queries';
import { toastError } from '@/lib/api';
import { fmtAgo, fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/insight';

/**
 * R1 (launch gaps 2026-12-16): the "Monthly summary" entry on the Reports page. One row per verified website: the latest whole month
 * (made early in the next month, M5), the latest "so far" summary, and "Make this month's summary so far" for members. The summaries themselves are
 * reports: they open, share and print like any other.
 */

const SHOWN = 6;

const isSoFar = (r: Report) => r.summary?.soFar === true;

/** "1 January": the day the next whole-month summary is made (UTC, as the job runs) */
function nextFirst(now = new Date()): string {
  const m = summaryMonthOf(now);
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  return `1 ${summaryMonthLabel(next).split(' ')[0]}`;
}

export function MonthlySummaryCard({ siteId }: { siteId?: string }) {
  const { org, sites } = useOrgCtx();
  const verified = sites.filter((s) => s.verifiedAt && (!siteId || s.id === siteId));
  const q = useReports(org.id, { stage: 'monthly_summary', siteId: siteId || undefined, limit: 100 });
  if (!verified.length) return null;
  const list = q.data ?? [];
  const shown = verified.slice(0, SHOWN);
  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex flex-wrap items-start gap-3 border-b border-line px-4 py-3.5">
        <IconTile size="sm">
          <CalendarCheck />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">Monthly summary</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">
            One page per website: what we did in the month and what it won, each figure with its source. Made early in the month for the month before, once its search figures are in; share it with a client or save it
            as a PDF.
          </p>
        </div>
      </div>
      <ul className="divide-y divide-line">
        {shown.map((site) => (
          <SummaryRow key={site.id} site={site} reports={list.filter((r) => r.siteId === site.id)} />
        ))}
      </ul>
      {verified.length > shown.length && (
        <p className="border-t border-line px-4 py-2.5 text-xs text-ink-3">
          {verified.length - shown.length} more {verified.length - shown.length === 1 ? 'website' : 'websites'}: choose one in the Website filter below.
        </p>
      )}
    </Card>
  );
}

function SummaryRow({ site, reports }: { site: Site; reports: Report[] }) {
  const { org, can } = useOrgCtx();
  const navigate = useNavigate();
  const make = useMakeMonthlySummary(org.id, site.id);
  const whole = reports.find((r) => !isSoFar(r));
  const soFar = reports.find((r) => isSoFar(r));
  const go = (month?: string) =>
    make.mutate(month, {
      onSuccess: (res) => {
        if (res.reused) toast.success('A summary made a few minutes ago is still current: opening it.');
        navigate(paths.report(org.id, res.reportId));
      },
      onError: (e) => toastError(e),
    });
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-ink">{site.domain}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          {whole ? (
            <Link to={paths.report(org.id, whole.id)} className="group inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
              {String(whole.summary?.month ?? whole.title)}
              <ArrowRight className="size-3.5 transition-transform duration-200 ease-brand group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ) : (
            <span className="text-ink-3">
              The next whole month is made on {nextFirst()}.
              {can('member') && (
                <>
                  {' '}
                  <button type="button" onClick={() => go(summaryPreviousMonth(summaryMonthOf(new Date())))} disabled={make.isPending} className="font-medium text-accent-text hover:underline disabled:opacity-60">
                    Make {summaryMonthLabel(summaryPreviousMonth(summaryMonthOf(new Date())))} now
                  </button>
                </>
              )}
            </span>
          )}
          {soFar && (
            <Link to={paths.report(org.id, soFar.id)} className="text-ink-2 hover:text-accent-text hover:underline" title={fmtDateTime(soFar.receivedAt)}>
              This month so far, made {fmtAgo(soFar.receivedAt)}
            </Link>
          )}
        </p>
      </div>
      {can('member') && (
        <Button variant="secondary" size="sm" icon={<CalendarPlus className="size-4" />} loading={make.isPending} onClick={() => go()} className="self-start sm:self-auto">
          Make this month&apos;s summary so far
        </Button>
      )}
    </li>
  );
}
