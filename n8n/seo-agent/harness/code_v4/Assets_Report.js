// R3-P6: what this run wrote, one line per website and kind (the app reads the rows themselves).
const a = (() => { try { return $('Assets Rows').first().json || {}; } catch (e) { return {}; } })();
return [{ json: { summary: a.summary || [], rows: (a.report_rows || []).length } }];
