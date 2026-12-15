import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/db', async () => (await import('./helpers/pg')).pgDbModule());
const { redactUrl } = await import('../src/app');

// AUDIT D-10: what a request log may say about a URL
describe('redactUrl', () => {
  it('replaces the bearer token of every token-in-the-path route', () => {
    expect(redactUrl('/api/hooks/n8n/abc123')).toBe('/api/hooks/n8n/***');
    expect(redactUrl('/api/share/s3cr3t')).toBe('/api/share/***');
    expect(redactUrl('/api/share/s3cr3t/files/f1')).toBe('/api/share/***/files/f1');
    expect(redactUrl('/api/invitations/tok')).toBe('/api/invitations/***');
    expect(redactUrl('/api/invitations/tok/accept')).toBe('/api/invitations/***/accept');
    expect(redactUrl('/api/portal/handoff/tok')).toBe('/api/portal/handoff/***');
  });
  it('drops a query string (OAuth code and state) and keeps a plain path as it is', () => {
    expect(redactUrl('/api/auth/google/callback?code=4/0Ab&state=xyz')).toBe('/api/auth/google/callback?***');
    expect(redactUrl('/api/orgs/1/sites')).toBe('/api/orgs/1/sites');
    expect(redactUrl('/api/share/abc?x=1')).toBe('/api/share/***?***');
  });
});
