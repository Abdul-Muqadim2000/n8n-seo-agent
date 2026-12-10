// BL-D (backlinks upgrade 2026-12-10): the funnel and the "do it yourself" list for the Link building page, from the rows linkBuildingData already read.
import { linkFunnel, mailText, type LinkFunnel, type LinkOutreachRow, type LinkStatusProspect, type LinkStatusSequence, type LinkTodoItem } from '@seo/shared';

const s = (v: unknown) => (v == null ? '' : String(v));

const STEPS: Record<string, string[]> = {
  // FX-A (review R-5): no promise of a weekly check of this page (nothing reads it); the person marks the step Done or Not for us
  listing_todo: ['Open the page below.', 'Claim your business there, or create a profile if there is none.', 'Add your website address, a short description and your logo.', 'Save it, then press Done here. Your link counts once our backlink check finds it.'],
  gap_listing: ['Open the page below.', 'Find the form or button to suggest a company for the list.', 'Name your business and the page of yours that fits the list.', 'Send it, then press Done here. Your link counts once our backlink check finds it.'],
};
const DEFAULT_STEPS = STEPS.listing_todo!;

/** the rows waiting for the client to act on another site, no e-mail involved (status `todo`) */
export function todoItemsOf(outreach: readonly LinkOutreachRow[]): LinkTodoItem[] {
  const seen = new Set<string>();
  const out: LinkTodoItem[] = [];
  for (const r of outreach) {
    if (s(r.status) !== 'todo') continue;
    const key = `${s(r.prospect_domain).toLowerCase()}|${s(r.type)}`;
    if (seen.has(key)) continue; seen.add(key);
    const code = s(r.reason_code) === 'gap_listing' ? 'gap_listing' : 'listing_todo';
    out.push({ prospectDomain: s(r.prospect_domain), type: s(r.type), reasonCode: code, url: s(r.contact_form_url) || s(r.page_url) || `https://${s(r.prospect_domain)}`,
      title: mailText(s(r.page_title)) || s(r.prospect_domain), why: mailText(s(r.evidence)).slice(0, 240), steps: STEPS[code] ?? DEFAULT_STEPS, targetUrl: s(r.target_url) });
  }
  return out;
}

export function funnelPart(outreach: readonly LinkOutreachRow[], prospects: readonly LinkStatusProspect[], sequences: readonly LinkStatusSequence[], ledger: readonly object[], canSend: { ok: boolean; why: string }): { funnel: LinkFunnel; todo: LinkTodoItem[] } {
  const ledgerRows = ledger as Parameters<typeof linkFunnel>[3];
  return { funnel: linkFunnel(outreach.map((r) => ({ prospect_domain: s(r.prospect_domain), type: s(r.type), status: s(r.status), fit_reason: s(r.fit_reason), reason_code: s(r.reason_code), sequence_json: s(r.sequence_json), checked_at: s(r.checked_at) })),
    prospects, sequences, ledgerRows, { canSend }), todo: todoItemsOf(outreach) };
}
