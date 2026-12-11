// R3-P6 (backlinks round 3, items 6 and 8): the stored link assets read as the review page shows them, the page as safe HTML for the CMS
// draft, what each status allows, and the table's columns equal the engine's (ladder_common.py DATA_REPORTS_COLS, when ../n8n is mounted).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA_REPORT_TABLE_COLUMNS, dataReportCmsPage, linkAssetCan, linkAssetMarkdownToHtml, linkAssetsData, linkAssetUrlOnSite, linkAssetView, type DataReportRow } from './link-assets';
import { OPPORTUNITY_LABEL } from './outreach';

const SID = 'site_techand-ai';
const ds = (id: string, o: Record<string, unknown> = {}) => ({ id, title: `Title ${id}`, chart: 'bar', unit: '%', n: 60, n_label: '60 answers to buyer questions', method: 'Answers between two dates.', enough: true,
  rows: [{ label: 'ChatGPT', key: 'chatgpt', value: 40, k: 8, n: 20, lo: 21.9, hi: 61.3 }, { label: 'Gemini', key: 'gemini', value: 10, k: 2, n: 20, lo: 2.8, hi: 30.1 }], ...o });
const row = (o: Partial<DataReportRow> = {}): Partial<DataReportRow> => ({
  key: `${SID}:data_report:2026-12`, site_id: SID, domain: 'techand.ai', kind: 'data_report', month: '2026-12', status: 'draft', reason_code: '', reason_text: '', title: 'How AI assistants answer buyer questions',
  datasets_json: JSON.stringify([ds('named_by_engine'), ds('themes', { enough: false }), ds('search_trend', { chart: 'line', unit: 'count', rows: [{ label: '2026-11-01', key: '2026-11-01', value: 300 }, { label: '2026-11-08', key: '2026-11-08', value: 340 }], change: 13.3 })]),
  figures_json: JSON.stringify([{ id: 'F1', value: '23%', says: 'share of all 60 answers that named you', n: 60, dataset: 'named_by_engine' }]),
  method_text: 'Method. Data from 2026-11-10 to 2026-12-10. Other providers are not named.', page_md: '## What we found\n\nIn all, 60 answers were read.\n\n- one\n- two\n',
  press_summary: 'A new reading of AI answers found that 23% of answers named the business.',
  pitches_json: JSON.stringify([{ figure: 'F1', value: '23%', says: 'share of all 60 answers', hook: 'Only 23% of AI answers named a local partner.', for: ['itp.net'] }]),
  prospects_json: JSON.stringify([{ domain: 'itp.net', page_url: 'https://www.itp.net/tech', page_title: 'Tech news', from_type: 'press' }]),
  tool_json: '', gate_json: '{"reasons":[],"used":["F1"]}', run_id: '1', created_at: '2026-12-11T08:00:00.000Z', updated_at: '2026-12-11T08:00:00.000Z', approved_at: '', approved_by: '', published_url: '', cms_json: '', ...o });
const toolRow = (o: Partial<DataReportRow> = {}) => row({ key: `${SID}:tool_plan:2026-12`, kind: 'tool_plan', title: 'Dynamics 365 cost estimator', datasets_json: '[]', figures_json: '[]', pitches_json: '[]', page_md: '', press_summary: '',
  tool_json: JSON.stringify({ keyword: 'dynamics 365 implementation cost', volume: 320, fit: 0.8, service: 'ERP', intent: 'cost', others: [{ keyword: 'erp pricing calculator', volume: 500 }],
    pages: [{ url: 'https://example-erp-guide.com/dynamics-365-cost-calculator', pos: 4, tool_like: true }], linkers: [{ domain: 'smeadvisor.ae', url: 'https://smeadvisor.ae/tools', title: 'Useful tools', links_to: 'https://example-erp-guide.com/x', via: 'links to a ranking page', rank: 300 }],
    cost: { dfs_requests: 3, dfs_usd_cap: 0.0618, dfs_usd: 0.0412 }, links_note: '', tool_name: 'Dynamics 365 cost estimator', h1: 'Estimate your cost', intro: 'A rough range.', outline: ['What it covers', 'Inputs', 'How it works'],
    inputs: [{ name: 'Hours', help: 'Your estimate' }], assumptions: [{ name: 'Hourly rate', bracket: '[your hourly rate in AED]' }], code_html: '<html><body>[your hourly rate in AED]</body></html>' }), ...o });

describe('link assets (R3-P6)', () => {
  it('reads a stored data report: only datasets with enough data, figures, pitches with their sites, prospects, the status label', () => {
    const v = linkAssetView(row());
    expect(v.kind).toBe('data_report');
    expect(v.monthLabel).toBe('December 2026');
    expect(v.statusLabel).toBe('Ready for your review');
    expect(v.datasets.map((d) => d.id)).toEqual(['named_by_engine', 'search_trend']);
    expect(v.datasets[0]!.rows[0]).toMatchObject({ label: 'ChatGPT', value: 40, k: 8, n: 20, lo: 21.9, hi: 61.3 });
    expect(v.datasets[1]!.change).toBe(13.3);
    expect(v.pitches[0]).toMatchObject({ figure: 'F1', value: '23%', for: ['itp.net'] });
    expect(v.prospects[0]).toMatchObject({ domain: 'itp.net', fromType: 'press' });
    expect(v.tool).toBeNull();
  });
  it('reads a tool plan: the search, monthly searches, outline, the bracketed assumption, linkers, the cost', () => {
    const v = linkAssetView(toolRow());
    expect(v.tool).toMatchObject({ keyword: 'dynamics 365 implementation cost', volume: 320, outline: ['What it covers', 'Inputs', 'How it works'], cost: { requests: 3, capUsd: 0.0618, spentUsd: 0.0412 } });
    expect(v.tool!.assumptions[0]!.bracket).toBe('[your hourly rate in AED]');
    expect(v.tool!.linkers[0]).toMatchObject({ domain: 'smeadvisor.ae', via: 'links to a ranking page' });
  });
  it('broken JSON never throws and an unknown status reads as a draft', () => {
    const v = linkAssetView(row({ datasets_json: '{nope', pitches_json: 'x', status: 'weird' }));
    expect(v.datasets).toEqual([]); expect(v.pitches).toEqual([]); expect(v.status).toBe('draft');
  });
  it('the newest report and tool plan, earlier months in history', () => {
    const d = linkAssetsData([row({ key: `${SID}:data_report:2026-11`, month: '2026-11', status: 'published', published_url: 'https://techand.ai/r' }), row(), toolRow()]);
    expect(d.report!.month).toBe('2026-12'); expect(d.tool!.kind).toBe('tool_plan');
    expect(d.history).toEqual([expect.objectContaining({ month: '2026-11', status: 'published', publishedUrl: 'https://techand.ai/r' })]);
  });
  it('the Markdown subset is escaped first: no raw HTML, script or link markup ever comes out', () => {
    const h = linkAssetMarkdownToHtml('## Head\n\nText with <script>alert(1)</script> and **bold**.\n\n- a\n- b\n\n[x](javascript:alert(1)) <img src=x onerror=1>');
    expect(h).toContain('<h2>Head</h2>'); expect(h).toContain('<strong>bold</strong>'); expect(h).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(h).not.toMatch(/<script|<img|<a /); expect(h).toContain('&lt;script&gt;');
  });
  it('the CMS draft page: the text, every dataset as a table, the method, a slug, never an update of a live page', () => {
    const p = dataReportCmsPage(linkAssetView(row()), 'techand.ai', new Date('2026-12-11T00:00:00Z'));
    expect(p.slug).toBe('how-ai-assistants-answer-buyer-questions');
    expect(p.html).toContain('<h2>What we found</h2>'); expect(p.html).toContain('<table>'); expect(p.html).toContain('Other providers are not named');
    expect(p.metaDescription.length).toBeLessThanOrEqual(155); expect(p.update).toBeNull(); expect(p.updated).toBe('2026-12-11');
  });
  it('what each status allows', () => {
    expect(linkAssetCan({ status: 'draft', kind: 'data_report' })).toMatchObject({ approve: true, approveNeedsConfirm: false, sendCmsDraft: false, pitch: false });
    expect(linkAssetCan({ status: 'needs_edit', kind: 'data_report' })).toMatchObject({ approve: true, approveNeedsConfirm: true });
    expect(linkAssetCan({ status: 'approved', kind: 'data_report' })).toMatchObject({ approve: false, sendCmsDraft: true, setPublishedUrl: true });
    expect(linkAssetCan({ status: 'approved', kind: 'tool_plan' }).sendCmsDraft).toBe(false);
    expect(linkAssetCan({ status: 'published', kind: 'data_report' }).pitch).toBe(true);
    expect(linkAssetCan({ status: 'skipped', kind: 'data_report' })).toMatchObject({ approve: false, dismiss: false });
  });
  it('a published address must be on the website', () => {
    expect(linkAssetUrlOnSite('https://www.techand.ai/report', 'techand.ai')).toBe(true);
    expect(linkAssetUrlOnSite('https://blog.techand.ai/r', 'techand.ai')).toBe(true);
    expect(linkAssetUrlOnSite('https://techand.ai.evil.com/r', 'techand.ai')).toBe(false);
    expect(linkAssetUrlOnSite('techand.ai/r', 'techand.ai')).toBe(false);
  });
  it('contract 10: the two new pitch types have customer labels', () => {
    expect(OPPORTUNITY_LABEL.data_report).toBe('Your data report');
    expect(OPPORTUNITY_LABEL.tool).toBe('Your free tool');
  });
});

const LC = join(__dirname, '../../../n8n/seo-agent/ladder_common.py');
describe.skipIf(!existsSync(LC))('seo_data_reports columns', () => {
  it('equal ladder_common.py DATA_REPORTS_COLS, in order', () => {
    const src = readFileSync(LC, 'utf8');
    const m = src.match(/DATA_REPORTS_COLS\s*=\s*\[([\s\S]*?)\]\n/);
    expect(m).toBeTruthy();
    const cols = [...m![1]!.matchAll(/\('([a-z_]+)',/g)].map((x) => x[1]);
    expect(cols).toEqual([...DATA_REPORT_TABLE_COLUMNS]);
  });
});
