import { promises as dns, type LookupAddress } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { webhookUrlOk } from '@seo/shared';
import { config } from '../config';

/**
 * The SSRF guard for every request this server makes to an address a customer typed (G4, app/docs/INTEGRATIONS.md §2): event
 * webhooks, Slack / Teams channels, a Jira site, a storage endpoint. Two layers:
 *
 * 1. the address itself (`webhookUrlOk`, the report-delivery rule): https, no private / loopback / link-local / `.internal` name;
 * 2. the address CONNECTED TO: the DNS lookup of the connection refuses a name that resolves to a private address, and an IP
 *    literal is checked directly (Node skips `lookup` for literals, and the URL parser turns `https://2130706433/` into 127.0.0.1).
 *    Checking at connect time is what defeats DNS rebinding: a name that was public when it was saved and private now is refused.
 *
 * No redirect is followed (a 3xx is an answer, reported as such), and at most `maxBytes` of the answer is read.
 * `publicLookup` / `isPrivateIp` were first written for domain verification (services/verify.ts), which now imports them from here.
 */

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split('.').map(Number);
    return (
      a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224 ||
      // AUDIT B-6: IETF protocol assignments (192.0.0.0/24) and the benchmarking range (198.18.0.0/15)
      (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19))
    );
  }
  // AUDIT B-6 (2026-12-12): the IPv6 check compared text prefixes, so `::7f00:1` (IPv4-compatible, what the URL parser makes of
  // `[::127.0.0.1]`), fe90::-febf:: (the rest of fe80::/10), fec0::/10 and 6to4 / Teredo wrappers passed. The address is expanded to its
  // eight groups and classified by range; anything unparsable is refused.
  const g = ipv6Groups(ip);
  if (!g) return true;
  return (
    g.slice(0, 5).every((x) => x === 0) || // ::, ::1, IPv4-compatible ::a.b.c.d and IPv4-mapped ::ffff:a.b.c.d
    (g[0] & 0xfe00) === 0xfc00 || // fc00::/7 unique local
    (g[0] & 0xff80) === 0xfe80 || // fe80::/10 link-local and fec0::/10 site-local
    (g[0] & 0xff00) === 0xff00 || // ff00::/8 multicast
    (g[0] === 0x64 && g[1] === 0xff9b) || // 64:ff9b::/96 NAT64
    g[0] === 0x2002 || // 2002::/16 6to4 (wraps any IPv4 address)
    (g[0] === 0x2001 && g[1] === 0) || // 2001::/32 Teredo
    (g[0] === 0x2001 && g[1] === 0xdb8) // 2001:db8::/32 documentation
  );
}

/** The eight 16-bit groups of an IPv6 address (`::` and a dotted IPv4 tail expanded), or null when it does not parse. */
function ipv6Groups(ip: string): number[] | null {
  let l = ip.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(l);
  if (v4) {
    const n = v4.slice(1).map(Number);
    if (n.some((x) => x > 255)) return null;
    l = l.slice(0, v4.index) + `${((n[0] << 8) | n[1]).toString(16)}:${((n[2] << 8) | n[3]).toString(16)}`;
  }
  const halves = l.split('::');
  if (halves.length > 2) return null;
  const part = (h: string) => (h ? h.split(':') : []);
  const head = part(halves[0]);
  const tail = halves.length === 2 ? part(halves[1]) : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const all = [...head, ...Array(fill).fill('0'), ...tail];
  if (all.length !== 8 || all.some((x) => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  return all.map((x) => parseInt(x, 16));
}

/** DNS lookup for an outbound connection: only public addresses (the address checked is the address connected to). */
export function publicLookup(hostname: string, options: object, cb: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void) {
  dns
    .lookup(hostname, { all: true })
    .then((addrs) => {
      const ok = addrs.filter((a) => !isPrivateIp(a.address));
      if (!ok.length || ok.length !== addrs.length) return cb(Object.assign(new Error(`${hostname} resolves to a private address`), { code: 'EPRIVATE' }), '', 4);
      if ((options as { all?: boolean }).all) return cb(null, ok);
      cb(null, ok[0].address, ok[0].family);
    })
    .catch((err) => cb(err, '', 4));
}

export interface OutRequest {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD';
  headers?: Record<string, string>;
  body?: string | Buffer;
  timeoutMs?: number;
  /** read at most this much of the answer (default 1 MB) */
  maxBytes?: number;
}
export interface OutResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
}

export class OutboundRefused extends Error {
  code = 'EREFUSED_ADDRESS';
}

/** Is this an address we may connect to at all (before DNS)? http only to the developer's own machine, outside production. */
export function outboundUrlOk(url: string): boolean {
  if (!webhookUrlOk(url)) return false;
  if (/^http:/i.test(url)) return !config.isProd;
  return true;
}

async function guardedSend(req: OutRequest): Promise<OutResponse> {
  if (!outboundUrlOk(req.url)) throw new OutboundRefused('This address is not allowed: it must be https on a public host');
  let u: URL;
  try {
    u = new URL(req.url);
  } catch {
    throw new OutboundRefused('This is not a valid address');
  }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const local = u.protocol === 'http:';
  if (!local && isIP(host) && isPrivateIp(host)) throw new OutboundRefused('This address points inside a private network');
  const maxBytes = req.maxBytes ?? 1024 * 1024;
  const send = local ? httpRequest : httpsRequest;
  return new Promise<OutResponse>((resolve, reject) => {
    const r = send(
      u,
      { method: req.method, headers: { 'user-agent': `${config.brand.replace(/[^\w .-]/g, '') || 'Alaventra'}-Integrations/1.0`, ...(req.headers ?? {}) }, ...(local ? {} : { lookup: publicLookup as never }), timeout: req.timeoutMs ?? 15_000 },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size <= maxBytes) chunks.push(c);
          else res.destroy();
        });
        const done = () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v ?? '')])),
            text: Buffer.concat(chunks).toString('utf8'),
          });
        res.on('end', done);
        res.on('close', done);
        res.on('error', reject);
      },
    );
    r.on('timeout', () => r.destroy(new Error('timed out')));
    r.on('error', reject);
    if (req.body != null) r.write(req.body);
    r.end();
  });
}

/** The one way out. Tests replace `transport.send` with a recorder of the vendor's documented answers. */
export const transport = { send: guardedSend };
export const outbound = (req: OutRequest): Promise<OutResponse> => transport.send(req);

/** An error message fit for a log line and the UI: no address query strings, no tokens, cut short. */
export function safeError(err: unknown): string {
  const m = String((err as Error)?.message || err || 'unknown error');
  return m.replace(/https?:\/\/\S+/g, (x) => x.replace(/[?#].*$/, '').replace(/\/[^/]{24,}/g, '/...')).slice(0, 300);
}
