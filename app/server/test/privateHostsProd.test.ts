import { afterEach, describe, expect, it, vi } from 'vitest';

// AUDIT D-11: the "allow private addresses" switches exist for test servers in the same Docker network (a Keycloak, a CMS, a mail
// server). In production none of them may open the API's own network to a customer-supplied address, whatever the environment says.
const KEYS = ['NODE_ENV', 'SSO_ALLOW_PRIVATE_HOSTS', 'CMS_ALLOW_PRIVATE_HOSTS', 'MAILBOX_ALLOW_PRIVATE_HOSTS'] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));

async function configWith(env: Partial<Record<(typeof KEYS)[number], string>>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  vi.resetModules();
  return (await import('../src/config')).config;
}
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.resetModules();
});

describe('private-address switches', () => {
  it('are ignored in production', async () => {
    const c = await configWith({ NODE_ENV: 'production', SSO_ALLOW_PRIVATE_HOSTS: 'true', CMS_ALLOW_PRIVATE_HOSTS: 'true', MAILBOX_ALLOW_PRIVATE_HOSTS: 'true' });
    expect(c.ssoAllowPrivateHosts).toBe(false);
    expect(c.cmsAllowPrivateHosts).toBe(false);
    expect(c.mailboxAllowPrivateHosts).toBe(false);
  });
  it('still work outside production (test servers)', async () => {
    const c = await configWith({ NODE_ENV: 'test', SSO_ALLOW_PRIVATE_HOSTS: 'true', CMS_ALLOW_PRIVATE_HOSTS: 'true', MAILBOX_ALLOW_PRIVATE_HOSTS: 'true' });
    expect(c.ssoAllowPrivateHosts).toBe(true);
    expect(c.cmsAllowPrivateHosts).toBe(true);
    expect(c.mailboxAllowPrivateHosts).toBe(true);
  });
});
