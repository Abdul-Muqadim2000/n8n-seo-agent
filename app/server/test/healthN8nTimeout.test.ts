import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// AUDIT D-1 (2026-12-12): /api/health is the container's and the GCP managed instance group's health check (Docker allows 5 s, GCP 10 s,
// 6 misses = the VM is recreated). Its status depends on the database only; the n8n probe is information. A hanging n8n API must not hold
// the answer past HEALTH_N8N_MS, or a slow engine gets the whole API VM recreated.

vi.hoisted(() => {
  process.env.APP_URL = 'http://localhost:5173';
  process.env.LINK_BUILDER_JOBS = 'false';
  process.env.PORTAL_JOBS = 'false';
  process.env.CRAWLER_JOBS = 'false';
  process.env.LOG_LEVEL = 'silent';
});
vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
vi.mock('../src/n8n/client', async (orig) => {
  const real = await orig<typeof import('../src/n8n/client')>();
  // an engine that accepts the connection and never answers (the 20 s API timeout would be the only end)
  return { ...real, n8nHealth: vi.fn(() => new Promise(() => undefined)) };
});

const { buildApp, HEALTH_N8N_MS } = await import('../src/app');
let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
});

describe('health check with a hanging n8n (AUDIT D-1)', () => {
  it('answers 200 from the database alone, within the n8n cap, and says the engine did not answer', async () => {
    const t0 = Date.now();
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    const ms = Date.now() - t0;
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ok: true, db: true, n8n: { api: false, webhook: false, timedOut: true } });
    expect(HEALTH_N8N_MS).toBeLessThan(5000);
    expect(ms).toBeLessThan(HEALTH_N8N_MS + 1500);
  });
});
