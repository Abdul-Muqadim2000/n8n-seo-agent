// BL-D (backlinks upgrade 2026-12-10): the funnel and the "do it yourself" list for the Link building page, from the rows linkBuildingData already read.
import { linkFunnel, mailText, type LinkFunnel, type LinkOutreachRow, type LinkStatusProspect, type LinkStatusSequence, type LinkTodoItem } from '@seo/shared';

const s = (v: unknown) => (v == null ? '' : String(v));

const STEPS: Record<string, string[]> = {
  // FX-A (review R-5): no promise of a weekly check of this page (nothing reads it); the person marks the step Done or Not for us
  listing_todo: ['Open the page below.', 'Claim your business there, or create a profile if there is none.', 'Add your website address, a short description and your logo.', 'Save it, then press Done here. Your link counts once our backlink check finds it.'],
  gap_listing: ['Open the page below.', 'Find the form or button to suggest a company for the list.', 'Name your business and the page of yours that fits the list.', 'Send it, then press Done here. Your link counts once our backlink check finds it.'],
};
const DEFAULT_STEPS = STEPS.listing_todo!;

/** the engine's own to-do details for a row (all optional; malformed JSON reads as nothing) */
function todoOf(checksJson: unknown): { url: string; page: string; steps: string[]; competitors: string[]; whyDirectory: string } {
  let td: Record<string, unknown> = {};
  try { const c = JSON.parse(s(checksJson) || '{}') as { todo?: Record<string, unknown> }; if (c && typeof c.todo === 'object' && c.todo) td = c.todo; } catch { /* no details */ }
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => s(x).trim()).filter(Boolean) : []);
  const http = (v: unknown) => (/^https?:\/\//i.test(s(v)) ? s(v) : '');
  return { url: http(td.url), page: http(td.page), steps: list(td.steps).slice(0, 8), competitors: list(td.competitors), whyDirectory: s(td.why_directory) };
}

/** the rows waiting for the client to act on another site, no e-mail involved (status `todo`) */
export function todoItemsOf(outreach: readonly LinkOutreachRow[]): LinkTodoItem[] {
  const seen = new Set<string>();
  const out: LinkTodoItem[] = [];
  for (const r of outreach) {
    if (s(r.status) !== 'todo') continue;
    const key = `${s(r.prospect_domain).toLowerCase()}|${s(r.type)}`;
    if (seen.has(key)) continue; seen.add(key);
    const code = s(r.reason_code) === 'gap_listing' ? 'gap_listing' : 'listing_todo';
    // R2-APP (R-14): what the engine decided (checks_json.todo: url, page, steps, competitors, why_directory) comes first; today's rule is the fallback
    const td = todoOf(r.checks_json);
    const steps = td.steps.length ? td.steps : STEPS[code] ?? DEFAULT_STEPS;
    const lists = td.competitors.length ? ` It already lists ${td.competitors.slice(0, 5).join(', ')}.` : '';
    const why = mailText(td.whyDirectory || s(r.evidence)).slice(0, 240);
    out.push({ prospectDomain: s(r.prospect_domain), type: s(r.type), reasonCode: code, url: td.url || td.page || s(r.contact_form_url) || s(r.page_url) || `https://${s(r.prospect_domain)}`,
      title: mailText(s(r.page_title)) || s(r.prospect_domain), why: (td.whyDirectory && why.includes('It already lists') ? why : why + lists).trim(), steps, targetUrl: s(r.target_url) });
  }
  return out;
}

export function funnelPart(outreach: readonly LinkOutreachRow[], prospects: readonly LinkStatusProspect[], sequences: readonly LinkStatusSequence[], ledger: readonly object[] | null, canSend: { ok: boolean; why: string }): { funnel: LinkFunnel; todo: LinkTodoItem[] } {
  const ledgerRows = (ledger ?? []) as Parameters<typeof linkFunnel>[3];
  return { funnel: { ...linkFunnel(outreach.map((r) => ({ prospect_domain: s(r.prospect_domain), type: s(r.type), status: s(r.status), fit_reason: s(r.fit_reason), reason_code: s(r.reason_code), sequence_json: s(r.sequence_json), checked_at: s(r.checked_at), checks_json: s(r.checks_json) })),
    prospects, sequences, ledgerRows, { canSend }), liveChecked: ledger !== null }, todo: todoItemsOf(outreach) };
}
