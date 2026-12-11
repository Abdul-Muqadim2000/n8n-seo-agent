// BL-D (backlinks upgrade 2026-12-10, contract 3): the one funnel rule for link building, per tactic and in total.
// Stages (each stage counts the rows that reached it, so the numbers never grow from left to right):
//   found -> qualified (not left out) -> pitch_ready (drafted, held for an edit, or a "do it yourself" step) -> contacted (sent, by the app
//   or by hand) -> replied -> won (our check found the link after we wrote) -> live (the ledger found it on the page, rel follow, no noindex).
// It reads the same one status model as every other link-building count (link-status.ts) and adds the todo rows and the ledger check.
import { registrableDomain } from './domain';
import { linkStates, type LinkStatusOutreach, type LinkStatusProspect, type LinkStatusSequence } from './link-status';

export const FUNNEL_STAGES = ['found', 'qualified', 'pitch_ready', 'contacted', 'replied', 'won', 'live'] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
export type FunnelCounts = Record<FunnelStage, number>;
/** customer wording of each stage */
export const FUNNEL_LABEL: Record<FunnelStage, string> = {
  found: 'Found', qualified: 'Worth a pitch', pitch_ready: 'Ready for you', contacted: 'Sent', replied: 'Replied', won: 'Link won', live: 'Live and counted',
};

export interface FunnelOutreach extends LinkStatusOutreach { reason_code?: string | null; checks_json?: string | null }
export interface FunnelLedgerRow { ref_domain?: string | null; from_url?: string | null; verify?: string | null; rel?: string | null; noindex?: boolean | string | null; status?: string | null }
export interface FunnelOptions {
  /** the app's own sender state: why nothing can go out (mailbox missing, no name on the mailbox ...) */
  canSend?: { ok: boolean; why: string };
}
export interface FunnelBlock { stage: FunnelStage; code: string; text: string }
export interface TacticFunnel { type: string; counts: FunnelCounts; block: FunnelBlock | null }
/** a step the client does on another site (claim or submit a profile, ask for inclusion through a form): no e-mail involved */
export interface LinkTodoItem { prospectDomain: string; type: string; reasonCode: 'listing_todo' | 'gap_listing'; url: string; title: string; why: string; steps: string[]; targetUrl: string }
export interface LinkFunnel { total: FunnelCounts; byType: TacticFunnel[]; block: FunnelBlock | null; todo: number;
  /** R2-APP (R-18): false when the backlink ledger could not be read, so the live column says "not checked" instead of 0 */
  liveChecked?: boolean }

const s = (v: unknown) => (v == null ? '' : String(v));
const zero = (): FunnelCounts => ({ found: 0, qualified: 0, pitch_ready: 0, contacted: 0, replied: 0, won: 0, live: 0 });
const keyOf = (d: string, t: string) => `${s(d).toLowerCase()}|${s(t)}`;
const siteOf = (d: string) => { const x = s(d).toLowerCase().replace(/^www\./, ''); return /\//.test(x) || !/\./.test(x) ? x : registrableDomain(x) || x; };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const bool = (v: unknown) => v === true || /^(true|1|yes)$/i.test(s(v));
/** a link that passes value: no nofollow / ugc / sponsored in rel */
const followRel = (rel: string) => !/\b(nofollow|ugc|sponsored)\b/i.test(rel);
/** the ledger found this link on its page, it passes value and the page may be indexed */
export function ledgerLive(r: FunnelLedgerRow): boolean {
  return s(r.verify) === 'found' && followRel(s(r.rel)) && !bool(r.noindex) && !/^(lost|gone)$/i.test(s(r.status));
}

export function linkFunnel(
  outreach: readonly FunnelOutreach[], prospects: readonly LinkStatusProspect[], sequences: readonly LinkStatusSequence[], ledger: readonly FunnelLedgerRow[], opts: FunnelOptions = {},
): LinkFunnel {
  const rows = linkStates({ outreach, prospects, sequences });
  const todoKeys = new Set(outreach.filter((o) => s(o.status) === 'todo').map((o) => keyOf(o.prospect_domain, o.type)));
  const contactedKeys = new Set<string>();
  const repliedKeys = new Set<string>();
  for (const q of sequences) {
    const k = keyOf(q.prospectDomain, q.type);
    if (q.startedAt) contactedKeys.add(k);
    if (q.status === 'replied' || (q.replyAt && q.replyClass !== 'out_of_office')) repliedKeys.add(k);
  }
  for (const p of prospects) {
    const k = keyOf(p.prospect_domain, p.type);
    if (s(p.contacted_at)) contactedKeys.add(k);
    if (s(p.status) === 'replied') { repliedKeys.add(k); contactedKeys.add(k); }
  }
  // R2-APP (R-13): a won row whose own won check is live with a followed link is live, as in the engine's _lb_funnel.js
  const ownLive = new Set(outreach.filter((o) => { try { const w = (JSON.parse(s(o.checks_json) || '{}') as { won?: { state?: string; rel?: string; noindex?: unknown } }).won; return !!w && w.state === 'live' && followRel(s(w.rel)) && !bool(w.noindex); } catch { return false; } }).map((o) => keyOf(o.prospect_domain, o.type)));
  const liveSites = new Set(ledger.filter(ledgerLive).map((r) => siteOf(s(r.ref_domain) || s(r.from_url).replace(/^https?:\/\//i, '').split('/')[0] || '')));
  const per = new Map<string, FunnelCounts>();
  let todo = 0;
  for (const r of rows) {
    if (r.hidden) continue;
    const c = per.get(r.type) ?? zero(); per.set(r.type, c);
    const isTodo = todoKeys.has(r.key);
    const won = r.state === 'won';
    const contacted = won || ['sent', 'replied', 'claimed', 'lost'].includes(r.state) || (r.state === 'declined' && contactedKeys.has(r.key)) || contactedKeys.has(r.key);
    const replied = r.state === 'replied' || repliedKeys.has(r.key);
    const ready = isTodo || contacted || ['to_review', 'needs_edit', 'approved'].includes(r.state);
    const qualified = r.state !== 'left_out' && !(r.state === 'declined' && !contacted);
    c.found++;
    if (qualified || contacted) c.qualified++;
    if (ready) c.pitch_ready++;
    if (contacted) c.contacted++;
    if (replied) c.replied++;
    if (won) { c.won++; if (liveSites.has(r.site) || ownLive.has(r.key)) c.live++; }
    if (isTodo && !contacted) todo++;
  }
  const byType = [...per.entries()].map(([type, counts]) => ({ type, counts, block: funnelBlock(counts, opts) })).sort((a, b) => b.counts.found - a.counts.found || a.type.localeCompare(b.type));
  const total = zero();
  for (const t of byType) for (const st of FUNNEL_STAGES) total[st] += t.counts[st];
  // pitches held for an edit are named in the total's reason
  const needsEdit = rows.filter((r) => !r.hidden && r.state === 'needs_edit').length;
  const toReview = rows.filter((r) => !r.hidden && r.state === 'to_review').length;
  return { total, byType, todo, block: funnelBlock(total, opts, { needsEdit, toReview, todo }) };
}

/** the one reason the funnel stops: the first stage nobody has passed, in plain words (null when it flows to a live link) */
export function funnelBlock(c: FunnelCounts, opts: FunnelOptions = {}, w: { needsEdit?: number; toReview?: number; todo?: number } = {}): FunnelBlock | null {
  if (!c.found) return { stage: 'found', code: 'nothing_found', text: 'Nothing found yet. The weekly search looks for sites worth a link.' };
  if (!c.qualified) return { stage: 'qualified', code: 'all_left_out', text: `All ${plural(c.found, 'site', 'sites')} found were left out as not a fit. The next weekly search looks for more.` };
  if (!c.pitch_ready) return { stage: 'pitch_ready', code: 'no_pitch', text: `${plural(c.qualified, 'site', 'sites')} look worth a pitch but none is written yet: each still needs a page of yours, an address or a draft.` };
  if (!c.contacted) {
    if (opts.canSend && !opts.canSend.ok && opts.canSend.why) return { stage: 'contacted', code: 'cannot_send', text: opts.canSend.why };
    if (w.needsEdit) return { stage: 'contacted', code: 'needs_edit', text: `${plural(w.needsEdit, 'pitch waits', 'pitches wait')} for your edit before ${w.needsEdit === 1 ? 'it can go' : 'they can go'}.` };
    if (w.toReview) return { stage: 'contacted', code: 'to_review', text: `${plural(w.toReview, 'pitch is', 'pitches are')} ready for your approval.` };
    if (w.todo) return { stage: 'contacted', code: 'todo', text: `${plural(w.todo, 'step waits', 'steps wait')} for you: add your business to ${w.todo === 1 ? 'a site' : 'sites'} yourself.` };
    return { stage: 'contacted', code: 'not_sent', text: 'Pitches are ready but none has been sent yet.' };
  }
  if (!c.replied && !c.won) return { stage: 'replied', code: 'waiting_reply', text: 'Waiting for the first reply. Most replies come within two weeks.' };
  if (!c.won) return { stage: 'won', code: 'no_link', text: 'Nobody has linked yet. A link counts once our check finds it on their page.' };
  if (c.won > c.live) return { stage: 'live', code: 'not_live', text: `${plural(c.won - c.live, 'won link is', 'won links are')} not yet confirmed live: it must be found on the page, followed and indexable.` };
  return null;
}
