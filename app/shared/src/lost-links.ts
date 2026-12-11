/**
 * R3-P1 (backlinks round 3, 2026-12-11, spec item 2 "Lost links"): every Lost row says why and offers ONE action.
 *
 * The engine (Parse Backlinks) gives each lost link its reason: their page answers without our link (`link_removed`), their page is gone
 * (`page_gone`), their page now sends visitors to another site (`redirected_away`), their site is down (`domain_gone`), no index saw it for
 * four months and it was not on the page (`not_seen`), or OUR page behind the link answers 404 (`target_gone`, the link is still on their page).
 * The action per reason:
 *  - link taken out            -> "Ask for it back"     (a pitch on demand, type `lost`; never for a job board, a farm or a profile: Dismiss)
 *  - their page gone / moved   -> "Ask where it moved"  (the same pitch on demand)
 *  - their site down, not seen -> "Dismiss"
 *  - our page gone             -> "Add the redirect"    (the 301 rule from the one "Redirects to add" list)
 * A row the person dismissed (the lost prospect marked not a fit) or already asked (a pitch in progress) says so instead.
 *
 * "Redirects to add" is ONE list: the redirects the backlink check found for our pages that answer 404 behind links (reclaim) and the old
 * addresses of ours the Link Builder found in the Wayback Machine that now answer 404 (wayback), passed through the one redirect plan
 * (`redirect-plan.ts`: one target per address, no loops, chains resolved), the backlink check first. Pure.
 */
import { junkLinkSite } from './link-status';
import { redirectKey, redirectPlan, type RedirectSource } from './redirect-plan';

export type LostReason = 'link_removed' | 'page_gone' | 'redirected_away' | 'domain_gone' | 'not_seen' | 'target_gone' | 'reported_lost';
export const LOST_REASONS: Record<LostReason, { label: string; tone: 'critical' | 'serious' | 'warning' | 'neutral'; text: string }> = {
  link_removed: { label: 'Link taken out', tone: 'serious', text: 'Their page is still there, but the link to you is gone.' },
  page_gone: { label: 'Page removed', tone: 'serious', text: 'The page that linked to you now answers "page not found".' },
  redirected_away: { label: 'URL changed', tone: 'serious', text: 'The page that linked to you now sends visitors to another site.' },
  domain_gone: { label: 'Site down', tone: 'critical', text: 'The whole site no longer answers.' },
  not_seen: { label: 'Not seen for 4 months', tone: 'warning', text: 'No index has seen it for four months, and it was not on the page when we last read it.' },
  target_gone: { label: 'Your page is gone', tone: 'serious', text: 'The link is still on their page, but your page it points to answers "page not found".' },
  reported_lost: { label: 'Reported lost, being checked', tone: 'neutral', text: 'A link index says it is gone. We check the page ourselves before we call it lost.' },
};
export const lostReasonOf = (r: string) => LOST_REASONS[r as LostReason] ?? { label: r ? r.replace(/_/g, ' ') : 'Lost', tone: 'serious' as const, text: '' };

/** One entry of "Redirects to add": `rule` is the line to give a developer (301 from the old path to the new address). */
export interface RedirectToAdd {
  from: string;
  to: string;
  source: 'reclaim' | 'wayback';
  /** sites that link to the old address (backlink check) */
  links: number;
  domains: string[];
  reason: string;
  rule: string;
}
const pathOf = (u: string) => {
  const m = String(u ?? '').match(/^https?:\/\/[^/?#]+([^#]*)$/i);
  return m ? m[1] || '/' : String(u ?? '');
};
export const redirectRule = (from: string, to: string) => `301 ${pathOf(from)} -> ${to}`;

/** The one list: reclaim (the backlink check) first, then the Wayback addresses, through the redirect plan. */
export function redirectsToAdd(
  reclaim: readonly { brokenUrl: string; redirectTo: string; links?: number; domains?: readonly string[]; status?: number | null }[],
  wayback: readonly { from: string; to: string; reason?: string }[],
  served: readonly { from: string; to: string }[] = [],
): RedirectToAdd[] {
  const meta = new Map<string, { links: number; domains: string[]; reason: string }>();
  const advice: { from: string; to: string; source: RedirectSource }[] = [];
  for (const r of reclaim) {
    if (!String(r.brokenUrl ?? '').trim() || !String(r.redirectTo ?? '').trim()) continue;
    advice.push({ from: r.brokenUrl, to: r.redirectTo, source: 'reclaim' });
    const n = Number(r.links) || 0;
    meta.set(`reclaim|${redirectKey(r.brokenUrl)}`, { links: n, domains: [...(r.domains ?? [])].slice(0, 8), reason: `${n === 1 ? '1 site links' : `${n} sites link`} to this address and it answers ${r.status || 404}.` });
  }
  for (const w of wayback) {
    if (!String(w.from ?? '').trim() || !String(w.to ?? '').trim()) continue;
    advice.push({ from: w.from, to: w.to, source: 'wayback' });
    if (!meta.has(`wayback|${redirectKey(w.from)}`)) meta.set(`wayback|${redirectKey(w.from)}`, { links: 0, domains: [], reason: String(w.reason ?? '').trim() || 'An old address of yours that now answers 404.' });
  }
  const plan = redirectPlan(advice, served);
  return plan.advised
    .filter((a): a is typeof a & { source: 'reclaim' | 'wayback' } => a.source === 'reclaim' || a.source === 'wayback')
    .map((a) => {
      const m = meta.get(`${a.source}|${redirectKey(a.from)}`) ?? { links: 0, domains: [], reason: '' };
      return { from: a.from, to: a.to, source: a.source, links: m.links, domains: m.domains, reason: m.reason, rule: redirectRule(a.from, a.to) };
    })
    .sort((x, y) => (x.source === y.source ? y.links - x.links : x.source === 'reclaim' ? -1 : 1));
}

export type LostActionKind = 'ask_back' | 'ask_moved' | 'dismiss' | 'redirect' | 'none';
export interface LostRowAction {
  kind: LostActionKind;
  /** the button's words ('' for none) */
  label: string;
  /** one plain sentence: why this action (or why none) */
  why: string;
  /** for a pitch: the body of POST .../link-building/pitch (contract 9) */
  pitch?: { prospectDomain: string; type: 'lost'; pageUrl: string; targetUrl: string };
  /** for a redirect: the rule to add */
  redirect?: RedirectToAdd;
  /** the row is already handled: dismissed, or a pitch is in progress */
  state?: 'dismissed' | 'asked';
}
export interface LostRowInput {
  refDomain: string;
  fromUrl: string;
  toUrl: string;
  lostReason: string;
  linkType?: string;
  spamScore?: number;
  pageTitle?: string;
}
/** what the app knows around the row: the lost prospect's status / link state, and the one redirects list */
export interface LostRowContext {
  prospect?: { status: string; linkState?: string } | null;
  redirects?: readonly RedirectToAdd[];
}
// the link states (link-status.ts) of a lost prospect already in Link building: a pitch is on its way or sent
const ASKED_STATES = new Set(['to_write', 'needs_contact', 'no_page', 'needs_edit', 'to_review', 'approved', 'sent', 'replied', 'claimed']);
const ASKED_STATUSES = new Set(['contacted', 'replied']);

/** The one action of a Lost row (pure). */
export function lostRowAction(r: LostRowInput, c: LostRowContext = {}): LostRowAction {
  const reason = String(r.lostReason ?? '');
  const st = String(c.prospect?.status ?? '');
  if (st === 'rejected') return { kind: 'none', label: '', why: 'You dismissed it.', state: 'dismissed' };
  if (ASKED_STATUSES.has(st) || ASKED_STATES.has(String(c.prospect?.linkState ?? ''))) return { kind: 'none', label: '', why: 'A pitch to ask for it is in Link building.', state: 'asked' };
  if (String(c.prospect?.linkState ?? '') === 'left_out' && reason !== 'target_gone') return { kind: 'none', label: '', why: 'Link building left this site out: the reason is shown there.', state: 'asked' };
  if (reason === 'target_gone') {
    const hit = (c.redirects ?? []).find((x) => redirectKey(x.from) === redirectKey(r.toUrl));
    return hit
      ? { kind: 'redirect', label: 'Add the redirect', why: `Add a permanent (301) redirect from ${pathOf(r.toUrl)} to ${hit.to}: the link then counts again.`, redirect: hit }
      : { kind: 'redirect', label: 'Add the redirect', why: `Add a permanent (301) redirect from ${pathOf(r.toUrl)} to the closest live page of yours: the link then counts again.` };
  }
  const junk = junkLinkSite({ domain: r.refDomain, url: r.fromUrl, title: r.pageTitle, linkType: r.linkType, spam: r.spamScore });
  const pitch = { prospectDomain: r.refDomain, type: 'lost' as const, pageUrl: r.fromUrl, targetUrl: (c.redirects ?? []).find((x) => redirectKey(x.from) === redirectKey(r.toUrl))?.to ?? r.toUrl };
  if (reason === 'link_removed') {
    if (junk) return { kind: 'dismiss', label: 'Dismiss', why: `Not worth asking: ${junk}.` };
    return { kind: 'ask_back', label: 'Ask for it back', why: 'We write a short, polite e-mail asking them to put the link back. You approve it before anything is sent.', pitch };
  }
  if (reason === 'page_gone' || reason === 'redirected_away') {
    if (junk) return { kind: 'dismiss', label: 'Dismiss', why: `Not worth asking: ${junk}.` };
    return { kind: 'ask_moved', label: 'Ask where it moved', why: 'We write a short e-mail asking whether the page moved and could still link to you. You approve it before anything is sent.', pitch };
  }
  if (reason === 'domain_gone') return { kind: 'dismiss', label: 'Dismiss', why: 'The site no longer answers: there is nobody to ask.' };
  return { kind: 'dismiss', label: 'Dismiss', why: 'Nothing to win back: we keep checking and say so if it comes back.' };
}
