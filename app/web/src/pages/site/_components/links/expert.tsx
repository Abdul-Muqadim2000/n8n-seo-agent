// Link building, "Journalist requests" (R3-P5, backlinks upgrade round 3, item 7): open requests from journalists on the website's topics,
// each with its deadline as a countdown and the drafted answer. A request with no e-mail is answered by a reply on Bluesky that the person
// copies and posts by hand; nothing is posted or sent for them.
import { Copy, ExternalLink as ExternalIcon, Newspaper } from 'lucide-react';
import { toast } from 'sonner';
import { deadlineInfo, openExpertRequests, type LinkBuildingData } from '@seo/shared';
import { fmtDate } from '@/lib/utils';
import { Collapsible, InsightItem } from '@/components/insight';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Panel } from '../kit';
import { jumpTo, typeLabel } from './common';

export function ExpertRequests({ d }: { d: LinkBuildingData }) {
  const list = openExpertRequests(d.drafts);
  const topics = d.settings.pressTopics ?? [];
  if (!list.length) return null;
  return (
    <section id="expert" className="scroll-mt-20">
      <Panel
        title="Journalist requests"
        icon={<Newspaper />}
        description={`${list.length} open ${list.length === 1 ? 'request' : 'requests'} on your topics${topics.length ? `: ${topics.join(', ')}` : ''}`}
        info="Journalists ask for expert quotes with a deadline. We read new requests on every run, keep the ones on your topics, drop the ones whose deadline has passed and draft an answer in your name. You decide what goes out."
        flush
      >
        <ul className="divide-y divide-line border-t border-line">
          {list.map((x, i) => {
            const dl = deadlineInfo(x.deadline);
            const bsky = x.replyBy === 'bluesky';
            const text = (x.steps[0]?.body ?? '').trim();
            const copy = async () => {
              try { await navigator.clipboard.writeText(text); toast.success(bsky ? 'Reply copied: paste it as a reply to their post on Bluesky' : 'Answer copied'); } catch { toast.error('Copying is blocked in this browser: select the text and copy it'); }
            };
            return (
              <InsightItem
                key={`${x.prospectDomain}|${x.type}|${i}`}
                tone={dl?.soon ? 'warning' : 'blue'}
                icon={<Newspaper />}
                actionPosition="side"
                meta={
                  <>
                    {dl ? (
                      <StatusBadge tone={dl.soon ? 'warning' : 'accent'}>
                        {dl.date ? `${dl.label} · ${fmtDate(dl.date)}` : dl.label}
                      </StatusBadge>
                    ) : (
                      <Badge>No deadline given</Badge>
                    )}
                    <Badge className="h-5 px-1.5 font-normal">{bsky ? 'Reply on Bluesky' : typeLabel(x.type)}</Badge>
                  </>
                }
                title={x.pageTitle || x.prospectDomain}
                description={
                  <span className="block space-y-1">
                    {x.evidence && <span className="block line-clamp-3 [overflow-wrap:anywhere]">{x.evidence}</span>}
                    {text ? (
                      <Collapsible label={bsky ? 'Show the drafted reply' : 'Show the drafted answer'} openLabel="Hide" contentClassName="pt-1">
                        <span className="block whitespace-pre-line rounded-lg bg-surface-2 px-3 py-2 text-ink-2 [overflow-wrap:anywhere]">{text}</span>
                      </Collapsible>
                    ) : (
                      <span className="block text-ink-3">The answer is drafted in a coming run.</span>
                    )}
                  </span>
                }
                action={
                  <>
                    {text && (
                      <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={copy}>
                        {bsky ? 'Copy the reply' : 'Copy'}
                      </Button>
                    )}
                    {bsky && x.contactFormUrl && (
                      <a href={x.contactFormUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost', 'sm')}>
                        <ExternalIcon className="size-3.5" aria-hidden />
                        Open the post
                      </a>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => jumpTo('ready')}>
                      Review it
                    </Button>
                  </>
                }
              />
            );
          })}
        </ul>
      </Panel>
    </section>
  );
}
