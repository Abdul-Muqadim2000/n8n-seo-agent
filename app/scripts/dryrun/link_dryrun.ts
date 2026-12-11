/**
 * Backlinks upgrade, Phase 5 dry run (2026-12-10). Replays stored production link-building rows through the app's NEW review-queue rules,
 * offline: nothing is sent, nothing is written. Input: a folder of JSON exports (outreach.json, prospects.json, ledger.json) read
 * read-only from production; output: a JSON summary on stdout (no contact data).
 *   docker run --rm -v "$PWD/app":/app -v <exports>:/data:ro -w /app node:22-bookworm-slim npx tsx scripts/dryrun/link_dryrun.ts /data
 */
import { readFileSync } from 'node:fs';
import { draftGate, fillSenderSteps, onlySenderHeld, uneditableHolds } from '../../shared/src/draft-qa';
import { linkFunnel } from '../../shared/src/link-funnel';

const dir = process.argv[2] || '/data';
const load = (n: string) => JSON.parse(readFileSync(`${dir}/${n}.json`, 'utf8')) as Record<string, unknown>[];
const outreach = load('outreach'), prospects = load('prospects'), ledger = load('ledger');
const s = (x: unknown) => (x == null ? '' : String(x));
// Site context as the audit recorded it (production sites table not reachable during the run): own services and the rivals of part 2C.
const SITES: Record<string, { services: string; competitors: string[] }> = {
  'techand.ai': { services: 'Microsoft Dynamics 365 ERP, Dynamics 365 CRM, Business Central, Copilot Studio, Power Platform, UAE e-invoicing, Peppol', competitors: ['intwo.cloud', 'cleartax.com', 'visionet.com', 'neologix.ae', 'dynamicsstream.com', 'lits.services'] },
  'devaicon.com': { services: 'custom software development, AI development, AI automation, Open edX services, mobile apps', competitors: ['competenza.ae', 'carmatec.com', 'drcsystems.com', 'sisgain.ae', 'growthfactors.ae'] },
};
const MAILBOX_NAME = 'Sam Example';   // dry-run sender (a mailbox with a name); the real one comes from the client's connected mailbox

const written = outreach.filter((r) => s(r.sequence_json).length > 2);
const results = written.map((r) => {
  const site = SITES[s(r.domain)] || { services: '', competitors: [] };
  const raw = (JSON.parse(s(r.sequence_json)) as { subject?: string; body?: string }[]).map((x) => ({ subject: s(x.subject), body: s(x.body) }));
  const before = draftGate({ type: s(r.type), steps: raw, to: `editor@${s(r.prospect_domain)}`, prospectDomain: s(r.prospect_domain), pageUrl: s(r.page_url), pageTitle: s(r.page_title), evidence: s(r.evidence) } as never,
    { domain: s(r.domain), targetUrl: s(r.target_url), competitors: site.competitors, sending: true } as never);
  const signed = fillSenderSteps(raw, MAILBOX_NAME).steps;
  const after = draftGate({ type: s(r.type), steps: signed, to: `editor@${s(r.prospect_domain)}`, prospectDomain: s(r.prospect_domain), pageUrl: s(r.page_url), pageTitle: s(r.page_title), evidence: s(r.evidence) } as never,
    { domain: s(r.domain), targetUrl: s(r.target_url), competitors: site.competitors, ownText: site.services, sending: true } as never);
  const stuck = uneditableHolds(s(r.fit_reason));
  return { site: s(r.domain), prospect: s(r.prospect_domain), type: s(r.type), stored_status: s(r.status), stored_hold: s(r.fit_reason).slice(0, 160),
    only_sender_held: onlySenderHeld(s(r.fit_reason)), uneditable: stuck, gate_before_ok: before.ok, gate_before_held: before.held.slice(0, 4),
    gate_after_ok: after.ok && !stuck.length, gate_after_held: [...stuck, ...after.held].slice(0, 4), would_send_after_approval: after.ok && !stuck.length };
});
const funnel = (domain: string) => linkFunnel(outreach.filter((o) => o.domain === domain) as never, prospects.filter((p) => p.domain === domain) as never, [], ledger.filter((l) => l.domain === domain) as never, { canSend: true });
console.log(JSON.stringify({ written: results.length, approvable_before: results.filter((x) => x.gate_before_ok).length,
  approvable_after: results.filter((x) => x.would_send_after_approval).length, results,
  funnel: { 'techand.ai': funnel('techand.ai'), 'devaicon.com': funnel('devaicon.com') } }, null, 1));
