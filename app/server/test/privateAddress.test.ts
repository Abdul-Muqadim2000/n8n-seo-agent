import { describe, expect, it, vi } from 'vitest';

// AUDIT B-5 / B-6 (2026-12-12): the private-address checks behind every outbound request to an address a customer typed.
vi.hoisted(() => {
  process.env.LOG_LEVEL = 'silent';
  process.env.NODE_ENV = 'production';
  process.env.SSO_ALLOW_PRIVATE_HOSTS = 'false';
});
const { isPrivateIp } = await import('../src/lib/netGuard');
const { guardedFetch } = await import('../src/lib/safeFetch');

describe('isPrivateIp (B-6)', () => {
  it.each([
    '10.1.2.3', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '192.0.0.8', '198.18.0.1', '198.19.255.255',
    '::', '::1', '::7f00:1', '::127.0.0.1', '::ffff:7f00:1', '::ffff:8.8.8.8', 'fc00::1', 'fd12::1', 'fe80::1', 'fe90::1', 'febf::1',
    'fec0::1', 'ff02::1', '64:ff9b::a00:1', '2002:7f00:1::1', '2001:0:4136:e378::1', '2001:db8::1', '[::1]', 'not-an-ip',
  ])('%s is not public', (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(['8.8.8.8', '1.1.1.1', '192.0.2.1', '172.32.0.1', '2606:4700:4700::1111', '2a00:1450:4001::200e', '2001:4860:4860::8888'])(
    '%s is public',
    (ip) => expect(isPrivateIp(ip)).toBe(false),
  );
});

describe('guardedFetch refuses private IP literals (B-5)', () => {
  it.each(['https://10.0.0.5/.well-known/openid-configuration', 'https://169.254.169.254/', 'https://2130706433/', 'https://0x7f000001/', 'https://[::1]/', 'https://[fe90::1]/'])(
    '%s',
    async (url) => {
      await expect(guardedFetch(url)).rejects.toThrow('not a public address');
    },
  );
});
