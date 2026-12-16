import { guardedFetch, type GuardedFetchOpts } from '../lib/safeFetch';

// Launch gaps B1 (2026-12-16; backlinks spec item 1d, SURVEY_B feature 1d): a broken-link pitch says "the link on your page leads to a dead
// page, ours could replace it". The engine found the dead page when it drafted the pitch, days or weeks before a person approves it; by
// then the page may be back, or the editor may have removed the link. When a person (or the automatic mode) approves one, the dead page is
// read again through the safe fetcher, redirects followed:
// - only a 404 / 410 at the end, a website that no longer exists (no DNS), or a broken security certificate (expired, for another name,
//   self-signed: the engine's rule, LB_Assemble / LK.verify, so a pitch the engine drafted on such a page can be approved) counts as dead;
// - a 5xx, a timeout, a refused connection, a bot wall (401 / 403 / 429) or anything else = "could not confirm": nothing is sent, try later;
// - a page that opens = their link works again: the pitch is set aside with that reason.
// When the dead page is confirmed, their page is read once too (cheap: one request): if it no longer carries the dead link, or no longer
// opens, the pitch is set aside; if it cannot be read (a bot wall, a script-built page), the dead-link reading alone decides.

export type DeadLinkFetch = (url: string, init: { method?: string; headers?: Record<string, string> } & GuardedFetchOpts) => Promise<Response>;
const defaultFetch: DeadLinkFetch = (url, init) => guardedFetch(url, init);
let fetcher: DeadLinkFetch = defaultFetch;
/** tests: answer every read with a fake (null puts the safe fetcher back) */
export const setDeadLinkFetch = (f: DeadLinkFetch | null) => {
  fetcher = f ?? defaultFetch;
};

const UA = 'Mozilla/5.0 (compatible; AlaventraLinkCheck/1.0)';
const HOPS = 5;
/** the error codes of a host name that does not exist (NXDOMAIN, no address at all); EAI_AGAIN is a DNS server that did not answer */
const NO_DNS = new Set(['ENOTFOUND', 'ENODATA']);
/** launch-gaps review M3: a broken certificate is dead for the engine (LB_Assemble `certificate has expired`, LK.verify ERR_TLS_CERT_ALTNAME):
 *  the same here, or the app called "could not confirm" every pitch the engine drafted on such a page, for ever */
const TLS_DEAD = new Set(['CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID', 'DEPTH_ZERO_SELF_SIGNED_CERT']);
/** launch-gaps review L1: at most this long for one read, and for all the hops of one address together (the idle limit alone let a page that
 *  trickles bytes hold the approval) */
export const READ_TOTAL_MS = 20_000;
export const HOPS_TOTAL_MS = 30_000;

export type DeadLinkReading =
  | { state: 'dead'; status: number | null; finalUrl: string; why: string }
  | { state: 'alive'; status: number; finalUrl: string }
  | { state: 'unsure'; why: string };

interface Read {
  status: number;
  finalUrl: string;
  text: string;
  truncated: boolean;
}
type ReadOut = { ok: true; r: Read } | { ok: false; noDns: boolean; why: string };   // noDns: the site is gone (no DNS, or a broken certificate)

const errCode = (e: unknown): string => {
  const x = e as { code?: unknown; cause?: { code?: unknown } };
  return String(x?.code ?? x?.cause?.code ?? '');
};

/** GET with redirects followed by hand (each hop goes through the safe fetcher's public-address check) */
async function readFollowing(url: string, maxBytes: number): Promise<ReadOut> {
  let current = url;
  const until = Date.now() + HOPS_TOTAL_MS;
  for (let i = 0; i <= HOPS; i++) {
    const left = until - Date.now();
    if (left <= 0) return { ok: false, noDns: false, why: 'it did not answer in time' };
    let res: Response;
    try {
      res = await fetcher(current, { method: 'GET', headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }, allowHttp: true, maxBytes, truncate: true, timeoutMs: 10_000, totalTimeoutMs: Math.min(READ_TOTAL_MS, left), timeoutText: 'did not answer in time' });
    } catch (e) {
      const code = errCode(e);
      if (NO_DNS.has(code)) return { ok: false, noDns: true, why: 'its website no longer exists (no DNS record)' };
      if (TLS_DEAD.has(code) || /certificate has expired/i.test(String((e as Error)?.message ?? ''))) return { ok: false, noDns: true, why: `its security certificate is broken (${code || 'certificate has expired'})` };
      const m = String((e as Error)?.message ?? e);
      if (/only https|not a public address|private address|EPRIVATE/i.test(m + ' ' + code)) return { ok: false, noDns: false, why: 'the address cannot be checked from here' };
      if (/in time|timeout|ETIMEDOUT/i.test(m + ' ' + code)) return { ok: false, noDns: false, why: 'it did not answer in time' };
      return { ok: false, noDns: false, why: `it could not be reached (${code || 'connection failed'})` };
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { ok: false, noDns: false, why: `it answered ${res.status} without saying where to go` };
      try {
        current = new URL(loc, current).toString();
      } catch {
        return { ok: false, noDns: false, why: 'it redirects to an address that is not valid' };
      }
      continue;
    }
    const text = await res.text().catch(() => '');
    return { ok: true, r: { status: res.status, finalUrl: current, text, truncated: text.length >= maxBytes * 0.95 } };
  }
  return { ok: false, noDns: false, why: 'it redirects too many times' };
}

/** Reads the dead page again: dead (404 / 410 / no DNS / a broken certificate), alive (opens), or unsure (anything else). */
export async function readDeadLink(url: string): Promise<DeadLinkReading> {
  if (!/^https?:\/\/[^\s/]+/i.test(String(url ?? '').trim())) return { state: 'unsure', why: 'the dead address is not a web address' };
  const out = await readFollowing(url.trim(), 64 * 1024);
  if (!out.ok) return out.noDns ? { state: 'dead', status: null, finalUrl: url, why: out.why } : { state: 'unsure', why: out.why };
  const { status, finalUrl } = out.r;
  if (status === 404 || status === 410) return { state: 'dead', status, finalUrl, why: `it answers ${status}` };
  if (status >= 200 && status < 300) return { state: 'alive', status, finalUrl };
  if (status >= 500) return { state: 'unsure', why: `its server answered ${status} (an error that is often temporary)` };
  if ([401, 403, 429].includes(status)) return { state: 'unsure', why: `the website refused our check (${status})` };
  return { state: 'unsure', why: `it answered ${status}` };
}

/** the forms one link takes in HTML: without the scheme, with or without the last slash, `&` written as `&amp;` */
function linkForms(deadUrl: string): string[] {
  const bare = deadUrl.trim().replace(/^https?:/i, '');
  const noSlash = bare.replace(/\/+$/, '');
  return [...new Set([bare, noSlash, bare.replace(/&/g, '&amp;'), noSlash.replace(/&/g, '&amp;')])].filter((x) => x.length > 3).map((x) => x.toLowerCase());
}
const CHALLENGE = /just a moment|cf-chl|challenge-platform|captcha|checking your browser|enable javascript and cookies|access denied/i;

export type PageLinkReading = { state: 'yes' } | { state: 'no' } | { state: 'gone'; status: number } | { state: 'unknown'; why: string };
/** Does their page still carry the dead link? One read; "unknown" whenever the page cannot be judged (blocked, cut, built by scripts). */
export async function pageStillLinks(pageUrl: string, deadUrl: string): Promise<PageLinkReading> {
  if (!/^https?:\/\/[^\s/]+/i.test(String(pageUrl ?? '').trim())) return { state: 'unknown', why: 'no page address' };
  const out = await readFollowing(pageUrl.trim(), 2 * 1024 * 1024);
  if (!out.ok) return { state: 'unknown', why: out.why };
  const { status, text, truncated } = out.r;
  if (status === 404 || status === 410) return { state: 'gone', status };
  if (status < 200 || status >= 300) return { state: 'unknown', why: `their page answered ${status}` };
  const html = text.toLowerCase();
  if (linkForms(deadUrl).some((f) => html.includes(f))) return { state: 'yes' };
  if (truncated || CHALLENGE.test(text.slice(0, 20000)) || !/<a\s/i.test(text)) return { state: 'unknown', why: 'their page could not be read in full' };
  return { state: 'no' };
}

/** What a broken-link pitch's approval found: go ahead, set it aside (with the reason kept on the row), or wait. */
export type BrokenPitchVerdict =
  | { ok: true; dead: DeadLinkReading; page: PageLinkReading }
  | { ok: false; action: 'set_aside'; code: 'dead_link_alive' | 'dead_link_removed' | 'page_gone'; reasonCode: string; fitReason: string; message: string }
  | { ok: false; action: 'wait'; code: 'dead_link_unconfirmed'; message: string; why: string };

const short = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').slice(0, 120);

export async function recheckBrokenPitch(deadUrl: string, pageUrl: string): Promise<BrokenPitchVerdict> {
  const dead = await readDeadLink(deadUrl);
  if (dead.state === 'unsure')
    return { ok: false, action: 'wait', code: 'dead_link_unconfirmed', message: `Not sent: we could not confirm that ${short(deadUrl)} is still dead (${dead.why}). The pitch stays ready; approve it again later.`, why: dead.why };
  if (dead.state === 'alive')
    return {
      ok: false,
      action: 'set_aside',
      code: 'dead_link_alive',
      reasonCode: 'page_changed',
      fitReason: `the dead link is no longer dead: ${short(deadUrl)} opens again (checked when the pitch was approved)`,
      message: `Not sent, and set aside: the link on their page works again (${short(deadUrl)} opens now), so there is nothing to replace.`,
    };
  const page = await pageStillLinks(pageUrl, deadUrl);
  if (page.state === 'no')
    return {
      ok: false,
      action: 'set_aside',
      code: 'dead_link_removed',
      reasonCode: 'page_changed',
      fitReason: 'the dead link is no longer on their page (checked when the pitch was approved)',
      message: `Not sent, and set aside: their page no longer has the link to ${short(deadUrl)}, so there is nothing to replace.`,
    };
  if (page.state === 'gone')
    return {
      ok: false,
      action: 'set_aside',
      code: 'page_gone',
      reasonCode: 'page_gone',
      fitReason: `their page answers ${page.status} (checked when the pitch was approved)`,
      message: `Not sent, and set aside: their page no longer opens (it answers ${page.status}).`,
    };
  return { ok: true, dead, page };
}
