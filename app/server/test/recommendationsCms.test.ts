import { describe, expect, it, vi } from 'vitest';
import type { CmsConnectionView, CmsItemView, Recommendation } from '@seo/shared';
import { annotateRecommendationsCms, publishTargetFor } from '../src/services/cms/service';

// Launch gaps 2026-12-16 (A2, SURVEY_A section 1): the Recommendations' "Publish the page" cards get the Pipeline's CMS action. Pure parts
// and the annotation with the two reads replaced; the publish route itself (draft, blockers, live never replaced) is cmsRoutes.test.ts.

const conn = (o: Partial<CmsConnectionView> = {}): CmsConnectionView =>
  ({ id: 'c-wp', siteId: 's', kind: 'wordpress', label: 'WordPress', baseUrl: 'https://blog.example.org', username: 'u', hasSecret: true, settings: {}, status: 'ok', statusReason: '', lastTestedAt: null, createdAt: '', updatedAt: '', ...o }) as CmsConnectionView;
const item = (o: Partial<CmsItemView> = {}): CmsItemView =>
  ({ id: 'i1', connectionId: 'c-wp', connectionLabel: 'WordPress', kind: 'wordpress', slug: 'erp-uae', keyword: 'erp uae', remoteId: '7', remoteUrl: '', remoteStatus: 'draft', lastReportId: 'rep-1', engineToldAt: null, updatedAt: '', ...o }) as CmsItemView;
const publishRec = (keyword: string): Recommendation => ({
  id: `content:publish:${keyword}`,
  category: 'content',
  priority: 'high',
  title: `Publish the page for "${keyword}"`,
  detail: 'It is written but not live.',
  action: { label: 'I published it', mode: 'published', prefill: { keyword } },
});
const other: Recommendation = { id: 'tech:speed', category: 'technical', priority: 'medium', title: 'Speed up', detail: 'x' };

describe('publishTargetFor', () => {
  it('needs a connection and a keyword', () => {
    expect(publishTargetFor('erp uae', { connections: [], items: [] }).send).toBeNull();
    expect(publishTargetFor('', { connections: [conn()], items: [] }).send).toBeNull();
  });
  it('a page already live in the CMS is never offered again', () => {
    const r = publishTargetFor('ERP  UAE', { connections: [conn()], items: [item({ remoteStatus: 'published' })] });
    expect(r.held?.remoteStatus).toBe('published');
    expect(r.send).toBeNull();
  });
  it('uses the connection that holds the draft, else one that passed its test, else the first', () => {
    const conns = [conn({ id: 'c-bad', label: 'Old site', status: 'error' }), conn({ id: 'c-wf', label: 'Webflow', kind: 'webflow', status: 'ok' }), conn()];
    expect(publishTargetFor('erp uae', { connections: conns, items: [item()] }).send).toEqual({ connectionId: 'c-wp', connectionLabel: 'WordPress' });
    expect(publishTargetFor('crm uae', { connections: conns, items: [item()] }).send).toEqual({ connectionId: 'c-wf', connectionLabel: 'Webflow' });
    expect(publishTargetFor('crm uae', { connections: [conn({ id: 'c-u', label: 'Untested', status: 'untested' })], items: [] }).send).toEqual({ connectionId: 'c-u', connectionLabel: 'Untested' });
  });
});

describe('annotateRecommendationsCms', () => {
  const deps = (state: { connections: CmsConnectionView[]; items: CmsItemView[] }, reports: Record<string, string> = {}) => ({
    state: vi.fn(async () => state),
    reportFor: vi.fn(async (_o: string, _s: string, kw: string) => reports[kw] ?? null),
  });

  it('a publish card gets "Send to <CMS> as a draft" with its report; other cards are untouched', async () => {
    const d = deps({ connections: [conn()], items: [] }, { 'crm uae': 'rep-9' });
    const out = await annotateRecommendationsCms('o', 's', [other, publishRec('crm uae')], d);
    expect(out[0]).toBe(other);
    expect(out[1]!.cmsSend).toEqual({ reportId: 'rep-9', connectionId: 'c-wp', connectionLabel: 'WordPress', label: 'Send to WordPress as a draft', draftHeld: false });
    // the card keeps its own button ("I published it") beside the CMS one
    expect(out[1]!.action).toEqual(publishRec('crm uae').action);
  });

  it('says when a draft is already there, and offers nothing for a page live in the CMS or without a report', async () => {
    const d = deps({ connections: [conn()], items: [item(), item({ id: 'i2', keyword: 'live page', remoteStatus: 'published' })] }, { 'erp uae': 'rep-1', 'live page': 'rep-2' });
    const out = await annotateRecommendationsCms('o', 's', [publishRec('erp uae'), publishRec('live page'), publishRec('no report')], d);
    expect(out[0]!.cmsSend).toMatchObject({ draftHeld: true, reportId: 'rep-1' });
    expect(out[1]!.cmsSend).toBeUndefined();
    expect(out[2]!.cmsSend).toBeUndefined();
  });

  it('reads nothing when there is no publish card, and gives the list back as it was without a connection or on a failure', async () => {
    const d = deps({ connections: [conn()], items: [] });
    expect(await annotateRecommendationsCms('o', 's', [other], d)).toEqual([other]);
    expect(d.state).not.toHaveBeenCalled();
    const none = deps({ connections: [], items: [] }, { 'crm uae': 'rep-9' });
    expect((await annotateRecommendationsCms('o', 's', [publishRec('crm uae')], none))[0]!.cmsSend).toBeUndefined();
    expect(none.reportFor).not.toHaveBeenCalled();
    const broken = { state: vi.fn(async () => Promise.reject(new Error('db down'))), reportFor: vi.fn() };
    expect(await annotateRecommendationsCms('o', 's', [publishRec('crm uae')], broken)).toEqual([publishRec('crm uae')]);
  });
});
