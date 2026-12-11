// R3-P5 (backlinks upgrade round 3, 2026-12-11; owner items 7 + 11 and the rules "brand links" / "fix the business profile first").
//  - brand links: profiles of the business on platforms people and AI assistants read (the engine's _listings.js entries of cat 'brand').
//    They help trust and AI answers, not rankings; each shows a dofollow / nofollow label (relLabel, contract 11).
//  - the profile gate: while the business profile disagrees with itself (profileLocationProblems: devaicon held city Sharjah, country
//    Pakistan and a UAE phone), no bio is offered for copying and no pitch that signs with the profile is approved or recorded.
//  - expert requests: journalist requests (Bluesky #journorequest and digests read from the mailbox) with their deadline as a date and a
//    countdown; a request with no e-mail is answered by a reply on Bluesky that the person copies and posts by hand.
import { profileLocationProblems } from './profile';
import type { ProfileRow } from './tables';
import { relLabel } from './rel-label';
import { countryOf } from './markets';
import { publicUrlHost } from './domain';

// ---------------- contract 11: the dofollow label ----------------
// P4's relLabel (rel-label.ts) on every brand profile. A listing stores the platform's usual link kind; 'website' (a website field on the
// profile, a normal link) reads as followed.
const listingRel = (rel: string): string => (String(rel ?? '').toLowerCase().trim() === 'website' ? 'followed' : rel);

// ---------------- brand links ----------------
/** The brand link profiles (engine `_listings.js`, cat 'brand'). A row stored before the category moved still counts by its id. */
export const BRAND_LINK_IDS = ['github', 'chrome_webstore', 'medium', 'hashnode', 'substack', 'linktree', 'g2', 'capterra', 'producthunt', 'crunchbase', 'linkedin'] as const;
export const isBrandLink = (l: { id?: string; category?: string }): boolean => l.category === 'brand' || (BRAND_LINK_IDS as readonly string[]).includes(String(l.id ?? ''));
export const BRAND_LINKS_TITLE = 'Brand links';
export const BRAND_LINKS_WHY = 'Profiles of your business on platforms people and AI assistants read. They help trust and AI answers, not your rankings: most of them carry a nofollow link.';

/** How the link of one listing reads: the link our check saw when it is linked, else the platform's usual kind ("usually nofollow"). */
export function listingRelText(l: { status: string; rel: string }): string {
  const lab = relLabel(listingRel(l.rel));
  if (l.status === 'linked') return lab === 'not checked' ? 'link not checked' : lab;
  if (String(l.rel ?? '').toLowerCase() === 'none') return 'usually no link';
  return lab === 'not checked' ? '' : `usually ${lab}`;
}

/** The profile address the person gives with "I'm listed": a full https link on the platform, never the website itself.
 *  Review of round 3 (R3-4): the engine reads it on every Link Builder run, so it passes the safe fetcher's rules (`publicUrlHost`: no IP
 *  address, no private or local name, no user name or password, port 80 or 443 only). */
export const PROFILE_URL_NOT_PUBLIC = 'Enter the public address of your profile on the platform, for example https://github.com/your-company. A numeric or private address, a user name or password, or a port is not accepted.';
export function profileUrlProblem(url: string, siteDomain: string): string {
  const u = String(url ?? '').trim();
  if (!u) return '';
  if (!/^https?:\/\/[^/?#\s]+/i.test(u)) return 'Enter the full address of your profile, starting with https://';
  const parsed = publicUrlHost(u, { http: true, ports: [80, 443] });
  if (!parsed) return PROFILE_URL_NOT_PUBLIC;
  const host = parsed.replace(/^www\./, '');
  const own = String(siteDomain ?? '').toLowerCase().replace(/^www\./, '');
  if (own && (host === own || host.endsWith('.' + own))) return 'This is your own website: enter the address of your profile on the platform.';
  return '';
}

export interface BrandCopy {
  /** the texts to copy into a profile ('' when the profile has none or is held) */
  bio: string;
  tagline: string;
  description: string;
  businessName: string;
  /** the one-office problems in plain words: while there is one, nothing is offered for copying */
  problems: string[];
  held: boolean;
}
/** The business profile row (the engine's seo_profiles) as one-office problems, the same rule the profile form refuses on save. */
export function profileRowProblems(r: Pick<ProfileRow, 'city' | 'region' | 'country_code' | 'phone'> | null | undefined): string[] {
  if (!r) return [];
  return profileLocationProblems({ address: { city: String(r.city ?? ''), region: String(r.region ?? ''), country: String(r.country_code ?? '') }, phone: String(r.phone ?? '') }).map((p) => p.message);
}
export const PROFILE_FIRST = 'Fix your business profile first: the city, the country and the phone must be one office.';
/** R3-P5 (rules, narrowed 2026-12-12; the engine's LBB.usesProfile): the part of the business profile a pitch text quotes (its street, city,
 *  country or phone; '' = none). Only such a pitch waits while the profile disagrees with itself: other pitches sign with the mailbox sender. */
export function pitchUsesProfile(text: string, r: Pick<ProfileRow, 'street_address' | 'city' | 'country_code' | 'phone'> | null | undefined): '' | 'phone' | 'address' | 'city' | 'country' {
  const t = String(text ?? ''); if (!r || !t.trim()) return '';
  const digits = String(r.phone ?? '').replace(/\D/g, ''); if (digits.length >= 7 && t.replace(/\D/g, '').includes(digits.slice(-7))) return 'phone';
  const street = String(r.street_address ?? '').trim(); if (street.length >= 6 && t.toLowerCase().includes(street.toLowerCase())) return 'address';
  const word = (w: string) => {
    const v = w.trim(); if (v.length < 3) return false;
    const safe = v.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
    return new RegExp('(^|[^\\p{L}])' + safe + '($|[^\\p{L}])', 'iu').test(t);
  };
  if (word(String(r.city ?? ''))) return 'city';
  const name = countryOf(String(r.country_code ?? '').toUpperCase())?.name ?? '';
  return name && word(name) ? 'country' : '';
}
export const PITCH_PROFILE_HELD = 'This pitch shows your business address, city, country or phone, and your business profile disagrees with itself.';
/** A listing that shows the business address and phone (a local listing): held while the profile disagrees with itself. */
export const listingNeedsProfile = (l: { category?: string }): boolean => l.category === 'local';
export function brandCopyOf(r: (Partial<ProfileRow> & { tagline?: string; description?: string }) | null | undefined): BrandCopy {
  const problems = profileRowProblems(r as ProfileRow | null);
  const held = problems.length > 0;
  const t = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
  return { bio: held ? '' : t(r?.author_bio), tagline: held ? '' : t(r?.tagline).slice(0, 80), description: held ? '' : t(r?.description).slice(0, 300), businessName: t(r?.business_name), problems, held };
}

// ---------------- expert requests ----------------
export interface DeadlineInfo { date: string; daysLeft: number | null; label: string; passed: boolean; soon: boolean }
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A request's deadline: a date gets a countdown ("3 days left", "today", "passed"); words as written are shown as they are. */
export function deadlineInfo(deadline: string | null | undefined, now: Date = new Date()): DeadlineInfo | null {
  const d = String(deadline ?? '').trim();
  if (!d) return null;
  if (!ISO_DAY.test(d)) return { date: '', daysLeft: null, label: `Deadline: ${d}`, passed: false, soon: false };
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const left = Math.round((Date.parse(d + 'T00:00:00Z') - today) / 864e5);
  const label = left < 0 ? 'Deadline passed' : left === 0 ? 'Deadline today' : left === 1 ? 'Deadline tomorrow' : `${left} days left`;
  return { date: d, daysLeft: left, label, passed: left < 0, soon: left >= 0 && left <= 2 };
}
/** How a journalist request is answered: by e-mail, or by a reply on Bluesky the person posts by hand (engine checks.reply_by). */
export const replyByOf = (checksJson: string | null | undefined): 'bluesky' | '' => {
  try { const c = JSON.parse(String(checksJson ?? '') || '{}') as { reply_by?: string }; return c?.reply_by === 'bluesky' ? 'bluesky' : ''; } catch { return ''; }
};
export const isExpertRequestType = (type: string): boolean => type === 'press' || type === 'digest';

export interface ExpertRequestLike { type: string; status: string; state?: string; deadline: string; prospectDomain: string }
/** The expert requests the Link building page lists: open ones (not left out), the nearest deadline first, past deadlines dropped. */
export function openExpertRequests<T extends ExpertRequestLike>(drafts: readonly T[], now: Date = new Date()): T[] {
  return drafts
    .filter((x) => isExpertRequestType(x.type) && x.status !== 'not_fit' && x.state !== 'left_out' && !deadlineInfo(x.deadline, now)?.passed)
    .sort((a, b) => (deadlineInfo(a.deadline, now)?.daysLeft ?? 999) - (deadlineInfo(b.deadline, now)?.daysLeft ?? 999));
}

/** The alert the app raises for a new matching request (one per request, stored with the website's other alerts). */
export interface ExpertRequestNew { prospect_domain: string; type: string; title: string; url: string; request: string; deadline: string; deadline_text?: string; reply_by: string; posted: string }
export function expertAlertOf(x: ExpertRequestNew, now: Date = new Date()): { key: string; subject: string; summary: string; severity: string } {
  const dl = deadlineInfo(x.deadline || x.deadline_text || '', now);
  const how = x.reply_by === 'bluesky' ? 'An answer is drafted for you to copy into a reply on Bluesky.' : 'An answer is drafted for your approval.';
  return {
    key: `expert:${String(x.type)}:${String(x.prospect_domain).toLowerCase()}`.slice(0, 200),
    subject: `New journalist request on your topics${dl?.date ? ` (${dl.label.toLowerCase()})` : ''}`,
    summary: `${String(x.request || x.title).replace(/\s+/g, ' ').trim().slice(0, 240)} ${how}`.trim(),
    severity: dl?.soon ? 'high' : 'medium',
  };
}
export const EXPERT_ALERT_SOURCE = 'expert_request';

// ---------------- the topic watch list ----------------
/** The topics journalist requests are matched to (the website's link settings): trimmed, lower case, unique, at most 8 of 40 characters. */
export function cleanPressTopics(list: readonly string[] | null | undefined): string[] {
  const out: string[] = [];
  for (const x of list ?? []) { const t = String(x ?? '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40); if (t && !out.includes(t)) out.push(t); }
  return out.slice(0, 8);
}
