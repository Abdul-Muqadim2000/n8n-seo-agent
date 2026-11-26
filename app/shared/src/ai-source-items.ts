// CR26-R (client report 2026-11-26, devaicon.com, I4 from the screenshots): the AI visibility items that send the client to another website
// ("Get featured on <site>", "Pitch an expert comment to", "Get listed on", "Be listed on") pass the ONE host rule before they reach a card.
//
// devaicon.com read "Get featured on brainboxautomations.com / lumay.ai / rixdigi.com / rulebook.centralbank.ae": three agencies that sell what
// it sells (the pages AI cited were their own "top companies" lists) and the UAE Central Bank's rulebook. techand.ai read "Get featured on
// azdan.com" (a Dynamics partner's own partner list) and on microsoft.com, the platform it builds on. The rule is the engine's own
// (CMP.pitchTarget in n8n/seo-agent/v5/code/_competitors.js, generated into competitor-roles.generated.js), so the items the engine stored
// before the fix are judged the same way as the ones it writes now:
//   * with the Link Builder on (owner decision O5) a place to get featured, quoted or listed is the Link Builder's alone: it reads the site,
//     leaves out competitors and writes the pitch; the client acts on its pitch card, so no AI visibility card is shown for it
//   * otherwise each site passes CMP.pitchTarget with the cited pages, the client's services and choices, the sites AI names as businesses
//     and the Link Builder's stored verdicts: a competitor, its own list of your category, the platform you build on, a software maker or a
//     government / regulator page that is no list of approved providers is never a card
//   * "Be listed on a, b" keeps only the official LISTS of approved providers among its sites (a rulebook, a law or a strategy page lists nobody)
// Pure: no I/O.
import { CMP } from './competitor-roles.generated.js';
import type { PitchTarget } from './competitor-roles.generated.js';
import type { RecommendationAction } from './data';

/** What the app knows about a website to judge the places an AI visibility item names. */
export interface AiSourceGateContext {
  domain: string;
  /** "What do you sell?" (the website's services) */
  services?: readonly string[];
  /** what the website works on: its keyword ladders' heads */
  topics?: readonly string[];
  /** the competitor list (Site settings + the Competitors page choices) and the sites marked not a competitor */
  competitors?: readonly string[];
  notCompetitors?: readonly string[];
  /** the sites AI answers name as businesses (the latest AI visibility row's competitors and rivals) */
  named?: readonly string[];
  /** the Link Builder's switch for the website (default on) */
  linkBuilderOn: boolean;
  /** the Link Builder's stored verdicts: site -> reason code of its not_fit rows (seo_link_outreach.reason_code) */
  refused?: Readonly<Record<string, string>>;
  /** the sites the Link Builder has written a pitch for (drafted, waiting for an edit, approved, sent) */
  pitched?: readonly string[];
  /** the latest AI visibility row's sources, with the pages AI cited on each (title and address) */
  sources?: readonly { domain: string; urls?: readonly { u: string; t?: string }[] }[];
}

export interface AiSourceGateResult {
  /** false: no card (the reason says why, for logs and tests; it is never shown) */
  keep: boolean;
  reason: string;
  /** "Be listed on": the title with only the official lists kept */
  title?: string;
  /** the card's button */
  action?: RecommendationAction;
}

/** The kinds of AI visibility item this gate judges (the others pass untouched). */
export const AI_PLACE_TYPES: ReadonlySet<string> = new Set(['pr', 'media', 'directory', 'official']);
const LINK_BUILDER_TYPES: ReadonlySet<string> = new Set(['pr', 'media', 'directory']);
const AS_OF_TYPE: Record<string, string> = { pr: 'featured', media: 'comment', directory: 'listed' };

const hostOf = (x: string): string => CMP.host(x);
/** the sites an item names: "Get featured on rixdigi.com" -> [rixdigi.com], "Be listed on u.ae, ai.gov.ae" -> [u.ae, ai.gov.ae] */
export function aiItemHosts(action: string): string[] {
  const t0 = String(action ?? '').toLowerCase();
  const at = Math.max(t0.lastIndexOf(' on '), t0.lastIndexOf(' to '));
  const tail = at >= 0 ? t0.slice(at + 4) : t0;
  return tail.split(/\s*,\s*|\s+and\s+/).map((x) => hostOf(x.trim())).filter((h) => h.includes('.') && /^[a-z0-9.-]+$/.test(h));
}

/** The one host rule for one site of an item, read with every cited page of it (a competitor's page anywhere rules the site out). */
export function aiPlaceTarget(host: string, c: AiSourceGateContext): PitchTarget {
  const reg = CMP.reg(host);
  const src = (c.sources ?? []).find((s) => hostOf(s.domain) === host) ?? (c.sources ?? []).find((s) => CMP.reg(s.domain) === reg);
  const urls = src?.urls?.length ? src.urls : [{ u: '', t: '' }];
  const ctx = { own_domain: c.domain, services: [...(c.services ?? [])], topics: [...(c.topics ?? [])], declared: [...(c.competitors ?? [])], not_competitors: [...(c.notCompetitors ?? [])] };
  const rs = urls.map((x) => CMP.pitchTarget({ host, url: x.u, title: x.t ?? '', ctx, named: [...(c.named ?? [])], refused: { ...(c.refused ?? {}) } }));
  return (
    rs.find((r) => r.code === 'competitor' || r.code === 'competitor_list' || CMP.LB_REFUSED.has(r.code)) ??
    rs.find((r) => r.as === 'register' || r.as === 'listed') ??
    rs.find((r) => r.ok) ??
    rs[0]
  );
}

/** Whether an AI visibility item of this type, naming these sites, is a card, and how it reads. */
export function aiSourceItemGate(a: { type: string; action: string }, c: AiSourceGateContext): AiSourceGateResult {
  const type = String(a.type ?? '');
  if (!AI_PLACE_TYPES.has(type)) return { keep: true, reason: 'not a place on another website' };
  const hosts = aiItemHosts(a.action);
  if (!hosts.length) return { keep: false, reason: 'no website named' };
  if (type === 'official') {
    const kept = hosts.filter((h) => aiPlaceTarget(h, c).as === 'register');
    if (!kept.length) return { keep: false, reason: 'no official list of approved providers among ' + hosts.join(', ') };
    return { keep: true, reason: 'official lists', title: `Be listed on ${kept.join(', ')}`, action: { label: 'Open AI visibility', page: 'ai' } };
  }
  if (LINK_BUILDER_TYPES.has(type) && c.linkBuilderOn) return { keep: false, reason: 'the Link Builder checks this site and writes the pitch' };
  const host = hosts[0];
  const t = aiPlaceTarget(host, c);
  if (!t.ok || (AS_OF_TYPE[type] && t.as === 'publish')) return { keep: false, reason: t.why };
  const pitched = (c.pitched ?? []).some((p) => hostOf(p) === host || CMP.reg(p) === CMP.reg(host));
  return { keep: true, reason: t.why, action: pitched ? { label: 'See the pitch', page: 'links' } : { label: 'Open AI visibility', page: 'ai' } };
}
