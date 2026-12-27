import { useState } from 'react';
import { toast } from 'sonner';
import { MousePointerClick } from 'lucide-react';
import { CLICK_RATE_MODES, type ClickRateMode } from '@seo/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardFooter, CardHeader } from '@/components/ui/card';
import { Callout } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/tabs';
import { IconTile } from '@/components/insight';
import { toastError } from '@/lib/api';
import { CLICK_MODE_LABELS } from '@/lib/click-rate';
import { useOrgCtx, useSiteCtx } from '@/lib/context';
import { useClickRateMode, useClicks } from '@/lib/queries';

// CLICKS TO WIN (2026-12-27, app/docs/CLICK_RATE.md): Off / Trial / On per website, platform admins only, the same card as rank protection.
// Anyone else gets nothing rendered, and so does everyone while the server does not know the feature.

const TEXT: Record<ClickRateMode, string> = {
  off: "Off: everything works as it does today for this website. Google's figures are not read for this, and nobody sees the tab.",
  shadow: 'Trial: we read the clicks once a week and work out where the next ones can come from, and only platform admins see the tab. The client sees nothing new.',
  on: 'On: everyone with access to the website sees the "Clicks to win" tab on Search & traffic. Owners and admins can have title options written for credits, and approve them.',
};

export function ClickRateModeCard() {
  const { org, me } = useOrgCtx();
  const { site } = useSiteCtx();
  const platform = !!me.platformAdmin;
  const q = useClicks(org.id, site.id, platform);
  if (!platform || !q.data) return null;
  return <ClickRateModeEditor key={q.data.mode} start={q.data.mode} orgId={org.id} siteId={site.id} domain={site.domain} />;
}

export function ClickRateModeEditor({ start, orgId, siteId, domain }: { start: ClickRateMode; orgId: string; siteId: string; domain: string }) {
  const save = useClickRateMode(orgId, siteId);
  const [mode, setMode] = useState<ClickRateMode>(start);
  const [sure, setSure] = useState(false);
  const needsSure = mode === 'on' && start !== 'on';
  const changed = mode !== start;
  return (
    <Card>
      <CardHeader
        icon={
          <IconTile size="sm" tone="blue" className="-mt-0.5">
            <MousePointerClick />
          </IconTile>
        }
        title="Clicks to win"
        description="Which pages could get more clicks from Google, new titles and descriptions to approve, and what happened after each change. Platform admins only."
        actions={<Badge tone={start === 'on' ? 'good' : start === 'shadow' ? 'accent' : 'neutral'}>{CLICK_MODE_LABELS[start]}</Badge>}
      />
      <CardBody className="space-y-3">
        <Segmented<ClickRateMode>
          label="Clicks to win"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setSure(false);
          }}
          options={CLICK_RATE_MODES.map((m) => ({ value: m, label: CLICK_MODE_LABELS[m] }))}
          className="max-md:[&_button]:min-h-10"
        />
        <p className="text-sm text-ink-2">{TEXT[mode]}</p>
        {needsSure && (
          <Callout tone="warning">
            Look at the trial of this website before you switch it to On.
            <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="size-4 accent-accent" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              The owner agreed: show {domain} the tab from now on
            </label>
          </Callout>
        )}
      </CardBody>
      <CardFooter>
        {changed && (
          <Button variant="ghost" size="sm" onClick={() => setMode(start)}>
            Undo changes
          </Button>
        )}
        <Button
          size="sm"
          disabled={!changed || (needsSure && !sure)}
          loading={save.isPending}
          onClick={() =>
            // the card starts again with the new mode, so the message hangs on the request, not on the card
            void save.mutateAsync(mode).then(
              () => toast.success(`Clicks to win: ${CLICK_MODE_LABELS[mode]}`),
              (e) => toastError(e),
            )
          }
        >
          Save
        </Button>
      </CardFooter>
    </Card>
  );
}
