import { beforeEach, describe, expect, it, vi } from 'vitest';

// LR28-B (launch readiness 2026-11-28, security pass over the app):
// H1 an invitation link never confirms an e-mail address (the inviter holds the same link);
// M1 an API key acts for its creator only while the creator may act (not suspended, not switched off by SCIM).

const st = vi.hoisted(() => ({
  updates: [] as { table: string; set: Record<string, unknown> }[],
  inserts: [] as { table: string; values: Record<string, unknown> }[],
  selectRows: [] as Record<string, unknown>[],
}));

vi.mock('../src/auth/session', () => ({ refreshSessionPolicy: vi.fn(async () => undefined) }));
vi.mock('../src/db', async () => {
  const schema = await import('../src/db/schema');
  const name = (t: unknown) => (t === schema.users ? 'users' : t === schema.invitations ? 'invitations' : t === schema.memberships ? 'memberships' : 'other');
  const tx = {
    query: { memberships: { findFirst: async () => undefined } },
    insert: (t: unknown) => ({ values: async (values: Record<string, unknown>) => void st.inserts.push({ table: name(t), values }) }),
    update: (t: unknown) => ({ set: (set: Record<string, unknown>) => ({ where: async () => void st.updates.push({ table: name(t), set }) }) }),
  };
  const chain = { from: () => chain, innerJoin: () => chain, where: () => chain, limit: async () => st.selectRows };
  return { db: { ...tx, transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx), select: () => chain }, schema, sqlClient: {} };
});

const { acceptInvitation } = await import('../src/services/invitations');
const { creatorMembership, creatorCanAct, creatorStanding } = await import('../src/services/apiKeys');

beforeEach(() => {
  st.updates = [];
  st.inserts = [];
  st.selectRows = [];
});

describe('LR28-B H1: accepting an invitation', () => {
  it('joins the company but never marks the e-mail address confirmed', async () => {
    const inv = { id: 'inv-1', orgId: 'org-1', role: 'viewer', email: 'someone@victim.example' } as never;
    const user = { id: 'user-1', email: 'someone@victim.example', emailVerifiedAt: null } as never;
    expect(await acceptInvitation(inv, user)).toBe('org-1');
    expect(st.inserts).toEqual([{ table: 'memberships', values: { orgId: 'org-1', userId: 'user-1', role: 'viewer' } }]);
    expect(st.updates.map((u) => u.table)).toEqual(['invitations']);
    expect(st.updates.some((u) => 'emailVerifiedAt' in u.set)).toBe(false);
  });
});

describe('LR28-B M1: the API key creator', () => {
  const user = (suspendedAt: Date | null) => ({ id: 'user-1', suspendedAt });
  it('acts while an active member', async () => {
    st.selectRows = [{ user: user(null), role: 'admin', deactivatedAt: null }];
    expect(await creatorMembership('org-1', 'user-1')).toMatchObject({ role: 'admin' });
  });
  it('does not act once switched off by the identity provider (SCIM) or suspended, or when gone', async () => {
    st.selectRows = [{ user: user(null), role: 'admin', deactivatedAt: new Date('2026-11-20T00:00:00Z') }];
    expect(await creatorMembership('org-1', 'user-1')).toBeNull();
    st.selectRows = [{ user: user(new Date('2026-11-20T00:00:00Z')), role: 'admin', deactivatedAt: null }];
    expect(await creatorMembership('org-1', 'user-1')).toBeNull();
    st.selectRows = [];
    expect(await creatorMembership('org-1', 'user-1')).toBeNull();
    expect(await creatorMembership('org-1', null)).toBeNull();
  });
  it('standing: active, gone (switched off or never a member)', async () => {
    st.selectRows = [{ user: user(null), role: 'viewer', deactivatedAt: null }];
    expect(await creatorStanding('org-1', 'user-1')).toBe('active');
    st.selectRows = [{ user: user(null), role: 'viewer', deactivatedAt: new Date() }];
    expect(await creatorStanding('org-1', null)).toBe('gone');
  });
  it('one rule', () => {
    expect(creatorCanAct({ suspendedAt: null, deactivatedAt: null })).toBe(true);
    expect(creatorCanAct({ suspendedAt: null, deactivatedAt: new Date() })).toBe(false);
    expect(creatorCanAct({ suspendedAt: new Date(), deactivatedAt: null })).toBe(false);
  });
});
