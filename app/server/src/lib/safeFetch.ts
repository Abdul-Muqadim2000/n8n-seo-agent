import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { config } from '../config';
import { isIP } from 'node:net';
import { isPrivateIp, publicLookup } from './netGuard';

/**
 * G1: a `fetch` for URLs a customer typed (their OIDC issuer): https only, the address connected to must be public (the DNS answer is
 * checked inside the connection itself, so a rebinding answer cannot slip through), no redirects followed, 1 MB and 10 s at most.
 * `SSO_ALLOW_PRIVATE_HOSTS=true` (a test IdP in the same Docker network) lifts the address check and allows http.
 */
const MAX_BYTES = 1024 * 1024;

/**
 * Launch gaps B1 (2026-12-16), opt-in only (the SSO caller passes none of them and gets exactly what it got before):
 * - `allowHttp`: also plain http (a dead link on someone else's page is often an old http address); the address connected to is still
 *   checked to be public, and an IP literal still refused;
 * - `maxBytes` / `truncate`: read at most this much; with `truncate` a longer page is cut there instead of failing (a page read for one
 *   link does not need its last megabyte);
 * - `timeoutMs`, `timeoutText`: the time limit and its message.
 * - `totalTimeoutMs` (launch-gaps review L1): a limit on the WHOLE read. `timeoutMs` is the socket's idle limit, reset by every chunk, so a
 *   page that trickles a few bytes every few seconds was read for as long as it liked (and held an approval, and the automatic approvals,
 *   with it). Past this limit the request and the answer are destroyed with `timeoutText`.
 */
export interface GuardedFetchOpts {
  allowHttp?: boolean;
  maxBytes?: number;
  truncate?: boolean;
  timeoutMs?: number;
  timeoutText?: string;
  totalTimeoutMs?: number;
}

export async function guardedFetch(url: string, init: { method?: string; headers?: Record<string, string> | Headers; body?: unknown; signal?: AbortSignal } & GuardedFetchOpts = {}): Promise<Response> {
  const u = new URL(url);
  const allowPrivate = config.ssoAllowPrivateHosts;
  if (u.protocol !== 'https:' && !((allowPrivate || init.allowHttp) && u.protocol === 'http:')) throw new Error('Only https addresses are allowed');
  if (u.username || u.password) throw new Error('That address is not a public address');
  // AUDIT B-5 (2026-12-12): Node skips `lookup` for an IP literal, so `https://10.0.0.5/` or `https://169.254.169.254/` (as the issuer or
  // as a discovery document's token / keys address) was connected to. The URL parser has already turned decimal / hex forms into dotted
  // ones, so the literal is checked here.
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && isIP(host) && isPrivateIp(host)) throw new Error('That address is not a public address');
  const headers: Record<string, string> = {};
  if (init.headers instanceof Headers) init.headers.forEach((v, k) => (headers[k] = v));
  else Object.assign(headers, init.headers ?? {});
  let body: Buffer | undefined;
  if (typeof init.body === 'string') body = Buffer.from(init.body);
  else if (init.body instanceof URLSearchParams) body = Buffer.from(init.body.toString());
  else if (init.body instanceof Uint8Array) body = Buffer.from(init.body);
  if (body) headers['content-length'] = String(body.length);
  const request = u.protocol === 'https:' ? httpsRequest : httpRequest;
  const maxBytes = init.maxBytes ?? MAX_BYTES;
  return new Promise<Response>((resolveP, rejectP) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let answer: import('node:http').IncomingMessage | undefined;
    const resolve = (r: Response) => {
      if (timer) clearTimeout(timer);
      resolveP(r);
    };
    const reject = (e: unknown) => {
      if (timer) clearTimeout(timer);
      rejectP(e);
    };
    const req = request(
      u,
      { method: init.method ?? 'GET', headers, lookup: allowPrivate ? undefined : (publicLookup as never), timeout: init.timeoutMs ?? 10_000, signal: init.signal },
      (res) => {
        answer = res;
        const chunks: Buffer[] = [];
        let size = 0;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          const h = new Headers();
          for (const [k, v] of Object.entries(res.headers)) if (v != null) h.set(k, Array.isArray(v) ? v.join(', ') : String(v));
          const status = res.statusCode ?? 502;
          resolve(new Response([101, 204, 205, 304].includes(status) ? null : Buffer.concat(chunks), { status, headers: h }));
        };
        res.on('data', (c: Buffer) => {
          if (settled) return;
          size += c.length;
          if (size > maxBytes) {
            if (!init.truncate) return res.destroy(new Error('The answer is too large'));
            chunks.push(c.subarray(0, c.length - (size - maxBytes)));
            finish();
            return res.destroy();
          }
          chunks.push(c);
        });
        res.on('error', (err) => (settled ? undefined : reject(err)));
        res.on('end', finish);
      },
    );
    req.on('timeout', () => req.destroy(new Error(init.timeoutText ?? 'The identity provider did not answer in time')));
    if (init.totalTimeoutMs && init.totalTimeoutMs > 0)
      timer = setTimeout(() => {
        const err = new Error(init.timeoutText ?? 'The identity provider did not answer in time');
        if (answer) answer.destroy(err);
        req.destroy(err);
        reject(err);
      }, init.totalTimeoutMs);
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
