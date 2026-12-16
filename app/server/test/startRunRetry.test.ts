import { afterEach, describe, expect, it, vi } from 'vitest';

// AUDIT C-1 (2026-12-12): a run start that times out may already have been accepted by the engine. The app asks once more with the
// identical body; the engine's front door answers a repeat with the first request id (build_api.py B-A6), so the run keeps its id and its
// callbacks. An HTTP answer, whatever its status, is the engine's answer and is never repeated.

vi.hoisted(() => {
  process.env.SEO_API_KEY = 'test-only';
  process.env.N8N_BASE_URL = 'http://n8n.test';
  process.env.LOG_LEVEL = 'silent';
});

const { startRun, START_ATTEMPTS } = await import('../src/n8n/client');

afterEach(() => vi.unstubAllGlobals());

const accepted = (id: string, duplicate = false) =>
  new Response(JSON.stringify({ status: 'accepted', request_id: id, estimated_minutes: 12, duplicate }), { status: 202, headers: { 'content-type': 'application/json' } });

describe('startRun when the engine does not answer (AUDIT C-1)', () => {
  it('a timeout is asked once more with the same body, and the engine\'s first request id is kept', async () => {
    const calls: { body: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      calls.push({ body: String(init.body) });
      if (calls.length === 1) throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      return accepted('4711', true);
    }));
    const r = await startRun({ mode: 'keyword', keyword: 'erp uae' }, 'org-1');
    expect(START_ATTEMPTS).toBe(2);
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toBe(calls[0].body);
    expect(r).toMatchObject({ ok: true, requestId: '4711', duplicate: true });
  });

  it('no answer twice: failed, with the reason', async () => {
    const f = vi.fn(async () => {
      throw new Error('connect ECONNREFUSED');
    });
    vi.stubGlobal('fetch', f);
    const r = await startRun({ mode: 'keyword' }, 'org-1');
    expect(f).toHaveBeenCalledTimes(START_ATTEMPTS);
    expect(r).toMatchObject({ ok: false, status: 0, requestId: null });
    expect(r.error).toMatch(/not reachable/);
  });

  it('an HTTP answer is never repeated, even an error', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: 'Rate limit' }), { status: 429 }));
    vi.stubGlobal('fetch', f);
    const r = await startRun({ mode: 'keyword' }, 'org-1');
    expect(f).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: false, status: 429, error: 'Rate limit' });
  });
});
