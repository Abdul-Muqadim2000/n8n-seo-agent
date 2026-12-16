// Link Builder (v4.13, n8n/seo-agent/LINK_BUILDER_SPEC.md): the n8n rows the app reads, the API shapes, and the sending rules shared by the
// server (sender, inbox poller) and the web app (what the page explains). Rules come from the research of 2026-10-10: low, steady volume
// from the customer's own mailbox, 3 e-mails at most in one thread, stop on any reply, plain text, identity + postal address + a working
// opt-out in every e-mail, consent where the law asks for it (Germany, Austria, Saudi Arabia, named people in the UAE).
import type { LinkFunnel, LinkTodoItem } from './link-funnel';
import type { DtRow } from './tables';
import type { LinkState, LinkStatusCounts } from './link-status';
import type { RedirectToAdd } from './lost-links';

// ---- n8n Data Tables written by the Link Builder workflow (SEOagentLinkBld1) ----
export interface LinkOutreachRow extends DtRow {
  site_id: string; domain: string; prospect_domain: string; type: string;
  /** ready (qualified, contact found) | drafted (sequence written and every check passed) | needs_edit (written, but the draft gate held it: the reason is in fit_reason) | needs_contact | not_fit | fix (a redirect to add on our own site) */
  status: string; score: number | null; fit: number | null; fit_reason: string; checks_json: string; page_url: string; page_title: string; evidence: string;
  contacts_json: string; contact_email: string; contact_form_url: string; country: string; language: string; target_url: string; target_reason: string;
  anchor_hint: string; sequence_json: string; deadline: string; drafted_at: string; checked_at: string; request_id: string;
  /** CR17-E (2026-11-17): the link text itself (never a keyword) and the verdict's code (OK.reasonCode); empty on rows written before */
  anchor_text?: string; reason_code?: string;
}
export interface ListingRow extends DtRow {
  site_id: string; domain: string; listing_id: string; name: string; category: string;
  /** linked | listed | missing | submitted | unknown (the platform blocks checks) | ignored */
  status: string; profile_url: string; rel: string; competitors: string; submit_url: string; priority: number | null; why: string; checked_at: string; submitted_at: string; note: string;
  /** R3-P5 (item 11): when it was marked listed / first found linked, and the AI "Named" share (percent) before and 4+ weeks after */
  listed_at?: string; linked_at?: string; named_before?: number | null; named_before_at?: string; named_after?: number | null; named_after_at?: string;
}
export interface LinkImpactRow extends DtRow {
  site_id: string; domain: string; ref_domain: string; from_url: string; target_url: string; t0: string; weeks: number | null; base_position: number | null; base_clicks: number | null;
  position: number | null; clicks: number | null; page_change: number | null; control_change: number | null; control_spread: number | null; effect: number | null;
  /** likely_helped | possibly_helped | no_effect_yet | too_early | cant_tell */
  verdict: string; note: string; keyword: string; updated_at: string;
  /** G12 (2026-10-13): what was read, `link` (a won link; ref_domain set) or `page_change` (a page that went live or was rewritten).
   * Rows written before this change have neither, and are link readings. */
  kind?: string;
  /** G12: a page change says what changed, published | rewritten */
  change?: string;
  /** R3-P4 (item 9): Search Console for the 28 days before and the 28 days from the day the link was first seen (empty on older rows) */
  base_impressions?: number | null; impressions?: number | null; window_days?: number | null; other_changes?: number | null; page_lift?: number | null; control_lift?: number | null;
  /** search_console (read on the two windows) | positions (no Search Console reading: the older position reading) */
  basis?: string;
  /** R3-P4 (contract 11): the rel our check read on the new link ('' = not read) */
  rel?: string;
}
export const LINK_OUTREACH_TABLE_COLUMNS = ['site_id', 'domain', 'prospect_domain', 'type', 'status', 'score', 'fit', 'fit_reason', 'checks_json', 'page_url', 'page_title', 'evidence', 'contacts_json',
  'contact_email', 'contact_form_url', 'country', 'language', 'target_url', 'target_reason', 'anchor_hint', 'sequence_json', 'deadline', 'drafted_at', 'checked_at', 'request_id', 'anchor_text', 'reason_code'] as const;

// ---- labels ----
export const OPPORTUNITY_LABEL: Record<string, string> = { lost: 'Link to restore', mention: 'Mentions you without a link', list: 'List that leaves you out', comp_new: 'Just linked to a competitor', gap: 'Links to your competitors',
  ai_source: 'Page AI assistants cite', resource: 'Resource page', broken: 'Dead link to replace', press: 'Journalist request', reclaim: 'Broken page of yours', manual: 'Added by you',
  // R3-P6 (contract 10): a pitch that offers the site's own data report (one number from it) or its free tool
  data_report: 'Your data report', tool: 'Your free tool' };
export const REPLY_CLASSES = ['says_linked', 'interested', 'question', 'wants_payment', 'link_swap', 'not_now', 'declined', 'unsubscribe', 'wrong_person', 'out_of_office', 'other'] as const;
export type ReplyClass = (typeof REPLY_CLASSES)[number];
export const REPLY_LABEL: Record<ReplyClass, string> = { says_linked: 'Says the link is live', interested: 'Interested', question: 'Has a question', wants_payment: 'Asks for payment', link_swap: 'Asks for a link swap',
  not_now: 'Not now', declined: 'Declined', unsubscribe: 'Asked not to be contacted', wrong_person: 'Wrong person', out_of_office: 'Out of office', other: 'Replied' };
/** scheduled (approved, waiting for the window) -> active (sent, waiting for the next step) -> replied | bounced | stopped | won | finished (no reply) | failed */
/** FX-LINKS (review R2 M5): claimed = a person marked it won ("they linked"); it waits for our check of their page, which makes it won. Nothing
 *  is sent in it and it is not a reply waiting for an answer. */
export const SEQUENCE_STATUSES = ['scheduled', 'active', 'paused', 'replied', 'claimed', 'bounced', 'stopped', 'won', 'finished', 'failed'] as const;
export type SequenceStatus = (typeof SEQUENCE_STATUSES)[number];
export const SEQUENCE_LABEL: Record<SequenceStatus, string> = { scheduled: 'Scheduled', active: 'Sent, waiting', paused: 'Paused', replied: 'Replied', claimed: 'Link claimed, checking', bounced: 'Bounced', stopped: 'Stopped', won: 'Won', finished: 'No reply', failed: 'Failed' };
/** an open conversation with a site: no second pitch to it while one of these is going on */
export const OPEN_SEQUENCE_STATUSES: readonly SequenceStatus[] = ['scheduled', 'active', 'paused', 'replied', 'claimed'];

// ---- API shapes ----
export interface OutreachStep {
  step: number; waitDays: number; subject: string; body: string;
  /** L7: the other subject the writer wrote for this pitch, in the other style (only on the first step, and only when it passed the same checks) */
  subjectAlt?: string;
  /** L7: which of the two styles this pitch carries, A names what we found, B asks the one question */
  variant?: string;
}
export interface OutreachContact { email: string; kind: 'person' | 'editorial' | 'general' | 'other'; own: boolean; sourceUrl: string }
export interface OutreachDraft {
  prospectDomain: string; type: string; status: string; prospectStatus: string; score: number; fit: number; fitReason: string;
  pageUrl: string; pageTitle: string; evidence: string; contacts: OutreachContact[]; contactFormUrl: string; country: string; language: string;
  targetUrl: string; targetReason: string; anchorHint: string; steps: OutreachStep[]; deadline: string; draftedAt: string; checkedAt: string;
  deadLink: { url: string; anchor: string } | null; consent: ConsentGate;
  /** CR17-E: the link text itself ("Devaicon", "Open edX Services", "devaicon.com"), never a kind label */
  anchorText: string;
  /** CR17-E: the one link-building state (shared link-status.ts) and the verdict's code */
  state: LinkState; reasonCode: string;
  /** BL-A (P2-2): why a pitch is held for an edit, one reason each (empty when it may go out); the missing name is left out when the
   *  sending mailbox carries one (the app signs with it) */
  held: string[];
  /** R3-P5 (item 7): 'bluesky' when the answer is a reply the person copies and posts on Bluesky by hand (no e-mail in the request) */
  replyBy?: 'bluesky' | '';
  /** R3-P4 (contract 11): the rel of this site's link to us when our check has read it (a won link, a lost link), '' when not known */
  rel?: string;
}
export interface OutreachMessageView { id: string; direction: 'out' | 'in'; step: number; kind: string; subject: string; body: string; from: string; to: string; at: string; error: string | null }
export interface OutreachSequence {
  id: string; prospectDomain: string; type: string; toEmail: string; mailboxId: string | null; status: SequenceStatus; step: number; steps: OutreachStep[];
  /** L7: the subject style this conversation went out with (A | B, empty for a pitch with only one subject) */
  subjectVariant: string;
  nextAt: string | null; approvedAt: string | null; startedAt: string | null; lastSentAt: string | null; targetUrl: string; pageUrl: string;
  replyAt: string | null; replyClass: ReplyClass | null; replySummary: string; suggestedReply: string; replyFrom: string; oooUntil: string | null; wonAt: string | null; error: string;
  messages: OutreachMessageView[];
  /** CR17-E: sent by a person from their own mail ("I sent it myself"): the app sends nothing in it and reminds them of the follow-ups */
  manual?: boolean;
}
// ---- L4: how a mailbox is connected ----
/** `smtp`: SMTP + IMAP with an app password. The others are OAuth: no password is stored and the provider's API does the sending. */
export const MAILBOX_PROVIDERS = ['smtp', 'gmail_oauth', 'ms_graph'] as const;
export type MailboxProvider = (typeof MAILBOX_PROVIDERS)[number];
export const OAUTH_PROVIDERS = ['gmail_oauth', 'ms_graph'] as const;
export type OauthProvider = (typeof OAUTH_PROVIDERS)[number];
export const isOauthProvider = (p: string): p is OauthProvider => (OAUTH_PROVIDERS as readonly string[]).includes(p);
/** what the Mailboxes tab offers: whether this installation has the provider's OAuth app, and what the provider can do */
export interface MailProviderInfo { id: OauthProvider; label: string; enabled: boolean; reads: boolean; note: string; disabledWhy: string; withdraw: string }
export interface MailboxView {
  id: string; label: string; fromName: string; fromEmail: string; provider: MailboxProvider; smtpHost: string; smtpPort: number; smtpSecure: boolean; imapHost: string; imapPort: number; imapSecure: boolean;
  /** L4: `password` (SMTP + IMAP with an app password) or `oauth` (the provider's own permission, nothing to store) */
  authType: 'password' | 'oauth';
  /** L4: are replies read automatically? False for Gmail OAuth, whose inbox scope is restricted by Google */
  readsReplies: boolean;
  /** L4: when the stored permission needs renewing (OAuth only; it is renewed by itself before every send) */
  oauthExpiresAt: string | null;
  username: string; status: 'active' | 'paused' | 'error'; statusReason: string; signatureName: string; signatureTitle: string; company: string; postalAddress: string; timezone: string;
  windowStart: number; windowEnd: number; dailyFirstMax: number; dailyMax: number; startedAt: string; dns: DnsCheck | null; lastPollAt: string | null; lastSendAt: string | null; lastError: string;
  today: { first: number; total: number; firstCap: number; totalCap: number };
}
export interface SuppressionView { id: string; kind: 'email' | 'domain'; hint: string; reason: string; createdAt: string }
export interface MailboxTestResult { ok: boolean; smtp: { ok: boolean; error: string }; imap: { ok: boolean; error: string }; dns: DnsCheck;
  /** launch gaps 2026-12-16 (A1): Microsoft 365 refused password sign-in; the plain message, and whether Sign in with Microsoft is offered */
  blocked?: 'microsoft'; blockedText?: string; microsoftSignIn?: boolean }
export interface DnsCheck { spf: 'pass' | 'missing' | 'weak'; dmarc: 'pass' | 'missing' | 'none'; dkim: 'found' | 'unknown'; checkedAt: string; notes: string[] }
export interface LinkSettings { mode: 'approve' | 'auto'; mailboxId: string | null; autoDailyMax: number;
  /** R3-P5 (item 7): the topic watch list for journalist requests ([] = from the website's services and market) */
  pressTopics?: string[];
  /** R3-P4 (item 10): the share of linking sites one exact keyword may have as its link text before the Backlinks page warns (percent, 1-50) */
  anchorKeywordLimit: number }
export const DEFAULT_LINK_SETTINGS: LinkSettings = { mode: 'approve', mailboxId: null, autoDailyMax: 5, anchorKeywordLimit: 10 };
/** R3-P4 (item 9): one new link as the "What your new links did" panel reads it. The before / after figures are the 28 days before and the 28
 *  days from the day the link was first seen (basis search_console); older rows and sites without Search Console have positions only. */
export interface LinkImpactView {
  refDomain: string; fromUrl: string; targetUrl: string; t0: string; weeks: number; basePosition: number | null; position: number | null; pageChange: number | null; controlChange: number | null; effect: number | null; verdict: string; note: string; keyword: string;
  baseImpressions: number | null; impressions: number | null; baseClicks: number | null; clicks: number | null; windowDays: number; otherChanges: number; pageLift: number | null; controlLift: number | null;
  basis: 'search_console' | 'positions' | '';
  /** contract 11: the rel our check read on the link ('' = not read); the page shows relLabel() */
  rel: string;
}
/** R3-P4 (item 9): the three before / after lines of a new link, in the client's words ("not yet" while the second 28 days run). */
export function impactLines(r: Pick<LinkImpactView, 'baseImpressions' | 'impressions' | 'baseClicks' | 'clicks' | 'basePosition' | 'position' | 'basis' | 'windowDays'>): { label: string; before: string; after: string }[] {
  const f = (v: number | null, d = 0) => (v == null ? '-' : d ? v.toFixed(d).replace(/\.0$/, '') : Math.round(v).toLocaleString('en-US'));
  const sc = r.basis === 'search_console';
  const full = sc && r.windowDays > 0;
  const after = (v: number | null, d = 0) => (sc && !full ? 'not yet' : f(v, d));
  const lines = [{ label: 'Position', before: f(r.basePosition || null, 1), after: after(r.position || null, 1) }];   // a position of 0 = the page had no impressions
  if (sc) lines.unshift({ label: 'Impressions', before: f(r.baseImpressions), after: after(r.impressions) }, { label: 'Clicks', before: f(r.baseClicks), after: after(r.clicks) });
  return lines;
}
export interface LinkBuildingKpis { wonMonth: number; wonAll: number; sentMonth: number; contactedDomains: number; replied: number; positive: number;
  /** B11-1: null until the sample reaches `OUTREACH_RATE_MIN`, the page shows `rates.*.note` instead of an invented percentage */
  replyRate: number | null; winRate: number | null; bounceRate: number | null;
  /** B11-1: the same three figures with what they were counted over and whether they may be read at all */
  rates: { reply: RateRead; win: RateRead; bounce: RateRead };
  unsubscribes: number; medianDaysToLink: number | null; byType: { type: string; sent: number; replied: number; won: number }[] }
export interface LinkBuildingData {
  settings: LinkSettings; mailboxes: MailboxView[]; drafts: OutreachDraft[]; sequences: OutreachSequence[]; kpis: LinkBuildingKpis;
  listings: { id: string; name: string; category: string; status: string; profileUrl: string; rel: string; competitors: string[]; submitUrl: string; priority: number; why: string; checkedAt: string; submittedAt: string; note: string;
    /** R3-P5 (item 11) */ listedAt?: string; linkedAt?: string; namedBefore?: number | null; namedBeforeAt?: string; namedAfter?: number | null; namedAfterAt?: string }[];
  /** R3-P5 (item 11 / rules): the texts to copy into brand profiles, held while the business profile disagrees with itself */
  brandCopy?: import('./brand-links').BrandCopy;
  redirects: RedirectToAdd[];
  impact: LinkImpactView[];
  /** G12 (2026-10-13): the same control-group reading for a page that went live or was rewritten (never mixed into the link readings) */
  pageChanges: { targetUrl: string; change: string; t0: string; weeks: number; basePosition: number | null; position: number | null; pageChange: number | null; controlChange: number | null; effect: number | null; verdict: string; note: string; keyword: string }[];
  /** L7: the reply rate per subject style, or why it may not be read yet */
  subjectAb: SubjectAbRead;
  lastRun: string | null; suppressed: number; canSend: { ok: boolean; why: string };
  /** CR17-E (F9): every count on the page, from the one status model (shared link-status.ts) */
  counts: LinkStatusCounts;
  /** CR17-E: the business name the pitches use (the profile, else ''), for the link text and the e-mail a person sends by hand */
  brand: string;
  /** CR17-E: first e-mails sent by hand this week and the weekly limit they count against (owner decision: the same limit as the app's sender) */
  manualWeek: { sent: number; limit: number };
  /** BL-D: found -> live per opportunity type and in total, with the one reason it stops */
  funnel: LinkFunnel;
  /** BL-D: steps the client does on another site (no e-mail) */
  todo: LinkTodoItem[];
}

// ---- L7: subject-line A/B (mirrors n8n/seo-agent/v5/code/_ab.js, the two must change together) ----
// The engine gives every batch two subjects in different styles and hands them out in turn (A, B, A, B ...), so both go out about as often.
// Here they are read back: first e-mails sent per style, people who replied, and the reply rate. **Under SUBJECT_AB_MIN_SENDS first
// e-mails per style nothing may be called better**, at a dozen sends a few points of difference is noise, so the counts are shown with
// "not enough sends yet" instead of a winner. Measuring never changes what is sent: a person approves every pitch.
export const SUBJECT_AB_MIN_SENDS = 30;
export const SUBJECT_AB_MIN_GAP = 2;
export const SUBJECT_VARIANTS = ['A', 'B'] as const;
export type SubjectVariant = (typeof SUBJECT_VARIANTS)[number];
export const subjectVariantFor = (i: number): SubjectVariant => SUBJECT_VARIANTS[Math.abs(Math.round(i)) % SUBJECT_VARIANTS.length]!;
export interface SubjectAbRow { variant: SubjectVariant; subject: string; sent: number; replied: number; replyRate: number | null; enough: boolean }
export interface SubjectAbRead {
  rows: SubjectAbRow[];
  enough: boolean;
  leader: SubjectVariant | '';
  verdict: 'nothing_sent' | 'not_enough' | 'no_difference' | 'ahead';
  minSends: number;
  gap: number | null;
  note: string;
  counts: string;
}
interface SubjectAbInput { subjectVariant?: string | null; startedAt: string | null; replyAt: string | null; replyClass: string | null; steps: OutreachStep[] }
/** the reply rate per subject style, and whether it may be read at all */
export function subjectAbStats(sequences: SubjectAbInput[]): SubjectAbRead {
  const rate = (replied: number, sent: number) => (sent > 0 ? Math.round((1000 * replied) / sent) / 10 : null);
  const rows: SubjectAbRow[] = SUBJECT_VARIANTS.map((v) => {
    const mine = sequences.filter((q) => String(q.subjectVariant ?? '').toUpperCase() === v && q.startedAt);
    const replied = mine.filter((q) => q.replyAt && q.replyClass && q.replyClass !== 'out_of_office').length;
    return { variant: v, subject: (mine[0]?.steps?.[0]?.subject ?? '').slice(0, 140), sent: mine.length, replied, replyRate: rate(replied, mine.length), enough: mine.length >= SUBJECT_AB_MIN_SENDS };
  });
  const live = rows.filter((r) => r.sent > 0);
  const counts = rows.map((r) => `${r.variant}: ${r.replied} ${r.replied === 1 ? 'reply' : 'replies'} from ${r.sent} e-mail${r.sent === 1 ? '' : 's'}`).join(' · ');
  if (!live.length) return { rows, enough: false, leader: '', verdict: 'nothing_sent', minSends: SUBJECT_AB_MIN_SENDS, gap: null, note: 'No first e-mails have gone out yet, so there is nothing to compare.', counts };
  const enough = live.length >= 2 && live.every((r) => r.enough);
  if (!enough) {
    const short = rows.filter((r) => r.sent < SUBJECT_AB_MIN_SENDS).map((r) => `${r.variant} (${r.sent} of ${SUBJECT_AB_MIN_SENDS})`).join(', ');
    return { rows, enough: false, leader: '', verdict: 'not_enough', minSends: SUBJECT_AB_MIN_SENDS, gap: null,
      note: `Not enough sends yet to call a subject better: ${SUBJECT_AB_MIN_SENDS} first e-mails per variant are needed, and ${short} ${short.includes(',') ? 'are' : 'is'} short. ${counts}.`, counts };
  }
  const sorted = [...live].sort((a, b) => (b.replyRate ?? 0) - (a.replyRate ?? 0));
  const gap = Math.round(((sorted[0]!.replyRate ?? 0) - (sorted[sorted.length - 1]!.replyRate ?? 0)) * 10) / 10;
  if (gap < SUBJECT_AB_MIN_GAP) return { rows, enough: true, leader: '', verdict: 'no_difference', minSends: SUBJECT_AB_MIN_SENDS, gap, note: `Both subjects reply about equally well (${counts}): keep either.`, counts };
  return { rows, enough: true, leader: sorted[0]!.variant, verdict: 'ahead', minSends: SUBJECT_AB_MIN_SENDS, gap,
    note: `Subject ${sorted[0]!.variant} is ahead by ${gap} points (${counts}). One test on this many e-mails is a hint, not a rule.`, counts };
}

// ---- rules ----
/** first e-mails a mailbox may send today: 5 in its first week, 10 in the second, then the set cap (at most 30), steady volume builds trust */
export function warmupCap(startedAt: Date, now: Date, cap: number): number {
  const weeks = Math.floor((now.getTime() - startedAt.getTime()) / (7 * 864e5));
  return Math.max(0, Math.min(30, weeks <= 0 ? Math.min(5, cap) : weeks === 1 ? Math.min(10, cap) : cap));
}
/** the local calendar of a time zone: weekday 0-6 (Sunday 0), hour, and the date */
export function localParts(d: Date, timeZone: string): { weekday: number; hour: number; date: string } {
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' });
    const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
    return { weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}` };
  } catch {
    return { weekday: d.getUTCDay(), hour: d.getUTCHours(), date: d.toISOString().slice(0, 10) };
  }
}
/** Monday-Friday, between the window's hours, in the mailbox's time zone */
export function inSendWindow(now: Date, timeZone: string, start = 8, end = 17): boolean {
  const p = localParts(now, timeZone);
  return p.weekday >= 1 && p.weekday <= 5 && p.hour >= start && p.hour < end;
}
/** n working days (Monday-Friday) after a date */
export function addWorkingDays(from: Date, n: number): Date {
  const d = new Date(from.getTime()); let left = Math.max(0, Math.round(n));
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) left--; }
  return d;
}
/** a random pause of 4-9 minutes between two e-mails from one mailbox (never in batches); seeded so a retry does not shorten it */
export function sendGap(seed: string): number {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (4 + (h % 6)) * 60_000;
}
export const EU_UK = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'IS', 'LI', 'NO']);
export interface ConsentGate { needed: boolean; why: string }
const ROLE = /^(info|hello|hi|contact|team|office|enquir(y|ies)|inquir(y|ies)|admin|marketing|partnerships?|partner|sales|business|support|help|editor|editors|editorial|news|newsroom|press|media|pr|content|stories|tips|submissions?|contribute|features)@/i;
/** Countries whose law asks for consent before a promotional e-mail (summary, not legal advice): Germany and Austria (even B2B), Saudi
 *  Arabia (no prior interaction), and named people in the UAE (consent-based law; a role address like editor@ is treated as a business inbox). */
export function consentGate(country: string, email: string): ConsentGate {
  const c = String(country || '').toUpperCase(); const role = ROLE.test(String(email || ''));
  if (c === 'DE' || c === 'AT') return { needed: true, why: 'Germany and Austria require prior consent for promotional e-mail, also between businesses.' };
  if (c === 'SA') return { needed: true, why: "Saudi Arabia's data law requires consent for promotional messages without a prior relationship." };
  if (c === 'AE' && !role) return { needed: true, why: "The UAE's data law is consent-based: write to a named person only with their consent or an existing relationship (editor@ or info@ inboxes are fine)." };
  return { needed: false, why: '' };
}
/** FX-LINKS (review R2 M4): the consent rule for a pitch a person sends by hand ("I sent it myself"): by the address, or for a contact form
 *  (no address) by the country alone, since a form is not a named person */
export const manualConsentGate = (country: string, to: string): ConsentGate => consentGate(country, String(to || '').trim() || 'info@contact-form.invalid');
/** the lines every e-mail ends with: who is writing, from where, and how to stop it (CAN-SPAM, GDPR Art. 14, PECR)
 *
 *  **B11-3 (2026-10-15, benchmark area 11).** The postal address used to go out on the FIRST e-mail only, and the two follow-ups
 *  carried the signature and the opt-out without it. CAN-SPAM's requirements are written per **message**, "Include your valid
 *  physical postal address" is one of the seven, and the Act's definition of a commercial electronic mail message covers every
 *  message whose primary purpose is commercial advertising, not only the first one in a thread
 *  (https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business). A link pitch is such a message and so
 *  is its follow-up, so two of every three e-mails we sent were short of a requirement that costs one line. The address is on all
 *  of them now; a mailbox with no postal address on file cannot start a conversation at all (`canSend`).
 *  The GDPR Art. 14 line stays on the first contact, where the Article puts it ("at the time of the first communication").
 */
export function footerLines(m: { name: string; title: string; company: string; postalAddress: string }, opts: { firstEmail: boolean; country: string; foundOn?: string }): string[] {
  const who = [m.name, m.title].filter(Boolean).join(', ');
  const lines = ['', '--', [who, m.company].filter(Boolean).join(' · ')];
  if (m.postalAddress) lines.push(m.postalAddress);   // B11-3: every commercial message, not only the first
  if (opts.firstEmail && EU_UK.has(String(opts.country || '').toUpperCase()) && opts.foundOn) lines.push(`I found your address on ${opts.foundOn}.`);
  lines.push(opts.firstEmail ? 'If you would rather not hear from me, reply "no" and I won\'t write again.' : 'Reply "no" and I won\'t write again.');
  return lines;
}

// ---- B11-1 (2026-10-15, benchmark area 11): a rate is measured, or it says it is not yet ------------------------------------
// The Link building page printed a reply rate, a win rate and a bounce rate from whatever had been sent, "33.3%" off one reply in
// three, and a red "50.0% bounced" badge off a single bounce in two e-mails, on the same screen as the subject-line A/B, which
// refuses to name a better subject under 30 first e-mails per style. The discipline was in one corner of the page and nowhere else
// (INVARIANTS rule 1: a figure is measured, modelled, or not available, and says which).
// The floors are derived, not chosen:
//  * **bounce, 50.** Criterion 4C.5 and every mailbox provider's guidance put the limit at ~2%. One bounce in 50 IS 2%, so below 50
//    sends the rate cannot land on the threshold it is judged against: it can only be 0% or something far above it.
//  * **reply, 20.** The smallest list size the published data even separates is 21-50 (Hunter, State of Cold Email, 31M e-mails:
//    6.2% for lists of 21-50 against 2.4% for 500+). Under 20 first e-mails there is no rate to compare with it.
//  * **win, 25 contacted sites.** The only published link-building funnel with its arithmetic shown is Hunter's own, 1,000
//    prospects e-mailed, ~50 replies, ~13 published links, a 1.3% prospect-to-backlink rate
//    (https://hunter.io/blog/link-building-outreach-guide/, April 2026). At rates like that even 25 sites expects well under one
//    link, so the figure is shown with that base rate beside it and never on its own.
// Below the floor the counts are still shown, with how many more are needed: the customer sees the work, not an invented rate.
export const OUTREACH_RATE_MIN = { reply: 20, win: 25, bounce: 50 } as const;
export type OutreachRateKind = keyof typeof OUTREACH_RATE_MIN;
export interface RateRead {
  /** the percentage, or null when the sample is too small to read one from */
  value: number | null;
  /** measured (enough sample) or not available (not enough yet), never modelled: this one is counted or it is withheld */
  basis: 'measured' | 'unavailable';
  hits: number;
  sample: number;
  min: number;
  /** one sentence for the customer: the rate and what it was counted over, or how many more are needed */
  note: string;
}
/** a rate the page may print, or the counts and the reason it may not be read yet */
export function outreachRate(kind: OutreachRateKind, hits: number, sample: number, unit: string): RateRead {
  const h = Math.max(0, Math.round(hits));
  const n = Math.max(0, Math.round(sample));
  const min = OUTREACH_RATE_MIN[kind];
  const counted = `${h} of ${n} ${n === 1 ? unit.replace(/s$/, '') : unit}`;
  if (n < min) {
    return { value: null, basis: 'unavailable', hits: h, sample: n, min,
      note: n === 0 ? `Nothing to count yet: ${unit} start this at ${min}.` : `${counted} so far, too few to read a rate from (${min} needed).` };
  }
  return { value: Math.round((1000 * Math.min(h, n)) / n) / 10, basis: 'measured', hits: h, sample: n, min, note: `${counted}.` };
}
/** subject of a follow-up in the same thread */
export const replySubject = (first: string) => (/^re:/i.test(first.trim()) ? first.trim() : `Re: ${first.trim()}`);
/** automatic messages by their headers (RFC 3834 and common vendor headers) */
export function isAutoReply(h: Record<string, string>, subject: string): boolean {
  const g = (k: string) => String(h[k.toLowerCase()] ?? '').toLowerCase();
  if (g('auto-submitted') && g('auto-submitted') !== 'no') return true;
  if (g('x-autoreply') || g('x-autorespond') || g('x-autoreply-from') || /oof|autoreply|all/.test(g('x-auto-response-suppress'))) return true;
  if (/^(bulk|junk|list|auto_reply)$/.test(g('precedence'))) return true;
  return /^(auto(matic)?[ -]?(reply|response)|out of (the )?office|ooo\b|abwesend|absence|away from|on leave|vacation)/i.test(subject.trim());
}
/** a delivery failure report (bounce) */
export function isBounce(h: Record<string, string>, from: string, contentType: string): boolean {
  return /multipart\/report/i.test(contentType) && /delivery-status/i.test(contentType) || /^(mailer-daemon|postmaster|mail delivery (sub)?system)\b/i.test(from.replace(/^.*<|>.*$/g, '').split('@')[0] ?? '') || /^(mailer-daemon|postmaster)@/i.test(from) || /(undeliverable|delivery status notification \(failure\)|mail delivery failed|returned mail|failure notice)/i.test(String(h['subject'] ?? ''));
}
/** the domain of an address */
export const emailDomain = (e: string) => String(e || '').toLowerCase().split('@')[1] ?? '';
/** The return date of an out-of-office message ("until 20 October", "back on 2026-10-20", "returning 20/10"), when the Reply Reader is not
 *  available; the next date of that day after `now` (a date already past this year means next year). */
export function parseReturnDate(text: string, now: Date): Date | null {
  const t = String(text || '').toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1');
  const M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const at = (y: number, m: number, d: number) => { const x = new Date(Date.UTC(y, m, d, 9)); return x.getUTCMonth() === m && x.getUTCDate() === d ? x : null; };
  const future = (m: number, d: number, y?: number) => { if (y) return at(y, m, d); const x = at(now.getUTCFullYear(), m, d); return x && x.getTime() < now.getTime() - 864e5 ? at(now.getUTCFullYear() + 1, m, d) : x; };
  const cue = /(until|till|back|return(ing)?|from|on leave to|away to|reachable (again )?(on|from))\b[^.\n]{0,40}/g;
  for (const c of t.matchAll(cue)) {
    const s = c[0];
    let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) { const x = at(+m[1]!, +m[2]! - 1, +m[3]!); if (x) return x; }
    m = s.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?/); if (m) { const x = future(M.indexOf(m[2]!), +m[1]!, m[3] ? +m[3] : undefined); if (x) return x; }
    m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/); if (m) { const x = future(M.indexOf(m[1]!), +m[2]!, m[3] ? +m[3] : undefined); if (x) return x; }
    m = s.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/); if (m) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined; const x = future(+m[2]! - 1, +m[1]!, y); if (x) return x; }   // day / month (most of the world)
  }
  return null;
}

// ---- which stored outreach draft may still be offered (P34-1, 2026-10-12) ----
// The AI Growth report of 2026-10-12 counted eight "outreach drafts written" and printed a pitch to a government portal signed with the
// website's domain, drafts written on 2026-10-02, before the gates that refuse government sites, competitors and bare homepages and
// that take the business name from the site model. Nothing had written them that week: the counter read the stored prospect row.
// Every writer now stamps `drafted_at`. A stored draft with no stamp, or one from before the gates, is **superseded**: it is not shown,
// not counted and not offered to the owner; the engine clears it on its next run and says so in the row's note. A draft that was
// already sent (the prospect is contacted or won) is part of the record and is never withdrawn.
// The engine applies the identical rule in n8n/seo-agent/v5/code/_drafts.js, the two must stay in step.
export const DRAFT_GATES_AT = '2026-10-12';
export interface StoredDraftRow {
  outreach_subject?: string | null; outreach_body?: string | null; drafted_at?: string | null;
  status?: string | null; contacted_at?: string | null;
}
const draftStr = (v: unknown) => String(v ?? '').trim();
/** was this draft sent? then it stays on the record whenever it was written */
export const draftWasSent = (row: StoredDraftRow | null | undefined): boolean => {
  const r = row ?? {};
  return !!draftStr(r.contacted_at) || ['contacted', 'won'].includes(draftStr(r.status).toLowerCase());
};
/** a stored draft written before the current outreach rules (or with no date at all), and never sent */
export const draftSuperseded = (row: StoredDraftRow | null | undefined): boolean => {
  const r = row ?? {};
  if (!draftStr(r.outreach_body) || draftWasSent(r)) return false;
  const at = draftStr(r.drafted_at).slice(0, 10);
  return !at || at < DRAFT_GATES_AT;
};
/** the draft to show for a prospect row, or null when there is none to offer */
export function prospectDraft(row: StoredDraftRow | null | undefined): { subject: string; body: string; draftedAt: string } | null {
  const r = row ?? {};
  if (!draftStr(r.outreach_body) || draftSuperseded(r)) return null;
  return { subject: mailText(draftStr(r.outreach_subject)), body: mailText(draftStr(r.outreach_body)), draftedAt: draftStr(r.drafted_at) };   // TR28-G H15
}

// ---- TR28-G [H15] (tester report 2026-11-28): an outreach e-mail is plain text, never HTML -------------------------------------
// A page title read from HTML keeps its entities ("UAE Buyer&#x27;s Guide"), and the link text and the writer's input were built from it,
// so a pitch could carry "Buyer&#x27;s" to a real person. Every text that goes into an e-mail or onto a pitch card goes through this once:
// named, decimal and hex entities decoded in ONE pass ("&amp;#39;" stays the text "&#39;"), line breaks kept.
const MAIL_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"',
  hellip: '...', rarr: '->', larr: '<-', bull: '-', middot: '-', laquo: '"', raquo: '"', copy: '(c)', reg: '(R)', trade: '(TM)', euro: 'EUR', pound: 'GBP', deg: ' degrees' };
/** an HTML entity left in text (what an e-mail must never carry) */
export const RAW_ENTITY = /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i;
/** text for a plain-text e-mail and the pitch cards: every HTML entity decoded once; line breaks kept */
export function mailText(t: unknown): string {
  return String(t ?? '').replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]*));/g, (m, h: string | undefined, d: string | undefined, n: string | undefined) => {
    if (h !== undefined || d !== undefined) {
      const cp = h !== undefined ? parseInt(h, 16) : Number(d);
      if (cp === 160) return ' ';
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return MAIL_ENTITIES[String(n).toLowerCase()] ?? m;
  });
}

// ---- launch gaps 2026-12-16 (A1, item 2): Microsoft 365 refuses password sign-in ----
// A tenant with SMTP AUTH switched off answers "535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the
// Tenant"; security defaults or a conditional-access rule answer 5.7.57 / "535 5.7.3 Authentication unsuccessful" (which is also a mistyped
// password, see ms365AuthRefusal, REVIEW_APP M3); IMAP with a password is
// off for every Microsoft 365 mailbox, so a refused IMAP login on Microsoft's server means the same. The raw text told the customer nothing
// they could act on; the plain message names the way that works (Sign in with Microsoft) or says that we have to switch it on first.

/** Sign-in for Microsoft 365 is offered (MS_OAUTH_* set on the server). */
export const MS365_BLOCKED = 'Your Microsoft 365 organisation blocks this sign-in method. Use Sign in with Microsoft instead.';
/** ... and it is not set up on this platform yet: no button to promise. */
export const MS365_BLOCKED_NOT_ENABLED =
  'Your Microsoft 365 organisation blocks this sign-in method. The way that works is Sign in with Microsoft, which we have not switched on for your account yet: write to our support and we switch it on for you.';
export const ms365BlockedText = (microsoftSignIn: boolean): string => (microsoftSignIn ? MS365_BLOCKED : MS365_BLOCKED_NOT_ENABLED);

const MS_HOST = /(^|\.)(office365\.com|outlook\.com|office\.com|microsoft\.com|hotmail\.com|live\.com)$/i;
// REVIEW_APP M3 (2026-12-16): only these answers mean the organisation switched password sign-in off. A bare "535 5.7.3 Authentication
// unsuccessful" (and 5.7.57) is ALSO what Exchange Online and on-premises Exchange answer to a mistyped password, so it is its own case.
const MS_BLOCKED_SMTP = /\b5\.7\.139\b|SmtpClientAuthentication is disabled|basic authentication is disabled/i;
const MS_REFUSED_SMTP = /\b5\.7\.57\b|\b535\b[^\n]*\b5\.7\.3\b/i;

type MsLogin = { smtpError?: string | null; imapError?: string | null; imapHost?: string | null; smtpHost?: string | null };

/**
 * Whether a failed mailbox login is Microsoft 365 refusing password sign-in for certain (not a wrong password, not another host): its
 * own "switched off" answers, or an IMAP login refused by Microsoft's server (password IMAP is off for every Microsoft 365 mailbox). Pure.
 */
export function ms365AuthBlocked(t: MsLogin): boolean {
  if (MS_BLOCKED_SMTP.test(String(t.smtpError ?? ''))) return true;
  const imapHost = String(t.imapHost ?? '').trim().toLowerCase();
  return !!imapHost && MS_HOST.test(imapHost) && /authenticat|login|invalid credentials/i.test(String(t.imapError ?? ''));
}

/**
 * M3: what a refused Microsoft login means. `blocked` = the organisation switched password sign-in off (say so); `refused` = Microsoft's
 * server answered 535 5.7.3 / 5.7.57, which is a wrong password OR the organisation's rule (say both); null = not Microsoft 365, the raw
 * answer stands. `refused` needs Microsoft's own SMTP host when the host is known (on-premises Exchange has no Microsoft sign-in). Pure.
 */
export function ms365AuthRefusal(t: MsLogin): 'blocked' | 'refused' | null {
  if (ms365AuthBlocked(t)) return 'blocked';
  const smtpHost = String(t.smtpHost ?? '').trim().toLowerCase();
  if (smtpHost && !MS_HOST.test(smtpHost)) return null;
  return MS_REFUSED_SMTP.test(String(t.smtpError ?? '')) ? 'refused' : null;
}

/** M3: the words for `refused`: check the password first, then the organisation's rule; the server's own answer kept at the end. */
export function ms365RefusedText(microsoftSignIn: boolean, raw?: string | null): string {
  const answer = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return [
    'Microsoft did not accept this sign-in. Check the password: if the account uses two-step sign-in, it needs an app password.',
    microsoftSignIn
      ? 'If the password is right, your organisation may have switched password sign-in off. Then use Sign in with Microsoft instead.'
      : 'If the password is right, your organisation may have switched password sign-in off. Then the way that works is Sign in with Microsoft, which we have not switched on for your account yet: write to our support and we switch it on for you.',
    answer ? `The mail server answered: ${answer}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
