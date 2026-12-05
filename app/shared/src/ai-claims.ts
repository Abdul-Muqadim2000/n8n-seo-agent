// CR1201-CLAIM (client report 2026-12-01, devaicon.com issues 2 and 4): what AI says about the client that differs from the facts on file.
//
// The judge is the engine's kit (n8n/seo-agent/v5/code/_ai_claims.js), written unchanged to ai-claims.generated.js by build_v4.py
// (ai_claims_app.py); ai-claims.parity.test.ts fails while it is stale. The app judges every stored claim again with the facts on file NOW
// (a claim the facts only do not mention, or say, is never shown: "Devaicon offers Open edX services"), and follows a kept claim through
// one lifecycle, the step on the website `ai_claim:<words>` (site-tasks.ts):
//   check      we have not read the client's pages for the claim's words yet (the daily check does, or "I've done it, check now")
//   on_site    the client's own pages still say it ("18+ years" on /about-devaicon): change it there, AI assistants read it there
//   waiting    the pages no longer say it: AI answers change after the assistants read the site again; the engine asks again on a date
//   elsewhere  the pages have not said it for two weeks and AI still said it after that: the other places AI reads about the client
//   gone       the newest answer of that engine to that question no longer says it (resolved)
// The Recommendations card (recommendations.ts, accuracy) and the AI visibility page's "What AI gets wrong" read the same words.

import { AIC } from './ai-claims.generated.js';
import type { AiClaimMarker, AiClaimSheet } from './ai-claims.generated.js';
import type { SiteTask } from './site-tasks';

export { AIC };
export type { AiClaimJudgement, AiClaimMarker, AiClaimSheet, AiClaimVerdict } from './ai-claims.generated.js';

/** The facts on file the app judges a claim with (every part optional). The same fields the engine's sheet has (AIC.planInput, review M4):
 *  what the app holds now (declared services, business facts, profile, country) and what only the engine's reading holds (the services read
 *  off the website, the accreditation: `perception.sheet_used`). */
export interface AiClaimFacts {
  domain: string;
  businessName?: string;
  brandNames?: readonly string[];
  /** what the client said it sells (sites.services) */
  services?: readonly string[];
  /** the business facts, one a line (sites.business_facts) */
  businessFacts?: string;
  /** the business profile (seo_profiles row, or the app's profile form) */
  profile?: Record<string, unknown> | null;
  /** the website's market country (sites.country, as the engine's seo_sites.country) */
  country?: string;
  /** the services the engine read off the website and its accreditation (the newest reading's perception.sheet_used) */
  siteServices?: readonly string[];
  accreditation?: string;
  titles?: readonly string[];
}

/** The one sheet of a website (review M4): its row's facts, its profile and what the newest reading's engine sheet held beyond them. Every
 *  app path (Recommendations, the AI page, the steps on the website) builds it here. */
export function aiClaimSheetOf(
  site: { domain: string; brandNames?: readonly string[]; services?: readonly string[]; businessFacts?: string; country?: string },
  profile: Record<string, unknown> | null | undefined,
  used: Pick<AiClaimFacts, 'siteServices' | 'accreditation'> | null | undefined,
): AiClaimSheet {
  return aiClaimSheet({ domain: site.domain, businessName: (site.brandNames ?? []).find((b) => !b.includes('.')) ?? '', brandNames: site.brandNames ?? [], services: site.services ?? [],
    businessFacts: site.businessFacts ?? '', country: site.country ?? '', profile: profile ?? null, siteServices: used?.siteServices ?? [], accreditation: used?.accreditation ?? '' });
}

/** The parts of the engine's sheet a stored reading carries (perception_json.sheet_used). */
export function aiClaimSheetUsed(per: Record<string, unknown> | null | undefined): Pick<AiClaimFacts, 'siteServices' | 'accreditation'> {
  const u = (per && typeof per.sheet_used === 'object' && per.sheet_used ? per.sheet_used : {}) as Record<string, unknown>;
  return { siteServices: strs(u.services), accreditation: str(u.accreditation) };
}

/** The profile in the kit's words: the engine's seo_profiles row (snake_case) or the app's profile form (camelCase, address object). */
function profileOf(p: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!p) return null;
  const a = (p.address && typeof p.address === 'object' ? p.address : {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) => vals.map(str).find((v) => v) ?? '';
  const areas = Array.isArray(p.serviceAreas) ? (p.serviceAreas as unknown[]).map(str).join(', ') : '';
  return {
    city: pick(p.city, a.city), region: pick(p.region, a.region), country: pick(p.country, a.country), street_address: pick(p.street_address, a.street), phone: pick(p.phone),
    public_email: pick(p.public_email, p.publicEmail), service_areas: pick(p.service_areas, areas), business_type: pick(p.business_type, p.businessType), price_range: pick(p.price_range, p.priceRange),
    opening_hours: pick(p.opening_hours, p.openingHours),
  };
}

export function aiClaimSheet(f: AiClaimFacts): AiClaimSheet {
  const prof = profileOf(f.profile);
  return AIC.sheet({
    business_name: f.businessName || str(f.profile?.business_name) || str(f.profile?.businessName),
    domain: f.domain,
    brand_names: [...(f.brandNames ?? [])],
    business_type: str(prof?.business_type),
    profile: prof,
    country: f.country ?? '',
    services: [...(f.siteServices ?? [])],
    declared_services: [...(f.services ?? [])],
    accreditation: f.accreditation ?? '',
    business_facts: f.businessFacts ?? '',
    titles: [...(f.titles ?? [])],
  });
}

export type AiClaimCadence = 'weekly' | 'monthly';

/** One claim as the engine stored it (a perception issue, or an accuracy action), in the app's words. */
export interface AiClaim {
  /** the step on the website (site task key) */
  key: string;
  text: string;
  claim: string;
  correct: string;
  engines: string[];
  questions: string[];
  /** when an answer last said it ('' unknown) */
  seenAt: string;
  cadence: AiClaimCadence;
  /** when that engine is asked that question again (YYYY-MM-DD, '' unknown) */
  nextAsk: string;
  markers: AiClaimMarker[];
  /** the client's own pages the answer cited */
  pages: string[];
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

/**
 * How often the question that produced a claim is asked: the brand question ("What is <business>?") and Claude are asked on the month's full
 * run only (the engine's v4.6 rule). A claim stored before the engine said so is read from its engines and question.
 */
export function aiClaimCadence(o: { cadence?: unknown; engines?: readonly string[]; questions?: readonly string[]; businessName?: string; domain?: string }): AiClaimCadence {
  const c = str(o.cadence);
  if (c === 'weekly' || c === 'monthly') return c;
  const eng = (o.engines ?? []).map((e) => e.toLowerCase());
  if (eng.length && eng.every((e) => e === 'claude')) return 'monthly';
  const names = [o.businessName, o.domain].map((x) => str(x).toLowerCase()).filter((x) => x.length > 2);
  const brandQ = (o.questions ?? []).some((q) => /^\s*what is\b/i.test(q) && names.some((n) => q.toLowerCase().includes(n)));
  return brandQ ? 'monthly' : 'weekly';
}

/**
 * The claims of a stored reading, judged with the facts on file now: only the kept ones (a fact on file differs), each with its markers.
 * `issues`: perception_json.issues of an AI visibility row (old rows have text / engines / questions only; newer ones add claim, correct,
 * seen_at, cadence, next_ask, pages). `checkedAt`: the row's date, used when an issue carries none.
 */
export function aiClaimsOf(issues: readonly Record<string, unknown>[], sheet: AiClaimSheet, ctx: { checkedAt: string; businessName?: string; domain?: string }): AiClaim[] {
  const out: AiClaim[] = [];
  const seen = new Set<string>();
  for (const x of issues ?? []) {
    const text = str(x.text);
    const sp = AIC.split(text);
    const claim = str(x.claim) || sp.claim;
    const correct = str(x.correct) || sp.correct;
    if (!claim) continue;
    const j = AIC.judge({ claim, correct }, sheet);
    if (!j.keep) continue;
    const key = AIC.key(claim);
    if (seen.has(key)) continue;
    seen.add(key);
    const engines = strs(x.engines);
    const questions = strs(x.questions);
    const cadence = aiClaimCadence({ cadence: x.cadence, engines, questions, businessName: ctx.businessName, domain: ctx.domain });
    const seenAt = str(x.seen_at) || ctx.checkedAt;
    out.push({ key, text, claim, correct, engines, questions, seenAt, cadence, nextAsk: str(x.next_ask) || AIC.nextAsk(seenAt, cadence), markers: j.markers, pages: strs(x.pages) });
  }
  return out;
}

/** An accuracy action of the AI visibility report as a stored claim (newer actions carry the fields; older ones only their words). */
export function aiClaimOfAction(a: { action: string; why?: string; [k: string]: unknown }): Record<string, unknown> {
  const claim = str(a.claim) || str(a.action).replace(/^Correct what AI says:\s*/i, '').trim();
  const why = str(a.why);
  const correct = str(a.correct) || (why.match(/the fact on file is "([^"]*)"/) || [])[1] || '';
  const who = (why.match(/^(.+?) (?:states|state|said) this/) || [])[1] || '';
  const engines = Array.isArray(a.engines) ? strs(a.engines) : who ? who.split(/,\s*/) : [];
  const q = str(a.question) || (why.match(/when asked "([^"]*)"/) || [])[1] || '';
  return { text: `${claim} → ${correct}`, claim, correct, engines, questions: q ? [q] : [], seen_at: str(a.seen_at), cadence: str(a.cadence), next_ask: str(a.next_ask), pages: strs(a.pages) };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "4 Dec" (UTC), '' for no date. */
export function aiClaimDay(iso: string): string {
  const t = Date.parse(str(iso).length === 10 ? `${iso}T00:00:00Z` : str(iso));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

const quoteList = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join(', ').replace(/, ([^,]*)$/, ' and $1');
const whoOf = (c: Pick<AiClaim, 'engines'>) => (c.engines.length ? c.engines.join(', ') : 'An AI assistant');
const ONE_DAY = 864e5;
/** the pages must have been clean this long before an answer that still says it points to other places */
export const AI_CLAIM_ELSEWHERE_DAYS = 14;

export type AiClaimPhase = 'check' | 'on_site' | 'waiting' | 'elsewhere' | 'gone' | 'general';
/** Why a followed claim ended (the engine's perception.closed, or the app's own judgement 'facts'): never "no longer says it" unless answered. */
export type AiClaimEnd = 'answered' | 'retired' | 'engine_removed' | 'expired' | 'facts';

/** When the engine asks again, in words ("Claude is asked this question again on 4 Dec."). */
export function aiClaimAgain(c: Pick<AiClaim, 'engines' | 'cadence' | 'nextAsk'>, now = Date.now()): string {
  const who = c.engines.length === 1 ? c.engines[0] : c.engines.length ? 'The AI assistants' : 'The AI assistant';
  const day = aiClaimDay(c.nextAsk);
  const future = day && Date.parse(`${c.nextAsk}T23:59:59Z`) >= now;
  if (c.cadence === 'monthly') return `${who} ${c.engines.length > 1 ? 'are' : 'is'} asked this question once a month${future ? `, next on ${day}` : ''}.`;
  return `The weekly AI visibility check asks this question again${future ? ` on ${day}` : ''}.`;
}

/**
 * Where a kept claim stands, in the client's words. `step`: its step on the website (null: a claim with no words a website could carry,
 * which gets the general advice). `cleanSince`: when our check first found the pages without it (the step's payload).
 */
export function aiClaimStatus(
  c: AiClaim,
  step: { state: 'todo' | 'done' | 'skipped'; lastCheck: { at: string; ok: boolean; message: string; by: string } | null; cleanSince?: string; gone?: AiClaimEnd | '' } | null,
  now = Date.now(),
): { phase: AiClaimPhase; text: string } {
  const again = aiClaimAgain(c, now);
  if (!step) return { phase: 'general', text: `State the right fact plainly on your About and service pages and on the profiles AI reads (Google Business Profile, LinkedIn, directories). ${again}` };
  if (step.gone) return { phase: 'gone', text: aiClaimEndText(c, step.gone) };
  if (step.state !== 'done') {
    const own = step.lastCheck && !step.lastCheck.ok && (step.lastCheck.by === 'you' || step.lastCheck.by === 'daily') ? step.lastCheck : null;
    if (own) return { phase: 'on_site', text: own.message };
    // review round 3 (N3-M3): a claim the AI said again after its ending says so (never "your website no longer says it" on a reading of ours
    // that did not happen); our own check of the pages decides from there
    const again = step.lastCheck && !step.lastCheck.ok && step.lastCheck.by !== 'you' && step.lastCheck.by !== 'daily' ? aiClaimDay(step.lastCheck.at) : '';
    return { phase: 'check', text: `${again ? `${whoOf(c)} said it again on ${again}. ` : ''}We look for ${quoteList(c.markers.map((m) => m.text))} on your website every day, or now when you press "I've done it, check now".` };
  }
  const checked = aiClaimDay(step.lastCheck?.at ?? '');
  const since = step.cleanSince ? Date.parse(step.cleanSince) : NaN;
  if (Number.isFinite(since) && Date.parse(c.seenAt) > since + AI_CLAIM_ELSEWHERE_DAYS * ONE_DAY)
    return {
      phase: 'elsewhere',
      text: `Your website has not said it since ${aiClaimDay(step.cleanSince!)}, but ${whoOf(c)} still said it on ${aiClaimDay(c.seenAt)}. AI assistants also read what other places say about you: correct it on your Google Business Profile, LinkedIn and the business directories that list you. ${again}`,
    };
  return { phase: 'waiting', text: `Your website no longer says it${checked ? ` (checked ${checked})` : ''}. AI answers change after the assistants read your site again. ${again}` };
}

/** The words of a claim that ended, by why it ended (CR1201 review M2 / M4: only an answer says "no longer says it"). */
export function aiClaimEndText(c: Pick<AiClaim, 'engines'>, why: AiClaimEnd): string {
  if (why === 'answered') return `${whoOf(c)} answered this question again and no longer says it.`;
  if (why === 'retired') return 'The question that produced it is no longer on your list of AI questions, so we stopped following it.';
  if (why === 'engine_removed') return 'None of the AI assistants that said it is asked that question any more, so we stopped following it.';   // review round 3 (N3-L3): never names an assistant still asked
  if (why === 'expired') return 'We could not read a newer answer to this question for two months, so we stopped following it.';
  return 'Your facts on file now say it or do not cover it, so it is not counted as wrong.';
}

/** The step's words when our check of the client's pages finds the claim's words still there (on_site), or none of them (clean). */
export function aiClaimCheckMessage(found: readonly { marker: string; path: string }[], read: number): { ok: boolean; message: string } {
  if (!found.length) return { ok: true, message: `None of the ${read} page${read === 1 ? '' : 's'} we read says it any more.` };
  const first = found[0];
  const more = found.length > 1 ? ` We also found ${quoteList([...new Set(found.slice(1).map((f) => f.marker))])} on ${[...new Set(found.slice(1).map((f) => f.path))].slice(0, 3).join(', ')}.` : '';
  return { ok: false, message: `Your website still says "${first.marker}" on ${first.path}. AI assistants read it there. Change it on that page.${more}` };
}

/**
 * The Recommendations card of an accuracy action (recommendations.ts): null when the claim is not wrong against the facts on file now
 * (unknown, or true: the card disappears without waiting for a run); else its title, its words and the step on the website that follows it.
 */
export function aiAccuracyCard(
  a: { action: string; why?: string; receivedAt?: string; claim?: Record<string, unknown> },
  sheet: AiClaimSheet,
  tasks: readonly Pick<SiteTask, 'key' | 'kind' | 'state' | 'aiClaim'>[] | undefined,
  ctx: { domain: string; businessName?: string },
  now = Date.now(),
): { title: string; detail: string; taskKey?: string; phase: AiClaimPhase } | null {
  const raw = { ...aiClaimOfAction(a), ...(a.claim ?? {}) };   // review M4: `sheet` is built by the caller with aiClaimSheet (the engine's fields)
  const [c] = aiClaimsOf([raw], sheet, { checkedAt: str(a.receivedAt), domain: ctx.domain, businessName: ctx.businessName });
  if (!c) return null;
  const said = `${whoOf(c)} said "${c.claim}"${aiClaimDay(c.seenAt) ? ` on ${aiClaimDay(c.seenAt)}` : ''}${c.questions[0] ? `, asked "${c.questions[0]}"` : ''}. Your facts say "${c.correct}".`;
  const task = c.markers.length ? tasks?.find((t) => t.kind === 'ai_claim' && t.key === c.key) : undefined;
  const st = task?.aiClaim ?? aiClaimStatus(c, null, now);
  return { title: `Correct what AI says: ${c.claim}`.slice(0, 160), detail: `${said} ${st.text}`, ...(task ? { taskKey: task.key } : {}), phase: st.phase };
}

/**
 * The engine's alert for a new wrong claim ("AI states something wrong about you (Claude): <claim> → <fact>"), read with the facts on file now.
 * Coordinator decision (CR1201 review round): an alert is never hidden silently. A claim the facts on file now SAY, or the facts do not cover
 * (round 2: any claim the one evidence rule does not keep), turns into an info line that says so and quotes the claim; a claim still
 * standing, or an alert with no correction to re-read (a bare "x"), keeps its alert as stored. Returns null for "keep it as stored".
 */
export function aiClaimAlertNow(text: string, sheet: AiClaimSheet): { level: 'info'; text: string } | null {
  const m = str(text).match(/^AI states something wrong about you \([^)]*\):\s*([\s\S]+)$/);
  if (!m) return null;
  const sp = AIC.split(m[1]);
  if (!sp.correct) return null;   // a stored alert with no correction quoted cannot be re-read: kept as stored
  const j = AIC.judge(sp, sheet);
  if (j.keep) return null;
  return { level: 'info', text: `No longer counted as wrong: AI said "${sp.claim}". ${j.verdict === 'supported' ? 'Your facts on file say the same.' : 'Nothing in your facts on file says otherwise.'}` };
}
