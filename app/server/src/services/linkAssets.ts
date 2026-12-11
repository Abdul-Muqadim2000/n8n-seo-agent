// R3-P6 (backlinks round 3, items 6 and 8): the website's link assets (seo_data_reports): read, approve / dismiss / reopen, the address
// the owner published it at, and the approved data report sent to their CMS as a draft. The engine writes the drafts; the app writes only
// the person's decision (status, approved_at / approved_by, published_url, cms_json). Nothing is published or sent from here.
import {
  dataReportCmsPage,
  linkAssetCan,
  linkAssetsData,
  linkAssetUrlOnSite,
  linkAssetView,
  n8nSiteId,
  type DataReportRow,
  type LinkAssetAction,
  type LinkAssetsData,
  type LinkAssetView,
} from '@seo/shared';
import type { SiteRow } from '../db/schema';
import type { SiteAccess } from '../auth/access';
import { config } from '../config';
import { badRequest, HttpError, notFound } from '../lib/errors';
import { siteRows, updateRows } from '../n8n/client';
import { pushAssetDraft, type AssetDraftResult } from './cms/service';

type Log = Parameters<typeof pushAssetDraft>[4];

export async function linkAssets(site: SiteRow): Promise<LinkAssetsData> {
  return linkAssetsData(await siteRows<DataReportRow>('dataReports', site.domain, { fresh: false }));
}

async function assetRow(site: SiteRow, key: string): Promise<DataReportRow> {
  const sid = n8nSiteId(site.domain);
  // the key is site:kind:month, so a key of another website never matches this one's rows (and is refused before any read)
  if (!key.startsWith(`${sid}:`)) throw notFound('This link asset is not on this website.');
  const rows = await siteRows<DataReportRow>('dataReports', site.domain, { extra: [{ columnName: 'key', condition: 'eq', value: key }], fresh: true });
  const row = rows.find((r) => String(r.key) === key && String(r.site_id) === sid);
  if (!row) throw notFound('This link asset is not on this website.');
  return row;
}
const write = (key: string, data: Record<string, unknown>) => updateRows('dataReports', [{ columnName: 'key', condition: 'eq', value: key }], { ...data, updated_at: new Date().toISOString() });

export async function linkAssetAct(site: SiteRow, who: string, a: LinkAssetAction): Promise<LinkAssetView> {
  const row = await assetRow(site, a.key);
  const v = linkAssetView(row); const can = linkAssetCan(v);
  if (a.action === 'approve') {
    if (!can.approve) throw new HttpError(409, v.status === 'approved' || v.status === 'published' ? 'This is approved already.' : 'There is no draft to approve this month.', 'not_open');
    if (can.approveNeedsConfirm && !a.confirmReviewed) throw new HttpError(409, `This draft is held: ${v.reason || 'it needs a look first'} Tick "I read the reasons and checked the text" to approve it anyway.`, 'needs_review', undefined, { held: [v.reasonCode].filter(Boolean) });
    const data = { status: 'approved', approved_at: new Date().toISOString(), approved_by: who };
    await write(a.key, data);
    return linkAssetView({ ...row, ...data });
  }
  if (a.action === 'dismiss') {
    if (!can.dismiss) throw new HttpError(409, 'This cannot be dismissed now.', 'not_open');
    await write(a.key, { status: 'dismissed' });
    return linkAssetView({ ...row, status: 'dismissed' });
  }
  if (!can.reopen) throw new HttpError(409, 'Only a dismissed draft can be brought back.', 'not_dismissed');
  const back = row.approved_at ? 'approved' : String(row.reason_code || '') && row.gate_json && /"reasons":\[\{/.test(row.gate_json) ? 'needs_edit' : 'draft';
  await write(a.key, { status: back });
  return linkAssetView({ ...row, status: back });
}

/** the address the owner published it at (on the website itself): the report / tool is then offered in pitches (contract 10) */
export async function linkAssetPublished(site: SiteRow, key: string, url: string): Promise<LinkAssetView> {
  const row = await assetRow(site, key);
  const v = linkAssetView(row);
  if (!linkAssetCan(v).setPublishedUrl) throw new HttpError(409, 'Approve it first, then add the address where you published it.', 'not_approved');
  const u = url.trim();
  if (!linkAssetUrlOnSite(u, site.domain)) throw badRequest(`Use the full address of the page on ${site.domain}, starting with https://.`);
  await write(key, { published_url: u, status: 'published' });
  return linkAssetView({ ...row, published_url: u, status: 'published' });
}

/** the approved data report to the CMS as a draft (never live) */
export async function linkAssetCmsDraft(a: SiteAccess, key: string, connectionId: string, log?: Log): Promise<{ result: AssetDraftResult; asset: LinkAssetView }> {
  const row = await assetRow(a.site, key);
  const v = linkAssetView(row);
  if (v.kind !== 'data_report') throw badRequest('Only the data report is sent to your CMS. The free tool is built on your website.');
  if (!linkAssetCan(v).sendCmsDraft) throw new HttpError(409, v.status === 'published' ? 'This report is live already.' : 'Approve the report first.', 'not_approved');
  const page = dataReportCmsPage(v, a.site.domain);
  const appUrl = `${config.appUrl}/o/${a.org.id}/sites/${a.site.id}/links#data-report`;
  const result = await pushAssetDraft(a, connectionId, page, { key, remoteId: v.cms?.connectionId === connectionId ? v.cms.remoteId : '', appUrl }, log);
  if (!result.ok) return { result, asset: v };
  const cms = { connection_id: result.connectionId, connection_label: result.connectionLabel, remote_id: result.remoteId, remote_url: result.remoteUrl, status: result.status, sent_at: new Date().toISOString(), sent_by: a.user.name || a.user.email };
  await write(key, { cms_json: JSON.stringify(cms) });
  return { result, asset: linkAssetView({ ...row, cms_json: JSON.stringify(cms) }) };
}
