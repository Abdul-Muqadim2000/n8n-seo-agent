// B3 (launch gaps 2026-12-16): the competitors' linking sites as seo_competitor_links rows, exactly the table's columns (a Data Table upsert
// maps every input field), one item per row; nothing to save -> one skip item.
const COLS = __COMP_LINKS_COLS__;
const out = [];
for (const s of $('Comp Links').all().map(i => i.json)) for (const r of s.rows || []) out.push({ json: Object.fromEntries(COLS.map(c => [c, r[c] === undefined ? '' : r[c]])) });
return out.length ? out : [{ json: { skip: true } }];
