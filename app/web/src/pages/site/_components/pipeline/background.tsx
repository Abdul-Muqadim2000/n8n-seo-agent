// CR26-W (client report 2026-11-26, I3 "like all the features are running in the pipeline"): the checks that run on their own (AI
// visibility, backlinks, rank checks, the weekly site report, the audit ...) in one closed part of the Pipeline, under your own work. Its
// one line stays in view when closed: how many checks are on, the next one, and what is running now. It opens on a link into it
// (#background-checks, #this-week, #monitoring, #your-week, #calendar, #recent-runs).
import { useId } from 'react';
import { Radar } from 'lucide-react';
import { AUTOMATIONS, type AutomationId, type PipelineData } from '@seo/shared';
import { Card } from '@/components/ui/card';
import { CollapsePanel, DisclosureButton, IconTile } from '@/components/insight';
import { useOpenOnHash } from '@/lib/use-hash-open';
import { plural } from '../format';
import { Monitoring } from './always-on';
import { fmtWhen, useSiteZone, validDate } from './common';
import { ThisWeek } from './home';
import { Calendar, RecentActivity } from './schedule';
import { YourWeek } from './your-week';

/** The ids inside the closed part: a link to any of them opens it. */
export const BACKGROUND_ANCHORS = ['background-checks', 'this-week', 'monitoring', 'your-week', 'calendar', 'recent-runs'] as const;

const titleOf = (id: AutomationId) => AUTOMATIONS.find((a) => a.id === id)?.title ?? id;

/** What the closed part says about itself: the checks on and off, the next one and what is running now (pages are not counted here).
 *  CR26 fix round (review M3): "next" is a check still to come: the server lists a check that is running now in `thisWeek` at the time it
 *  started (in the past), which made the line read "next: Rank checks, today 06:00 · running now: Rank checks". Running rows and past times
 *  are skipped. L10: one or two checks off are named ("1 off (AI pulse)"). */
export function backgroundSummary(data: Pick<PipelineData, 'automations' | 'running'> & Partial<Pick<PipelineData, 'thisWeek'>>, tz?: string, now: number = Date.now()): { on: number; off: number; next: { title: string; at: string } | null; running: string[]; line: string } {
  const checks = data.automations.filter((a) => a.id !== 'content_cadence');
  const on = checks.filter((a) => a.state === 'on').length;
  // LR28-U (issue 3): "off" is a check switched off. A check that waits for tracking to start (or for the website to be verified) is not
  // off, and a paused one is paused: before, a website not started yet read "0 checks on, 8 off".
  const offList = checks.filter((a) => a.state === 'off');
  const off = offList.length;
  const paused = checks.filter((a) => a.state === 'paused').length;
  const setup = checks.filter((a) => a.state === 'needs_setup').length;
  const ahead = (at: string | null | undefined): at is string => validDate(at) && Date.parse(at) >= now;
  const nextAuto = checks
    .filter((a) => a.state === 'on' && ahead(a.nextRunAt))
    .sort((a, b) => a.nextRunAt!.localeCompare(b.nextRunAt!))[0];
  const nextWeek = (data.thisWeek ?? []).filter((w) => w.automation !== 'content_cadence' && !w.running && ahead(w.at)).sort((a, b) => a.at.localeCompare(b.at))[0];
  const next = nextWeek ? { title: nextWeek.title, at: nextWeek.at } : nextAuto ? { title: titleOf(nextAuto.id), at: nextAuto.nextRunAt! } : null;
  const running = [...new Set((data.running ?? []).filter((r) => r.automation !== 'content_cadence').map((r) => titleOf(r.automation)))];
  const offNames = off > 0 && off <= 2 ? ` (${offList.map((a) => titleOf(a.id)).join(', ')})` : '';
  const states = [
    on ? `${on} on` : '',
    off ? `${off} off${offNames}` : '',
    paused ? `${paused} paused` : '',
    setup ? `${setup} ${setup === 1 ? 'starts' : 'start'} once weekly tracking starts` : '',
  ].filter(Boolean);
  // the first state carries the noun: "7 checks on, 1 off (AI pulse)", "8 checks start once weekly tracking starts"
  const counted = states.length ? [`${states[0].replace(/^(\d+) /, (_, n) => `${plural(Number(n), 'check')} `)}`, ...states.slice(1)].join(', ') : `${plural(0, 'check')} on`;
  const parts = [
    checks.length ? counted : 'No checks set up yet',
    next ? `next: ${next.title}, ${fmtWhen(next.at, tz)}` : '',
    running.length ? `running now: ${running.join(', ')}` : '',
  ];
  return { on, off, next, running, line: parts.filter(Boolean).join(' · ') };
}

export function BackgroundChecks({ data }: { data: PipelineData }) {
  const tz = useSiteZone();
  const id = useId();
  const [open, setOpen] = useOpenOnHash((h) => (BACKGROUND_ANCHORS as readonly string[]).includes(h));
  const s = backgroundSummary(data, tz);
  return (
    <section id="background-checks" aria-label="Background checks" className="min-w-0 scroll-mt-24">
      <Card>
        <DisclosureButton
          open={open}
          onToggle={() => setOpen(!open)}
          controls={id}
          variant="row"
          className="rounded-xl px-5 py-4 transition-colors duration-150 ease-brand hover:bg-surface-2/60"
          icon={
            <>
              <IconTile size="sm" tone={s.running.length ? 'solid' : 'blue'}>
                <Radar />
              </IconTile>
              <span className="min-w-0">
                <span className="block font-display text-[15px] font-semibold tracking-[-0.01em] text-ink">Background checks</span>
                <span className="mt-0.5 block text-[13px] leading-snug font-normal text-ink-3" data-testid="background-summary">
                  {s.line}
                </span>
              </span>
            </>
          }
          label={null}
        />
        <CollapsePanel open={open} id={id}>
          <div className="space-y-4 border-t border-line px-5 py-4">
            <p className="text-[13px] leading-snug text-ink-3">
              These run on their own every week and need nothing from you. Their findings reach you as recommendations and in Needs you.
            </p>
            <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
              <div id="this-week" className="min-w-0 scroll-mt-24">
                <ThisWeek data={data} />
              </div>
              <div id="recent-runs" className="min-w-0 scroll-mt-24">
                <RecentActivity data={data} />
              </div>
            </div>
            <div id="monitoring" className="min-w-0 scroll-mt-24">
              <Monitoring data={data} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              <div id="your-week" className="min-w-0 scroll-mt-24">
                <YourWeek cycle={data.cycle} />
              </div>
              <div id="calendar" className="min-w-0 scroll-mt-24">
                <Calendar data={data} />
              </div>
            </div>
          </div>
        </CollapsePanel>
      </Card>
    </section>
  );
}
