// Launch gaps 2026-12-16 (A1, item 4): a NEW company gets a weekly summary by e-mail to its owner; the defaults of everyone else stay off.
import { describe, expect, it } from 'vitest';
import { DEFAULT_DELIVERY_SETTINGS, deliveryOn, deliverySettingsSchema, newCompanyDelivery } from './report-delivery';

describe('newCompanyDelivery', () => {
  it('weekly on Monday by e-mail to the owner, and it passes the settings check', () => {
    const d = newCompanyDelivery(' Owner@Example.com ');
    expect(d.frequency).toBe('weekly');
    expect(d.weekday).toBe(0);
    expect(d.email).toEqual({ enabled: true, recipients: ['owner@example.com'], attachFiles: true });
    expect(d.webhook).toEqual({ enabled: false, url: '' });
    const parsed = deliverySettingsSchema.parse(d);
    expect(deliveryOn({ ...parsed, webhook: { ...parsed.webhook, hasSecret: false } })).toBe(true);
  });
  it('no owner address: off', () => {
    expect(newCompanyDelivery('').frequency).toBe('off');
  });
  it('the defaults companies that exist already read are unchanged (off)', () => {
    expect(DEFAULT_DELIVERY_SETTINGS.frequency).toBe('off');
    expect(DEFAULT_DELIVERY_SETTINGS.email.enabled).toBe(false);
  });
});
