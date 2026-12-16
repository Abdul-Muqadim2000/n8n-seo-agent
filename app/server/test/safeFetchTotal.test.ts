import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Launch-gaps review L1 (2026-12-16): `timeoutMs` is the socket's idle limit, reset by every chunk, so a page that trickles a few bytes
// every few hundred milliseconds was read for as long as it liked. `totalTimeoutMs` ends the whole read. A local server (private address,
// allowed in tests only through SSO_ALLOW_PRIVATE_HOSTS, never in production).
vi.hoisted(() => {
  process.env.SSO_ALLOW_PRIVATE_HOSTS = 'true';
  process.env.LOG_LEVEL = 'silent';
});
const { guardedFetch } = await import('../src/lib/safeFetch');

let server: Server;
let base = '';
const timers: ReturnType<typeof setInterval>[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    if (req.url === '/quick') return res.end('<html>quick</html>');
    const t = setInterval(() => res.write('x'), 100);   // a byte every 100 ms, never idle, never finished
    timers.push(t);
    req.on('close', () => clearInterval(t));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const a = server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
});
afterAll(async () => {
  timers.forEach(clearInterval);
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
});

describe('guardedFetch totalTimeoutMs', () => {
  it('a page that trickles bytes is cut at the total limit, with the caller\'s words', async () => {
    const t0 = Date.now();
    await expect(guardedFetch(`${base}/slow`, { allowHttp: true, timeoutMs: 5_000, totalTimeoutMs: 600, timeoutText: 'did not answer in time' })).rejects.toThrow('did not answer in time');
    expect(Date.now() - t0).toBeLessThan(3_000);
  });
  it('a quick page is read as before', async () => {
    const r = await guardedFetch(`${base}/quick`, { allowHttp: true, totalTimeoutMs: 2_000 });
    expect(await r.text()).toBe('<html>quick</html>');
  });
});
