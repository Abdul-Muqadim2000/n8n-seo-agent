// Callback payload per site for API callers: the report data plus the PDF (bytes read from n8n's binary store); heavy internals dropped.
const items = $input.all(); const out = [];
// rank protection (2026-12-15, docs/rank-protect-2026-12-15/CONTRACTS.md C6.5, package E3): a site whose rank protection is `on` gets
// rank_protect: { changed, open_decisions, incident } (the app reads its cards after this callback); shadow, off and an unread RP State: no key at all
const rpRows = (() => { try { return $('RP State').all().map(x => x.json).filter(r => r && r.rp && r.visible && r.site_id); } catch (e) { return []; } })();
for (let i = 0; i < items.length; i++) {
  const it = items[i]; const d = it.json || {}; const bin = it.binary || {};
  let pdf = null;
  if (bin.pdf) { try { const buf = await this.helpers.getBinaryDataBuffer(i, 'pdf'); if (buf && buf.length) pdf = { data: buf.toString('base64'), fileName: bin.pdf.fileName || d.pdf_file_name, mimeType: 'application/pdf' }; } catch (e) { if (bin.pdf.data && String(bin.pdf.data).length > 100) pdf = { data: bin.pdf.data, fileName: bin.pdf.fileName || d.pdf_file_name, mimeType: 'application/pdf' }; } }
  const { html, metrics_row, query_rows, site_row, form_url, api_url, service_account_email, ...rest } = d;
  const rp = rpRows.find(r => String(r.site_id) === String(d.site_id));
  out.push({ json: rp ? { ...rest, pdf, rank_protect: { changed: Number(rp.changed) || 0, open_decisions: Number(rp.open_decisions) || 0, incident: String(rp.incident || '') } } : { ...rest, pdf } });
}
return out;
