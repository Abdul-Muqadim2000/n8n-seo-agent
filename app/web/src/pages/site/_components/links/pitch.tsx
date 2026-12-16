// R3-P2 (backlinks round 3, contract 9 PITCH ON DEMAND; items 3 and 5): the pitch part of an unlinked-mention row and a backlink-gap row
// on the Backlinks page. A written pitch shows its opening lines and opens the same Approve dialog as Link building; no pitch yet offers
// "Make a pitch" (the Link Builder reads that one site and writes a pitch for review); anything else says where it stands and why.
// Nothing is ever sent from here.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Mail, Sparkles } from 'lucide-react';
import type { BacklinkPitch } from '@seo/shared';
import { toastError } from '@/lib/api';
import { paths } from '@/lib/paths';
import { useLinkBuilding, useMakePitch } from '@/lib/queries';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { useSitePage } from '../kit';
import { urlPath } from '../format';
import { ApproveDialog } from './drafts';

const STATE_LINE: Record<Exclude<BacklinkPitch['state'], 'none' | 'draft'>, { tone: 'neutral' | 'warning' | 'good'; label: string }> = {
  queued: { tone: 'neutral', label: 'Pitch being written' },
  refused: { tone: 'warning', label: 'No pitch: not a fit' },
  todo: { tone: 'neutral', label: 'A step for you in Link building' },
  talks: { tone: 'good', label: 'In progress in Link building' },
};

/** the Approve dialog for one prospect, loading the link-building board only when opened */
function ApproveFor({ domain, type, onClose }: { domain: string; type: string; onClose: () => void }) {
  const { org, site } = useSitePage();
  const lb = useLinkBuilding(org.id, site.id);
  const x = lb.data?.drafts.find((r) => r.prospectDomain === domain && r.type === type);
  const gone = !!lb.data && !x;
  const failed = lb.isError ? lb.error : null;
  useEffect(() => {
    if (failed) toastError(failed, 'Could not open the pitch');
    else if (gone) toast.info('This pitch is no longer waiting for review. Open Link building to see where it stands.');
    else return;
    onClose();
  }, [gone, failed, onClose]);
  if (!lb.data || !x) return null;
  return <ApproveDialog x={x} d={lb.data} onClose={onClose} />;
}

export function PitchPart({ pitch, domain, type, pageUrl, compact }: { pitch?: BacklinkPitch; domain: string; type: 'mention' | 'gap' | 'comp_new'; pageUrl?: string; compact?: boolean }) {
  const { org, site, can } = useSitePage();
  const make = useMakePitch(org.id, site.id);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  const member = can('member');
  const p: BacklinkPitch = pitch ?? { state: 'none', type };
  const target = p.targetUrl ? <span className="text-xs text-ink-3">Asks for a link to {urlPath(p.targetUrl)}</span> : null;

  if (p.state === 'draft') {
    return (
      <div className="mt-1.5 flex flex-col gap-1.5">
        {!compact && p.excerpt && (
          <p className="rounded-md border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs text-ink-2">
            {p.subject && <span className="block font-medium text-ink">{p.subject}</span>}
            {p.excerpt}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {member ? (
            <Button size="sm" icon={<Mail className="size-3.5" />} onClick={() => setOpen(true)}>
              Approve
            </Button>
          ) : (
            <StatusBadge tone="accent">Pitch waiting for review</StatusBadge>
          )}
          {target}
        </div>
        {open && <ApproveFor domain={domain} type={type} onClose={() => setOpen(false)} />}
      </div>
    );
  }

  if (p.state === 'none') {
    if (asked) return <Badge className="mt-1.5">Pitch asked for. It shows here and in Link building for your review.</Badge>;
    if (!member) return null;
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          icon={<Sparkles className="size-3.5" />}
          loading={make.isPending}
          onClick={() =>
            make.mutate(
              { prospectDomain: domain, type, ...(pageUrl ? { pageUrl } : {}) },
              {
                onSuccess: () => {
                  setAsked(true);
                  toast.success('Pitch asked for', { description: 'We read their page and write a pitch for your review. Nothing is sent until you approve it.' });
                },
                onError: (e) => toastError(e, 'Could not ask for a pitch'),
              },
            )
          }
        >
          Make a pitch
        </Button>
        {target}
      </div>
    );
  }

  const line = STATE_LINE[p.state];
  return (
    <div className="mt-1.5 flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={line.tone}>{line.label}</StatusBadge>
        {(p.state === 'talks' || p.state === 'todo') && (
          <ButtonLink size="sm" variant="ghost" to={paths.site(org.id, site.id, 'links')}>
            Open Link building
          </ButtonLink>
        )}
        {target}
      </div>
      {p.reason && <p className="text-xs text-ink-3">{p.reason}</p>}
    </div>
  );
}
