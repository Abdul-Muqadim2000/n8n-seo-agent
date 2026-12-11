// R3-P2 (backlinks round 3, contract 9 PITCH ON DEMAND; items 3 and 5): what the Link Builder made of one prospect, for the rows of the
// Backlinks page (an unlinked mention, a backlink gap site). Read from the one link-status model (link-status.ts) and the engine's review
// queue row: a written pitch shows its opening lines and an Approve button, anything else its state and reason, and "nothing yet" offers
// "Make a pitch".
import type { BacklinkPitch } from './data';
import type { LinkState, LinkStatusRow } from './link-status';
import type { LinkOutreachRow } from './outreach';

const s = (v: unknown) => (v == null ? '' : String(v));
const STATE: Record<LinkState, BacklinkPitch['state']> = {
  found: 'none', to_write: 'queued', needs_contact: 'queued', no_page: 'queued', to_review: 'draft', needs_edit: 'draft', todo: 'todo',
  left_out: 'refused', declined: 'refused', low_value: 'refused', already_links: 'refused',
  approved: 'talks', sent: 'talks', replied: 'talks', claimed: 'talks', won: 'talks', lost: 'talks',
};

/** the first e-mail of a written pitch, cut to its opening lines (no template field shown raw) */
export function pitchExcerpt(sequenceJson: unknown, max = 220): { subject: string; excerpt: string } {
  let steps: unknown = null; try { steps = JSON.parse(s(sequenceJson) || 'null'); } catch { steps = null; }
  const first = Array.isArray(steps) ? (steps[0] as Record<string, unknown> | undefined) : undefined;
  if (!first) return { subject: '', excerpt: '' };
  const body = s(first.body).replace(/\{\{\s*sender\s*\}\}/gi, '[your name]').replace(/\s+/g, ' ').trim();
  return { subject: s(first.subject).trim().slice(0, 140), excerpt: body.length > max ? body.slice(0, body.lastIndexOf(' ', max) > 40 ? body.lastIndexOf(' ', max) : max) + ' (more in the draft)' : body };
}

/**
 * The pitch state of one prospect. `rows` are the link-status rows, `outreach` the engine's review-queue rows; the domain is matched
 * without www. and the type exactly ('mention', 'gap', ...).
 */
export function backlinkPitchOf(rows: readonly LinkStatusRow[], outreach: readonly LinkOutreachRow[], domain: string, type: string): BacklinkPitch {
  const d = s(domain).toLowerCase().replace(/^www\./, '');
  const r = rows.find((x) => x.prospectDomain === d && x.type === type);
  const o = outreach.find((x) => s(x.prospect_domain).toLowerCase().replace(/^www\./, '') === d && s(x.type) === type);
  const state: BacklinkPitch['state'] = r ? STATE[r.state] ?? 'none' : 'none';
  const out: BacklinkPitch = { state, type };
  if (o && s(o.target_url)) out.targetUrl = s(o.target_url);
  if (state === 'draft' && o) { const e = pitchExcerpt(o.sequence_json); if (e.excerpt) { out.excerpt = e.excerpt; out.subject = e.subject; } else out.state = 'queued'; }
  if (state === 'refused' || (r && r.state === 'no_page') || (r && r.state === 'needs_edit')) { const why = s(r?.reason || o?.fit_reason).trim(); if (why) out.reason = why.slice(0, 300); }
  if (r && r.state === 'needs_contact') out.reason = 'No e-mail address on their site yet.';
  return out;
}
