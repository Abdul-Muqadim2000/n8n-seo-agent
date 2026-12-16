import type { ProfileReadiness } from './data';
import { fitPlaces } from './fit-gate';
import { countryOf } from './markets';

// E-E-A-T profile readiness: one list of checks used by the server (dashboards, recommendations) and the profile form (live checklist).

export interface ProfileLike {
  author?: { name?: string; jobTitle?: string; bio?: string; credentials?: string; url?: string; sameAs?: readonly string[] };
  businessName?: string;
  address?: { street?: string; city?: string; region?: string; country?: string };
  phone?: string;
  openingHours?: string;
  logoUrl?: string;
}

const has = (s: string | undefined) => !!s && !!s.trim();

// F-29 (prod review 2026-10-31 / 2026-11-12): an author job title of "User" was accepted and printed on every byline ("Name, User"), in
// the Person schema and in outreach signatures, while the profile check said 100%. A placeholder is not a job title: it counts as missing,
// the form refuses it with a message, and it is never sent to the engine or shown (an empty title means the line is left out).

/** words people (or a browser's autofill) leave in a job title field that are not a job title */
const PLACEHOLDER_JOB_TITLES = new Set([
  // review S7 (2026-11-12): only what is never a title. "Owner", "Administrator" and "Tester" are real titles (a shop owner, a clinic
  // administrator, a QA tester) and are kept
  'user', 'users', 'admin', 'member', 'viewer', 'guest', 'test', 'testing',
  'na', 'n/a', 'n a', 'none', 'null', 'undefined', 'nil', 'tbd', 'tba', 'todo', 'x', 'xx', 'xxx', 'abc', 'asdf', 'qwerty',
  'title', 'job title', 'your title', 'your job title', 'enter job title',
]);

const normTitle = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** true for a job title that is not one ("User", "Admin", "N/A", "-", "Job title"); an empty title is missing, not a placeholder */
export function isPlaceholderJobTitle(v: unknown): boolean {
  if (!String(v ?? '').trim()) return false;
  const n = normTitle(v);
  return !n.replace(/[/ ]/g, '') || PLACEHOLDER_JOB_TITLES.has(n);
}

/** the job title to show or send: '' for a placeholder, else the title trimmed */
export const realJobTitle = (v: unknown): string => (isPlaceholderJobTitle(v) ? '' : String(v ?? '').replace(/\s+/g, ' ').trim());

export const PLACEHOLDER_JOB_TITLE_MESSAGE = 'Write the title readers should see under the name, for example Founder or Head of Finance, or leave it empty';


export const PROFILE_CHECKS: { label: string; why: string; done: (p: ProfileLike) => boolean }[] = [
  { label: 'Author name', why: 'byline on every page', done: (p) => has(p.author?.name) },
  { label: 'Author job title', why: 'shown under the name', done: (p) => has(realJobTitle(p.author?.jobTitle)) },
  { label: 'Author bio', why: 'author box', done: (p) => has(p.author?.bio) },
  { label: 'Author credentials and experience', why: 'shows real expertise', done: (p) => has(p.author?.credentials) },
  { label: 'Author page on your site', why: 'links the byline to a real person', done: (p) => has(p.author?.url) },
  { label: 'Author profile links (LinkedIn, ...)', why: 'Person schema Google can match', done: (p) => !!p.author?.sameAs?.length },
  { label: 'Company name', why: 'Organization schema', done: (p) => has(p.businessName) },
  { label: 'Business address', why: 'contact block and local pages', done: (p) => has(p.address?.street) && has(p.address?.city) },
  { label: 'Phone', why: 'contact block', done: (p) => has(p.phone) },
  { label: 'Opening hours', why: 'LocalBusiness schema', done: (p) => has(p.openingHours) },
  { label: 'Logo', why: 'Organization schema', done: (p) => has(p.logoUrl) },
];

/**
 * LT TR-D3 (launch test 2026-12-01): a profile saved before the one-office rule (devaicon: Sharjah, Pakistan, a +971 phone) read 100%
 * ready. While the stored address and phone point to different countries, one more check is listed and missing, so the profile is not
 * "complete" (the same rule the save refuses, `profileLocationProblems`). A profile that agrees with itself keeps the eleven checks.
 */
export const PROFILE_ONE_OFFICE_CHECK: { label: string; why: string; done: (p: ProfileLike) => boolean } = {
  label: 'City, country and phone of one office',
  why: 'local pages and schema print this address',
  done: (p) => profileLocationProblems(p).length === 0,
};

/** The checks a profile is measured on: the eleven trust signals, plus the one-office check while the address contradicts itself. */
export function profileChecksFor(p: ProfileLike | null | undefined): { label: string; why: string; done: (p: ProfileLike) => boolean }[] {
  return p && !PROFILE_ONE_OFFICE_CHECK.done(p) ? [...PROFILE_CHECKS, PROFILE_ONE_OFFICE_CHECK] : PROFILE_CHECKS;
}

export function profileReadiness(p: ProfileLike | null | undefined): ProfileReadiness {
  const results = profileChecksFor(p).map((c) => ({ c, ok: !!p && c.done(p) }));
  return { score: Math.round((results.filter((r) => r.ok).length / results.length) * 100), missing: results.filter((r) => !r.ok).map((r) => r.c.label) };
}

// ---------------- TR28-D H19: one address, one place ----------------
// Tester report 2026-11-28 (devaicon.com): the business profile held the city Sharjah, the country Pakistan and a UAE phone number (+971),
// and every page's LocalBusiness / PostalAddress schema printed "Sharjah, PK". A business with two offices is fine; one address that mixes
// them is not: the city, the region, the country and the phone of the profile must be one office. The city and region are read with the
// engine's own gazetteer (fit-gate FIT_PLACES, the table every market check reads); the phone by its international calling code.

/** International calling codes of the countries the product serves (and the Gulf markets the gazetteer knows). */
const DIAL: Record<string, string> = {
  US: '1', CA: '1', GB: '44', AU: '61', NZ: '64', IE: '353', PK: '92', IN: '91', AE: '971', SA: '966', SG: '65', ZA: '27', DE: '49', FR: '33',
  ES: '34', IT: '39', NL: '31', BR: '55', MX: '52', QA: '974', OM: '968', BH: '973', KW: '965', EG: '20', JO: '962', LB: '961',
};

/** The countries (ISO-2) a phone number's calling code stands for ([] when it is written without +/00 or the code is unknown). */
export function phoneCountries(phone: string | null | undefined): string[] {
  const m = /^\s*(?:\+|00)\s*([\d\s().-]+)/.exec(String(phone ?? ''));
  if (!m) return [];
  const digits = m[1]!.replace(/\D/g, '');
  for (let n = 3; n >= 1; n--) {
    const code = digits.slice(0, n);
    const isos = Object.keys(DIAL).filter((k) => DIAL[k] === code);
    if (isos.length) return isos;
  }
  return [];
}

/** The countries a city or region name stands for ([] when the gazetteer does not know it, or it names a region like "GCC"). */
export function placeCountries(name: string | null | undefined): string[] {
  const t = String(name ?? '').trim();
  if (!t) return [];
  const places = fitPlaces(t).filter((p) => !p.region);
  return [...new Set(places.flatMap((p) => p.iso))];
}

export interface ProfileLocationProblem {
  path: ['address', 'city'] | ['address', 'region'] | ['phone'];
  message: string;
}

const nameOfIso = (iso: string): string => countryOf(iso)?.name ?? ({ QA: 'Qatar', OM: 'Oman', BH: 'Bahrain', KW: 'Kuwait', EG: 'Egypt', JO: 'Jordan', LB: 'Lebanon' } as Record<string, string>)[iso] ?? iso;

/**
 * Where a profile's address and phone point to different countries. The address country decides when it is set; else the city's country.
 * Unknown places and local numbers (no +/00) are never judged.
 */
export function profileLocationProblems(p: { address?: { city?: string; region?: string; country?: string } | null; phone?: string | null } | null | undefined): ProfileLocationProblem[] {
  const a = p?.address ?? {};
  const out: ProfileLocationProblem[] = [];
  const cityIsos = placeCountries(a.city);
  const regionIsos = placeCountries(a.region);
  const set = countryOf(a.country)?.iso ?? '';
  const home = set || (cityIsos.length === 1 ? cityIsos[0]! : '');
  const one = 'The business profile is one office: use the city, country and phone of the same place (a second office goes in the areas you serve).';
  if (set && cityIsos.length && !cityIsos.includes(set)) out.push({ path: ['address', 'city'], message: `${a.city!.trim()} is in ${nameOfIso(cityIsos[0]!)}, not ${nameOfIso(set)}. ${one}` });
  if (home && regionIsos.length && !regionIsos.includes(home)) out.push({ path: ['address', 'region'], message: `${a.region!.trim()} is in ${nameOfIso(regionIsos[0]!)}, not ${nameOfIso(home)}. ${one}` });
  const phoneIsos = phoneCountries(p?.phone);
  if (home && phoneIsos.length && !phoneIsos.includes(home)) out.push({ path: ['phone'], message: `This is a ${nameOfIso(phoneIsos[0]!)} number, and the address is in ${nameOfIso(home)}. ${one}` });
  return out;
}

// ---------------- launch gaps 2026-12-16 (A1, item 1): "Fix it", one office in one click ----------------
// A profile stored before the one-office rule (devaicon: Sharjah, Pakistan, +971) stayed blocked until a person found the right fields. The
// fix proposes the one consistent set and changes only what is ours to change: the country (from the city when the city stands for exactly
// one country, else from the phone's calling code) and a region that names a place in another country (left empty). It never writes a
// street, a city or a phone number (we do not invent an address), and the service areas are never read or touched: a second office or an
// area served in another country stays where it is. Shown before anything is saved; saved only when the person clicks.

export interface ProfileOfficeChange {
  field: 'address.country' | 'address.region';
  label: string;
  /** the value now ('' = empty) */
  from: string;
  /** the value after the fix ('' = left empty) */
  to: string;
}

export interface ProfileOfficeFix {
  /** the office's country after the fix (ISO-2) and its name as the form lists it */
  iso: string;
  country: string;
  /** what decided it */
  basis: 'city' | 'phone';
  changes: ProfileOfficeChange[];
  /** what the fix cannot change (a phone of another country): the save's own message, for a person to fix by hand */
  remaining: string[];
}

/**
 * The one consistent office of a mixed profile, or null when the profile agrees with itself or nothing can be fixed without inventing a value
 * (an unknown city and a local phone number, a country the product does not list, a fix that changes nothing). Pure.
 */
export function profileOfficeFix(p: { address?: { city?: string; region?: string; country?: string } | null; phone?: string | null } | null | undefined): ProfileOfficeFix | null {
  if (!p || !profileLocationProblems(p).length) return null;
  const a = p.address ?? {};
  const cityIsos = placeCountries(a.city);
  const phoneIsos = phoneCountries(p.phone);
  let iso = '';
  let basis: ProfileOfficeFix['basis'] = 'city';
  if (cityIsos.length === 1) iso = cityIsos[0]!;
  else if (phoneIsos.length === 1 && (!cityIsos.length || cityIsos.includes(phoneIsos[0]!))) [iso, basis] = [phoneIsos[0]!, 'phone'];
  const target = countryOf(iso);
  if (!target) return null;
  const nowCountry = countryOf(a.country);
  // REVIEW_APP L1 (2026-12-16): a city name can stand for places in several countries while the gazetteer knows one (Dublin, Ohio is not
  // Ireland). A stored country is only replaced when the phone's calling code points at the new one too; otherwise nothing is proposed
  // and the save's own message asks a person to decide.
  if (nowCountry && nowCountry.iso !== target.iso && !phoneIsos.includes(target.iso)) return null;
  const changes: ProfileOfficeChange[] = [];
  if (nowCountry?.iso !== target.iso) changes.push({ field: 'address.country', label: 'Country', from: nowCountry?.name ?? String(a.country ?? '').trim(), to: target.name });
  const regionIsos = placeCountries(a.region);
  if (regionIsos.length && !regionIsos.includes(target.iso)) changes.push({ field: 'address.region', label: 'Region or state', from: String(a.region ?? '').trim(), to: '' });
  if (!changes.length) return null;
  const fixed = { address: { ...a, country: target.name, region: changes.some((c) => c.field === 'address.region') ? '' : a.region }, phone: p.phone };
  return { iso: target.iso, country: target.name, basis, changes, remaining: profileLocationProblems(fixed).map((x) => x.message) };
}

/** One line per change, as the "Fix it" box shows it: "Country: Pakistan becomes United Arab Emirates", "Region or state: Punjab is cleared". */
export const officeChangeText = (c: ProfileOfficeChange): string =>
  c.to ? `${c.label}: ${c.from || 'not set'} becomes ${c.to}` : `${c.label}: ${c.from} is cleared (it is in another country)`;
