import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

// LR28-B (L4): setting a FIRST password (an account that signs in with Google or SSO) needs a fresh sign-in; a stolen session cookie
// alone must not be able to add a permanent password login.
const st = vi.hoisted(() => ({ user: { id: 'u1', email: 'a@example.com', passwordHash: null as string | null }, stepUps: 0, writes: 0 }));
vi.mock('../src/auth/access', async () => {
  const { HttpError } = await import('../src/lib/errors');
  return {
    requireUser: () => st.user,
    requireRecentAuth: async () => {
      st.stepUps++;
      throw new HttpError(403, 'Confirm it is you to make this change.', 'reauth_required');
    },
  };
});
vi.mock('../src/auth/password', () => ({ hashPassword: async () => 'hash', verifyPassword: async () => true }));
vi.mock('../src/auth/session', () => ({ clearSessionCookie: vi.fn() }));
vi.mock('../src/db', async () => ({
  db: { update: () => ({ set: () => ({ where: async () => void st.writes++ }) }), delete: () => ({ where: async () => undefined }) },
  schema: await import('../src/db/schema'),
  sqlClient: {},
}));
vi.mock('../src/services/audit', () => ({ auditUser: vi.fn(async () => undefined) }));
vi.mock('../src/services/me', () => ({ buildMe: vi.fn() }));
vi.mock('../src/services/accountDelete', () => ({ deleteAccount: vi.fn(), planAccountDeletion: vi.fn() }));
vi.mock('../src/services/admin/audit', () => ({ adminAudit: vi.fn() }));
vi.mock('../src/services/portalMail', () => ({ senderForUser: vi.fn() }));
vi.mock('../src/lib/mailer', () => ({ sendMail: vi.fn() }));

const { meRoutes } = await import('../src/routes/me');
const { HttpError } = await import('../src/lib/errors');

describe('LR28-B L4: POST /api/me/password', () => {
  it('a first password asks for a fresh sign-in and writes nothing without it; a change with the current password does not', async () => {
    const app = Fastify();
    app.setErrorHandler((err, _req, reply) => (err instanceof HttpError ? reply.status(err.statusCode).send({ code: err.code }) : reply.status(500).send({ error: String(err) })));
    await app.register(meRoutes);
    const r = await app.inject({ method: 'POST', url: '/api/me/password', payload: { newPassword: 'correct horse battery staple' } });
    expect([r.statusCode, r.json().code, st.writes]).toEqual([403, 'reauth_required', 0]);
    st.user.passwordHash = 'old';
    const ok = await app.inject({ method: 'POST', url: '/api/me/password', payload: { currentPassword: 'old one', newPassword: 'correct horse battery staple' } });
    expect([ok.statusCode, st.writes, st.stepUps]).toEqual([200, 1, 1]);
    await app.close();
  });
});
