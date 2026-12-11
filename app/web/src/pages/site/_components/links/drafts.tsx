// Link building, "Ready to send": the drafted pitches waiting for a person (LINK_BUILDER_SPEC.md §2), each with why this site, our page
// and the link text to ask for, the contact, and the review dialog (edit, consent, footer preview, approve).
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CircleSlash, Clock, Copy, ExternalLink as ExternalIcon, FileText, Mail, MailCheck, Send, ShieldCheck, UserRound } from 'lucide-react';
import { addWorkingDays, BLUESKY_REPLY_MAX, deadlineInfo, consentGate, fillSender, fillSenderSteps, footerLines, hasSenderSlot, leftOutWords, manualConsentGate, refillSender, replySubject, senderLine, type LinkBuildingData, type MailboxView, type OutreachDraft, type OutreachStep } from '@seo/shared';
import { GuideButton } from '@/components/guide';
import { errorMessage, toastError } from '@/lib/api';
import { paths } from '@/lib/paths';
import { useApproveOutreach, useDismissOutreach, useManualSent, useSaveDraft } from '@/lib/queries';
import { useCycleDay } from '@/lib/cycle-day';
import { fmtDate } from '@/lib/utils';
import { Collapsible, IconTile, InfoTip } from '@/components/insight';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button, ButtonLink, buttonClass } from '@/components/ui/button';
import { Callout, EmptyState } from '@/components/ui/feedback';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { ExternalLink } from '@/components/ui/misc';
import { Dialog } from '@/components/ui/overlay';
import { Kind, RelBadge, SectionHeading, useSitePage } from '../kit';
import { urlPath } from '../format';
import { anchorLabel, ANCHOR_INFO, CONTACT_KIND, sendingMailbox, typeIcon, typeLabel, windowText, words } from './common';


/** CR17-F (C5): why a site was left out, in one wording for every page (the competitor gate's words by its code: a directory, the platform
 *  you build on, a software maker); a competitor keeps its own sentence because it names what their site sells */
const leftOutLine = (x: Pick<OutreachDraft, 'reasonCode' | 'fitReason'>): string =>
  (x.reasonCode && x.reasonCode !== 'competitor' ? leftOutWords(x.reasonCode) : '') || x.fitReason;

/** Cards shown before "Show more". */
const SHOWN = 6;

export function ReadyToSend({ d, onRun }: { d: LinkBuildingData; onRun?: () => void }) {
  const [open, setOpen] = useState<OutreachDraft | null>(null);
  const day = useCycleDay();
  // CR17-E (F9): the cards and the sites left out come from the one link status (the server's shared linkStates): a website that is
  // left out is never also a card, and a pitch that went out is in "In progress", not here
  const live = d.drafts.filter((x) => x.state !== 'left_out');
  const notFit = d.drafts.filter((x) => x.state === 'left_out');
  const drafted = d.counts.toReview;

  return (
    <section id="ready" className="scroll-mt-20">
      <SectionHeading
        icon={<Send />}
        title="Ready to send"
        description={live.length ? [`${drafted} ${drafted === 1 ? 'pitch' : 'pitches'} ready for you`, d.counts.needsEdit ? `${d.counts.needsEdit} ${d.counts.needsEdit === 1 ? 'needs' : 'need'} your edit` : '', live.length - drafted - d.counts.needsEdit > 0 ? `${live.length - drafted - d.counts.needsEdit} more ${live.length - drafted - d.counts.needsEdit === 1 ? 'site' : 'sites'} found` : ''].filter(Boolean).join(' · ') : 'Pitches drafted for you to read, edit and approve'}
        info="Each site was checked first: the page answers, it does not sell links, it is on your topic and nobody contacted it in the last 90 days. A pitch is three short e-mails at most in one thread; it stops at the first reply."
      />
      {live.length ? (
        <>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {live.slice(0, SHOWN).map((x, i) => (
              <DraftCard key={`${x.prospectDomain}|${x.type}|${i}`} x={x} d={d} onOpen={() => setOpen(x)} />
            ))}
          </ul>
          {live.length > SHOWN && (
            <Collapsible className="mt-3" label={`Show ${live.length - SHOWN} more`} openLabel="Show fewer" contentClassName="pt-3">
              <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {live.slice(SHOWN).map((x, i) => (
                  <DraftCard key={`${x.prospectDomain}|${x.type}|${i}`} x={x} d={d} onOpen={() => setOpen(x)} />
                ))}
              </ul>
            </Collapsible>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-line bg-surface shadow-card">
          <EmptyState
            className="py-9"
            icon={<Send className="size-5" />}
            title="No pitches waiting"
            description={`The Link Builder looks for new opportunities ${day.every}${d.lastRun ? ` (last search ${fmtDate(d.lastRun)})` : ''}: journalist requests, dead links to replace, resource pages, lists that leave you out. New pitches appear here for your approval.`}
            action={
              onRun ? (
                <Button variant="secondary" onClick={onRun}>
                  Find opportunities now
                </Button>
              ) : undefined
            }
          />
        </div>
      )}
      {notFit.length > 0 && (
        <Collapsible className="mt-3" label={`${notFit.length} ${notFit.length === 1 ? 'site' : 'sites'} checked and left out`} openLabel="Hide the sites left out" contentClassName="pt-2">
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-[13px]">
            {notFit.map((x, i) => (
              <li key={`${x.prospectDomain}|${x.type}|${i}`} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-3">
                <span className="shrink-0 font-medium text-ink">{x.prospectDomain}</span>
                <span className="min-w-0 text-ink-3 [overflow-wrap:anywhere]">
                  {typeLabel(x.type)} · {leftOutLine(x) || 'not a fit'}
                </span>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}
      {open && <ApproveDialog x={open} d={d} onClose={() => setOpen(null)} />}
    </section>
  );
}

function DraftStatus({ x }: { x: OutreachDraft }) {
  if (x.state === 'to_review') return <StatusBadge tone="accent">Pitch ready</StatusBadge>;
  if (x.state === 'needs_edit') return <StatusBadge tone="warning">Needs your edit</StatusBadge>;
  if (x.state === 'needs_contact') return <StatusBadge tone="warning">No e-mail address</StatusBadge>;
  if (x.state === 'no_page') return <StatusBadge tone="warning">Waiting for a page of yours</StatusBadge>;
  return <Badge>Pitch not written yet</Badge>;
}

/** CR17-E (C4a): the pitch as a person sends it from their own mail: the first e-mail with the lines the law asks for, the parts only
 *  they know left in brackets (the app adds these itself when it sends from a connected mailbox) */
export function manualText(x: OutreachDraft, d: Pick<LinkBuildingData, 'brand'> & Partial<Pick<LinkBuildingData, 'mailboxes' | 'settings'>>): { subject: string; body: string } {
  // BL-A (contract 1): the pitch is signed with the sending mailbox's name; with none on file the person fills in [Your name]
  const name = d.mailboxes && d.settings ? senderLine(sendingMailbox(d as LinkBuildingData)) : '';
  const first0 = x.steps[0];
  const first = first0 ? { ...first0, subject: fillSender(first0.subject, name || '[Your name]'), body: fillSender(first0.body, name || '[Your name]') } : first0;
  const lines = footerLines({ name: '[Your name]', title: '', company: d.brand || '[Your company]', postalAddress: '[Your postal address]' }, { firstEmail: true, country: x.country, foundOn: x.contacts[0]?.sourceUrl ?? '' });
  return { subject: first?.subject ?? '', body: [(first?.body ?? '').trim(), ...lines].join('\n') };
}

/** CR17-E (C4a): Copy, Open in your e-mail, I sent it myself - every written pitch can be used without a connected mailbox.
 *  FX-LINKS (review R2 M4): the same rules as approve: a pitch held for an edit is not recorded as sent, and a recipient the law protects
 *  (Germany, Austria, Saudi Arabia, a named person in the UAE) needs the consent tick first. */
function ManualSend({ x, d }: { x: OutreachDraft; d: LinkBuildingData }) {
  const { org, site } = useSitePage();
  const sent = useManualSent(org.id, site.id);
  const [consent, setConsent] = useState(false);
  // R3-P5 (item 7): a journalist request on Bluesky with no e-mail is answered by a reply the person copies and posts by hand
  const bsky = x.replyBy === 'bluesky';
  const to = bsky ? '' : (x.contacts[0]?.email ?? '');
  const gate = manualConsentGate(x.country, to);
  const held = x.status === 'needs_edit';
  const t = manualText(x, d);
  const reply = (x.steps[0]?.body ?? '').trim();
  const copy = async () => {
    try {
      if (bsky) { await navigator.clipboard.writeText(reply); toast.success('Reply copied: paste it as a reply to their post on Bluesky'); return; }
      await navigator.clipboard.writeText(`Subject: ${t.subject}\n\n${t.body}`); toast.success('Pitch copied: fill in the [brackets] before you send it');
    } catch { toast.error('Copying is blocked in this browser: select the text and copy it'); }
  };
  const mailto = `mailto:${to}?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.body)}`;
  const mark = () =>
    sent.mutate(
      { prospectDomain: x.prospectDomain, type: x.type, toEmail: to, ...(gate.needed ? { consent } : {}) },
      {
        onSuccess: () => {
          const wait = x.steps[1]?.waitDays;
          toast.success(wait ? `Recorded. Follow-up 1 is due ${fmtDate(addWorkingDays(new Date(), wait).toISOString())}: we will remind you here.` : 'Recorded: we check their page every week for your link.');
        },
        onError: (e) => toastError(e),
      },
    );
  return (
    <>
      <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={copy}>
        {bsky ? 'Copy the reply' : 'Copy'}
      </Button>
      {bsky && x.contactFormUrl && (
        <a href={x.contactFormUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm')}>
          <ExternalIcon className="size-3.5" aria-hidden />
          Open the post on Bluesky
        </a>
      )}
      {to && (
        <a href={mailto} className={buttonClass('secondary', 'sm')}>
          <Mail className="size-3.5" aria-hidden />
          Open in your e-mail
        </a>
      )}
      {!held && gate.needed && (
        <Checkbox className="basis-full" checked={consent} onChange={(e) => setConsent(e.target.checked)} label="I have their consent or we already work together" />
      )}
      {held ? (
        <span className="basis-full text-xs text-ink-3">Fix what this pitch says in the pitch window before you send it.</span>
      ) : (
        <Button size="sm" variant="ghost" icon={<MailCheck className="size-3.5" />} loading={sent.isPending} disabled={gate.needed && !consent} onClick={mark}>
          {bsky ? 'I replied' : 'I sent it myself'}
        </Button>
      )}
    </>
  );
}

/** R3-11: a Bluesky reply takes 300 characters at most; the count is the one the draft check uses (the sender slot read as a name) */
const blueskyHint = (body: string) => {
  const n = [...body.replace(/\{\{sender\}\}/g, 'A sender name')].length;
  return n > BLUESKY_REPLY_MAX ? `${n} characters: Bluesky takes ${BLUESKY_REPLY_MAX} at most, shorten it` : `${n} of ${BLUESKY_REPLY_MAX} characters`;
};

function DraftCard({ x, d, onOpen }: { x: OutreachDraft; d: LinkBuildingData; onOpen: () => void }) {
  const { org, site, can } = useSitePage();
  const dismiss = useDismissOutreach(org.id, site.id);
  const member = can('member');
  const pitch = (x.status === 'drafted' || x.status === 'needs_edit') && x.steps.length > 0;   // a held pitch is shown so a person can fix it; it cannot be sent until every check passes
  const press = x.type === 'press' || x.type === 'digest';
  const bsky = x.replyBy === 'bluesky';
  const dl = press ? deadlineInfo(x.deadline) : null;
  const noEmail = !x.contacts.length;
  const notFit = () =>
    dismiss.mutate(
      { prospectDomain: x.prospectDomain, type: x.type },
      { onSuccess: () => toast.success(`${x.prospectDomain}: marked not a fit`), onError: (e) => toastError(e) },
    );
  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-line bg-surface p-4 shadow-card transition-colors duration-150 ease-brand hover:border-line-strong">
      <div className="flex items-start gap-3">
        <IconTile size="md">{typeIcon(x.type)}</IconTile>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <ExternalLink href={x.pageUrl || `https://${x.prospectDomain}`} className="min-w-0 text-sm font-semibold text-ink">
              {x.prospectDomain}
            </ExternalLink>
            <DraftStatus x={x} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Kind>{typeLabel(x.type)}</Kind>
            {x.rel && <RelBadge rel={x.rel} />}
            {x.score > 0 && (
              <Badge tone="accent" className="gap-1.5">
                score {Math.round(x.score)}
                <span className="h-1.5 w-10 overflow-hidden rounded-full bg-accent/15" aria-hidden>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, x.score))}%` }} />
                </span>
              </Badge>
            )}
            {x.fit > 0 && <span className="text-xs text-ink-3">topic fit {Math.round(x.fit * 100)}%</span>}
            {x.prospectStatus === 'contacted' && <Badge>Marked contacted</Badge>}
          </div>
        </div>
      </div>

      {dl && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm font-medium text-warning-text">
          <Clock className="size-4 shrink-0" aria-hidden />
          {dl.date ? `Deadline ${fmtDate(dl.date)} · ${dl.label}` : dl.label}
        </p>
      )}

      <div className="mt-3 space-y-2 text-[13px] leading-relaxed">
        {x.pageTitle && <p className="font-medium text-ink [overflow-wrap:anywhere]">{x.pageTitle}</p>}
        {x.evidence && (
          <p className="line-clamp-3 text-ink-2 [overflow-wrap:anywhere]" title={x.evidence}>
            {x.evidence}
          </p>
        )}
        {x.deadLink && (
          <p className="text-ink-2 [overflow-wrap:anywhere]">
            <span className="font-medium text-ink">Dead link on their page:</span> {x.deadLink.anchor ? `"${x.deadLink.anchor}", link to ` : ''}
            <span className="text-ink-3">{x.deadLink.url}</span>
          </p>
        )}
        {x.fitReason && <p className="text-ink-3 [overflow-wrap:anywhere]">Why them: {x.fitReason}</p>}
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] sm:grid-cols-[max-content_minmax(0,1fr)]">
        <dt className="text-ink-3">Your page</dt>
        <dd className="min-w-0">
          {x.targetUrl ? (
            <ExternalLink href={x.targetUrl} className="font-medium">
              {urlPath(x.targetUrl)}
            </ExternalLink>
          ) : (
            '-'
          )}
          {x.targetReason && <span className="block text-xs text-ink-3 [overflow-wrap:anywhere]">{x.targetReason}</span>}
        </dd>
        <dt className="text-ink-3">Link text</dt>
        <dd className="flex min-w-0 items-center gap-0.5 text-ink [overflow-wrap:anywhere]">
          {anchorLabel(x.anchorText, x.anchorHint)}
          <InfoTip label="Why not a keyword">{ANCHOR_INFO}</InfoTip>
        </dd>
        <dt className="text-ink-3">Contact</dt>
        <dd className="min-w-0">
          {bsky ? (
            <span className="text-ink-2">No e-mail: answer with a reply to their post on Bluesky. Copy the reply and post it yourself. Nothing is posted for you.</span>
          ) : noEmail ? (
            <span className="text-ink-2">{x.contactFormUrl ? 'No e-mail on their site: they take messages through a contact form.' : 'No address found yet.'}</span>
          ) : (
            <ul className="space-y-1">
              {x.contacts.slice(0, 3).map((c, i) => (
                <li key={`${c.email}|${i}`} className="flex flex-wrap items-center gap-1.5">
                  <span className="break-all text-ink">{c.email}</span>
                  <Badge className="h-5 px-1.5 font-normal" icon={c.kind === 'person' ? <UserRound className="size-3" aria-hidden /> : undefined}>
                    {CONTACT_KIND[c.kind]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        {pitch && !noEmail && (d.canSend.ok || !member) && (
          <Button size="sm" variant={member ? 'primary' : 'secondary'} icon={<Mail className="size-3.5" />} onClick={onOpen}>
            {member ? 'Review & approve' : 'Read the pitch'}
          </Button>
        )}
        {pitch && !noEmail && !d.canSend.ok && member && (
          <Button size="sm" variant="secondary" icon={<FileText className="size-3.5" />} onClick={onOpen}>
            Read the pitch
          </Button>
        )}
        {pitch && member && <ManualSend x={x} d={d} />}
        {noEmail && !bsky && x.contactFormUrl && (
          <a href={x.contactFormUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm')}>
            <ExternalIcon className="size-3.5" aria-hidden />
            Open their contact form
          </a>
        )}
        {pitch && noEmail && (
          <Button size="sm" variant="ghost" icon={<FileText className="size-3.5" />} onClick={onOpen}>
            {bsky ? 'Read the reply' : 'Read the pitch'}
          </Button>
        )}
        {member && (
          <Button size="sm" variant="ghost" icon={<CircleSlash className="size-3.5" />} loading={dismiss.isPending} onClick={notFit}>
            Not a fit
          </Button>
        )}
        {!pitch && x.state === 'to_write' && <span className="text-xs text-ink-3">The pitch is written in a coming weekly run (up to 10 a week, best first).</span>}
        {x.state === 'no_page' && <span className="text-xs text-ink-3">When a page of yours covers their topic, this pitch is aimed at it and written. We check every week.</span>}
        {x.state === 'needs_edit' && (
          <span className="basis-full text-xs text-warning-text">
            {x.held.length ? `Held: ${x.held.join('; ')}. ` : ''}Open it to fix what it says: the checks run again when you save or approve.
          </span>
        )}
        {x.draftedAt && <span className="ml-auto text-xs text-ink-3">drafted {fmtDate(x.draftedAt)}</span>}
      </div>
      {!d.canSend.ok && pitch && member && <p className="mt-2 text-xs text-ink-3">{d.canSend.why} Or send it yourself: copy it, send it from your own e-mail and press "I sent it myself". We remind you of the follow-ups and check their page for your link.</p>}
    </li>
  );
}

/** The footer the app adds when it sends (who is writing, the postal address, the opt-out line). */
function FooterPreview({ mb, first, country, foundOn }: { mb: MailboxView | null; first: boolean; country: string; foundOn: string }) {
  if (!mb) return null;
  const lines = footerLines({ name: mb.signatureName || mb.fromName, title: mb.signatureTitle, company: mb.company, postalAddress: mb.postalAddress }, { firstEmail: first, country, foundOn });
  return (
    <div className="mt-2 rounded-lg border border-dashed border-line-strong px-3 py-2">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-3">
        <ShieldCheck className="size-3.5" aria-hidden />
        Added by the app when it sends
      </p>
      <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{lines.filter((l, i) => i > 0 || l).join('\n')}</pre>
    </div>
  );
}

/** R3-P2: also opened from the Backlinks page rows (a mention or gap site with a written pitch) */
export function ApproveDialog({ x, d, onClose }: { x: OutreachDraft; d: LinkBuildingData; onClose: () => void }) {
  const { org, site, can } = useSitePage();
  const approve = useApproveOutreach(org.id, site.id);
  const dismiss = useDismissOutreach(org.id, site.id);
  const member = can('member');
  const active = d.mailboxes.filter((m) => m.status === 'active');
  const [mailboxId, setMailboxId] = useState<string | null>(sendingMailbox(d)?.id ?? null);
  const mb = active.find((m) => m.id === mailboxId) ?? sendingMailbox(d);
  const [toEmail, setToEmail] = useState(x.contacts[0]?.email ?? '');
  // BL-A (contract 1): the pitch is signed with the sending mailbox's name, filled in here so the person reads what goes out
  const signer = senderLine(mb);
  const [steps, setSteps] = useState<OutreachStep[]>(() => fillSenderSteps(x.steps.map((s) => ({ ...s })), signer).steps);
  // FX-A (review R-11): another mailbox signs with its own name (the text keeps the slot when the new mailbox has none)
  const signedWith = useRef(signer);
  useEffect(() => {
    const was = signedWith.current;
    if (was === signer) return;
    signedWith.current = signer;
    setSteps((all) => all.map((s) => ({ ...s, subject: refillSender(s.subject, was, signer), body: refillSender(s.body, was, signer) })));
  }, [signer]);
  const [senderName, setSenderName] = useState('');
  const save = useSaveDraft(org.id, site.id);
  const manual = useManualSent(org.id, site.id);
  const [held, setHeld] = useState<string[]>(x.held ?? []);
  const unsigned = steps.some((s) => hasSenderSlot(s.body) || hasSenderSlot(s.subject));
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contact = x.contacts.find((c) => c.email === toEmail);
  // the consent rule depends on the address chosen (a named person in the UAE needs it, editor@ does not)
  const gate = useMemo(() => consentGate(x.country, toEmail), [x.country, toEmail]);
  const first = steps[0];
  const invalid = !toEmail || !first?.subject.trim() || steps.some((s) => !s.body.trim());
  const blocked = !d.canSend.ok || (gate.needed && !consent);
  const setStep = (i: number, patch: Partial<OutreachStep>) => setSteps((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const trimmed = () => steps.map((s) => ({ ...s, subject: s.subject.trim(), body: s.body.trim() }));
  const saveEdit = () =>
    save.mutate(
      // FX-A (review R-11): the engine row keeps the slot, not this mailbox's name, so any mailbox can sign it later
      { prospectDomain: x.prospectDomain, type: x.type, steps: trimmed().map((s) => ({ ...s, subject: refillSender(s.subject, signer, ''), body: refillSender(s.body, signer, '') })) },
      {
        onSuccess: (r) => {
          setHeld(r.held);
          if (r.status === 'drafted') toast.success('Saved: every check passes. It goes out only when you press Approve');
          else toast.warning('Saved, still held: see what to fix');
        },
        onError: (e) => toastError(e),
      },
    );
  const manualGate = manualConsentGate(x.country, toEmail);
  const sentMyself = () =>
    manual.mutate(
      { prospectDomain: x.prospectDomain, type: x.type, toEmail, steps: trimmed(), ...(senderName.trim() ? { senderName: senderName.trim() } : {}), ...(manualGate.needed ? { consent } : {}) },
      {
        onSuccess: () => {
          toast.success('Recorded: we remind you of the follow-ups and check their page for your link.');
          onClose();
        },
        onError: (e) => {
          setError(errorMessage(e));
          toastError(e);
        },
      },
    );

  const submit = () => {
    setError(null);
    approve.mutate(
      { prospectDomain: x.prospectDomain, type: x.type, toEmail, steps: steps.map((s) => ({ ...s, subject: s.subject.trim(), body: s.body.trim() })), consent: gate.needed ? consent : false, mailboxId: mb?.id ?? null },
      {
        onSuccess: () => {
          toast.success(`Approved: the first e-mail to ${x.prospectDomain} goes out in your sending window`);
          onClose();
        },
        onError: (e) => {
          setError(errorMessage(e));
          toastError(e);
        },
      },
    );
  };
  const notFit = () =>
    dismiss.mutate(
      { prospectDomain: x.prospectDomain, type: x.type },
      {
        onSuccess: () => {
          toast.success(`${x.prospectDomain}: marked not a fit`);
          onClose();
        },
        onError: (e) => toastError(e),
      },
    );

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      wide
      title={member ? `Review the pitch to ${x.prospectDomain}` : `The pitch to ${x.prospectDomain}`}
      description={`${typeLabel(x.type)}${x.country ? ` · ${x.country}` : ''}${x.language ? ` · ${x.language}` : ''} · ${steps.length} ${steps.length === 1 ? 'e-mail' : 'e-mails'} in one thread, stops at the first reply`}
      footer={
        member ? (
          <>
            <Button variant="ghost" className="mr-auto" icon={<CircleSlash className="size-4" />} loading={dismiss.isPending} onClick={notFit}>
              Not a fit
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="secondary" loading={save.isPending} disabled={invalid} onClick={saveEdit}>
              Save changes
            </Button>
            <Button variant="secondary" icon={<MailCheck className="size-4" />} loading={manual.isPending} disabled={invalid || (unsigned && !senderName.trim() && !signer) || (manualGate.needed && !consent)} onClick={sentMyself}>
              I sent it myself
            </Button>
            <Button icon={<MailCheck className="size-4" />} loading={approve.isPending} disabled={invalid || blocked || (unsigned && !signer)} onClick={submit}>
              Approve and schedule
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="space-y-5">
        {held.length > 0 && (
          <Callout tone="warning" title="Fix these before it goes out">
            <ul className="list-disc space-y-0.5 pl-4">
              {held.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
            <p className="mt-1.5">Edit the text below, then save or approve: the checks run again.</p>
          </Callout>
        )}
        {unsigned && !signer && member && (
          <Callout tone="warning" title="Who signs this pitch?">
            <p>Add your name to the mailbox in company settings, Mailboxes: every pitch is signed with it. Sending it yourself? Write the name you signed with.</p>
            <Input className="mt-2" aria-label="Your name" placeholder="Your name" maxLength={120} value={senderName} onChange={(e) => setSenderName(e.target.value)} />
          </Callout>
        )}
        {!d.canSend.ok && (
          <Callout
            tone="warning"
            title="This pitch cannot go out yet"
            action={
              can('admin') && d.canSend.why.toLowerCase().includes('mailbox') ? (
                <>
                  <ButtonLink size="sm" variant="secondary" to={paths.settings(org.id, 'mailboxes')}>
                    Mailboxes
                  </ButtonLink>
                  <GuideButton id="mailbox-connect" label="How to connect it" />
                </>
              ) : undefined
            }
          >
            {d.canSend.why}
          </Callout>
        )}
        {d.brandCopy?.held && (
          <Callout tone="info" title="Your business profile disagrees with itself">
            Keep your address, city, country and phone out of this pitch, or fix the business profile first. A pitch that shows them waits until the profile agrees.
          </Callout>
        )}
        {x.replyBy === 'bluesky' && (
          <Callout tone="info" title="A reply on Bluesky, not an e-mail">
            They gave no e-mail. Copy the reply, open their post and post it yourself, then press "I replied". Nothing is posted for you.
          </Callout>
        )}
        {(x.type === 'press' || x.type === 'digest') && x.deadline && (
          <Callout tone="warning" title={`Journalist deadline: ${(() => { const dl = deadlineInfo(x.deadline); return dl?.date ? `${fmtDate(dl.date)}, ${dl.label.toLowerCase()}` : x.deadline; })()}`}>
            Requests close fast: answer today.
          </Callout>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="To" hint={contact?.sourceUrl ? <>Found on <ExternalLink href={contact.sourceUrl}>{urlPath(contact.sourceUrl)}</ExternalLink></> : undefined}>
            {(f) => (
              <Select {...f} value={toEmail} disabled={!member} onChange={(e) => setToEmail(e.target.value)}>
                {x.contacts.map((c, i) => (
                  <option key={`${c.email}|${i}`} value={c.email}>
                    {c.email} · {CONTACT_KIND[c.kind].toLowerCase()}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="From" hint={mb ? `Sends ${windowText(mb)}, a few minutes apart` : undefined}>
            {(f) =>
              active.length > 1 && member ? (
                <Select {...f} value={mb?.id ?? ''} onChange={(e) => setMailboxId(e.target.value)}>
                  {active.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fromName} · {m.fromEmail}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input {...f} readOnly value={mb ? `${mb.fromName} <${mb.fromEmail}>` : 'No active mailbox'} />
              )
            }
          </Field>
        </div>

        <ol className="space-y-5">
          {steps.map((s, i) => {
            const subject = i === 0 ? s.subject : replySubject(steps[0]?.subject ?? '');
            const w = words(s.body);
            const target = i === 0 ? '80-130 words work best' : '40-70 words work best';
            return (
              <li key={i} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <IconTile size="xs" tone={i === 0 ? 'solid' : 'blue'}>
                    <Mail />
                  </IconTile>
                  <span className="text-sm font-semibold text-ink">{i === 0 ? 'First e-mail' : `Follow-up ${i}`}</span>
                  {i > 0 && (
                    <span className="text-xs text-ink-3">
                      sent {s.waitDays} working {s.waitDays === 1 ? 'day' : 'days'} later in the same thread, only if there is no reply
                    </span>
                  )}
                </div>
                <div className="space-y-3">
                  {i === 0 ? (
                    <Field label="Subject" hint={`${s.subject.trim().length} characters · 36-50 work best`}>
                      {(f) => <Input {...f} value={s.subject} maxLength={140} readOnly={!member} onChange={(e) => setStep(i, { subject: e.target.value })} />}
                    </Field>
                  ) : (
                    <p className="text-[13px] text-ink-3">
                      Subject: <span className="text-ink-2">{subject}</span>
                    </p>
                  )}
                  <Field label="Text" hint={x.replyBy === 'bluesky' && i === 0 ? blueskyHint(s.body) : `${w} ${w === 1 ? 'word' : 'words'} · ${target}`}>
                    {(f) => <Textarea {...f} rows={i === 0 ? 8 : 5} maxLength={6000} value={s.body} readOnly={!member} onChange={(e) => setStep(i, { body: e.target.value })} />}
                  </Field>
                  <FooterPreview mb={mb} first={i === 0} country={x.country} foundOn={contact?.sourceUrl ?? ''} />
                </div>
              </li>
            );
          })}
        </ol>

        <p className="text-[13px] leading-relaxed text-ink-3">
          The app adds the footer itself: who is writing, your postal address and a way to say no. The law asks for them (CAN-SPAM, GDPR, PECR), and an address that says no is never written to again. Plain text, no tracking, sent from your own mailbox with a copy in your Sent folder.
        </p>

        {gate.needed && (
          <Callout tone="warning" title="Consent needed for this recipient">
            <p>{gate.why}</p>
            {member && (
              <Checkbox className="mt-2.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} label="I have their consent or we already work together" />
            )}
          </Callout>
        )}
        {error && <Callout tone="critical">{error}</Callout>}
      </div>
    </Dialog>
  );
}

/** A compact line for the hero / settings: what approval means here. */
export function approvalLine(d: LinkBuildingData) {
  return d.settings.mode === 'auto'
    ? `Automatic: up to ${d.settings.autoDailyMax} pitches a day with a contact and a good fit are approved for you; consent-gated recipients always wait for a person.`
    : 'Nothing goes out until someone approves it: every pitch is sent from your own mailbox, a few a day, and stops at the first reply.';
}

/** CR17-E (F9): the counts are the one link status (`d.counts`, shared link-status.ts); `drafted` is the pitches ready for the client */
export const draftCounts = (d: LinkBuildingData) => {
  const live = d.drafts.filter((x) => x.state !== 'left_out');
  return { live: live.length, drafted: d.counts.toReview, needsEdit: d.counts.needsEdit, press: live.filter((x) => x.type === 'press').length };
};

