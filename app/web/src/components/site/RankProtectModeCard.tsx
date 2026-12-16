import { useState } from 'react';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { RANK_PROTECT_MODES, type RankProtectMode, type RankStateView } from '@seo/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardFooter, CardHeader } from '@/components/ui/card';
import { Callout } from '@/components/ui/feedback';
import { Input, Label } from '@/components/ui/field';
import { Segmented } from '@/components/ui/tabs';
import { IconTile } from '@/components/insight';
import { GuideButton } from '@/components/guide';
import { toastError } from '@/lib/api';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { useRankMode, useRankStates } from '@/lib/queries';
import { rankChipOf } from '@/lib/rank-protect';

// RANK PROTECTION A3 (2026-12-16, CONTRACTS C2, C10.4): Off / Trial / On per website and how many searches a week get a confirming check.
// Platform admins only (RANK_PROTECT_OPEN_TO_CLIENTS = false): anyone else gets nothing rendered. Saved on its own route
// (PATCH .../rank/mode) and confirmed by the server reading the switch back.

export const RANK_MODE_LABELS: Record<RankProtectMode, string> = { off: 'Off', shadow: 'Trial', on: 'On' };

const TEXT: Record<RankProtectMode, string> = {
  off: 'Off: everything works as it does today for this website. Nothing new is checked, shown or held.',
  shadow: 'Trial: we take the extra checks and work out how each search holds, and only platform admins see it. The client sees nothing new and nothing is held.',
  on: 'On: the client sees how each search holds, gets one decision card when a search that ranked falls, and a page that ranked is not rewritten until they choose. Look after can be switched on per keyword ladder.',
};

/** the states of the trial (or of an On website) in one line, for the admin comparing it with Search Console */
export function rankStateSummary(states: readonly RankStateView[]): string {
  if (!states.length) return 'No searches have a state yet: the first states arrive after the next weekly site report.';
  const counts = new Map<string, number>();
  for (const s of states) {
    const label = rankChipOf(s).label;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const open = states.filter((s) => s.needsDecision).length;
  return `${states.length} ${states.length === 1 ? 'search' : 'searches'}: ${[...counts].map(([l, n]) => `${n} ${l}`).join(', ')}${open ? `. ${open} would get a decision card` : ''}.`;
}

export function RankProtectModeCard() {
  const { org, me } = useOrgCtx();
  const { site } = useSiteCtx();
  const platform = !!me.platformAdmin;
  const q = useRankStates(org.id, site.id, platform);
  if (!platform || !q.data) return null;
  return <RankProtectModeEditor key={q.data.mode} start={q.data.mode} states={q.data.states} killed={q.data.killed} orgId={org.id} siteId={site.id} domain={site.domain} />;
}

export function RankProtectModeEditor({ start, states, killed, orgId, siteId, domain }: { start: RankProtectMode; states: RankStateView[]; killed: boolean; orgId: string; siteId: string; domain: string }) {
  const save = useRankMode(orgId, siteId);
  const [mode, setMode] = useState<RankProtectMode>(start);
  const [cap, setCap] = useState('');
  const [sure, setSure] = useState(false);
  const needsSure = mode === 'on' && start !== 'on';
  const capN = cap.trim() === '' ? undefined : Number(cap);
  const capBad = capN !== undefined && (!Number.isInteger(capN) || capN < 0 || capN > 100);
  const changed = mode !== start || capN !== undefined;
  return (
    <Card>
      <CardHeader
        icon={
          <IconTile size="sm" tone="blue" className="-mt-0.5">
            <ShieldCheck />
          </IconTile>
        }
        title="Rank protection"
        description="Whether a fall of a search that ranked is confirmed, explained and decided by the client before anything is rewritten. Platform admins only."
        actions={<Badge tone={start === 'on' ? 'good' : start === 'shadow' ? 'accent' : 'neutral'}>{RANK_MODE_LABELS[start]}</Badge>}
      />
      <CardBody className="space-y-3">
        <Segmented<RankProtectMode>
          label="Rank protection"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setSure(false);
          }}
          options={RANK_PROTECT_MODES.map((m) => ({ value: m, label: RANK_MODE_LABELS[m] }))}
          className="max-md:[&_button]:min-h-10"
        />
        <p className="text-sm text-ink-2">{TEXT[mode]}</p>
        {start !== 'off' && <p className="text-[13px] text-ink-3">{rankStateSummary(states)}</p>}
        {killed && <Callout tone="warning">The kill switch is on for every website: no extra checks, no new cards and no Look after until it is switched off. Choices a client already made are kept.</Callout>}
        {mode !== 'off' && (
          <div className="max-w-xs space-y-1">
            <Label htmlFor={`rp-cap-${siteId}`} optional>
              Searches checked a week, at most
            </Label>
            <Input id={`rp-cap-${siteId}`} inputMode="numeric" placeholder="40" value={cap} onChange={(e) => setCap(e.target.value)} aria-invalid={capBad || undefined} />
            <p className="text-xs text-ink-3">{capBad ? 'A whole number from 0 to 100.' : 'Leave it empty to keep the current number (40 unless changed).'}</p>
          </div>
        )}
        {needsSure && (
          <Callout tone="warning">
            Compare the trial with Search Console and with the owner before switching a client website to On.
            <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="size-4 accent-accent" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              The owner agreed: show {domain} its rankings and decision cards from now on
            </label>
          </Callout>
        )}
        <GuideButton id="ranking-fell" variant="link" label="What the client will see" />
      </CardBody>
      <CardFooter>
        {changed && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode(start);
              setCap('');
            }}
          >
            Undo changes
          </Button>
        )}
        <Button
          size="sm"
          disabled={!changed || capBad || (needsSure && !sure)}
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              { mode, ...(capN !== undefined ? { readCap: capN } : {}) },
              {
                onSuccess: (r) => toast.success(`Rank protection: ${RANK_MODE_LABELS[r.mode]}`),
                onError: (e) => toastError(e),
              },
            )
          }
        >
          Save
        </Button>
      </CardFooter>
    </Card>
  );
}
