import { describe, expect, it } from 'vitest';
import { BOTS, classifyUserAgent, cloudflareConnectSchema, KNOWN_BOT_UA_SOURCE, siteCitations, sitePathOf } from './crawlers';
import { NEXTJS_SNIPPET, WORDPRESS_SNIPPET, WORKER_SNIPPET } from './crawler-snippets';
import { fillText, guideById } from './guides';

// C1 (launch gaps 2026-12-16): crawler data without uploads, the shared parts.

describe('the page key of a cited URL', () => {
  it('treats www and the bare host as one site, and refuses other hosts', () => {
    expect(sitePathOf('https://www.x.com/a/', 'x.com')).toBe('/a');
    expect(sitePathOf('https://x.com/a?utm=1', 'www.x.com')).toBe('/a');
    expect(sitePathOf('http://X.com', 'x.com')).toBe('/');
    expect(sitePathOf('https://blog.x.com/a', 'x.com')).toBeNull();
    expect(sitePathOf('https://y.com/a', 'x.com')).toBeNull();
    expect(sitePathOf('/b/', 'x.com')).toBe('/b');
    expect(sitePathOf('', 'x.com')).toBeNull();
  });
});

describe('site citations', () => {
  it('counts one per answer, reads every place an answer keeps cited pages, and skips old answers', () => {
    const m = siteCitations(
      [
        { engine: 'chatgpt', checked_at: '2026-12-10', our_urls: 'https://x.com/a https://www.x.com/a/', cited_urls: '[{"u":"https://x.com/a","t":"A"},{"u":"https://y.com/z"}]' },
        { engine: 'gemini', checked_at: '2026-12-11', cited: 'https://www.x.com/a' },
        { engine: 'claude', checked_at: '2026-12-12', cited: true, our_urls: ['https://x.com/b'] },
        { engine: 'claude', checked_at: '2026-01-01', our_urls: 'https://x.com/c' },
        { engine: 'chatgpt', checked_at: '2026-12-12', cited_urls: 'not json' },
      ],
      'x.com',
      '2026-11-15',
    );
    expect([...m.keys()].sort()).toEqual(['/a', '/b']);
    expect(m.get('/a')).toMatchObject({ n: 2, last: '2026-12-11' });
    expect([...m.get('/a')!.engines].sort()).toEqual(['chatgpt', 'gemini']);
    expect(m.get('/b')!.n).toBe(1);
  });
});

describe('the server-side snippets', () => {
  const ua = new RegExp(KNOWN_BOT_UA_SOURCE, 'i');

  it('match every crawler we recognise, and not a browser', () => {
    for (const b of BOTS) expect(ua.test(b.key === 'google-special' ? 'AdsBot-Google' : `Mozilla/5.0 (compatible; ${b.label}/1.0)`), b.key).toBe(true);
    expect(ua.test('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe(false);
    expect(classifyUserAgent('Mozilla/5.0 (compatible; GPTBot/1.2)')?.key).toBe('gptbot');
  });

  it('carry no delimiter that would break the PHP pattern or the JS literal', () => {
    expect(KNOWN_BOT_UA_SOURCE).not.toMatch(/[~/]/);
  });

  it('send in the generic JSON line format, after the answer, with the endpoint, header and key as placeholders', () => {
    for (const s of [WORKER_SNIPPET, NEXTJS_SNIPPET, WORDPRESS_SNIPPET]) {
      for (const p of ['{{logEndpoint}}', '{{logHeader}}', '{{logKey}}']) expect(s).toContain(p);
      for (const k of ['timestamp', 'client_ip', 'path', 'user_agent']) expect(s).toContain(k);
      expect(s).not.toMatch(/\{\{(?!logEndpoint\}\}|logHeader\}\}|logKey\}\})/);
    }
    expect(WORKER_SNIPPET).toContain('ctx.waitUntil');
    expect(WORKER_SNIPPET).toContain('cf-connecting-ip');
    expect(NEXTJS_SNIPPET).toContain('event.waitUntil');
    expect(NEXTJS_SNIPPET).toContain('status_unknown: true');
    expect(WORDPRESS_SNIPPET).toContain("'blocking' => false");
    expect(WORDPRESS_SNIPPET).toContain("add_action('shutdown'");
  });

  it('C1-2: no snippet lets a visitor choose the address that gets proved', () => {
    // WordPress: REMOTE_ADDR is the address; CF-Connecting-IP rides in its own field (the server checks it came through Cloudflare)
    expect(WORDPRESS_SNIPPET).toContain("'client_ip' => isset($_SERVER['REMOTE_ADDR'])");
    expect(WORDPRESS_SNIPPET).toContain("'cf_connecting_ip' => isset($_SERVER['HTTP_CF_CONNECTING_IP'])");
    expect(WORDPRESS_SNIPPET).not.toMatch(/\$forwarded/);
    // Next.js: an address only on Vercel, where the platform sets it; never the visitor's own X-Forwarded-For
    expect(NEXTJS_SNIPPET).toContain('process.env.VERCEL');
    expect(NEXTJS_SNIPPET).toContain('x-vercel-forwarded-for');
    expect(NEXTJS_SNIPPET).not.toContain('x-forwarded-for');
    expect(NEXTJS_SNIPPET).toMatch(/if \(ON_VERCEL === false\) return '';/);
  });

  it('are filled with the site values in the guides', () => {
    const g = guideById('crawler-logs-worker')!;
    const code = g.steps.flatMap((s) => s.copy ?? []).find((c) => c.label === 'Worker code')!.value;
    const filled = fillText(code, g, { logEndpoint: 'https://api.example.com/api/ingest/logs/abc', logHeader: 'X-Alaventra-Log-Key', logKey: 'asl_123' });
    expect(filled).toContain("const ENDPOINT = 'https://api.example.com/api/ingest/logs/abc';");
    expect(filled).toContain("'X-Alaventra-Log-Key': KEY");
    expect(filled).toContain("const KEY = 'asl_123';");
  });

  it('the Logpush guide no longer says it is for Enterprise only', () => {
    const g = guideById('crawler-logs-cloudflare')!;
    expect(JSON.stringify(g)).not.toMatch(/Enterprise feature/);
    expect(JSON.stringify(g)).toMatch(/every Cloudflare plan/);
  });
});

describe('the connect form', () => {
  it('takes a token and an optional zone id', () => {
    expect(cloudflareConnectSchema.safeParse({ token: 'a'.repeat(40) }).success).toBe(true);
    expect(cloudflareConnectSchema.safeParse({ token: 'a'.repeat(40), zoneId: '0123456789abcdef0123456789abcdef' }).success).toBe(true);
    expect(cloudflareConnectSchema.safeParse({ token: 'short' }).success).toBe(false);
    expect(cloudflareConnectSchema.safeParse({ token: 'a b'.repeat(15) }).success).toBe(false);
    expect(cloudflareConnectSchema.safeParse({ token: 'a'.repeat(40), zoneId: 'nope' }).success).toBe(false);
  });
});
