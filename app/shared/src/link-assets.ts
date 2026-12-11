// R3-P6 (backlinks round 3, items 6 and 8): link assets, the two things a website can earn links with once a month, written by the engine's
// Link Assets workflow into seo_data_reports (ladder_common.py DATA_REPORTS_COLS) and reviewed here:
//   * the DATA REPORT: about five datasets from the site's own records (AI answers, Search Console), each with its sample size and method,
//     a page draft and a press summary whose numbers come only from those datasets, and pitch lines that each quote one number;
//   * the FREE TOOL PLAN: one search with tool intent, its monthly searches, a page outline, a one-file calculator draft whose every rate is a
//     [bracketed] value the owner fills, and the pages likely to link to it.
// Nothing here is published or sent: a person approves, then sends the report to their CMS as a draft, or builds the tool themselves.
import { z } from 'zod';
import type { CmsPage } from './cms';
import type { DtRow } from './tables';

/** seo_data_reports exactly as the engine writes it (JSON columns are strings) */
export interface DataReportRow extends DtRow {
  key: string; site_id: string; domain: string; kind: string; month: string; status: string; reason_code: string; reason_text: string; title: string;
  datasets_json: string; figures_json: string; method_text: string; page_md: string; press_summary: string; pitches_json: string; prospects_json: string;
  tool_json: string; gate_json: string; run_id: string; created_at: string; updated_at: string; approved_at: string; approved_by: string; published_url: string; cms_json: string;
}
export const DATA_REPORT_TABLE_COLUMNS = ['key', 'site_id', 'domain', 'kind', 'month', 'status', 'reason_code', 'reason_text', 'title', 'datasets_json', 'figures_json', 'method_text', 'page_md',
  'press_summary', 'pitches_json', 'prospects_json', 'tool_json', 'gate_json', 'run_id', 'created_at', 'updated_at', 'approved_at', 'approved_by', 'published_url', 'cms_json'] as const;

export type LinkAssetKind = 'data_report' | 'tool_plan';
export const LINK_ASSET_STATUSES = ['draft', 'needs_edit', 'approved', 'published', 'dismissed', 'skipped', 'failed'] as const;
export type LinkAssetStatus = (typeof LINK_ASSET_STATUSES)[number];
export const LINK_ASSET_STATUS_LABEL: Record<LinkAssetStatus, string> = {
  draft: 'Ready for your review', needs_edit: 'Needs a look first', approved: 'Approved', published: 'Live on your website', dismissed: 'Dismissed', skipped: 'Skipped this month', failed: 'Could not be written',
};

export interface LinkAssetDatasetRow { label: string; key: string; value: number; k?: number; n?: number; lo?: number; hi?: number; clicks?: number }
export interface LinkAssetDataset {
  id: string; title: string; chart: 'bar' | 'share' | 'line'; unit: '%' | 'count'; n: number; nLabel: string; method: string; enough: boolean;
  rows: LinkAssetDatasetRow[]; change: number | null;
}
export interface LinkAssetFigure { id: string; value: string; says: string; n: number; dataset: string }
export interface LinkAssetPitch { figure: string; value: string; says: string; hook: string; for: string[] }
export interface LinkAssetProspect { domain: string; pageUrl: string; pageTitle: string; fromType: string }
export interface ToolLinker { domain: string; url: string; title: string; via: string; linksTo: string }
export interface ToolPlan {
  keyword: string; volume: number; fit: number; service: string; intent: string; others: { keyword: string; volume: number }[];
  pages: { url: string; pos: number; toolLike: boolean }[]; linkers: ToolLinker[]; linksNote: string;
  cost: { requests: number; capUsd: number; spentUsd: number };
  toolName: string; h1: string; intro: string; outline: string[]; inputs: { name: string; help: string }[]; assumptions: { name: string; bracket: string }[]; codeHtml: string;
}
export interface LinkAssetCms { connectionId: string; connectionLabel: string; remoteId: string; remoteUrl: string; status: string; sentAt: string; sentBy: string }
export interface LinkAssetView {
  key: string; kind: LinkAssetKind; month: string; monthLabel: string; status: LinkAssetStatus; statusLabel: string;
  /** the plain reasons a draft is held, or why the month was skipped */
  reasonCode: string; reason: string; title: string;
  datasets: LinkAssetDataset[]; figures: LinkAssetFigure[]; method: string; pageMd: string; pressSummary: string; pitches: LinkAssetPitch[]; prospects: LinkAssetProspect[];
  tool: ToolPlan | null; approvedAt: string; approvedBy: string; publishedUrl: string; cms: LinkAssetCms | null; updatedAt: string;
}
export interface LinkAssetsData {
  /** the newest data report and tool plan (any status) */
  report: LinkAssetView | null;
  tool: LinkAssetView | null;
  /** earlier months, newest first (title, status, address) */
  history: Pick<LinkAssetView, 'key' | 'kind' | 'month' | 'monthLabel' | 'status' | 'statusLabel' | 'title' | 'publishedUrl'>[];
}

type P = Record<string, unknown>;
const s = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const n = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const obj = (v: unknown): P => (v && typeof v === 'object' && !Array.isArray(v) ? (v as P) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const json = (t: unknown, d: unknown): unknown => { if (t && typeof t === 'object') return t; try { const v = JSON.parse(String(t || '')); return v == null ? d : v; } catch { return d; } };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const linkAssetMonthLabel = (m: string): string => { const [y, mm] = String(m).split('-'); const name = MONTHS[n(mm) - 1]; return name && y ? `${name} ${y}` : String(m); };
const statusOf = (v: unknown): LinkAssetStatus => ((LINK_ASSET_STATUSES as readonly string[]).includes(s(v)) ? (s(v) as LinkAssetStatus) : 'draft');

function datasetOf(v: unknown): LinkAssetDataset | null {
  const d = obj(v); if (!s(d.id)) return null;
  const chart = s(d.chart) === 'line' ? 'line' : s(d.chart) === 'share' ? 'share' : 'bar';
  return { id: s(d.id), title: s(d.title), chart, unit: s(d.unit) === 'count' ? 'count' : '%', n: n(d.n), nLabel: s(d.n_label), method: s(d.method), enough: d.enough === true,
    rows: arr(d.rows).map((r) => { const o = obj(r); return { label: s(o.label), key: s(o.key), value: n(o.value), ...(o.k != null ? { k: n(o.k) } : {}), ...(o.n != null ? { n: n(o.n) } : {}), ...(o.lo != null ? { lo: n(o.lo) } : {}), ...(o.hi != null ? { hi: n(o.hi) } : {}), ...(o.clicks != null ? { clicks: n(o.clicks) } : {}) }; }).slice(0, 20),
    change: d.change == null ? null : n(d.change) };
}
function toolOf(v: unknown): ToolPlan | null {
  const t = obj(json(v, {})); if (!s(t.keyword)) return null;
  const cost = obj(t.cost);
  return {
    keyword: s(t.keyword), volume: n(t.volume), fit: n(t.fit), service: s(t.service), intent: s(t.intent),
    others: arr(t.others).map((o) => ({ keyword: s(obj(o).keyword), volume: n(obj(o).volume) })).filter((o) => o.keyword).slice(0, 5),
    pages: arr(t.pages).map((p) => ({ url: s(obj(p).url), pos: n(obj(p).pos), toolLike: obj(p).tool_like === true })).filter((p) => p.url).slice(0, 3),
    linkers: arr(t.linkers).map((l) => { const o = obj(l); return { domain: s(o.domain), url: s(o.url), title: s(o.title), via: s(o.via), linksTo: s(o.links_to) }; }).filter((l) => l.domain).slice(0, 30),
    linksNote: s(t.links_note), cost: { requests: n(cost.dfs_requests), capUsd: n(cost.dfs_usd_cap), spentUsd: n(cost.dfs_usd) },
    toolName: s(t.tool_name), h1: s(t.h1), intro: s(t.intro), outline: arr(t.outline).map((x) => (typeof x === 'string' ? x : s(obj(x).title) || s(obj(x).heading))).filter(Boolean).slice(0, 12),
    inputs: arr(t.inputs).map((x) => ({ name: s(obj(x).name), help: s(obj(x).help) })).filter((x) => x.name).slice(0, 12),
    assumptions: arr(t.assumptions).map((x) => ({ name: s(obj(x).name), bracket: s(obj(x).bracket) })).filter((x) => x.bracket).slice(0, 12),
    codeHtml: s(t.code_html).slice(0, 60000),
  };
}
/** One stored row -> what the review page shows. */
export function linkAssetView(r: Partial<DataReportRow>): LinkAssetView {
  const kind: LinkAssetKind = s(r.kind) === 'tool_plan' ? 'tool_plan' : 'data_report';
  const status = statusOf(r.status);
  const cms = obj(json(r.cms_json, {}));
  return {
    key: s(r.key), kind, month: s(r.month), monthLabel: linkAssetMonthLabel(s(r.month)), status, statusLabel: LINK_ASSET_STATUS_LABEL[status],
    reasonCode: s(r.reason_code), reason: s(r.reason_text), title: s(r.title),
    datasets: arr(json(r.datasets_json, [])).map(datasetOf).filter((d): d is LinkAssetDataset => !!d && d.enough),
    figures: arr(json(r.figures_json, [])).map((f) => { const o = obj(f); return { id: s(o.id), value: s(o.value), says: s(o.says), n: n(o.n), dataset: s(o.dataset) }; }).filter((f) => f.id),
    method: s(r.method_text), pageMd: s(r.page_md), pressSummary: s(r.press_summary),
    pitches: arr(json(r.pitches_json, [])).map((p) => { const o = obj(p); return { figure: s(o.figure), value: s(o.value), says: s(o.says), hook: s(o.hook), for: arr(o.for).map(s).filter(Boolean) }; }).filter((p) => p.figure && p.hook),
    prospects: arr(json(r.prospects_json, [])).map((p) => { const o = obj(p); return { domain: s(o.domain), pageUrl: s(o.page_url), pageTitle: s(o.page_title), fromType: s(o.from_type) }; }).filter((p) => p.domain),
    tool: kind === 'tool_plan' ? toolOf(r.tool_json) : null,
    approvedAt: s(r.approved_at), approvedBy: s(r.approved_by), publishedUrl: s(r.published_url),
    cms: s(cms.remote_id) || s(cms.connection_id) ? { connectionId: s(cms.connection_id), connectionLabel: s(cms.connection_label), remoteId: s(cms.remote_id), remoteUrl: s(cms.remote_url), status: s(cms.status), sentAt: s(cms.sent_at), sentBy: s(cms.sent_by) } : null,
    updatedAt: s(r.updated_at) || s(r.updatedAt),
  };
}
/** All of a website's rows -> the newest report and tool plan, and the months before. */
export function linkAssetsData(rows: readonly Partial<DataReportRow>[]): LinkAssetsData {
  const views = rows.map(linkAssetView).filter((v) => v.key && /^\d{4}-\d{2}$/.test(v.month)).sort((a, b) => (a.month === b.month ? (a.updatedAt < b.updatedAt ? 1 : -1) : a.month < b.month ? 1 : -1));
  const report = views.find((v) => v.kind === 'data_report') ?? null, tool = views.find((v) => v.kind === 'tool_plan') ?? null;
  const history = views.filter((v) => v !== report && v !== tool).slice(0, 12).map(({ key, kind, month, monthLabel, status, statusLabel, title, publishedUrl }) => ({ key, kind, month, monthLabel, status, statusLabel, title, publishedUrl }));
  return { report, tool, history };
}

// ---- the page as HTML (for the CMS draft and the preview): a small, safe Markdown subset; every character escaped first ----
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const inline = (t: string) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
/** ## / ### headings, "-" bullets, paragraphs, **bold** and *italic*; links, images and raw HTML are text (escaped), never markup. */
export function linkAssetMarkdownToHtml(md: string): string {
  const out: string[] = []; let para: string[] = []; let list: string[] = [];
  const flush = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; if (list.length) out.push(`<ul>${list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); list = []; };
  for (const raw of String(md || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const h = line.match(/^(#{1,4})\s+(.+)$/);
    if (!line) { flush(); continue; }
    if (h) { flush(); const lv = Math.min(4, Math.max(2, h[1]!.length)); out.push(`<h${lv}>${inline(h[2]!)}</h${lv}>`); continue; }
    const b = line.match(/^[-*]\s+(.+)$/);
    if (b) { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } list.push(b[1]!); continue; }
    if (list.length) flush();
    para.push(line);
  }
  flush();
  return out.join('\n');
}
const fmtValue = (d: LinkAssetDataset, v: number) => (d.unit === '%' ? `${v}%` : String(Math.round(v)));
/** each dataset as a plain table (the CMS draft carries the numbers; the charts are added on the website by the owner) */
export function linkAssetDatasetHtml(d: LinkAssetDataset): string {
  const head = d.chart === 'line' ? ['Reading', 'Impressions'] : ['', d.unit === '%' ? 'Share' : 'Count'];
  const rows = d.rows.map((r) => `<tr><td>${esc(r.label)}</td><td>${esc(fmtValue(d, r.value))}${r.n != null && d.chart !== 'line' ? ` <small>(${esc(String(r.k ?? ''))}${r.k != null ? ' of ' : ''}${esc(String(r.n))})</small>` : ''}</td></tr>`).join('');
  return `<figure><figcaption><strong>${esc(d.title)}</strong> (${esc(d.nLabel)})</figcaption><table><thead><tr><th>${esc(head[0]!)}</th><th>${esc(head[1]!)}</th></tr></thead><tbody>${rows}</tbody></table></figure>`;
}
const slug = (v: string) => v.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
/** The approved data report as the one package every CMS connector sends (as a DRAFT only: the route never sends it live). */
export function dataReportCmsPage(v: LinkAssetView, domain: string, today = new Date()): CmsPage {
  const title = v.title || `What AI answers say, ${v.monthLabel}`;
  const html = [linkAssetMarkdownToHtml(v.pageMd), ...v.datasets.map(linkAssetDatasetHtml), `<p><small>${esc(v.method)}</small></p>`].join('\n');
  const desc = v.pressSummary.replace(/\s+/g, ' ').trim();
  return {
    title, h1: title, seoTitle: title.slice(0, 60), slug: slug(title) || `data-report-${v.month}`, metaDescription: desc.length > 155 ? desc.slice(0, 152).replace(/\s+\S*$/, '') + '.' : desc,
    excerpt: desc.slice(0, 300), html, markdown: `${v.pageMd}\n\n${v.method}`, keyword: '', schema: [], images: [], author: '', updated: today.toISOString().slice(0, 10),
    suggestedUrl: `/${slug(title) || `data-report-${v.month}`}`, domain, ladder: null, update: null,
  };
}

/** a published address must be on the website itself (www or not) */
export function linkAssetUrlOnSite(url: string, domain: string): boolean {
  const m = String(url || '').trim().match(/^https?:\/\/([^/?#:]+)(?::\d+)?(\/[^\s]*)?$/i); if (!m) return false;
  const h = m[1]!.toLowerCase().replace(/^www\./, ''); const d = String(domain || '').toLowerCase().replace(/^www\./, '');
  return h === d || h.endsWith(`.${d}`);
}

// ---- the actions ----
export const linkAssetActionSchema = z.object({
  key: z.string().min(3).max(200),
  action: z.enum(['approve', 'dismiss', 'reopen']),
  /** a draft held with reasons is approved only when the person says they read them */
  confirmReviewed: z.boolean().optional(),
});
export type LinkAssetAction = z.infer<typeof linkAssetActionSchema>;
export const linkAssetPublishedSchema = z.object({ key: z.string().min(3).max(200), url: z.string().trim().min(8).max(500) });
export const linkAssetCmsDraftSchema = z.object({ key: z.string().min(3).max(200), connectionId: z.string().uuid() });

/** what each status allows (one rule for the route and the buttons) */
export function linkAssetCan(v: Pick<LinkAssetView, 'status' | 'kind'>) {
  const open = v.status === 'draft' || v.status === 'needs_edit';
  return {
    approve: open,
    approveNeedsConfirm: v.status === 'needs_edit',
    dismiss: open || v.status === 'approved',
    reopen: v.status === 'dismissed',
    sendCmsDraft: v.kind === 'data_report' && v.status === 'approved',
    setPublishedUrl: v.status === 'approved' || v.status === 'published',
    pitch: v.status === 'published',
  };
}
