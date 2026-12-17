// ---- shared by the monitors (AI Visibility Tracker, Backlink Monitor, Audit Scheduler; inlined by the build): which sites, with which settings ----
// Sites = the Data Table seo_sites ("Track my site") + every domain with a keyword ladder; settings per site from seo_monitors (defaults: everything on).
// On demand (Manual Run with { domain | site_id }) one site runs even when its weekly / monthly monitor is off; an untracked domain is checked ad hoc
// with the trigger's country, e-mail and callback.
// 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.5 / §14.2): a THIRD kind of run, `trigger: 'cycle'` — the Cycle Dispatcher starting one job of one
// website's weekly cycle. It names one site like an on-demand run, but it has the SCHEDULED semantics: `on_demand` is false, a job the site
// switched off and a paused site are honoured (nothing runs, and the plan says why), an untracked domain is never checked ad hoc, and the
// monthly extras come only from the `monthly` the dispatcher passes (cycle.monthly), never from the UTC calendar. `cycle` travels with the
// result so every plan can carry it on.
// ---- 2026-10-19 (SCHEDULING_KEYWORDS_PLAN.md §4.4 / §4.5 / §4.8): the website's own calendar ----
// With one Monday for everyone, a month or a day was the engine's UTC month or day and that rarely mattered. With a 7-day cycle per website
// (started the day it set up, at 06:00 in ITS time zone), a run after 20:00 New York on the last day of a month is already "next month" in
// UTC, and a site in Dubai has its Wednesday while New York still has Tuesday. This kit is the one place that answers, for a website:
//   * which local day / month it is (dayKey / monthKey / weekday), in the website's time zone (`seo_cycles.tz`, else the engine zone);
//   * what its cycle weekday is (`seo_cycles.cycle_weekday`, 0 = Sunday … 6 = Saturday) and how to say it ("every Wednesday" / "each week");
//   * what a cycle run is: `trigger: 'cycle'` on a Manual Run (the Cycle Dispatcher's payload, plan §14.2) -> cycleOf(trigger);
//   * how a weekly report is dated: by its cycle ("Week of Wed 15 Oct"), never by "Monday".
// Pure: Intl only, no clock unless one is passed, no table access (the caller hands it the seo_cycles rows). ENGINE_TZ is written in at build
// time from GENERIC_TIMEZONE (America/New_York when unset, the same default n8n/compose.yml and the catch-up use).
const ST = (() => {
  const ENGINE_TZ = 'America/New_York';
  const S = (v) => String(v == null ? '' : v).trim();
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const okTz = (tz) => { const z = S(tz); if (!z || /^__/.test(z)) return false; try { new Intl.DateTimeFormat('en-US', { timeZone: z }).format(0); return true; } catch (e) { return false; } };
  const engineTz = () => okTz(ENGINE_TZ) ? ENGINE_TZ : 'America/New_York';
  /** the zone to use: the given one when it is a real IANA zone, else the engine's */
  const zone = (tz) => okTz(tz) ? S(tz) : engineTz();
  const msOf = (t) => { if (t instanceof Date) return t.getTime(); if (typeof t === 'number' && Number.isFinite(t)) return t; const v = Date.parse(S(t)); return Number.isFinite(v) ? v : NaN; };
  const normD = (x) => S(x).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
  /** the wall-clock parts of instant `t` in zone `tz`: { date: 'YYYY-MM-DD', month: 'YYYY-MM', weekday: 0-6, hour, minute } */
  const parts = (t, tz) => {
    const ms = t === undefined || t === null || t === '' ? Date.now() : msOf(t);
    if (!Number.isFinite(ms)) return null;
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone(tz), year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const p = {}; for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
    const date = p.year + '-' + p.month + '-' + p.day;
    return { date, month: date.slice(0, 7), weekday: SHORT.indexOf(p.weekday), hour: Number(p.hour) % 24, minute: Number(p.minute) };
  };
  const dayKey = (t, tz) => { const p = parts(t, tz); return p ? p.date : ''; };
  const monthKey = (t, tz) => { const p = parts(t, tz); return p ? p.month : ''; };
  const weekday = (t, tz) => { const p = parts(t, tz); return p ? p.weekday : -1; };
  /** the weekday of a calendar date 'YYYY-MM-DD' (the date itself, no zone involved) */
  const weekdayOfDate = (date) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(S(date)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : -1; };
  // ---- the website's cycle row (seo_cycles) ----
  const cycleRow = (rows, site) => {
    const s = site || {}, sid = S(s.site_id), dom = normD(s.domain);
    return (rows || []).find(r => r && typeof r === 'object' && !r.error && ((sid && S(r.site_id) === sid) || (dom && normD(r.domain) === dom))) || null;
  };
  const tzOf = (rows, site) => { const r = cycleRow(rows, site); return zone(r && r.tz); };
  /** the website's cycle weekday (0-6) or null when it has no cycle row (or the row carries none) */
  const cycleWeekday = (rows, site) => {
    const r = cycleRow(rows, site); if (!r || r.cycle_weekday === '' || r.cycle_weekday == null) return null;
    const w = Number(r.cycle_weekday); return Number.isInteger(w) && w >= 0 && w <= 6 ? w : null;
  };
  // ---- words ----
  const dayName = (wd) => (Number.isInteger(wd) && wd >= 0 && wd <= 6) ? DAYS[wd] : '';
  /** "every Wednesday" when the website's day is known, else "each week" */
  const everyText = (wd) => dayName(wd) ? 'every ' + dayName(wd) : 'each week';
  /** "on Wednesday" / "next week" */
  const onText = (wd) => dayName(wd) ? 'on ' + dayName(wd) : 'next week';
  /** 'YYYY-MM-DD' -> "Week of Wed 15 Oct" */
  const weekOf = (date) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(S(date)); if (!m) return ''; return 'Week of ' + SHORT[weekdayOfDate(date)] + ' ' + Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1]; };
  // ---- a cycle run (plan §14.2): { trigger: 'cycle', domain, site_id, cycle_key: 'cyc:<site_id>:<YYYY-MM-DD>', job, monthly, scheduled_for, request_id, light? } ----
  const yes = (v) => v === true || /^(true|1|yes|on)$/i.test(S(v));
  const keyDate = (key) => { const m = /:(\d{4}-\d{2}-\d{2})$/.exec(S(key)); return m ? m[1] : ''; };
  const cycleOf = (trigger) => {
    const t = trigger || {};
    if (S(t.trigger) !== 'cycle') return null;
    const key = S(t.cycle_key), date = keyDate(key);
    return { key, date, job: S(t.job), monthly: yes(t.monthly), light: t.light === undefined || t.light === null || t.light === '' ? null : yes(t.light),
      scheduled_for: S(t.scheduled_for), request_id: S(t.request_id), tz: okTz(t.tz) ? S(t.tz) : '', preview: yes(t.preview), label: date ? weekOf(date) : '' };
  };
  /** the fields a cycle run's callback carries (plan §14.2), or {} for any other run */
  const callbackFields = (cyc) => cyc && cyc.key ? { trigger: 'cycle', cycle_key: cyc.key, cycle_date: cyc.date, cycle_week: cyc.label, cycle_job: cyc.job } : {};
  return { ENGINE_TZ, okTz, zone, engineTz, parts, dayKey, monthKey, weekday, weekdayOfDate, cycleRow, tzOf, cycleWeekday, dayName, everyText, onText, weekOf, keyDate, cycleOf, callbackFields, DAYS };
})();
// AIR (2026-11-06, docs/ai-ranking-2026-11-05/CONTRACTS.md §4, package P4): the AI-ranking flags kit (AIRF) comes with this file, so every node that
// inlines it reads `s.settings.rank` the one way. A node that inlines this file must NOT add the AIRF marker again (one const AIRF).
// ---- AIRF: the AI-ranking algorithm's settings, kill switch, ids and shared vocabulary (inlined by build_monitors.py through its marker) ----
// AIR (2026-11-06, docs/ai-ranking-2026-11-05/DESIGN.md §4.1, frozen in CONTRACTS.md §2-§3). Written by W0 and FROZEN: the packages read it,
// none changes it (a change is a contract change: CONTRACTS.md first, then this file, then every caller). Pure: no node access, no clock, no
// network; n8n sandbox rules (no URL constructor, no Object.defineProperty / setPrototypeOf, no structuredClone).
// Every setting is OFF when empty: a site without the columns, or with them empty, runs exactly as before AIR.
const AIRF = (() => {
  const VERSION = 'air-flags-1';
  // air-2 (FX-B, 2026-11-06, for FX-A's counting changes: a t test across questions, control handling, one trial per action): rows of another rule are
  // never compared or learned from (ai_rank_wiring.py loads priors and runs of this rule only, and hides actions pre-registered under another one)
  const RULE_VERSION = 'air-2';   // the rule AIR's rows are written under (seo_ai_rank_* .rule_version); bump it when a counting rule changes
  const MODES = ['off', 'shadow', 'on'];
  const S = (v) => (v == null ? '' : String(v)).trim();
  const flag = (v) => v === true || /^(true|1|yes|on)$/i.test(S(v));
  const modeOf = (v) => { const m = S(v).toLowerCase(); return MODES.includes(m) ? m : 'off'; };
  const fanoutOf = (v) => { const n = Number(v); return S(v) === '' || !Number.isFinite(n) ? 0 : Math.min(50, Math.max(0, Math.round(n))); };
  // seo_monitors row -> s.settings.rank (package P4 puts it on every monitor site in _monitor_sites.js; P3 and P6 read it there)
  const settingsOf = (m) => { const r = m || {};
    return { mode: modeOf(r.ai_rank_mode), reserve: flag(r.ai_rank_reserve), fanout_n: fanoutOf(r.ai_rank_fanout_n), mentions: flag(r.ai_rank_mentions), brave: flag(r.ai_rank_brave) }; };
  // Site Admin `monitors` (package P4 calls it from Admin_Action.js / Monitor_Row_Admin.js): only the fields GIVEN are returned, normalised;
  // '' clears a field to null (= off); a bad value is an error message, never a silent default
  const COLS = ['ai_rank_mode', 'ai_rank_reserve', 'ai_rank_fanout_n', 'ai_rank_mentions', 'ai_rank_brave'];
  const validate = (given) => { const g = given || {}; const values = {}; const errors = [];
    for (const k of COLS) {
      if (!(k in g) || g[k] === undefined || g[k] === null) continue;
      const v = g[k];
      if (S(v) === '') { values[k] = null; continue; }
      if (k === 'ai_rank_mode') { const m = S(v).toLowerCase(); if (MODES.includes(m)) values[k] = m; else errors.push('ai_rank_mode must be off, shadow or on'); continue; }
      if (k === 'ai_rank_fanout_n') { const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= 50 && Math.round(n) === n) values[k] = n; else errors.push('ai_rank_fanout_n must be a whole number from 0 to 50'); continue; }
      if (v === true || v === false) { values[k] = v; continue; }
      if (/^(true|1|yes|on)$/i.test(S(v))) values[k] = true; else if (/^(false|0|no|off)$/i.test(S(v))) values[k] = false; else errors.push(k + ' must be true or false');
    }
    return { values, errors }; };
  // the global kill switch: seo_cache row key `air:kill`, value '1' (or true / on / yes) -> AIR skips every site, without a deploy
  const CACHE_KIND = 'air';
  const KILL_KEY = 'air:kill';
  const protectKey = (site_id) => 'air:protect:' + S(site_id);
  const mentionsKey = (site_id, ym) => 'air:mentions:' + S(site_id) + ':' + S(ym);
  const killed = (cacheRows) => (Array.isArray(cacheRows) ? cacheRows : []).some(r => r && S(r.key) === KILL_KEY && /^(1|true|on|yes)$/i.test(S(r.value)));
  // what a site in a mode may do (CONTRACTS.md §5): shadow computes and writes only the five AIR tables, pays nothing; on writes the sinks
  const runs = (rank, kill) => !kill && !!rank && (rank.mode === 'shadow' || rank.mode === 'on');
  const writesSinks = (rank, kill) => !kill && !!rank && rank.mode === 'on';
  const mayPay = (rank, kill) => writesSinks(rank, kill);
  // shared vocabulary (CONTRACTS.md §3.1)
  const ENGINES = ['chatgpt', 'gemini', 'ai_mode', 'ai_overview', 'perplexity', 'claude', 'copilot', 'chatgpt_api'];
  const EXCLUDED_ENGINES = ['gemini_api'];   // owner decision 9: never diagnosed or learned from until DataForSEO answers in writing
  const GROUP_OF = { ai_overview: 'google', ai_mode: 'google', gemini: 'google', chatgpt: 'chatgpt', chatgpt_api: 'chatgpt', perplexity: 'perplexity', copilot: 'copilot', claude: 'claude' };
  const GROUPS = ['google', 'chatgpt', 'perplexity', 'copilot', 'claude'];
  const STAGES = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5'];
  const STAGE_LABELS = ['unmeasured', ...STAGES];
  const ACTION_STATUSES = ['shadow', 'proposed', 'queued', 'in_progress', 'done', 'verified', 'not_happened', 'expired', 'refused'];
  const ARMS = ['treated', 'control'];
  const usable = (engine) => ENGINES.includes(S(engine).toLowerCase());
  // ids (one rule for every writer and reader)
  const hash = (s) => { let h = 2166136261 >>> 0; const t = String(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };   // FNV-1a, as AVX.hash
  const hex8 = (s) => ('0000000' + hash(s).toString(16)).slice(-8);
  // url_key: no scheme, no www., host lower-cased, no query, no fragment, no trailing slash, at most 300 characters ('' when it is not an http(s) URL)
  const urlKey = (url) => { const m = S(url).match(/^https?:\/\/([^\/?#]+)([^?#]*)/i); if (!m) return '';
    const host = m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, ''); const path = m[2].replace(/\/+$/, '');
    return (host + path).slice(0, 300); };
  const refKey = (ref) => { const r = ref || {}; return r.prompt_id ? 'p:' + S(r.prompt_id) : r.url ? 'u:' + urlKey(r.url) : r.listing_id ? 'l:' + S(r.listing_id) : 's:site'; };
  const actionId = (site_id, lever, ref) => 'air_' + S(site_id) + '_' + S(lever) + '_' + hex8(refKey(ref));
  const day = (now) => { const d = new Date(typeof now === 'number' ? now : Date.parse(S(now))); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10).replace(/-/g, '') : ''; };
  const runId = (site_id, now) => 'air_' + day(now) + '_' + S(site_id);
  const priorId = (lever, stage, group, scope) => [S(lever), S(stage), S(group), S(scope) || 'global'].join(':');
  const targetId = (site_id, prompt_id) => 'ait_' + S(site_id).replace(/^site_/, '') + '_' + S(prompt_id);   // the AI Growth format, unchanged
  return { VERSION, RULE_VERSION, MODES, COLS, settingsOf, validate, CACHE_KIND, KILL_KEY, protectKey, mentionsKey, killed, runs, writesSinks, mayPay,
    ENGINES, EXCLUDED_ENGINES, GROUP_OF, GROUPS, STAGES, STAGE_LABELS, ACTION_STATUSES, ARMS, usable, hash, urlKey, refKey, actionId, runId, priorId, targetId };
})();
// CR17-F (2026-11-17, client report C5, section 196): the one competitor list (CMP.oneList) comes with this file; the build inlines CMP once per node.
// ---- KW-COMP (2026-10-21, K6 / A-24 / RV-6): who is a COMPETITOR, one answer for research, the ladder and the full report ----
// Research took its competitors from ONE results page and its #2 was a job board (naukrigulf.com): 545 of 1,168 pool keywords came from
// job and directory sites. On 2026-10-21 the set held help.ardoq.com and job boards again. The leaders (Semrush, Ahrefs) pick organic
// competitors by keyword OVERLAP. A competitor here is a business that ranks for several of the client's in-topic keywords and sells
// something comparable; never a job board, directory, marketplace, review site, news or media site, government or free-zone authority,
// search engine, social network, Q&A site, the help / docs / community pages of another product, a course provider, an encyclopedia, a
// global platform, a "top 10 companies" list, or the client itself.
//  * CMP.kindOf(domain, url, title, snippet) -> { kind, label, by: 'host' | 'result' }: 'business' when nothing rules it out.
//    A HOST kind (naukrigulf.com, help.ardoq.com, difc.ae) rules the whole domain out; a RESULT kind (a jobs page, a list article, a
//    course page on an ordinary business domain) only means that one result is no evidence of competing.
//  * CMP.select({ serps: [{ keyword, items }], declared, own_domain, n, boost }) -> { picked, excluded, too_few, serps_read, note }
//    Scores each business by how many of the results pages the run already bought it appears in, weighted by position. With three or more
//    pages read a business must appear on at least two ("several of your keywords"). The competitors the owner declared stay first.
//    Nothing here buys anything.
const CMP = (() => {
  const S = (v) => String(v == null ? '' : v);
  // KIT-LINEAR (2026-11-18, CodeQL on PR #71): s cut at the first of `chars` with no line break after it, which is exactly
  // s.replace(/[chars].*$/, '') in one pass (that pattern backtracks over every "#" of "####...\n": quadratic on a crafted address)
  const cutTail = (s, chars) => { let i = s.length; while (i > 0 && !'\n\r\u2028\u2029'.includes(s[i - 1])) i--;
    for (; i < s.length; i++) if (chars.includes(s[i])) return s.slice(0, i); return s; };
  const host = (h) => cutTail(S(h).toLowerCase().trim().replace(/^[a-z]+:\/\//, '').replace(/^www\d?\./, ''), '/?#:').replace(/\.$/, '');
  const reg = (h) => { const x = host(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return x;
    const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil|gob|gouv)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  const LABEL = { you: 'your own site', job: 'job board', directory: 'business directory', marketplace: 'marketplace or freelance platform',
    review: 'review or comparison site', media: 'news or media site', gov: 'government or free-zone authority', search: 'search engine',
    social: 'social network', qa: 'Q&A site or forum', help: 'help, docs or community pages of another product', education: 'course or education provider',
    reference: 'encyclopedia or reference site', platform: 'global software platform', list: 'list of companies, not a seller', business: 'business', unknown: 'unreadable address' };
  // the name, then only a public suffix (indeed.com, uk.indeed.com, indeed.ae, x.co.uk): a business's own subdomain "connect.acme.com" is not "connect"
  // KIT-LINEAR: a host list is read label by label, never built into a pattern: test(h) is true when the host ends in one of `names` as
  // whole labels, then one public ending (SUF_ONE or two letters) and an optional two-letter country. The same answer as the pattern
  // /(^|\.)(names)\.(?:com|net|org|co|io|ai|info|biz|me|tv|ly|app|fyi|news|[a-z]{2})(?:\.[a-z]{2})?$/ it replaces (CR17 CodeQL test).
  const SUF_ONE = new Set(['com', 'net', 'org', 'co', 'io', 'ai', 'info', 'biz', 'me', 'tv', 'ly', 'app', 'fyi', 'news']);
  const cc2 = (l) => /^[a-z]{2}$/.test(l);
  const alt = (names) => { const set = new Set(names); const most = Math.max(1, ...names.map(n => n.split('.').length));
    return { names, test: (h) => { const p = String(h).split('.');
      for (const k of [1, 2]) {   // the ending: one label, or one label plus a two-letter country
        const e = p.length - k; if (e < 1 || !(SUF_ONE.has(p[e]) || cc2(p[e])) || (k === 2 && !cc2(p[e + 1]))) continue;
        for (let j = 1; j <= most && j <= e; j++) if (set.has(p.slice(e - j, e).join('.'))) return true;
      }
      return false; } }; };
  // host lists: the name before the public suffix, any country ending (indeed.com, indeed.ae)
  const HOSTS = [
    ['search', alt(['google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ask', 'ecosia', 'naver', 'brave'])],
    ['social', alt(['linkedin', 'facebook', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 't', 'whatsapp', 'slideshare', 'scribd'])],
    ['qa', alt(['reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'answers', 'discord', 'spiceworks'])],
    ['job', alt(['naukrigulf', 'naukri', 'indeed', 'glassdoor', 'bayt', 'monster', 'monstergulf', 'foundit', 'gulftalent', 'ziprecruiter', 'jooble', 'careerjet',
      'simplyhired', 'wellfound', 'laimoon', 'drjobpro', 'jobsdb', 'jobstreet', 'seek', 'reed', 'totaljobs', 'careerbuilder', 'rozee', 'dubaicareers', 'gulfjobs', 'naukrigulf', 'akhtaboot', 'tanqeeb', 'wuzzuf', 'payscale', 'salary', 'levels'])],
    ['review', alt(['g2', 'capterra', 'getapp', 'softwareadvice', 'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'sitejabber', 'saashub',
      'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'comparably', 'reviews', 'softwareworld', 'crozdesk', 'technologyadvice'])],
    ['directory', alt(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', '2gis', 'yellowpages', 'yelp', 'crunchbase', 'dnb', 'zoominfo',
      'kompass', 'hidubai', 'uaeyp', 'serchen', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory',
      'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'agencyspotter', 'upcity', 'bark', 'thumbtack', 'emiratesyellowpages'])],
    ['marketplace', alt(['upwork', 'fiverr', 'freelancer', 'toptal', 'peopleperhour', 'guru', 'amazon', 'noon', 'daraz', 'ebay', 'alibaba', 'aliexpress', 'dubizzle',
      'bayut', 'propertyfinder', 'appsource.microsoft', 'apps.shopify', 'marketplace.microsoft', 'aws.amazon', 'apps.odoo', 'play.google', 'apps.apple'])],
    ['media', alt(['khaleejtimes', 'gulfnews', 'thenationalnews', 'thenational', 'arabianbusiness', 'zawya', 'gulfbusiness', 'emirates247', 'wam', 'bloomberg', 'reuters',
      'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn', 'nytimes', 'theguardian', 'businessinsider', 'techcrunch', 'wired', 'zdnet', 'computerweekly', 'itp', 'economymiddleeast',
      'wamda', 'medium', 'substack', 'entrepreneur', 'inc', 'fastcompany', 'venturebeat', 'techradar', 'theverge', 'engadget', 'mashable', 'hbr', 'techtarget', 'cio',
      'computerworld', 'infoworld', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'abcmoney', 'ft', 'wsj', 'economist', 'aljazeera', 'alarabiya',
      'skynewsarabia', 'albayan', 'alkhaleej', 'emaratalyoum', 'gitex', 'menabytes', 'magnitt', 'smeadvisor', 'cxotoday', 'datacenterdynamics', 'itnewsafrica', 'tahawultech'])],
    ['reference', alt(['wikipedia', 'wikihow', 'wikidata', 'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'thefreedictionary', 'wiktionary', 'statista'])],
    ['education', alt(['coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight',
      'euro-training', 'usaii', 'iabac', 'knowledgehut', 'edureka', 'intellipaat', 'futurelearn', 'khanacademy', 'britishcouncil', 'emeritus', 'classcentral', 'w3schools'])],
    // free zones and authorities of the UAE (a business sets up THROUGH them; they compete with no one), plus the region's tax portals
    ['gov', alt(['difc', 'dmcc', 'dafz', 'jafza', 'rakez', 'ifza', 'meydanfz', 'shams', 'adgm', 'dso', 'dwtc', 'kezad', 'saif-zone', 'srtip', 'hfz', 'dic', 'dubaiinternetcity',
      'dubaicommercity', 'fujairahfreezone', 'ajmanfreezone', 'uaqftz', 'adafz', 'twofour54', 'dubaichamber', 'abudhabichamber', 'sharjahchamber', 'ded', 'dubaided', 'tamm',
      'u', 'zatca', 'mof', 'mohre', 'dubai', 'abudhabi', 'investindubai', 'gdrfad', 'moec', 'tdra',
      // KWL-RES D10: government foundations and initiatives (dubaifuture.ae was a ladder's #1 "competitor"); the title rule below finds the rest
      'dubaifuture', 'digitaldubai', 'smartdubai', 'dub', 'dubaiai', 'museumofthefuture', 'mbrf', 'mbrsg', 'adio', 'dubaiaicampus', 'aiseer'])],
    ['platform', alt(['microsoft', 'dynamics', 'office', 'apple', 'oracle', 'sap', 'salesforce', 'hubspot', 'ibm', 'aws', 'azure', 'github', 'gitlab', 'atlassian', 'zoho',
      'shopify', 'wix', 'wordpress', 'squarespace', 'adobe', 'openai', 'nvidia', 'meta', 'notion', 'odoo', 'intuit', 'quickbooks', 'xero', 'netsuite', 'workday', 'servicenow', 'cloudflare'])],
  ];
  const HELP_SUB = /^(help|support|docs|doc|documentation|kb|knowledge|knowledgebase|community|communities|techcommunity|academy|developer|developers|dev|learn|forum|forums|answers|faq|status|wiki|careers|jobs|training|university|partners?)\./;
  const kindOfHost = (domainOrUrl, own) => {
    const h = host(domainOrUrl); if (!h || !/\./.test(h)) return 'unknown';
    const o = host(own); if (o && (h === o || h.endsWith('.' + o) || reg(h) === reg(o))) return 'you';
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return 'gov';
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return 'education';
    for (const [k, re] of HOSTS) if (re.test(h)) return k;
    if (HELP_SUB.test(h) && h.split('.').length >= 3) return 'help';
    const lab = reg(h).split('.')[0];
    if (/(jobs|careers|recruit|vacanc|hiring)/.test(lab)) return 'job';
    if (/(freezone|free-zone|freezon)/.test(lab) || /^[a-z]{2,10}fz$/.test(lab)) return 'gov';
    if (/(news|times|magazine|herald|tribune|gazette|journal|chronicle|insider|digest|money)$/.test(lab) || /^(the)?news/.test(lab)) return 'media';
    if (/(directory|yellowpages|listings?)$/.test(lab) || /^(top|best)(firms|companies|agencies|developers|vendors)/.test(lab)) return 'directory';
    if (/(university|college|institute|academy|school)$/.test(lab) || /^(university|college)/.test(lab)) return 'education';
    return 'business';
  };
  // what ONE result is, on an ordinary business domain: a jobs page, a list of companies, a course page (the domain may still compete elsewhere)
  const JOB_T = /\b(jobs?|vacanc(?:y|ies)|careers?|hiring|recruit\w*|salar(?:y|ies)|job openings?)\b/i;
  const JOB_AR = /(وظائف|وظيفة|رواتب|توظيف)/;
  const LIST_T = /\b(?:top|best|leading)\s+(?:\d+\s+)?[\w\s&.,-]{0,50}?\b(?:companies|firms|agencies|providers|consultants|consultancies|partners|vendors|developers|integrators|implementers|tools)\b|\b\d+\s+(?:best|top|leading)\b|\blist of\b|\btop\s*\d+\b/i;
  // the address of a list article: /rankings/..., /top-10-ai-consulting-companies, /blog/ai-companies-in-dubai (r04: consultancy-me.com, leewayhertz.com)
  const LIST_P = /\/(?:rankings?\/|[^\/?#]*\b(?:top|best)-(?:\d+-)?[^\/?#]*(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|tools)\b|[^\/?#]*\b(?:companies|firms|agencies)-in-)/;   // not "consultants-in-dubai": that is a vendor's own service page (hlbhamt.com)
  const LIST_AR = /(أفضل\s*(?:\d+\s*)?شركات|قائمة)/;   // KIT-LINEAR: \s*\d*\s* (two space runs side by side) backtracked on long space runs
  const COURSE_T = /\b(course|courses|certification (?:course|program(?:me)?|exam|training)|certificate program(?:me)?|bootcamp|diploma|program fee|enrol(?:l|ment)?|syllabus|curriculum|online training)\b/i;
  const COURSE_AR = /(دورة|دورات|شهادة معتمدة)/;
  const kindOfResult = (url, title, snippet) => {
    const t = S(title); const u = S(url).toLowerCase(); const p = u.replace(/^[a-z]+:\/\/[^\/]+/, '');
    if (JOB_T.test(t) || JOB_AR.test(t) || /\/(jobs?|careers?|vacanc\w*)(\/|$|-|\?)/.test(p)) return 'job';
    if (LIST_T.test(t) || LIST_AR.test(t) || LIST_P.test(p)) return 'list';
    if (COURSE_T.test(t) || COURSE_AR.test(t) || /\/(courses?|certifications?|training-courses?)(\/|$|-)/.test(p)) return 'education';
    return 'business';
  };
  // KWL-RES D10 (2026-10-21 live keyword test, exec 125): dubaifuture.ae (Dubai Future Foundation) was the ladder's top competitor: no host list
  // can name every authority, foundation, council or chamber, but their own results say what they are. A NAMED body ("Dubai Future Foundation",
  // "Roads and Transport Authority", "UAE Cyber Security Council", "Dubai Chamber") in the title, or a snippet that calls the site a government
  // entity / initiative, rules the whole domain out (a business result that merely mentions government work is not one: the name must end in
  // the word, or the snippet must say the site is the government's).
  // the name must be a whole segment of the title (the site name before or after "|", " - ", ":"), so a case study titled "How we helped
  // the Roads and Transport Authority" on a business's site is not read as the authority's own page
  const GOV_NAME_SEG = /^(?:the\s+)?(?:[A-Z][\w'&.-]*\s+(?:(?:of|and|for|the|de)\s+)?){1,6}(?:Foundation|Authority|Council|Chamber(?: of Commerce(?: and Industry)?)?|Municipality)(?:\s*\([A-Z]{2,6}\))?$|^(?:the\s+)?(?:Ministry|Government) of\s+[A-Z][\w\s&'-]{1,60}$/;
  // KIT-LINEAR: the parts of a title around "|" (any spaces) and a spaced " - ", " \u2013 ", " \u2014 ", " : ", exactly what
  // split(/\s+[|\u2013\u2014:-]\s+|\s*\|\s*/) gives, in one pass (that pattern re-read every space of a long run from each space)
  const isWs = (c) => /\s/.test(c);
  const titleParts = (t) => { const out = []; const n = t.length; let seg = '', i = 0;
    const skipWs = (k) => { while (k < n && isWs(t[k])) k++; return k; };
    while (i < n) {
      if (t[i] === '|') { out.push(seg); seg = ''; i = skipWs(i + 1); continue; }
      if (isWs(t[i])) { const j = skipWs(i);
        if (j < n && (t[j] === '|' || ('\u2013\u2014:-'.includes(t[j]) && j + 1 < n && isWs(t[j + 1])))) { out.push(seg); seg = ''; i = skipWs(j + 1); continue; }
        seg += t.slice(i, j); i = j; continue; }
      seg += t[i]; i++;
    }
    out.push(seg); return out; };
  const GOV_NAME_T = { test: (t) => titleParts(S(t)).map(x => x.trim()).filter(Boolean).some(x => GOV_NAME_SEG.test(x)) };
  const GOV_SNIP = /\b(?:(?:a|an|the)\s+(?:federal|government|governmental|public)\s+(?:entity|initiative|agency|body|authority|department|foundation|organi[sz]ation|program(?:me)?|platform)|government[- ](?:owned|backed|led|initiative|entity)|established by (?:the )?(?:government|(?:an? |royal |emiri )?decree|law)|chamber of commerce|ministry of)\b/i;
  const govSignal = (title, snippet) => GOV_NAME_T.test(S(title)) || GOV_SNIP.test(S(title) + ' ' + S(snippet));
  const kindOf = (domain, url, title, snippet, own) => {
    const hk = kindOfHost(domain || url, own);
    if (hk !== 'business') return { kind: hk, label: LABEL[hk] || hk, by: 'host' };
    if (govSignal(title, snippet)) return { kind: 'gov', label: LABEL.gov, by: 'host' };
    const rk = kindOfResult(url, title, snippet);
    return { kind: rk, label: LABEL[rk] || rk, by: rk === 'business' ? '' : 'result' };
  };
  const weight = (p) => { const n = Number(p) || 99; return n <= 10 ? +(1 - (n - 1) * 0.07).toFixed(2) : n <= 20 ? 0.25 : n <= 30 ? 0.1 : 0; };
  const listOf = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(host).filter(Boolean);
  const select = (o) => {
    o = o || {}; const own = host(o.own_domain); const n = Math.max(1, Number(o.n) || 3);
    const serps = (Array.isArray(o.serps) ? o.serps : []).filter(s => s && Array.isArray(s.items) && s.items.some(x => x && (!x.type || x.type === 'organic')));
    const read = serps.length;
    const cand = new Map(); const excl = new Map();
    // KWL-RES D10: a domain one of whose results names it a government body is a government body on every results page
    const govRegs = new Set(); for (const s of serps) for (const it of s.items) { if (!it || (it.type && it.type !== 'organic')) continue; const h = host(it.domain || it.url);
      if (h && kindOfHost(h, own) === 'business' && govSignal(it.title, it.description || it.snippet)) govRegs.add(reg(h)); }
    serps.forEach((s, si) => {
      const kw = S(s.keyword).trim();
      const seenHere = new Set();
      for (const it of s.items) {
        if (!it || (it.type && it.type !== 'organic')) continue;
        const h = host(it.domain || it.url); if (!h) continue;
        const pos = Number(it.rank_group || it.rank_absolute || it.rank || it.position) || 99;
        const k0 = kindOf(h, it.url, it.title, it.description || it.snippet, own);
        const k = (k0.kind === 'business' || k0.by === 'result') && govRegs.has(reg(h)) ? { kind: 'gov', label: LABEL.gov, by: 'host' } : k0;
        const d = k.by === 'host' ? (k.kind === 'gov' && govRegs.has(reg(h)) ? reg(h) : h) : reg(h);
        if (k.kind === 'you') continue;
        if (k.kind !== 'business') {
          const e = excl.get(d) || { domain: d, kind: k.kind, label: k.label, by: k.by, seen_in: 0, best_position: 99, example: '', kinds: {} };
          e.best_position = Math.min(e.best_position, pos);
          e.kinds[k.kind] = (e.kinds[k.kind] || 0) + 1;
          if (!seenHere.has('x:' + d)) { e.seen_in++; seenHere.add('x:' + d); }
          if (!e.example) e.example = S(it.title).replace(/\s+/g, ' ').trim().slice(0, 90) + (kw ? ' (for "' + kw + '")' : '');
          excl.set(d, e); continue;
        }
        if (seenHere.has(d)) continue; seenHere.add(d);
        const c = cand.get(d) || { domain: d, serps: 0, score: 0, best_position: 99, keywords: [] };
        const b = typeof o.boost === 'function' ? (Number(o.boost(it, d)) || 1) : 1;
        c.serps++; c.score = +(c.score + weight(pos) * b).toFixed(3); c.best_position = Math.min(c.best_position, pos);
        if (kw && c.keywords.length < 6) c.keywords.push(kw + ' #' + pos);
        cand.set(d, c);
      }
    });
    // a domain with result-level exclusions AND a counting appearance is a business: its list / jobs page is not held against it
    for (const d of cand.keys()) { const e = excl.get(d); if (e && e.by === 'result') excl.delete(d); }
    for (const e of excl.values()) if (e.by === 'result') { const top = Object.entries(e.kinds).sort((a, b) => b[1] - a[1])[0]; e.kind = top[0]; e.label = LABEL[e.kind] || e.kind; }
    const minSerps = read >= 3 ? 2 : 1;
    const ev = (c) => read <= 1 ? 'ranks #' + c.best_position + (c.keywords[0] ? ' for "' + c.keywords[0].replace(/ #\d+$/, '') + '"' : '') + ' (the only results page read)'
      : 'ranks for ' + c.serps + ' of your ' + read + ' keywords (best #' + c.best_position + ')';
    const ranked = [...cand.values()].sort((a, b) => b.score - a.score || b.serps - a.serps || a.best_position - b.best_position || a.domain.localeCompare(b.domain));
    const too_few = ranked.filter(c => c.serps < minSerps).map(c => ({ domain: c.domain, serps: c.serps, why: 'seen on only ' + c.serps + ' of your ' + read + ' results pages' }));
    const fromSerps = ranked.filter(c => c.serps >= minSerps);
    // the owner's own list first: kept unless the address itself is a job board, a directory, an authority… (said, not silently dropped)
    const declared = []; const declaredRefused = [];
    for (const d0 of [...new Set(listOf(o.declared))]) {
      const hk = kindOfHost(d0, own); if (hk === 'you') continue;
      const d = hk === 'business' || hk === 'unknown' ? reg(d0) : d0;
      if (hk !== 'business' && hk !== 'unknown') { declaredRefused.push({ domain: d, kind: hk, label: LABEL[hk], by: 'host', seen_in: 0, example: 'you named it as a competitor, but it is a ' + LABEL[hk] }); continue; }
      if (declared.some(x => x.domain === d)) continue;
      const c = cand.get(d);
      declared.push({ domain: d, source: 'declared', serps: c ? c.serps : 0, of: read, score: c ? c.score : 0, best_position: c ? c.best_position : null,
        keywords: c ? c.keywords : [], evidence: 'declared by you as a competitor' + (c ? '; ' + ev(c) : read ? '; not seen on the ' + read + ' results page(s) read' : '') });
    }
    const picked = [...declared, ...fromSerps.filter(c => !declared.some(x => x.domain === c.domain))
      .map(c => ({ domain: c.domain, source: 'results', serps: c.serps, of: read, score: c.score, best_position: c.best_position, keywords: c.keywords, evidence: ev(c) }))].slice(0, Math.max(n, declared.length));
    const excluded = [...declaredRefused, ...[...excl.values()].sort((a, b) => b.seen_in - a.seen_in || a.best_position - b.best_position || a.domain.localeCompare(b.domain))]
      .map(({ kinds, ...e }) => e);
    const exText = excluded.slice(0, 6).map(e => e.domain + ' (' + e.label + ')').join(', ');
    const note = !read
      ? (declared.length ? 'No results page was read on this run, so only the competitor(s) you declared are used: ' + declared.map(d => d.domain).join(', ') + '.'
        : 'No results page was read on this run and you declared no competitor, so no competitor was used.')
      : (declared.length ? declared.length + ' competitor(s) you declared, then ' : '')
        + (read === 1 ? (picked.length > declared.length ? 'the businesses on Google\'s results page for "' + S(serps[0].keyword) + '"' : 'no other business on Google\'s results page for "' + S(serps[0].keyword) + '"')
          + ' (one results page only, so this is a thin read)'
          : picked.length > declared.length ? 'the businesses that rank for the most of your ' + read + ' keywords on the results pages this run read' : 'no other business ranked often enough on the ' + read + ' results pages read')
        + (minSerps > 1 ? '; a business must rank for at least ' + minSerps + ' of them' : '')
        + (exText ? '. Passed over: ' + exText : '') + '.';
    return { picked, excluded: excluded.slice(0, 20), too_few: too_few.slice(0, 10), serps_read: read, min_serps: minSerps, note };
  };
  // ---- CR17-F (2026-11-17, client report C5, build section 196): ONE role per site, for every screen and every engine path ----
  // devaicon.com saw LinkedIn, Clutch and edX called "a competing site of yours" (the Link Builder), and SAP, Salesforce and Oracle as the
  // businesses AI recommends instead of it (AI visibility), while the keyword research labelled the same hosts a platform, a directory and an
  // education site. Five kits held five host lists (_ki.js, _rivals.js, _ai_entities.js, _link_kit.js and this one) and the consumers that put
  // the word "competitor" on screen used the weakest. CMP.role is the one answer; every list below is the union of theirs (the harness holds
  // each kit's list to it, scenarios_cr17_f.js CR17F1).
  //  * CMP.role(host, ctx) -> { role, class, by, reason, words }
  //    role: competitor (sells a comparable service, or chosen by the client), listing (directories, review sites, marketplaces: a place to be
  //    listed, never a rival), also_ranks (platforms, social networks, publishers, education portals, Q&A, code hosts: they rank, they compete
  //    for no customer), authority (government, regulators, standards bodies), software (a maker of software the buyer may consider, named by
  //    AI or ranking: SAP, Salesforce, Zapier), your_platform (the maker of the platform the client builds on, named by its own services:
  //    Microsoft for a Dynamics partner, openedx.org for an Open edX shop), not_competitor (the client said so), you, unknown.
  //    ctx: { own_domain, services, topics, principals, chosen, declared, not_competitors, overrides: { host: 'chosen' | 'not_competitor' },
  //           ki: { host: KI class }, url }. The client's word wins (chosen, then not_competitor), then the platform the client builds on,
  //    then the host lists, then the KI class read from evidence, then the host's own name; a host nothing rules out is a business: competitor.
  //  * CMP.partnerDirectory(url) - a principal's partner / marketplace directory (openedx.org/partners, microsoftpartners.microsoft.com,
  //    appsource.microsoft.com): a place to be listed, whoever's site it is on.
  //  * CMP.listPage(title, url) - a page that lists companies ("AI / Automation Agencies in Pakistan", "/agencies/..."), beyond "best" / "top".
  //  * CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) - THE competitor list of a site: what the client declared in Site
  //    settings, plus what it chose on the Competitors page, minus what it marked not a competitor (or dismissed there). Monitors and the app
  //    read this one list.
  //  * CMP.LEFT_OUT - the reason codes (and plain words) of a prospect the competitor gate leaves out; the Link Builder stores the code.
  const RX = alt;   // the role lists use the one host-list reader above (KIT-LINEAR)
  const ROLE_LISTS = {
    // makers of software a buyer may consider (KI PLATFORM_HOSTS / PRINCIPALS, AIE PLATFORMS, CMP platform): never a competitor of a services firm
    software: RX(['microsoft', 'dynamics', 'office', 'azure', 'sap', 'oracle', 'netsuite', 'salesforce', 'hubspot', 'zoho', 'odoo', 'infor', 'epicor', 'ifs', 'unit4', 'sage', 'acumatica',
      'syspro', 'xero', 'quickbooks', 'intuit', 'freshbooks', 'tally', 'tallysolutions', 'workday', 'servicenow', 'shopify', 'magento', 'adobe', 'atlassian', 'notion', 'slack', 'zapier', 'make',
      'monday', 'asana', 'trello', 'clickup', 'airtable', 'freshworks', 'freshdesk', 'zendesk', 'pipedrive', 'intercom', 'mailchimp', 'dropbox', 'box', 'docusign', 'stripe', 'paypal',
      'twilio', 'okta', 'bitrix24', 'insightly', 'keap', 'sugarcrm', 'vtiger', 'creatio', 'openai', 'anthropic', 'nvidia', 'ibm', 'aws', 'apple', 'meta', 'canva', 'figma', 'uipath',
      'automationanywhere', 'blueprism', 'n8n', 'moodle', 'openedx', 'axim', 'totara', 'docebo', 'talentlms', 'cornerstoneondemand', 'wave', 'cloudflare', 'mulesoft', 'tableau', 'qlik',
      'snowflake', 'databricks', 'elastic', 'mongodb', 'redhat', 'vmware', 'cisco', 'google']),
    // places to be listed (CMP directory / review / marketplace, KI DIRECTORY_HOSTS, AIE DIRECTORY, RV NOT_RIVAL directories)
    listing: RX(['clutch', 'themanifest', 'goodfirms', 'sortlist', 'designrush', 'techbehemoths', 'topdevelopers', 'itfirms', 'appfutura', 'f6s', 'g2', 'capterra', 'getapp', 'softwareadvice',
      'trustradius', 'trustpilot', 'peerspot', 'softwaresuggest', 'gartner', 'saashub', 'alternativeto', 'producthunt', 'selecthub', 'financesonline', 'softwareworld', 'crozdesk',
      'technologyadvice', 'appvizer', 'softwarefinder', 'softwareconnect', 'top10erp', 'erpfocus', 'upcity', 'agencyspotter', 'expertise', 'yelp', 'yell', 'yellowpages', '2gis', 'crunchbase',
      'zoominfo', 'dnb', 'kompass', 'hidubai', 'uaeyp', 'serchen', 'bark', 'thumbtack', 'rightfirms', 'techreviewer', 'vendorland', 'builtin', 'zoftwarehub', 'sitejabber', 'comparably',
      'reviews', 'owler', 'cbinsights', 'tracxn', 'pitchbook', 'dubaidirectory', 'uaecompanies', 'yello', 'cybo', 'tradeindia', 'europages', 'expertmarket', 'emiratesyellowpages',
      'selectedfirms', 'featuredcustomers', 'justdial', 'sulekha', 'businesslist', 'ensun', 'wadline', 'softwarereviews', 'sourceforge', 'dubizzle', 'upwork', 'fiverr', 'freelancer',
      'toptal', 'peopleperhour', 'guru', 'appsource.microsoft', 'marketplace.microsoft', 'microsoftpartners.microsoft', 'apps.shopify', 'apps.odoo', 'itprofiles', 'brandmentions', 'connect', 'expatwoman']),
    // they rank, they compete for no customer (CMP social / qa / reference / education / media / search / job, KI PLATFORM_HOSTS publishers and
    // code hosts, KI MEDIA_HOSTS, AIE MEDIA / SOCIAL / RESEARCH, LK social, RV NOT_RIVAL social / news)
    also_ranks: RX(['linkedin', 'lnkd', 'facebook', 'fb', 'instagram', 'twitter', 'x', 'tiktok', 'youtube', 'youtu', 'pinterest', 'threads', 'snapchat', 'vimeo', 'telegram', 'whatsapp',
      'slideshare', 'scribd', 'issuu', 'reddit', 'quora', 'stackoverflow', 'stackexchange', 'superuser', 'serverfault', 'discord', 'spiceworks', 'tumblr', 'medium', 'substack',
      'github', 'gitlab', 'bitbucket', 'npmjs', 'readthedocs', 'wordpress', 'blogspot', 'wix', 'weebly', 'squarespace', 'fandom', 'wikipedia', 'wikimedia', 'wikihow', 'wikidata',
      'britannica', 'investopedia', 'merriam-webster', 'dictionary', 'statista', 'researchgate', 'academia', 'sciencedirect', 'springer', 'ieee', 'arxiv', 'mdpi', 'ncbi',
      'forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'business', 'khaleej', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost',
      'coursera', 'udemy', 'edx', 'simplilearn', 'greatlearning', 'mygreatlearning', 'upgrad', 'udacity', 'datacamp', 'skillshare', 'pluralsight', 'edureka', 'intellipaat',
      'futurelearn', 'khanacademy', 'classcentral', 'w3schools', 'emeritus', 'knowledgehut',
      'google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ecosia', 'brave', 'chatgpt', 'perplexity', 'gemini', 'claude',
      'indeed', 'glassdoor', 'naukri', 'naukrigulf', 'bayt', 'monster', 'gulftalent', 'rozee', 'mustakbil', 'wuzzuf', 'bebee', 'ziprecruiter', 'jooble',
      'gulfnews', 'khaleejtimes', 'thenationalnews', 'thenational', 'zawya', 'arabianbusiness', 'gulfbusiness', 'reuters', 'bloomberg', 'forbes', 'forbesmiddleeast', 'cnbc', 'bbc', 'cnn',
      'ft', 'wsj', 'techcrunch', 'entrepreneur', 'economist', 'businessinsider', 'arabnews', 'timesofindia', 'dawn', 'tribune', 'propakistani', 'techjuice', 'techradar', 'pcmag', 'zdnet',
      'cio', 'computerweekly', 'itpro', 'techtarget', 'wired', 'theverge', 'engadget', 'mashable', 'venturebeat', 'inc', 'fastcompany', 'hbr', 'nytimes', 'theguardian', 'itp',
      'economymiddleeast', 'wamda', 'magnitt', 'cxotoday', 'tahawultech', 'menabytes', 'analyticsinsight', 'towardsdatascience', 'kdnuggets', 'marktechpost', 'erpresearch',
      'erpsoftwareblog', 'msdynamicsworld', 'dynamicscommunity', 'technologyevaluation', 'panorama-consulting', 'erpnews', 'tradearabia', 'emirates247', 'wam', 'albayan', 'alkhaleej',
      'argaam', 'saudigazette', 'nerdwallet', 'aljazeera', 'alarabiya', 'about', 'linktr', 'carrd', 'bio', 'beacons']),
    // regulators and public bodies whose addresses do not end in .gov (KI GOV_HOSTS, AIE GOV, CMP gov)
    authority: RX(['centralbank', 'cbuae', 'ico', 'fca', 'cma', 'sbp', 'secp', 'pta', 'fbr', 'sama', 'zatca', 'rbi', 'sebi', 'ecb', 'europa', 'edpb', 'vara', 'dfsa', 'fsra',
      'tdra', 'citra', 'qcb', 'cbb', 'cbo', 'cbk', 'mas', 'bnm', 'bis', 'imf', 'worldbank', 'oecd', 'who', 'difc', 'adgm', 'dmcc', 'dafz', 'dafza', 'jafza', 'rakez', 'dso', 'ifza', 'shams',
      'kezad', 'dwtc', 'dubaichamber', 'abudhabichamber', 'dubaided', 'saifzone', 'ajmanfreezone', 'fujairahfreezone', 'hamriyahfz', 'mof', 'mohre', 'u', 'ai.gov', 'peppol', 'openpeppol', 'w3', 'iso',
      // CR26-R (section 209): the regulators of CMP.REGULATORS that were not here yet (one list: a regulator is always an authority)
      'qfcra', 'bankofengland', 'ofcom', 'cnil', 'bafin', 'finma', 'dataprotection', 'uaelegislation']),
    // global consultancies and the Big Four: they sell IT and AI consulting, so they compete (class enterprise; owner decision, HANDOFF_F.md)
    enterprise: RX(['deloitte', 'pwc', 'kpmg', 'ey', 'accenture', 'capgemini', 'cognizant', 'infosys', 'wipro', 'tcs', 'hcltech', 'kearney', 'protiviti', 'grantthornton', 'bdo'])
  };
  // the platform a client builds on, named by its own services (the KI table of principals, kept in step by CR17F1)
  const PRINCIPALS = [
    { re: /\b(microsoft|dynamics|d365|business central|power platform|power bi|power apps|power automate|fabric|copilot|azure|sharepoint|office 365|microsoft 365|m365|navision|nav|great plains|dynamics gp|dynamics ax)\b/i,
      hosts: ['microsoft.com', 'dynamics.com', 'microsoft.ae', 'azure.com', 'powerbi.com', 'powerplatform.com', 'office.com', 'microsoftonline.com', 'windows.net', 'sharepoint.com'] },
    { re: /\bopen ?edx\b/i, hosts: ['openedx.org', 'axim.org', 'edx.readthedocs.io', 'openedx.atlassian.net'] },
    { re: /\bodoo\b/i, hosts: ['odoo.com'] }, { re: /\bsap\b|s\/?4 ?hana/i, hosts: ['sap.com'] }, { re: /\bsalesforce\b/i, hosts: ['salesforce.com'] },
    { re: /\bhubspot\b/i, hosts: ['hubspot.com'] }, { re: /\bzoho\b/i, hosts: ['zoho.com'] }, { re: /\bnetsuite\b/i, hosts: ['netsuite.com', 'oracle.com'] },
    { re: /\boracle\b/i, hosts: ['oracle.com'] }, { re: /\bsage\b/i, hosts: ['sage.com'] }, { re: /\bshopify\b/i, hosts: ['shopify.com'] },
    { re: /\baws\b|amazon web services/i, hosts: ['aws.amazon.com', 'amazonaws.com'] }, { re: /\bgoogle cloud\b|\bgcp\b/i, hosts: ['cloud.google.com'] },
    { re: /\bgoogle workspace\b/i, hosts: ['workspace.google.com'] }, { re: /\bpeppol\b/i, hosts: ['peppol.org', 'peppol.eu'] },
    { re: /\bmoodle\b/i, hosts: ['moodle.org', 'moodle.com'] }, { re: /\bservicenow\b/i, hosts: ['servicenow.com'] }, { re: /\bacumatica\b/i, hosts: ['acumatica.com'] },
    { re: /\bwordpress\b/i, hosts: ['wordpress.org', 'wordpress.com'] }, { re: /\bmagento\b|adobe commerce/i, hosts: ['magento.com', 'adobe.com'] }
  ];
  // a software maker COMPETES with a client that sells the same kind of software (Odoo for a Dynamics 365 ERP partner, SAP and Oracle for an
  // Odoo partner, Zoho Payroll for a payroll firm: harness accuracy set ai_entities.json T06 T13 T30); for anyone else (an AI or software
  // services firm named next to SAP and Salesforce in an AI-automation answer) it is a software maker. A client "sells" a category when two of
  // its services name it (or one of three or fewer); with no services known nothing can be judged and the maker stays a competitor, as before.
  const SOFT_CAT = {
    erp: { client: /\b(?:erp|dynamics 365|d365|business central|navision|nav|great plains|dynamics (?:gp|ax|nav)|finance (?:&|and) operations|odoo|netsuite|sap|acumatica|sage|syspro|epicor|infor|tally|zoho books|erpnext)\b/i,
      makers: RX(['sap', 'oracle', 'netsuite', 'odoo', 'sage', 'xero', 'quickbooks', 'intuit', 'tally', 'tallysolutions', 'infor', 'epicor', 'ifs', 'unit4', 'acumatica', 'syspro', 'workday', 'microsoft', 'dynamics', 'zoho', 'freshbooks']) },
    crm: { client: /\b(?:crm|salesforce|hubspot|customer engagement|dynamics 365 sales|pipedrive|zoho crm|sugarcrm)\b/i,
      makers: RX(['salesforce', 'hubspot', 'pipedrive', 'freshworks', 'zendesk', 'sugarcrm', 'vtiger', 'creatio', 'bitrix24', 'insightly', 'keap', 'zoho', 'microsoft', 'dynamics', 'oracle', 'sap']) },
    lms: { client: /\b(?:lms|open ?edx|moodle|learning management|e-?learning platform|docebo|totara)\b/i,
      makers: RX(['moodle', 'openedx', 'axim', 'docebo', 'totara', 'talentlms', 'cornerstoneondemand']) },
    payroll: { client: /\b(?:payroll|wps|hr software|hrms|hcm)\b/i, makers: RX(['zoho', 'sage', 'xero', 'quickbooks', 'intuit', 'workday', 'sap', 'oracle']) },
    ecommerce: { client: /\b(?:shopify|magento|woocommerce|e-?commerce platform)\b/i, makers: RX(['shopify', 'magento', 'adobe', 'wix', 'squarespace', 'bigcommerce']) }
  };
  const clientCats = (ctx) => { const o = ctx || {}; const sv = [].concat(o.services || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).filter(Boolean);
    if (!sv.length) return null; const out = new Set();
    for (const [k, c] of Object.entries(SOFT_CAT)) { const n = sv.filter(x => c.client.test(x)).length; if (n >= 2 || (n >= 1 && sv.length <= 3)) out.add(k); }
    return out; };
  const sellsSameSoftware = (h, ctx) => { const cats = clientCats(ctx); if (cats === null) return true; for (const k of cats) if (SOFT_CAT[k].makers.test(h)) return true; return false; };
  const ROLES = ['competitor', 'listing', 'also_ranks', 'authority', 'software', 'your_platform', 'not_competitor', 'you', 'unknown'];
  // the words a client reads for each role (Rankings "Above you", AI visibility, the Link Builder's left-out list)
  const ROLE_WORDS = { competitor: 'a competitor', listing: 'a directory or list where companies are listed', also_ranks: 'a platform or publisher that also ranks',
    authority: 'a government or public body', software: 'a software maker', your_platform: 'the maker of the platform you work with', not_competitor: 'not a competitor (your choice)',
    you: 'your own site', unknown: 'not a web address' };
  // KI classes -> roles (the KI page's evidence, when the caller has it)
  const KI_ROLE = { direct: 'competitor', adjacent: 'competitor', principal: 'your_platform', directory: 'listing', publisher_list: 'listing', platform: 'also_ranks', media: 'also_ranks',
    education: 'also_ranks', job_board: 'also_ranks', government: 'authority' };
  // CMP host kinds -> roles
  const KIND_ROLE = { job: 'also_ranks', directory: 'listing', review: 'listing', marketplace: 'listing', media: 'also_ranks', gov: 'authority', search: 'also_ranks', social: 'also_ranks',
    qa: 'also_ranks', reference: 'also_ranks', education: 'also_ranks', help: 'also_ranks', platform: 'software' };
  const listOfH = (v) => (Array.isArray(v) ? v : S(v).split(/[,;\n]+/)).map(x => host(x && typeof x === 'object' ? (x.domain || x.host || x.comp_domain) : x)).filter(Boolean);
  const sameOrSub = (h, d) => !!d && (h === d || h.endsWith('.' + d) || reg(h) === reg(d));
  const principalHosts = (ctx) => { const o = ctx || {}; const txt = [].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).join(' | ');
    const out = new Set(listOfH(o.principals)); for (const p of PRINCIPALS) if (p.re.test(txt)) p.hosts.forEach(x => out.add(x)); return [...out]; };
  // a principal's partner / app directory: a place to be listed, whoever's site it is on
  const PARTNER_HOST = /^(microsoftpartners\.microsoft\.com|appsource\.microsoft\.com|marketplace\.microsoft\.com|partner\.microsoft\.com|partners\.salesforce\.com|appexchange\.salesforce\.com|ecosystem\.hubspot\.com|apps\.odoo\.com|apps\.shopify\.com|partnerfinder\.sap\.com|aws\.amazon\.com\/partners|marketplace\.zoho\.com)/;
  const PARTNER_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:partners?|partner-directory|find-a-partner|partner-finder|service-providers|providers|marketplace|solution-providers)(?:\/|$|\?)/i;
  const partnerDirectory = (url) => { const u = S(url).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, ''); if (!u) return false;
    if (PARTNER_HOST.test(u)) return true; const p = u.replace(/^[^\/?#]+/, '') || '/'; return PARTNER_PATH.test(p); };
  // a page that lists companies: CMP's list rule, or a plural seller noun as its head ("AI / Automation Agencies in Pakistan"), or an address
  // made for listings (/agencies/..., /companies/..., /directory/...)
  const SELLERS_HEAD = /(?:^|[|\-:]\s*)(?:[\w&\/.+-]+\s+){0,5}(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|integrators|specialists|studios)(?:\s+(?:in|for|near|across)\s+[\w\s,&-]{2,40})?\s*(?:$|[|\-:(])/i;
  const LISTING_PATH = /\/(?:agencies|companies|firms|vendors|providers|directory|directories|listings?|rankings?|top-[\w-]+)\//i;
  const listPage = (title, url) => { const t = S(title); const p = S(url).replace(/^[a-z]+:\/\/[^\/]+/i, '');
    return kindOfResult(url, title, '') === 'list' || SELLERS_HEAD.test(t) || LISTING_PATH.test(p + '/'); };
  /** CMP.role(host, ctx) -> { role, class, by, reason, words } (see above) */
  const role = (h0, ctx) => {
    const o = ctx || {}; const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0);
    const out = (r, cls, by, reason) => ({ role: r, class: cls, by, reason, words: ROLE_WORDS[r] || r, host: h, reg: h ? reg(h) : '' });
    if (!h || !/\./.test(h)) return out('unknown', '', 'rule', 'not a web address');
    const own = host(o.own_domain); if (own && sameOrSub(h, own)) return out('you', '', 'rule', 'your own site');
    const R = reg(h);
    const ov = o.overrides && typeof o.overrides === 'object' ? (o.overrides[h] || o.overrides[R] || '') : '';
    const inL = (v) => listOfH(v).some(d => sameOrSub(h, d) || reg(d) === R);
    if (ov === 'not_competitor' || inL(o.not_competitors)) return out('not_competitor', 'user', 'user', 'you marked it as not a competitor');
    if (ov === 'chosen' || inL(o.chosen) || inL(o.declared)) return out('competitor', 'user', 'user', 'you chose it as a competitor');
    const pr = principalHosts(o);
    if (pr.some(d => sameOrSub(h, d))) return out('your_platform', 'principal', 'rule', 'the maker of a platform your services are built on');
    if (/(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h)) return out('authority', 'government', 'rule', 'a government or public body');
    if (/(^|\.)(edu|ac)\.[a-z]{2}$/.test(h) || /\.edu$/.test(h)) return out('also_ranks', 'education', 'rule', 'a school or university');
    if (ROLE_LISTS.authority.test(h)) return out('authority', 'government', 'rule', 'a government, regulator or standards body');
    if (ROLE_LISTS.listing.test(h)) return out('listing', 'directory', 'rule', 'a directory, review site or marketplace where companies are listed');
    if (ROLE_LISTS.software.test(h)) return sellsSameSoftware(h, o) ? out('competitor', 'software_vendor', 'rule', 'it makes software of a kind you sell') : out('software', 'software', 'rule', 'a maker of software buyers may consider');
    if (ROLE_LISTS.also_ranks.test(h)) return out('also_ranks', 'platform', 'rule', 'a platform, network, publisher or course site that ranks for searches but sells no comparable service');
    if (ROLE_LISTS.enterprise.test(h)) return out('competitor', 'enterprise', 'rule', 'a global consultancy that sells IT and AI services');
    const kc = o.ki && typeof o.ki === 'object' ? (o.ki[h] || o.ki[R] || '') : '';
    if (KI_ROLE[kc]) return out(KI_ROLE[kc], kc, 'ki', 'read from its own pages on the Competitors page');
    const k = kindOfHost(h, own);
    if (k === 'you') return out('you', '', 'rule', 'your own site');
    if (KIND_ROLE[k]) return out(KIND_ROLE[k], k, 'rule', LABEL[k] || k);
    return out('competitor', 'business', 'rule', 'a business site');
  };
  const isCompetitor = (h, ctx) => role(h, ctx).role === 'competitor';
  // the left-out reasons of the competitor gate (the Link Builder stores the code in seo_link_outreach.reason_code; the app reads the words)
  const LEFT_OUT = {
    competitor: 'a competitor of yours: it does not link to a competitor',
    competitor_list: 'a competitor of yours: its own list ranks itself, not you',
    listing: 'a directory or list where companies are listed: add yourself to it instead (see Listings)',
    your_platform: 'the maker of the platform you work with, not a competitor: get listed in its partner directory instead',
    software: 'a software maker, not a competitor: its pages link to its own product, not to service providers'
  };
  /** CMP.oneList({ declared, ki_rows, not_competitors, own_domain, max }) -> { list, chosen, declared, removed } - THE competitor list of a site */
  const oneList = (o0) => {
    const o = o0 || {}; const own = host(o.own_domain); const max = Math.max(1, Number(o.max) || 5);
    const rows = (Array.isArray(o.ki_rows) ? o.ki_rows : []).filter(r => r && r.comp_domain && (!o.site_id || !r.site_id || S(r.site_id) === S(o.site_id)));
    const st = (r) => S(r.status).toLowerCase();
    // FX-LINKS (review R2 M3, 2026-11-18): the client's LATEST decision on a domain wins, whichever row holds it (the market-less row of
    // "Not a competitor" on AI visibility, or a market row of the Competitors page). Site Admin now writes every row of the domain at once;
    // this keeps rows written before that consistent too. A domain with no decision of the client keeps the old rule.
    const at = (r) => { const t = Date.parse(S(r.updated_at)); return Number.isFinite(t) ? t : 0; };
    const latest = new Map();
    for (const r of rows) { if (S(r.status_by) !== 'user' || !['chosen', 'watch', 'dismissed', 'not_competitor'].includes(st(r))) continue;
      const d = host(r.comp_domain); const was = latest.get(d); const offR = ['dismissed', 'not_competitor'].includes(st(r));
      if (!was || at(r) > at(was) || (at(r) === at(was) && offR && !['dismissed', 'not_competitor'].includes(st(was)))) latest.set(d, r); }   // same time (or none): "not a competitor" wins, as before
    const decided = (d) => latest.has(d) ? st(latest.get(d)) : '';
    const chosen = [...new Set(rows.filter(r => st(r) === 'chosen').map(r => host(r.comp_domain)))].filter(d => !decided(d) || decided(d) === 'chosen');
    const offOf = (d) => decided(d) ? ['dismissed', 'not_competitor'].includes(decided(d)) : rows.some(r => host(r.comp_domain) === d && st(r) === 'not_competitor');
    const off = new Set([...listOfH(o.not_competitors), ...[...new Set(rows.map(r => host(r.comp_domain)))].filter(offOf)]);   // the undated list (seo_monitors.not_competitors) has no time to compare: it stays off, as before
    const declared = listOfH(o.declared);
    const list = []; for (const d of [...declared, ...chosen]) { if (!d || (own && sameOrSub(d, own)) || off.has(d) || [...off].some(x => reg(x) === reg(d)) || list.includes(d)) continue; list.push(d); }
    return { list: list.slice(0, max), chosen, declared, removed: [...off] };
  };
  // ---- CR26-R (2026-11-27, client report 2026-11-26 I4, build section 209): who a client may be told to get featured on, listed on or pitch ----
  // devaicon.com read "Get featured on brainboxautomations.com / lumay.ai / rixdigi.com / rulebook.centralbank.ae": three AI agencies selling
  // what it sells (the pages AI cited were their OWN "top companies" lists) and the UAE Central Bank's rulebook; techand.ai read "Get featured on
  // azdan.com" (a Dynamics partner's own partner list) and on microsoft.com (the platform it builds on). The Link Builder had refused two of
  // them the same night, the AI visibility row typed rixdigi.com a rival, and the central bank was in no government list of the regex copies.
  // ONE answer now, for AI visibility (its pr / media / directory / official items and the prospects it hands on), AI Growth's earned media and
  // the app's filter of stored items:
  //  * CMP.REGULATORS / CMP.regulator(host) - a government address or a regulator (central banks, financial / data / telecom regulators) whose
  //    address does not end in .gov. The fit gate (fitGovHost) and the Link Builder (OK.isGov) carry the same list (section 209 holds it equal).
  //  * CMP.registryPage(title, url) - an official list of accredited / approved / registered providers: the one page of an authority a business
  //    can be listed on ("Be listed on"); a rulebook, a law or a strategy page is not one.
  //  * CMP.categoryList(title, url, ctx) - a page that lists companies of the client's own category (its services / topics name it): on a
  //    business's own site it is that business's own list, which ranks itself first and never adds a competitor.
  //  * CMP.pitchTarget({ host, url, title, ctx, named, refused }) -> { ok, as, code, role, why, host }
  //      as: featured (a business site: a guest article, a quote, a mention) | comment (a news site: an expert comment) | listed (a directory,
  //          review site, marketplace or a platform maker's partner directory) | register (an official list of approved providers) |
  //          publish (a social network or forum: post there yourself) | '' (never a target; `code` says why)
  //      code (refused): competitor (chosen, read from its own pages, a global consultancy, or named by an AI answer as a business like yours:
  //          ONE answer is enough), competitor_list (a list of your category on a business's own site), you, your_platform, software,
  //          authority (a government or regulator page that is no registry), search_engine, analyst, also_ranks (a reference, course, job or
  //          code site), not_a_page (a booking, sign-up or contact page), unknown, and the Link Builder's own stored verdicts (refused: { host: code },
  //          read before anything else: it read their pages). ctx is CMP.role's context; named the hosts AI answers name as businesses.
  // CR26 fix round (REVIEW_ENGINE L6): each regulator by its own registrable domain, matched exactly (the address or a subdomain of it): a label
  // with any ending made vara.com (a business) and dataprotection.com "government" everywhere the fit gate types a site
  const REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
  const REG_LIST = { test: (h) => REGULATORS.some(d => h === d || h.endsWith('.' + d)) };
  const GOV_HOST = (h) => /(^|\.)(gov|mil|int|gob|gouv|govt|government)(\.[a-z]{2})?$/.test(h) || /\.(gov|mil)\.[a-z]{2}$/.test(h);
  const regulator = (h0) => { const h = host(h0 && typeof h0 === 'object' ? (h0.domain || h0.host) : h0); return !!h && (GOV_HOST(h) || REG_LIST.test(h)); };
  // the page of an authority a business can be on: an official list or register of approved providers (never "licensed financial institutions",
  // which is who a rule applies to)
  const REGISTRY_T = /\b(?:accredited|approved|registered|certified|authori[sz]ed|licen[cs]ed)\s+(?:[a-z&-]+\s+){0,2}(?:providers?|vendors?|partners?|suppliers?|consultants?|agents?)\b|\b(?:list|register|registry|directory)\s+of\s+(?:the\s+)?(?:accredited|approved|registered|certified|licen[cs]ed|authori[sz]ed|members|providers|partners|vendors|suppliers)\b|\bmembers?(?:hip)?\s+(?:directory|list)\b|\bpublic\s+register\b|\bpartner\s+(?:directory|finder|list)\b/i;
  const slugText = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\/[^\/]+/, '').replace(/[\/_?.&=#+-]+/g, ' ').trim();
  const registryPage = (title, url) => REGISTRY_T.test(S(title)) || REGISTRY_T.test(slugText(url));
  // the client's category words: its services and topics, without the words every list carries
  const CAT_STOP = new Set(('companies company firms firm agencies agency providers provider services service solutions solution partners partner vendors vendor consultants consultant '
    + 'consultancy consultancies consulting developers developer experts expert specialists best top leading list lists guide guides review reviews ranking rankings compared comparison '
    + 'the and for with near across based your our you are what which who how why from into custom new official complete ultimate picks options year '
    + 'uae dubai abu dhabi sharjah ajman emirates gcc saudi ksa riyadh jeddah qatar doha oman muscat bahrain kuwait pakistan karachi lahore islamabad india uk usa london middle east mena').split(/\s+/));
  const SHORT_CAT = new Set(['ai', 'ml', 'bi', 'hr', 'crm', 'erp', 'lms', 'rpa', 'seo', 'iot', 'ux', 'ui']);
  const catWords = (t) => S(t).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(w => w && !CAT_STOP.has(w) && !/^\d+$/.test(w) && (w.length >= 3 || SHORT_CAT.has(w)));
  const categoryList = (title, url, ctx) => {
    if (!listPage(title, url)) return false;
    const o = ctx || {}; const mine = new Set([].concat(o.services || [], o.topics || []).map(x => S(x && typeof x === 'object' ? (x.name || x.label || '') : x)).flatMap(catWords));
    if (!mine.size) return true;   // nothing known of what the client sells: a list of companies on a business's site is taken as that business's own list
    return catWords(S(title) + ' ' + slugText(url)).some(w => mine.has(w));
  };
  const ANALYSTS = RX(['forrester', 'idc', 'mckinsey', 'bcg', 'bain', 'statista', 'marketsandmarkets', 'mordorintelligence', 'grandviewresearch', 'frost', 'cbinsights']);
  const PUBLISH = RX(['linkedin', 'lnkd', 'medium', 'substack', 'reddit', 'quora', 'youtube', 'youtu', 'x', 'twitter', 'facebook', 'instagram', 'tiktok', 'threads', 'pinterest', 'vimeo', 'slideshare', 'tumblr', 'wordpress', 'blogspot']);
  // a business's own blog (lumay.ai/blogs/, rixdigi.com/blog-post/, azdan.com/blog/): its list of companies of your category ranks itself first;
  // a list at a site's root or under /top/ or /rankings/ is an independent list site's own product, judged by the Link Builder on its page
  const BLOG_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:blog|blogs|blog-post|blog-posts|post|posts|insights|articles|resources|knowledge-base|learn)\//i;
  const NOT_A_PAGE = /\/(?:widget|booking|bookings|book-a-(?:call|demo|meeting)|calendar|schedule|checkout|cart|login|log-in|signin|sign-in|signup|sign-up|register|contact(?:-us)?|pricing)(?:\/|$|\?)/i;
  // the Link Builder's stored verdicts (seo_link_outreach.reason_code) that rule a site out as a place to get featured
  const LB_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'page_gone', 'your_platform', 'software', 'client_declined']);
  // CR26 fix round (REVIEW_ENGINE M6): which verdicts are about the SITE (it is a competitor, a government body, sells links, is a platform, the
  // client declined it ...) and which about ONE page (page_gone: the cited article no longer opens). A page verdict never rules out the whole
  // site: it is keyed by the page's address ('url:' + its key); verdicts older than LB_VERDICT_DAYS are read again by the Link Builder, not here
  const HOST_REFUSED = new Set(['competitor', 'competitor_list', 'government', 'platform', 'job_board', 'not_a_site', 'sells_links', 'low_authority', 'your_platform', 'software', 'client_declined']);
  const LB_VERDICT_DAYS = 180;
  const urlKeyOf = (u) => S(u).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  /** the Link Builder's not_fit rows -> { host / registrable domain / 'url:' + page key: code } (rows: seo_link_outreach; now: ms or ISO) */
  const lbVerdicts = (rows, now0) => { const now = typeof now0 === 'number' ? now0 : (Date.parse(S(now0)) || Date.now()); const out = {};
    for (const r of (Array.isArray(rows) ? rows : [])) { if (!r || S(r.status) !== 'not_fit') continue; const c = S(r.reason_code); const h = host(r.prospect_domain); if (!c || !h) continue;
      const at = Date.parse(S(r.checked_at || r.updatedAt || r.updated_at || r.createdAt || r.created_at)); if (c !== 'client_declined' && Number.isFinite(at) && now - at > LB_VERDICT_DAYS * 864e5) continue;   // CR26 final round (REVIEW_VERIFY N8): the client's own "not a fit" never ages out (a person decided it; only our checks are read again)
      if (HOST_REFUSED.has(c) || c === 'listing') { if (!out[h] || c !== 'listing') out[h] = c; const R = reg(h); if (R && !out[R]) out[R] = c; }
      else if (S(r.page_url)) out['url:' + urlKeyOf(r.page_url)] = c; }
    return out; };
  const LB_WORDS = { government: 'a government site: you get on its lists by applying or being accredited, not by a pitch', platform: 'a platform page: a post there belongs to whoever wrote it',
    job_board: 'a job board', not_a_site: 'not a website whose editor could add you', sells_links: 'a site that sells links or posts', low_authority: 'too little authority to matter',
    page_gone: 'the page AI cited no longer opens', client_declined: 'you marked it not a fit' };
  const pitchTarget = (o0) => {
    const o = o0 || {}; const url = S(o.url); const title = S(o.title); const ctx = o.ctx || {};
    const h = host(o.host || (o.domain) || url); const R = h ? reg(h) : '';
    const r = role(h, { ...ctx, url });
    const out = (as, code, why) => ({ ok: !!as, as, code, role: r.role, why, host: h });
    if (r.role === 'unknown') return out('', 'unknown', 'not a web address');
    if (r.role === 'you') return out('', 'you', 'your own site');
    // the Link Builder read their pages: its verdict on the site comes first (a directory verdict is "get listed", every other one rules it out)
    const lb = o.refused && typeof o.refused === 'object' ? S(o.refused[h] || o.refused[R] || (url ? o.refused['url:' + urlKeyOf(url)] : '') || '') : '';
    if (lb === 'listing') return out('listed', 'listing', LEFT_OUT.listing);
    if (LB_REFUSED.has(lb)) return out('', lb, 'the Link Builder checked it and left it out: ' + (LEFT_OUT[lb] || LB_WORDS[lb] || lb));
    if (r.role === 'not_competitor') return out('featured', 'not_competitor', 'you marked it as not a competitor');
    if ((r.role === 'software' || r.role === 'also_ranks') && h === R && kindOfHost(h) === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
    if (r.role === 'authority') return registryPage(title, url) ? out('register', 'registry', 'an official list of approved or registered providers: you get on it by applying')
      : out('', 'authority', 'a government or regulator page: it publishes rules, nobody is featured or listed there; cite it on your own page instead');
    if (r.role === 'your_platform' || r.role === 'software') return partnerDirectory(url) ? out('listed', 'partner_directory', 'the partner directory of a platform maker: get listed there')
      : out('', r.role, LEFT_OUT[r.role]);
    if (r.role === 'listing') return out('listed', 'listing', 'a directory, review site or marketplace where companies are listed');
    if (r.role === 'also_ranks') {
      const k = kindOfHost(h);
      if (k === 'search') return out('', 'search_engine', 'a search engine: where AI looked, not a place to be featured');
      if (PUBLISH.test(h) || k === 'social' || k === 'qa') return out('publish', 'platform', 'a network or forum where you post yourself');
      if (ANALYSTS.test(h)) return out('', 'analyst', 'a research firm: it does not feature providers on request');
      if (k === 'media') return out('comment', 'media', 'a news or media site: editors quote experts');
      if (['reference', 'education', 'job', 'platform', 'help'].includes(k)) return out('', 'also_ranks', 'a reference, course, job or code site: it does not feature providers');
      return out('comment', 'publisher', 'a publisher that covers your topics');
    }
    // a business site: competitor by default (CMP.role); only a page whose publisher shows no sign of selling what you sell may be "featured on"
    if (r.class === 'software_vendor') return out('', 'software', LEFT_OUT.software);   // a software maker (of a kind you may sell): it features its own product
    if (r.by === 'user' || r.by === 'ki' || r.class === 'enterprise') return out('', 'competitor', 'a competitor of yours: a competitor does not feature you');
    const named = listOfH(o.named || []).some(d => sameOrSub(h, d) || reg(d) === R);
    if (named) return out('', 'competitor', 'AI answers name it as a business like yours: a competitor does not feature you');
    if (categoryList(title, url, ctx) && BLOG_PATH.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, ''))) return out('', 'competitor_list', LEFT_OUT.competitor_list);
    if (NOT_A_PAGE.test(url.replace(/^[a-z]+:\/\/[^\/]+/i, '') || '/')) return out('', 'not_a_page', 'a booking, sign-up or contact page, not an article that could name you');
    return out('featured', 'business', 'a business site whose page AI cites; nothing we read says it sells what you sell');
  };
  return { kindOf, kindOfHost, kindOfResult, govSignal, titleParts, select, weight, host, reg, LABEL, role, isCompetitor, oneList, partnerDirectory, listPage, principalHosts, ROLES, ROLE_WORDS, LEFT_OUT, ROLE_LISTS, PRINCIPALS, KI_ROLE, SOFT_CAT,
    REGULATORS, regulator, registryPage, categoryList, pitchTarget, LB_REFUSED, HOST_REFUSED, LB_VERDICT_DAYS, lbVerdicts };
})();
let trigger = {}; try { const t = $('Manual Run').first(); trigger = (t && t.json) || {}; } catch (e) {}
if (trigger.body && typeof trigger.body === 'object') trigger = { ...trigger, ...trigger.body };
const rowsOf = (name) => { try { return $(name).all().map(i => i.json).filter(r => r && typeof r === 'object' && !r.error && Object.keys(r).length); } catch (e) { return []; } };
const normD = (x) => String(x || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '');
const siteIdFor = (d) => 'site_' + d.replace(/[^a-z0-9]+/g, '-');
const listOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\n,;]+/)).map(x => String(x).trim()).filter(Boolean);
const flag = (v, dflt) => (v === undefined || v === null || v === '') ? dflt : !(v === false || /^(false|0|no|off)$/i.test(String(v)));
const DEFAULT_ENGINES = ['chatgpt', 'perplexity', 'gemini', 'claude', 'ai_overview', 'ai_mode'];
const ALL_ENGINES = [...DEFAULT_ENGINES, 'copilot', 'chatgpt_api', 'gemini_api'];   // G6 (2026-10-18): + the ChatGPT and Gemini APIs (DataForSEO LLM Responses), opt-in
// G6 (2026-10-18, AI_VISIBILITY_SPEC.md §10): the panel holds 3-500 questions. A site with NO seo_monitors row starts at 50; a row whose
// field is empty keeps the v4.9 default of 20 (a release never raises an existing site's spend); a stored number is kept. AIP.panelSize
// (_ai_panel.js) is the same rule — harness S200 holds the two to each other.
const panelMaxOf = (m) => { if (!m || !m.site_id) return 50; const v = Number(m.ai_prompts_max); if (m.ai_prompts_max === '' || m.ai_prompts_max == null || !Number.isFinite(v) || v <= 0) return 20; return Math.min(500, Math.max(3, Math.round(v))); };   // v4.12: Copilot (Bing's Copilot Search summary) only when chosen: Bing shows it for few searches (0 of 10 live, 2026-10-10)
// P34-6 (live 2026-10-12): the AI Visibility Tracker and the Backlink Monitor called the business "techand.ai" in every report and in
// the analyst's fact sheet, because the name was read from seo_profiles only — while AI Growth and the Link Builder read the site model
// and say "Tech&". The name now comes through the model (SM.name over the stored seo_sites row, SITE_MODEL_SPEC.md), with the business
// profile first as before; the bare domain is never a name. The AI Pulse does not inline the model kit, so SM is optional here.
const nameOf = (row, prof) => {
  const own = String((prof || {}).business_name || '').trim();
  if (own) return own;
  if (typeof SM === 'undefined') return '';
  const model = SM.stored(row) || null; const nm = model ? SM.name(model) : '';
  return nm && SM.helpers.bare(nm) !== String(row.domain || '').toLowerCase() ? nm : '';
};
function monitorSites(kind) {   // kind: 'ai' | 'backlinks' | 'audit' | 'links' (v4.13 Link Builder)
  const sites = rowsOf('Load Sites').filter(r => r.site_id && r.domain), ladders = rowsOf('Load Ladders').filter(r => r.domain), mons = rowsOf('Load Monitors'), profiles = rowsOf('Load Profiles');
  const kiComps = rowsOf('Load KI Competitors (Mon)').filter(r => r.comp_domain && ['chosen', 'dismissed', 'not_competitor'].includes(String(r.status || '')));   // CR17-F: the Competitors page's choices
  const byDomain = new Map();
  for (const s of sites) { const d = normD(s.domain); if (d && !byDomain.has(d)) byDomain.set(d, { ...s, domain: d, keywords: listOf(s.keywords).map(k => k.toLowerCase()), virtual: false }); }
  for (const l of ladders) { const d = normD(l.domain); if (d && !byDomain.has(d)) byDomain.set(d, { site_id: siteIdFor(d), domain: d, country: l.country || '', location_code: Number(l.location_code) || 0, language_code: l.language_code || 'en', email: l.email || '', callback_url: l.callback_url || '', keywords: [], status: 'active', source: 'ladder', virtual: true }); }
  for (const s of byDomain.values()) { if (s.email && s.callback_url) continue; const l = ladders.find(l => normD(l.domain) === s.domain && (l.email || l.callback_url)); if (l) { s.email = s.email || l.email || ''; s.callback_url = s.callback_url || l.callback_url || ''; } }
  const want = normD(trigger.domain) || String(trigger.site_id || '').trim();
  const cycle = ST.cycleOf(trigger);
  let list = [...byDomain.values()];
  let cycle_why = '';
  if (want) {
    list = list.filter(s => s.domain === want || s.site_id === want);
    if (!list.length && normD(trigger.domain) && !cycle) list = [{ site_id: siteIdFor(normD(trigger.domain)), domain: normD(trigger.domain), country: trigger.country || '', location_code: Number(trigger.location_code) || 0, language_code: trigger.language_code || 'en', email: '', callback_url: '', keywords: [], status: 'active', source: 'adhoc', virtual: true, adhoc: true }];
    // a cycle run honours the pause, as the schedule always did (an on-demand run is the owner asking, so it still runs)
    if (cycle) {
      if (!list.length) cycle_why = 'no tracked website matches "' + want + '", so this cycle job had nothing to run';
      else if (list.every(s => String(s.status || 'active') === 'paused')) cycle_why = list[0].domain + ' is paused, so its weekly cycle runs nothing until it is resumed';
      list = list.filter(s => String(s.status || 'active') !== 'paused');
    }
  } else list = list.filter(s => String(s.status || 'active') !== 'paused');
  const on_demand = !!want && !cycle;
  const out = list.map(s => {
    const m = mons.find(x => x.site_id === s.site_id) || {};
    const p = profiles.find(x => x.site_id === s.site_id) || {};
    const engines = [...new Set(listOf(m.ai_engines).map(e => e.toLowerCase()).filter(e => ALL_ENGINES.includes(e)))];
    const settings = { ai_visibility: flag(m.ai_visibility, true), backlinks: flag(m.backlinks, true), audit_monthly: flag(m.audit_monthly, true), engines: engines.length ? engines : DEFAULT_ENGINES,
      prompts_max: panelMaxOf(m), pulse: flag(m.ai_pulse, true),
      // G6: who asks (buyer roles), where (extra markets, CC-lang) and how the daily pulse samples the panel ('' auto | sample | full; N a week)
      personas: listOf(m.ai_personas).slice(0, 6), markets: listOf(m.ai_markets).slice(0, 5), pulse_mode: String(m.ai_pulse_mode || '').toLowerCase().trim(),
      pulse_per_week: Number.isFinite(Number(m.ai_pulse_per_week)) && Number(m.ai_pulse_per_week) >= 1 ? Math.min(6, Math.round(Number(m.ai_pulse_per_week))) : 0, growth: flag(m.ai_growth, true), link_builder: flag(m.link_builder, true),
      ai_pages_month: m.ai_pages_month === '' || m.ai_pages_month == null || !Number.isFinite(Number(m.ai_pages_month)) ? 2 : Math.min(8, Math.max(0, Math.round(Number(m.ai_pages_month)))), audit_pages: Math.min(1000, Math.max(50, Number(m.audit_pages) || 200)), audit_js: flag(m.audit_js, false),
      // CR17-F: ONE competitor list per site - what the client declared in Site settings (and the start named), plus what it chose (the
      // Competitors page, or "Mark as competitor" anywhere: seo_ki_competitors status chosen, KI on or off), minus what it marked not a
      // competitor (status dismissed, status_by user). devaicon chose 5 competitors there and every monitor said "no competitor set is declared".
      competitors: CMP.oneList({ site_id: s.site_id, own_domain: s.domain, declared: [...listOf(m.competitors), ...listOf(trigger.competitors)].map(normD), ki_rows: kiComps, max: 5 }).list,
      brand_names: [...new Set([...listOf(m.brand_names), ...listOf(trigger.brand_names), p.business_name || '', nameOf(s, p)].map(x => String(x).trim()).filter(Boolean))], stored: !!m.site_id };
    // W2-E3 (2026-10-23, WAVE2_CONTRACTS.md §4): the owner's engine and coverage options, every one off / empty by default (cost and behaviour unchanged)
    Object.assign(settings, { claude_weekly: flag(m.ai_claude_weekly, false), pulse_engines_raw: String(m.ai_pulse_engines || '').trim(), persona_context: flag(m.ai_persona_context, false),
      fanout_check: Number.isFinite(Number(m.ai_fanout_check)) && Number(m.ai_fanout_check) > 0 ? Math.min(200, Math.round(Number(m.ai_fanout_check))) : 0, demand_market: flag(m.ai_demand_market, false) });
    // AI-FOCUS (2026-10-27, docs/ai-panel-focus-2026-10-27 §4.7): what the daily pulse asks - 'focus' (the questions of the ladders and pages the client
    // works on, and the pinned ones) or 'all'. A site with NO seo_monitors row starts at 'focus'; a stored row whose field is empty keeps 'all', so a
    // release never changes what an existing site measures or pays. ai_focus_mode 'off' keeps the panel as it is (no automatic additions or retirements).
    Object.assign(settings, { pulse_scope: String(m.ai_pulse_scope || '').toLowerCase().trim() === 'focus' || (!m.site_id && !String(m.ai_pulse_scope || '').trim()) ? 'focus' : 'all',
      focus_mode: String(m.ai_focus_mode || '').toLowerCase().trim() === 'off' ? 'off' : 'auto', focus_pick: String(m.ai_focus_pick || '') });   // CR1201-COV: the owner's topic choice
    // AIR (2026-11-06, CONTRACTS.md §2 / §4): the AI-ranking mode and its flags, every one OFF when empty ({ mode, reserve, fanout_n, mentions, brave }).
    // Read as `s.settings.rank.mode`; no plan, report or callback copies `settings` whole, so this field never reaches a client.
    settings.rank = AIRF.settingsOf(m);
    // CR17-F: the domains the client marked not a competitor (only when there are some: a site with none keeps its settings as before)
    { const nots = CMP.oneList({ site_id: s.site_id, own_domain: s.domain, ki_rows: kiComps }).removed; if (nots.length) settings.not_competitors = nots; }
    const o = { ...s, business_name: nameOf(s, p), settings, profile: { business_name: p.business_name || '', business_type: p.business_type || '', city: p.city || '', phone: p.phone || '', street_address: p.street_address || '', author_name: p.author_name || '',
      region: p.region || '', country_code: p.country_code || '', public_email: p.public_email || '', price_range: p.price_range || '', service_areas: p.service_areas || '', opening_hours: p.opening_hours || '' } };
    if (on_demand) { if (trigger.email) o.email = trigger.email; if (trigger.callback_url) o.callback_url = trigger.callback_url; if (trigger.country) o.country = trigger.country; if (Number(trigger.location_code)) o.location_code = Number(trigger.location_code); if (trigger.language_code) o.language_code = trigger.language_code; }
    o.request_id = String(trigger.request_id || s.request_id || '');
    o.cycle = cycle;   // null outside a cycle run
    return o;
  });
  const flagOf = { ai: 'ai_visibility', backlinks: 'backlinks', audit: 'audit_monthly', links: 'link_builder' }[kind];
  // a switched-off job is honoured by every run but an on-demand one (the scheduled rule, and now the cycle's too)
  const kept = on_demand ? out : out.filter(s => s.settings[flagOf]);
  if (cycle && !cycle_why && out.length && !kept.length) cycle_why = ({ ai: 'AI visibility', backlinks: 'the backlink monitor', audit: 'the monthly audit', links: 'the Link Builder' }[kind] || kind) + ' is switched off for ' + out[0].domain + ', so this cycle job runs nothing';
  return { list: kept, on_demand, want, trigger, total: byDomain.size, cycle, cycle_why };
}

// ---- fit gate (2026-10-11, FIX_PLAN D4 / D8): ONE rule for keywords that no page of this website should target. Inlined by the build
// (the FIT_GATE placeholder) into Analyze Keywords (full report: keyword gap, easy wins, opportunities), Rank Keywords (discovery), Ladder Pool /
// Ladder Plan (ladder rungs and the main keyword), Relevance Chunks (the brands the AI screen is told about) and Brief Context (the hub
// page's cluster list); a copy goes to harness/code_v4/_fit_gate.js as a shim (S34). fitGate(keyword, ctx) -> { ok: true } or
// { ok: false, reason, detail } with reason one of:
//   'own brand'    — the keyword names the website itself (its domain label, 4+ letters);
//   'navigational' — DataForSEO Labs says the intent is navigational (ctx.intent);
//   'government'   — the keyword is a public body or an identity document and nothing else (FTA, EmaraTax, MoHRE, GDRFA, ICP, RTA, DEWA,
//                    ZATCA, GOSI, "ministry …", "… authority", Emirates ID, UAE Pass, visa / labour card status …), or a body with a portal /
//                    status word ("fta portal", "emirates id status"), or, with its results page in hand (ctx.serp), 3+ of the top 5 results
//                    are on government hosts (.gov / .gov.xx / .gouv.xx / u.ae …);
//   'portal'       — a login / portal / password / status check / renewal / verification / application task: people want the owner's own site;
//   'off topic'    — with topics on file (ctx.topics, R13): under a quarter of the keyword's own words have anything to do with what the
//                    site sells ("character ai", "mofa attestation dubai", "mh enterprises uae");
//   'too broad'    — with topics on file: nothing but generic or place words is left of it ("ai", "google ai", "microsoft ai");
//   'other brand'  — one of its words is the label of a declared competitor (cleartax.com ↔ "cleartax"), of a domain on the results page
//                    (facts.ae ↔ "facts"), or a brand name AI uses for another company (seo_cache ai_brands: name -> domain); with the
//                    keyword's own results page in hand also when one domain whose label is in the keyword holds 3+ of the top 5.
// Bounds, so that legitimate keywords survive:
//   * a public body with a topic word is a topic, not a destination: "zatca e invoicing", "fta vat registration", "mohre wps" are kept — only
//     the body alone (plus country words) or with a portal / status word is refused;
//   * a portal word with a content / buying word is kept ("best erp software with mobile login", "emaratax registration guide"); a plain
//     category noun is not enough ("erp software login" is still a login);
//   * a results-page or AI-named brand with a partner-type word ("sap implementation dubai", "microsoft dynamics 365 partner uae") or a
//     comparison word ("facts erp vs odoo") is kept; a declared competitor is kept only when compared ("cleartax vs zoho"); a results-page
//     label (often a dictionary word) counts only where a product name sits — first, or right before a category word ("facts erp", not
//     "erp facts and figures guide");
//   * a domain label shorter than 4 letters, a word of the keyword being researched (ctx.protect: head term / seeds / services) or a generic
//     word (erp, software, tax …) never counts as a brand; "www", "m", "app" prefixes are dropped before the label is taken.
// Relevance to the website's services is NOT judged here. ctx.relevance (FIX_PLAN G19) is the hook: a function (keyword) -> { ok, reason,
// detail } called last, so the first version of G19 plugs in without touching the callers.
const FIT_CFG = { min_label: 4, serp_top: 5, serp_hold: 3 };
const FIT_STOP = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'my', 'your', 'our', 'is', 'are', 'what', 'how', 'me']);
const FIT_GEO = new Set(['uae', 'u.a.e', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'fujairah', 'ras', 'al', 'khaimah', 'umm', 'quwain', 'emirates', 'gcc', 'saudi', 'arabia', 'ksa', 'riyadh', 'jeddah', 'qatar', 'doha', 'oman', 'muscat', 'bahrain', 'kuwait', 'egypt', 'india', 'pakistan', 'uk', 'usa', 'us', 'online', 'portal',
  // KW-GATE (2026-10-21): regions and the markets e-invoicing and ERP searches name ("e invoicing europe", "belgium", "bpo company in middle east")
  'middle', 'east', 'mena', 'emea', 'apac', 'europe', 'european', 'eu', 'africa', 'asia', 'belgium', 'germany', 'france', 'netherlands', 'italy', 'spain', 'portugal', 'poland', 'austria',
  'switzerland', 'ireland', 'luxembourg', 'denmark', 'sweden', 'norway', 'finland', 'greece', 'singapore', 'malaysia', 'australia', 'zealand', 'canada', 'japan', 'china', 'turkey', 'jordan', 'lebanon',
  'morocco', 'nigeria', 'kenya', 'london', 'england', 'britain', 'america', 'states', 'united', 'world', 'worldwide', 'global']);
// R13 (2026-10-13): 'ai' joined this list — it is a category word, not a topic. With it in, "ai" (165,000/mo) and "google ai" are left with
// nothing of their own ("too broad") while "character ai", "humanize ai", "meta ai" and "blackbox ai" are judged on the word that is really
// theirs; a keyword that names a service of the site ("ai automation uae") still matches on that service's own words.
const FIT_GENERIC = new Set(['ai', 'software', 'softwares', 'services', 'service', 'erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'tax', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll', 'finance', 'financial', 'cloud', 'digital', 'online', 'web', 'data', 'tech', 'technology', 'technologies', 'solutions', 'solution', 'systems', 'system', 'business', 'company', 'group', 'global', 'international', 'gulf', 'arab', 'arabia', 'emirates', 'national', 'consulting', 'consultants', 'consultancy', 'partners', 'partner', 'network', 'news', 'blog', 'guide', 'guides', 'info', 'best', 'top', 'free', 'app', 'apps', 'shop', 'store', 'market', 'media', 'academy', 'institute', 'university', 'school', 'bank', 'pay', 'pro', 'plus', 'hub', 'one', 'first', 'smart', 'easy', 'get', 'go', 'ae', 'com', 'net', 'org', 'home', 'house', 'world', 'city', 'daily', 'times', 'post', 'review', 'reviews', 'compare', 'comparison', 'list', 'directory', 'jobs', 'careers', 'businesses', 'companies', 'firms', 'wiki', 'wikipedia', 'youtube', 'linkedin', 'facebook', 'instagram', 'twitter', 'reddit', 'quora', 'medium', 'google', 'microsoft', 'amazon', 'apple']);
const FIT_GOV_WORDS = /\b(ministry|ministries|authority|authorities|federal|government|govt|municipality|municipal|embassy|consulate|police|courts?|customs|immigration|department of|public prosecution|parliament|chamber of commerce|free zone authority)\b/;
// KW-GATE (2026-10-21): other countries' tax and identity bodies too ("hmrc vat login" was a plain portal refusal, not a government one)
const FIT_GOV_NAMES = /\b(hmrc|irs|cra|ato|finanzamt|elster|agenzia entrate|belastingdienst|skatteverket|spf finances|dgfip|impots\.gouv|fta|emaratax|emara ?tax|tax authority|mohre|mohap|mofa|moec|gdrfa|icp|ica|rta|dewa|sewa|fewa|addc|aadc|dha|doh|ded|tdra|adjd|ejari|dubai land department|dld|dubai economy|dubai courts|zatca|gazt|gosi|qiwa|absher|muqeem|mudad|hrsd|misa|nafath|tawtheeq|uae pass|smart pass|amer cent(er|re)|tasheel|tawjeeh|emirates id|emirates identity|national id|i ?d card|identity card|labou?r card|work permit status|visa status|visa check|passport status|establishment card|golden visa status|trn verification|trn check|trn lookup|tax registration number check)\b/;
const FIT_PORTAL = /\b(log ?in|logins|sign ?in|sign ?up|password|passwords|portal|portals|e ?services?|customer care|customer service number|helpline|toll ?free|contact number|phone number|status|status check|check status|status enquiry|application status|track(ing)? (status|application|order)|renewal|renew|verification|verify|apply online|online application|download (the )?app|app download|complaint|complaints|fine check|traffic fines?|balance check|otp)\b/;
// content / buying words that turn a portal or government query into a topic ("best erp software with mobile login", "emaratax registration guide");
// plain category nouns (software, system, services …) do not — "erp software login" is still a login
const FIT_CONTENT = /\b(best|top|vs|versus|compar(e|ison)|review|reviews|alternatives?|how to|guide|guides|checklist|requirements?|pricing|price|prices|cost|costs|quote|quotes|hire|consultan(t|ts|cy|cies)|consulting|partner|partners|provider|providers|vendor|vendors|agency|agencies|accredited|approved|certified|compliant|compliance|implementation|integration|integrations|training|course|courses|template|templates|examples?|explained|meaning|benefits|registration|register|filing|return|returns|refund|refunds|deadline|deadlines|penalt(y|ies)|rules?|regulations?|free trial|demo|tutorial|steps|process|procedure)\b/;
const FIT_PARTNER = /\b(partner|partners|partnership|reseller|resellers|implementation|implement|implementer|implementers|consultan(t|ts|cy|cies)|consulting|integration|integrations|integrate|migration|migrate|support|training|developer|developers|development|customi[sz]ation|customi[sz]e|add-?ons?|plugins?|specialist|specialists|expert|experts|agency|agencies|services?)\b/;
// R60: the words of a public body's own service to a person (with FIT_GOV_NAMES only): nothing a business sells is left once they are taken out
const FIT_GOV_SERVICE = /^(attestation|attestations|attest|attested|legali[sz]ation|legali[sz]e|apostille|notari[sz]ation|passport|passports|visa|visas|residency|iqama|renewal|renew|renewing|fines?|penalty|appointment|appointments|booking|stamp|stamping|medical|fitness|typing|cancellation|cancel|replacement|lost|reprint|fees?|charges?|timings?|working|hours|office|offices|centre|center|centres|centers|near|location|locations|track|tracking|apply|application|form|forms|download|print|copy|expiry|expired|validity|valid|enquiry|inquiry|document|documents|certificate|certificates|degree|degrees|diploma|marriage|birth|educational|personal)$/;
// B-3 (2026-10-17, re-rating 2026-10-17, exec 767): the same refusal WITHOUT a body's name. "mofa attestation dubai" was refused but "uae document
// attestation" and "mofa document attestation" were offered as keyword-gap targets under a High finding: attesting, legalising or notarising a
// person's document is a public service whatever words surround it. A keyword whose own words are such a service word plus document / service
// words is refused as 'government'; "attestation software" or "document attestation management system" keep a product word and stay.
const FIT_DOC_SERVICE = /^(attestation|attestations|attest|attested|attesting|apostille|legali[sz]ation|legali[sz]e|notari[sz]ation|notari[sz]e|notary)$/;
// B-3: a person looking for work is not a buyer ("finance jobs in uae", "finance manager jobs in uae" were offered as easy wins). A job word with no
// product word ("recruitment software", "hr jobs portal system") is refused as 'job search'.
const FIT_JOBS = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|walk ?in interviews?|job openings?|cv|resume)\b/;
const FIT_COURSE_ONLY = /\b(courses?|bootcamps?|diploma|degree|syllabus|exam|exams|dumps|study material)\b/;
const FIT_PRODUCT = /\b(software|system|systems|platform|platforms|tool|tools|app|apps|module|modules|solution|solutions|crm|erp|hrms|hcm|ats|portal software)\b/;
// B-3: words common enough in English that, lifted out of a longer service NAME, they say nothing about the topic: "intelligent" out of
// "Intelligent Document Processing" let "intelligent software solutions" (another company's name) through; "management" out of "Supply Chain
// Management" let "top facilities management companies uae" through; "commerce" out of "Dynamics 365 Commerce" let "commercial companies law
// uae" through. Such a word counts as on topic only when the keyword carries the whole name, or at least two of its words (fitTopic).
const FIT_COMMON = new Set(['management', 'manager', 'document', 'documents', 'processing', 'process', 'processes', 'intelligent', 'intelligence', 'central', 'operations', 'operation', 'operational',
  'project', 'projects', 'field', 'customer', 'customers', 'client', 'clients', 'sales', 'human', 'resources', 'resource', 'commerce', 'commercial', 'supply', 'chain', 'identity', 'model', 'models',
  'predictive', 'virtual', 'desktop', 'studio', 'builder', 'factory', 'pipeline', 'pipelines', 'modernization', 'modernisation', 'enterprise', 'enterprises', 'advanced', 'modern', 'integrated',
  'unified', 'professional', 'premium', 'standard', 'basic', 'core', 'general', 'public', 'private', 'social', 'mobile', 'facility', 'facilities', 'experience', 'insights', 'transformation',
  'innovation', 'value', 'impact', 'productivity', 'efficiency', 'assets', 'asset', 'people', 'team', 'teams', 'growth', 'performance']);
const FIT_COMPARE = /\b(vs|versus|compare|comparison|alternatives?|instead of|better than|difference between|against)\b/;
// F-KW (2026-10-20, finding 8): letters and digits of EVERY script, not a-z only. An Arabic keyword ("برنامج محاسبة في الإمارات") was
// no tokens at all, so a ladder the client chose in Arabic was set aside as `empty` and every Arabic item key was ''. NFKC folds
// full-width and compatibility forms, toLowerCase (never the locale form) folds case; marks (\p{M}) stay inside their word.
const FIT_SPLIT = /[^\p{L}\p{M}\p{N}.]+/u, FIT_SPLIT_WORDS = /[^\p{L}\p{M}\p{N}]+/u;
const fitLow = (s) => String(s || '').normalize('NFKC').toLowerCase();
// KWL-RES D2 (2026-10-21 live keyword test, exec 111): "artificial intelligence consultancy" (170/mo, KD 5) was judged "not one of the services
// you listed" while "AI consulting" was the first service declared: the topic words never read "artificial intelligence" as "ai". fitSyn writes
// one spelling for the same thing, and the topic paths run it on BOTH sides (the keyword and the client's services / topics), so it can only
// make two spellings of one subject agree. An acronym the rules already treat as a category ("ai", "erp", "crm") is the canonical form; "ml"
// and "bi" are written out (a two-letter word is never a topic word on its own); advisory and advisor read as "consultant"; every spelling
// of e-invoicing reads as "e invoicing" (so "invoicing" stays a word of it).
const FIT_SYNONYMS = [[/\bartificial[\s-]+intelligence\b/g, 'ai'], [/\bcustomer[\s-]+relationship[\s-]+management\b/g, 'crm'], [/\benterprise[\s-]+resource[\s-]+planning\b/g, 'erp'],
  [/\bml\b/g, 'machine learning'], [/\bbi\b/g, 'business intelligence'],
  [/\b(?:advisory|advisors?|advisers?)\b/g, 'consultant'],   // consultancy, consulting and consultant already agree (one stem, "consult"); a consultant word stays a word of its own ("hire ai consultant dubai")
  [/\b(?:e[\s-]?|electronic[\s-]+)(invoic\w*)/g, 'e $1'],
  // N1 (KW recheck 2026-10-21, exec 149): "d365 cloud migration uae" was out for a Dynamics 365 partner: d365 is how buyers write Dynamics 365
  [/\b(?:d365|dynamics365|ms ?d365)\b/g, 'dynamics 365']];
const fitSyn = (s) => FIT_SYNONYMS.reduce((t, [re, to]) => t.replace(re, to), String(s || '').normalize('NFKC').toLowerCase());
const fitTokens = (s) => fitLow(s).replace(/[’']/g, '').split(FIT_SPLIT).map(t => t.replace(/^\.+|\.+$/g, '')).filter(t => t.length > 1 && !FIT_STOP.has(t));
const fitHost = (d) => String(d || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^(www|m|app|en|ar)\./, '');
// CR26-R (2026-11-27, build section 209): the regulators whose address does not end in .gov (a central bank's rulebook is a government
// source); the same list as CMP.REGULATORS in _competitors.js (section 209 holds the two equal). Matched as whole labels before a public ending.
// CR26 fix round (L6): the regulators by their own registrable domains, matched exactly (CMP.REGULATORS holds the same list, build section 209)
const FIT_REGULATORS = ['centralbank.ae', 'centralbank.ie', 'cbuae.gov.ae', 'rbi.org.in', 'sbp.org.pk', 'fca.org.uk', 'ico.org.uk', 'cma.org.sa', 'dfsa.ae', 'vara.ae', 'qfcra.com', 'bankofengland.co.uk', 'ofcom.org.uk', 'cnil.fr', 'bafin.de', 'finma.ch', 'dataprotection.ie', 'uaelegislation.gov.ae'];
const fitRegulator = (h) => FIT_REGULATORS.some(d => h === d || h.endsWith('.' + d));
const fitGovHost = (d) => { const h = fitHost(d); return /(^|\.)gov(\.[a-z]{2,3})?$/.test(h) || /(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$/.test(h) || /(^|\.)mil(\.[a-z]{2})?$/.test(h) || /(^|\.)(u\.ae|government\.ae|dubai\.ae|abudhabi\.ae|sharjah\.ae|ajman\.ae|rak\.ae|tax\.gov\.ae|europa\.eu)$/.test(h) || fitRegulator(h); };
// the brand label(s) of a domain: "facts.ae" -> ["facts"], "northwind-erp.com" -> ["northwind"] (generic / short parts dropped), "e-invoicing.ae" -> []
const fitLabels = (domain, protect) => { const h = fitHost(domain); if (!h) return []; const first = h.split('.')[0]; const parts = [...new Set([first, ...first.split(/[-_]/)])];
  return parts.map(p => p.replace(/[^a-z0-9]/g, '')).filter(p => p.length >= FIT_CFG.min_label && !FIT_GENERIC.has(p) && !FIT_GEO.has(p) && !(protect || []).includes(p)); };
// F-KW (2026-10-20, finding 5): a label is the website's own BRAND only when it is distinctive. A label that splits entirely into category,
// generic or place words, or into the words of the keyword or of what the client protected (its ladder heads, its services), describes what
// the site sells ("erp-software.ae", "crmexperts.ae", "accountingsoftware.ae", "interiordesign-dubai.com"); it is not a name, and a keyword
// built from those words is the client's own subject. "techand" does not split ("tech" + the stop word "and" is not allowed), so "techand crm"
// stays the site's own brand. The label itself is never part of its own vocabulary, so "crmexperts reviews" (one word) is still the brand.
const FIT_CATEGORY = new Set(['expert', 'experts', 'specialist', 'specialists', 'consultant', 'advisor', 'advisors', 'advisory', 'agency', 'agencies', 'design', 'designs', 'designer', 'designers',
  'interior', 'interiors', 'outsourcing', 'marketing', 'seo', 'legal', 'law', 'lawyer', 'lawyers', 'clinic', 'clinics', 'dental', 'medical', 'health', 'care', 'realty', 'property', 'properties', 'homes',
  'travel', 'tours', 'logistics', 'cargo', 'shipping', 'trading', 'auto', 'autos', 'cars', 'motors', 'insurance', 'printing', 'events', 'cleaning', 'maintenance', 'security', 'training', 'courses',
  'implementation', 'integration', 'migration', 'support', 'hosting', 'it', 'hr', 'audit', 'auditing', 'bookkeeping', 'consult', 'advice', 'pros', 'works', 'labs', 'studio', 'studios',
  'center', 'centre', 'source', 'point', 'zone', 'link', 'links', 'line', 'now', 'hq', 'co', 'inc', 'llc', 'ltd', 'fz', 'fzco', 'fze', 'dmcc']);
const fitWordBreak = (label, vocab) => { const n = label.length; const ok = new Array(n + 1).fill(false); ok[0] = true;
  for (let i = 1; i <= n; i++) for (let j = Math.max(0, i - 30); j < i; j++) if (ok[j] && vocab.has(label.slice(j, i))) { ok[i] = true; break; }
  return ok[n]; };
const fitOwnLabels = (domain, toks, protect) => fitLabels(domain, []).filter(l => {
  const words = [...FIT_GENERIC, ...FIT_GEO, ...FIT_CATEGORY, ...(toks || []), ...(protect || [])].map(w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(w => w.length >= 2 && w !== l && !FIT_STOP.has(w));
  const vocab = new Set(); for (const w of words) { vocab.add(w); vocab.add(w + 's'); if (w.length > 3 && w.endsWith('s')) vocab.add(w.slice(0, -1)); }
  vocab.delete(l);
  return !fitWordBreak(l, vocab); });
// the learned "name -> domain" map from seo_cache rows (key ai_brands:<site_id>), any shape of row list
const fitLearnedBrands = (rows) => { const out = {}; for (const r of (rows || [])) { const j = r && r.json ? r.json : r; if (!j || typeof j !== 'object' || !/^ai_brands:/.test(String(j.key || ''))) continue; let v = j.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } if (v && typeof v === 'object') for (const [name, d] of Object.entries(v)) if (name && d) out[String(name)] = String(d); } return out; };
// the organic domains of a DataForSEO SERP answer, in rank order (for ctx.serp)
// ---- KW-GATE (2026-10-21, keyword accuracy set: in recall 54%): Arabic keywords are READ, not guessed ----
// Every Arabic keyword was "0% of its own words match" (the topics are English), so "استشارات الذكاء الاصطناعي في دبي" (AI consulting in Dubai)
// was refused as off topic and "وظائف الذكاء الاصطناعي في دبي" (AI jobs in Dubai) was refused for the wrong reason. The keyword is normalised
// (alef forms, ta marbuta, alef maqsura, hamza seats, diacritics, tatweel, Arabic digits), split, its article / prefixes taken off, and the
// common search words are mapped to the English words the rules below already judge, through a small glossary (phrases first). No
// machine translation call. A word the glossary does not know stays as it is (fitTopic treats it as unread, not as evidence either way).
const FIT_AR = /[؀-ۿ]/;
const FIT_AR_PHRASES_SRC = [['ذكاء اصطناعي', 'ai'], ['فاتوره الكترونيه', 'e invoicing'], ['فواتير الكترونيه', 'e invoicing'], ['فوتره الكترونيه', 'e invoicing'],
  ['فوتره', 'invoicing'], ['ضريبه قيمه مضافه', 'vat'], ['قيمه مضافه', 'vat'], ['تخطيط موارد موسسات', 'erp'], ['تخطيط موارد', 'erp'], ['موارد بشريه', 'hr'],
  ['اداره علاقات عملاء', 'crm'], ['علاقات عملاء', 'crm'], ['هويه اماراتيه', 'emirates id'], ['بطاقه هويه', 'id card'], ['وزاره خارجيه', 'ministry of foreign affairs'],
  ['هيئه اتحاديه للضرائب', 'fta'], ['هيئه اتحاديه ضرائب', 'fta'], ['تعلم اله', 'machine learning'], ['ابو ظبي', 'abu dhabi'], ['راس خيمه', 'ras al khaimah'],
  ['خدمه عملاء', 'customer service'], ['تسجيل دخول', 'login'], ['سيره ذاتيه', 'cv'], ['عن بعد', 'remote']];
const FIT_AR_WORDS_SRC = { 'استشارات': 'consulting', 'استشاره': 'consulting', 'استشاري': 'consulting', 'استشاريه': 'consulting', 'مستشار': 'consultant', 'مستشارين': 'consultants', 'مستشارون': 'consultants',
  'شركه': 'company', 'شركات': 'companies', 'مكتب': 'firm', 'برنامج': 'software', 'برامج': 'software', 'نظام': 'system', 'انظمه': 'systems', 'حلول': 'solutions', 'خدمات': 'services',
  'خدمه': 'service', 'تطبيق': 'app', 'تطبيقات': 'apps', 'منصه': 'platform', 'اتمته': 'automation', 'ذكاء': 'intelligence', 'اصطناعي': 'artificial', 'فاتوره': 'invoice', 'فواتير': 'invoices',
  'الكترونيه': 'electronic', 'الكتروني': 'electronic', 'ضريبه': 'tax', 'ضرائب': 'tax', 'ضريبي': 'tax', 'محاسبه': 'accounting', 'محاسبي': 'accounting', 'محاسب': 'accountant', 'محاسبين': 'accountants',
  'راتب': 'salary', 'رواتب': 'salary', 'وظائف': 'jobs', 'وظيفه': 'job', 'توظيف': 'recruitment', 'دوره': 'course', 'دورات': 'courses', 'تدريب': 'training', 'شهاده': 'certificate', 'شهادات': 'certificates',
  'تصديق': 'attestation', 'توثيق': 'attestation', 'تجديد': 'renewal', 'هويه': 'id', 'تاشيره': 'visa', 'اقامه': 'residency', 'جواز': 'passport', 'حكومه': 'government', 'حكومي': 'government',
  'حكوميه': 'government', 'وزاره': 'ministry', 'هيئه': 'authority', 'بوابه': 'portal', 'تسجيل': 'registration', 'دخول': 'login', 'سعر': 'price', 'اسعار': 'prices', 'تكلفه': 'cost', 'افضل': 'best',
  'اكبر': 'top', 'مايكروسوفت': 'microsoft', 'دايناميكس': 'dynamics', 'داينامكس': 'dynamics', 'ديناميكس': 'dynamics', 'كوبايلوت': 'copilot', 'سيلزفورس': 'salesforce', 'ساب': 'sap',
  'اوراكل': 'oracle', 'نتسويت': 'netsuite', 'اودو': 'odoo', 'دبي': 'dubai', 'امارات': 'uae', 'اماراتي': 'uae', 'اماراتيه': 'uae', 'ابوظبي': 'abu dhabi', 'شارقه': 'sharjah', 'عجمان': 'ajman',
  'سعوديه': 'saudi', 'رياض': 'riyadh', 'جده': 'jeddah', 'قطر': 'qatar', 'دوحه': 'doha', 'مصر': 'egypt', 'كويت': 'kuwait', 'بحرين': 'bahrain', 'عمان': 'oman', 'خليج': 'gcc',
  'كيف': 'how to', 'ماهي': 'what is', 'ماهو': 'what is', 'ما': 'what', 'هو': '', 'هي': '', 'في': '', 'من': '', 'على': '', 'الى': '', 'عن': '', 'مع': 'with', 'او': '', 'و': '',
  'مبيعات': 'sales', 'بيع': 'sales', 'ماليه': 'finance', 'مالي': 'finance', 'اعمال': 'business', 'سحابه': 'cloud', 'سحابي': 'cloud', 'بيانات': 'data', 'امن': 'security', 'سيبراني': 'cyber',
  'تسويق': 'marketing', 'موقع': 'website', 'عقارات': 'real estate', 'تصنيع': 'manufacturing', 'مخزون': 'inventory', 'تنفيذ': 'implementation', 'شريك': 'partner', 'شركاء': 'partners',
  'مرخص': 'certified', 'معتمد': 'certified', 'معتمده': 'certified', 'متطلبات': 'requirements', 'دليل': 'guide', 'مقارنه': 'comparison', 'مجاني': 'free', 'تحميل': 'download' };
const fitArNorm = (s) => String(s || '').normalize('NFKC').replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/ـ/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
// the glossary in the same normal form as the keyword (so "وظائف" and "وظايف", "شركة" and "شركه" are one word)
const FIT_AR_WORDS = Object.fromEntries(Object.entries(FIT_AR_WORDS_SRC).map(([k, v]) => [fitArNorm(k), v]));
const FIT_AR_PHRASES = FIT_AR_PHRASES_SRC.map(([k, v]) => [fitArNorm(k), v]);
// the article and the one-letter prefixes glued to it ("الامارات", "بالامارات", "للشركات"); a word of 3 letters or less is never cut
const fitArStem = (w) => { if (FIT_AR_WORDS[w] !== undefined) return w; const m = w.match(/^(?:وال|بال|كال|فال|لل|ال)(.{2,})$/); if (m && m[1].length >= 2) return m[1];
  const v = w.match(/^و(.{3,})$/); return v && FIT_AR_WORDS[v[1]] !== undefined ? v[1] : w; };
// "استشارات الذكاء الاصطناعي في دبي" -> { text: "consulting ai dubai", read: true, unread: [] }; an English keyword comes back unchanged
const fitArabic = (s) => {
  const raw = String(s || '');
  if (!FIT_AR.test(raw)) return { text: raw, read: false, unread: [] };
  const toks = fitArNorm(raw).split(/[^\p{L}\p{M}\p{N}.&]+/u).filter(Boolean).map(t => FIT_AR.test(t) ? fitArStem(t) : t.toLowerCase());
  const out = [], unread = [];
  for (let i = 0; i < toks.length;) {
    let hit = null;
    for (const [p, en] of FIT_AR_PHRASES) { const pw = p.split(' '); if (pw.length > 1 && pw.every((w, j) => toks[i + j] === w)) { hit = [pw.length, en]; break; } }
    if (hit) { out.push(hit[1]); i += hit[0]; continue; }
    const t = toks[i++];
    if (!FIT_AR.test(t)) { out.push(t); continue; }
    const one = FIT_AR_PHRASES.find(([p]) => p === t);
    if (one) { out.push(one[1]); continue; }
    if (FIT_AR_WORDS[t] !== undefined) { if (FIT_AR_WORDS[t]) out.push(FIT_AR_WORDS[t]); continue; }
    out.push(t); unread.push(t);
  }
  return { text: out.join(' ').replace(/\s+/g, ' ').trim(), read: true, unread };
};
// ---- MKT (2026-10-27, docs/mismatch-audit-2026-10-27/AUDIT.md §2.4, M4 / M5 / M7): WHERE a keyword or a text points ----
// FIT_GEO above says only "this word is a place", so "ai automation solutions gcc" for a Pakistan website passed as "in your market". The
// gazetteer attaches countries (ISO-2) to the place words: a country, its people, its capital and largest cities; a region is the set of its
// countries. One table for the engine (fitGate's `ctx.market`) and the app (shared/src/markets.ts imports it through fit-gate.generated.js).
// Never the bare word "us"; demonyms that are also languages (german, french, spanish, italian, dutch, english) are not places
// ("spanish translation services" is not about Spain); "online", "near me", "global", "worldwide" are not places.
const FIT_PLACES_SRC = [
  ['AE', 'uae|united arab emirates|emirates|emirati|dubai|abu dhabi|sharjah|ajman|fujairah|ras al khaimah|umm al quwain|al ain'],
  ['SA', 'saudi|saudi arabia|ksa|riyadh|jeddah|dammam|khobar|al khobar|mecca|makkah|medina|madinah'],
  ['PK', 'pakistan|pakistani|lahore|karachi|islamabad|rawalpindi|faisalabad|multan|peshawar|quetta|sialkot|gujranwala'],
  ['IN', 'india|indian|delhi|new delhi|mumbai|bangalore|bengaluru|chennai|pune|kolkata|ahmedabad|noida|gurgaon|gurugram'],
  ['IN PK', 'hyderabad'],
  ['GB', 'uk|united kingdom|britain|great britain|british|england|scotland|wales|london|manchester|birmingham|leeds|glasgow|edinburgh'],
  ['US', 'usa|united states|united states of america|new york|nyc|california|texas|florida|chicago|los angeles|san francisco|houston|seattle|boston'],
  ['CA', 'canada|canadian|ottawa|toronto|montreal|vancouver|calgary'],
  ['AU', 'australia|australian|canberra|sydney|melbourne|brisbane'],
  ['NZ', 'new zealand|wellington|auckland|christchurch'],
  ['IE', 'ireland|irish|dublin|galway|limerick'],
  ['SG', 'singapore|singaporean'],
  ['ZA', 'south africa|south african|pretoria|johannesburg|cape town|durban'],
  ['DE', 'germany|deutschland|berlin|hamburg|munich|cologne|frankfurt'],
  ['FR', 'france|paris|marseille|lyon'],
  ['ES', 'spain|madrid|barcelona|valencia|seville'],
  ['IT', 'italy|rome|milan|naples|turin'],
  ['NL', 'netherlands|holland|amsterdam|rotterdam|the hague|utrecht'],
  ['BR', 'brazil|brazilian|brasilia|sao paulo|rio de janeiro'],
  ['MX', 'mexico|mexican|mexico city|guadalajara|monterrey'],
  // markets the product cannot measure (not in the COUNTRIES table): a keyword about them is flagged, and their rankings cannot be tracked
  ['QA', 'qatar|qatari|doha'], ['OM', 'oman|omani|muscat'], ['BH', 'bahrain|bahraini|manama'], ['KW', 'kuwait|kuwaiti'],
  ['EG', 'egypt|egyptian|cairo|alexandria'], ['JO', 'jordan|amman'], ['LB', 'lebanon|beirut'], ['TR', 'turkiye|istanbul|ankara'],
  ['CN', 'china|beijing|shanghai|shenzhen'], ['JP', 'japan|tokyo|osaka'], ['MY', 'malaysia|kuala lumpur'], ['ID', 'indonesia|jakarta'],
  ['PH', 'philippines|manila'], ['NG', 'nigeria|lagos|abuja'], ['KE', 'kenya|nairobi'], ['BD', 'bangladesh|dhaka'], ['LK', 'sri lanka|colombo'],
  ['NP', 'nepal|kathmandu'], ['AF', 'afghanistan|kabul'],
  // regions: the set of their countries ("gcc" is fine for a UAE website, not for a Pakistan one)
  ['AE SA QA OM BH KW', 'gcc|gcc countries|gulf|gulf countries|gulf region|arabian gulf|persian gulf|khaleej'],
  ['AE SA QA OM BH KW EG JO LB', 'middle east|mena|arab world|arab countries'],
  ['DE FR ES IT NL IE GB', 'europe|european|eu|european union'],
  ['US CA', 'north america'], ['BR MX', 'latin america|latam'], ['IN PK BD LK NP', 'south asia']];
const FIT_PLACES = FIT_PLACES_SRC.flatMap(([iso, ws]) => ws.split('|').map(w => ({ word: w, iso: iso.split(' '), region: iso.split(' ').length > 2 || iso === 'US CA' || iso === 'BR MX' })))
  .sort((a, b) => b.word.split(' ').length - a.word.split(' ').length || b.word.length - a.word.length);
// a one-word place is neutral for the topic rules, like the places FIT_GEO already held ("ai automation lahore" is about automation)
for (const p of FIT_PLACES) if (p.word.indexOf(' ') < 0) FIT_GEO.add(p.word);
// the comparable form of a text: Arabic read through the glossary, NFKC, lower case, dots dropped (u.a.e -> uae), every other mark a space
const fitPlaceText = (s) => { const raw = String(s || ''); const AR = fitArabic(raw);
  return ' ' + fitLow((AR.read ? AR.text + ' ' : '') + raw).replace(/\./g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; };
// every place a text names, longest phrase first (each word read once): [{ word, iso: [..], region }], in the order found
const fitPlaces = (s) => { let t = fitPlaceText(s); const out = [];
  for (const p of FIT_PLACES) { const k = ' ' + p.word + ' '; let i = t.indexOf(k);
    while (i >= 0) { out.push({ word: p.word, iso: p.iso.slice(), region: p.region, at: i }); t = t.slice(0, i) + ' | ' + t.slice(i + k.length - 1); i = t.indexOf(k); } }
  return out.sort((a, b) => a.at - b.at).map(({ word, iso, region }) => ({ word, iso, region })); };
// the keyword without the given place words (and the "in" / "for" left dangling): "ai automation solutions gcc" -> "ai automation solutions"
const FIT_PLACE_GLUE = /^(in|for|across|at|of|the|and|near|from|within|around|throughout|to)$/;
const fitDropPlaces = (keyword, words) => { if (FIT_AR.test(String(keyword || ''))) return '';
  let t = fitPlaceText(keyword); for (const w of (words || [])) t = t.split(' ' + w + ' ').join(' | ');
  const parts = t.split('|').map(x => x.trim().split(' ').filter(Boolean));
  for (const p of parts) { while (p.length && FIT_PLACE_GLUE.test(p[p.length - 1])) p.pop(); while (p.length && FIT_PLACE_GLUE.test(p[0])) p.shift(); }
  return parts.map(p => p.join(' ')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); };
// does a text point to the market `iso`? ok = it names no place, or at least one place that includes the market
//   { ok, iso, places, inside: [words], outside: [words], without: the text with the outside words dropped ('' when it cannot be said) }
const fitMarket = (s, iso) => { const m = String(iso || '').toUpperCase(); const places = fitPlaces(s);
  const inside = places.filter(p => p.iso.includes(m)).map(p => p.word), outside = places.filter(p => !p.iso.includes(m)).map(p => p.word);
  const ok = !m || !places.length || inside.length > 0;
  return { ok, iso: m, places, inside, outside, without: ok ? String(s || '').trim() : fitDropPlaces(s, outside) }; };
// ---- KW-GATE: what the client DECLARED it sells, widened by a small category tree, and the products of OTHER vendors ----
// A category search of what the client sells is in topic ("erp software uae" for a Business Central partner, "peppol uae" for an e-invoicing
// firm, "vat registration uae" next to e-invoicing compliance, "it company dubai" for an IT firm). A family is declared only by the client's
// own words (ctx.services / ctx.protect: services, business line, chosen keywords), never by a crawl or the research pool. `anchors` are product
// categories that count as matched words of the keyword; `words` join the topic words; `wide` are two-letter categories ("ai", "it") that
// count only with a word naming a seller ("best ai companies uae", "ai firm dubai"), so "ai online", "ai uae" and "best ai apps" stay too broad.
const FIT_FAMILIES = [
  // N1: `cat` = a product family; a service the client declared in it (Business Central, Dynamics 365 Finance, F&O; Dynamics 365 Sales; any
  // e-invoicing service) makes the family's category word one of the client's own (fitServiceAnchors), so "erp consultants" and "finance erp
  // system" are the work of a Business Central partner. `subj` = the names of the standard itself (not a vendor): a keyword about PINT-AE is
  // an e-invoicing firm's subject whatever else it asks ("pint-ae xml format mandatory fields").
  { re: /\b(erp|erps|enterprise resource planning|business central|dynamics 365 (finance|f ?& ?o|supply chain)|finance and operations|netsuite|sap|odoo|acumatica|epicor|sage (x3|intacct|200)|oracle (fusion|cloud erp|epm|erp))\b/, anchors: ['erp', 'erps'], words: ['erp'], cat: true },
  { re: /\b(e ?-?invoic\w*|einvoic\w*|electronic invoic\w*|peppol|fatoora)\b/, anchors: ['invoicing', 'invoice', 'invoices', 'einvoicing'], words: ['peppol', 'pint', 'fatoora', 'invoicing', 'einvoicing'], svc: ['vat'], cat: true, subj: ['peppol', 'pint', 'fatoora'] },
  { re: /\b(crm|dynamics 365 (sales|customer service|marketing)|customer engagement|salesforce|hubspot)\b/, anchors: ['crm'], words: ['crm'], cat: true },
  { re: /\b(vat|value added tax|tax (registration|consultan\w*|advis\w*|filing|compliance))\b/, anchors: ['vat'], words: [] },
  { re: /\b(ai|artificial intelligence|machine learning|copilot|genai|generative ai)\b/, anchors: [], words: [], wide: ['ai'] },   // no extra topic words: "generative ai" and "ai agent" stay as wide as "ai" (R13)
  { re: /\b(it (services|support|solutions|consulting|company|outsourcing|infrastructure)|managed it|information technology)\b/, anchors: [], words: [], wide: ['it'] }];
const FIT_TAX_SERVICE = /\b(registration|register|registering|deregistration|filing|returns?|compliance|compliant|consultants?|consultancy|consulting|advisors?|advisory|agents?|services?|refunds?|audit|auditing)\b/;
const FIT_SELLER = /\b(company|companies|firm|firms|agency|agencies|provider|providers|consultants?|consultancy|consultancies|consulting|services|service|partners?|vendors?|specialists?|experts?|solutions|integrators?)\b/;
const FIT_REAL_GEO = (t) => FIT_GEO.has(t) && t !== 'online' && t !== 'portal';
// the declared side, once per context: { text, toks: Set, anchors: Set, words: Set (stemmed), wide: Set }
const fitDeclared = (ctx) => {
  const o = ctx || {};
  const src = [...(Array.isArray(o.services) ? o.services : [o.services]), ...(o.protect || []), ...(o.brand_names || [])].filter(Boolean).map(x => fitLow(x)).join(' | ');
  const d = { text: src, toks: new Set(src.split(FIT_SPLIT_WORDS).filter(Boolean)), anchors: new Set(), words: new Set(), wide: new Set() };
  d.svc = new Set();
  for (const f of FIT_FAMILIES) if (f.re.test(src)) { f.anchors.forEach(a => d.anchors.add(a)); f.words.forEach(w => d.words.add(fitStem(w))); (f.wide || []).forEach(w => d.wide.add(w)); (f.svc || []).forEach(w => d.svc.add(w)); }
  // a product category the client named in a service ("CRM implementation", "Payroll outsourcing") is an anchor too (F-REH's rule, for every caller)
  for (const t of d.toks) if (FIT_SERVICE_CATS_K.has(t)) d.anchors.add(t);
  // what makes a vendor the client's own: everything the client told us, the topics included (some callers pass services only as topics)
  const topicsTxt = (Array.isArray(o.topics) ? o.topics : [o.topics]).filter(Boolean).map(x => fitLow(x)).join(' | ');
  d.vtext = src + ' | ' + topicsTxt; d.vtoks = new Set(d.vtext.split(FIT_SPLIT_WORDS).filter(Boolean));
  return d;
};
const FIT_SERVICE_CATS_K = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// Another company's PRODUCT or firm. Refused as 'other brand' unless the client declared it (its services, business line, chosen keywords or
// domain name it), or the keyword compares it ("dynamics 365 vs sap business one"). A partner word does not make SAP the client's: "sap
// implementation dubai" is a page for SAP's partners, not for a Dynamics 365 partner.
const FIT_VENDORS = [['SAP', ['sap', 's4hana']], ['Oracle NetSuite', ['netsuite'], ['oracle']], ['Oracle', ['oracle'], ['netsuite']], ['Odoo', ['odoo']], ['Sage', ['sage']], ['Acumatica', ['acumatica']],
  ['Epicor', ['epicor']], ['Infor', ['infor']], ['Syspro', ['syspro']], ['QuickBooks', ['quickbooks']], ['Xero', ['xero']], ['Tally', ['tally']], ['Zoho', ['zoho']], ['FreshBooks', ['freshbooks']],
  ['Microsoft Dynamics 365', ['dynamics', 'navision', 'axapta'], ['microsoft', 'business central']], ['Business Central', ['business central'], ['dynamics', 'microsoft']], ['Microsoft Copilot', ['copilot'], ['microsoft']],
  ['Salesforce', ['salesforce']], ['HubSpot', ['hubspot']], ['Pipedrive', ['pipedrive']], ['Freshworks', ['freshworks', 'freshsales']], ['Zendesk', ['zendesk']], ['ServiceNow', ['servicenow']], ['Workday', ['workday']],
  ['Storecove', ['storecove']], ['Pagero', ['pagero']], ['Avalara', ['avalara']], ['Sovos', ['sovos']], ['ClearTax', ['cleartax']], ['Edicom', ['edicom']], ['Tungsten', ['tungsten']], ['Basware', ['basware']],
  ['Comarch', ['comarch']], ['Banqup', ['banqup']], ['Unifiedpost', ['unifiedpost']], ['Tradeshift', ['tradeshift']], ['Coupa', ['coupa']],
  ['Capgemini', ['capgemini']], ['Deloitte', ['deloitte']], ['Accenture', ['accenture']], ['KPMG', ['kpmg']], ['PwC', ['pwc']], ['McKinsey', ['mckinsey']], ['IBM', ['ibm']], ['Infosys', ['infosys']],
  ['TCS', ['tcs']], ['Wipro', ['wipro']], ['Cognizant', ['cognizant']],
  ['OpenAI', ['openai', 'chatgpt']], ['Google Gemini', ['gemini']], ['Perplexity', ['perplexity']], ['Meta', ['meta']], ['Anthropic', ['anthropic', 'claude']], ['DeepSeek', ['deepseek']], ['Mistral', ['mistral']],
  ['Midjourney', ['midjourney']], ['Jasper', ['jasper']]];
// the first vendor the keyword names that the client did not declare: { name, word } or null
const fitVendor = (toks, decl, ownLabels) => {
  const line = ' ' + toks.join(' ') + ' ';
  const said = (w) => w.indexOf(' ') > 0 ? line.includes(' ' + w + ' ') : toks.includes(w);
  const declared = (w) => w.indexOf(' ') > 0 ? (' ' + String(decl.vtext || decl.text).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').includes(' ' + w + ' ') : ((decl.vtoks || decl.toks).has(w) || (ownLabels || []).includes(w));
  for (const [name, words, also] of FIT_VENDORS) {
    const w = words.find(said); if (!w) continue;
    if ([...words, ...(also || [])].some(declared)) continue;
    return { name, word: w };
  }
  return null;
};
const fitSerpDomains = (res) => { try { return ((((res || {}).tasks || [])[0] || {}).result || [])[0].items.filter(x => x && x.type === 'organic').sort((a, b) => (a.rank_group || 99) - (b.rank_group || 99)).map(x => fitHost(x.domain || String(x.url || '').replace(/^https?:\/\//, '').split('/')[0])).filter(Boolean); } catch (e) { return []; } };
// ---- R13 (2026-10-13, re-rating §3.11): TOPIC DISTANCE, the same 25% bar the outreach gate uses (OK.OFF_TOPIC in _outreach_kit.js) ----
// The full report's §4a offered "ai" (165,000/mo), "character ai" (110,000), "google ai", "humanize ai", "meta ai", "blackbox ai",
// "mh enterprises uae" and "microsoft ai", and the gap kept "mofa attestation dubai" and "how to check emirates id status with passport
// number", under a High finding telling the owner to build pages for them: the gate only ever refused classes somebody had listed
// (navigational, a declared competitor, a results-page label), so a brand or a subject nobody listed walked straight through. fitTopic()
// measures what share of a keyword's OWN distinctive words the site's topics carry. Place names and generic category words are neutral —
// they count for neither side, so "best erp software dubai" is judged on "erp" — and a keyword left with nothing but generic or place
// words ("ai", "google ai", "microsoft ai") is too broad for any page of this site to win.
const FIT_TOPIC_BAR = 0.25;
// B-3: category words too wide to stand for what a site sells on their own: "dubai business tax" and "uae businesses" were judged "a category you
// sell (business) in your market" because the site's services name "Dynamics 365 Business Central". They never count for a head term.
const FIT_WIDE = new Set(['business', 'businesses', 'company', 'companies', 'firms', 'finance', 'financial', 'tax', 'data', 'digital', 'online', 'web', 'technology', 'technologies', 'tech',
  'solutions', 'solution', 'services', 'service', 'systems', 'system', 'global', 'group', 'national', 'international', 'best', 'top', 'free', 'news', 'jobs', 'careers', 'smart', 'consulting',
  'consultants', 'consultancy', 'partners', 'partner', 'network', 'info', 'guide', 'guides', 'blog', 'list', 'directory', 'review', 'reviews', 'compare', 'comparison', 'pro', 'plus', 'one', 'first',
  'get', 'go', 'easy', 'home', 'world', 'city', 'market', 'media', 'shop', 'store', 'gulf', 'arab', 'arabia', 'emirates', 'google', 'microsoft', 'amazon', 'apple']);
const fitStem = (w) => w.length > 5 ? w.replace(/(ingly|ings|ing|ments|ment|ations|ation|ions|ion|ies|ers|er|ed|es|s|e)$/, '') : w;   // the outreach kit's stem: invoice / invoices / invoicing -> invoic
// E-GATE (2026-10-21, pre-launch run D4): the topic words drop every word of two letters (below), so "ai" is never one of them, and a client
// whose first declared service is "AI consulting" was told "ai consulting services uae", "ai consulting dubai" and "best ai consulting firms
// dubai" were "too broad" (only category or place words, none of them the site's). Making "ai" a topic word on its own is not the fix: it is a
// category word (R13), and with it every "ai" + category or place search of an AI-selling site passed ("ai online", "ai in cloud", "best ai
// apps", harness S103). The short word counts through the client's own phrase instead (fitCarriedName below): a keyword made only of category
// and place words that carries the WHOLE of a short topic phrase (a service the client named, a keyword they chose: "AI consulting", "Power
// BI", "HR software") names that service. Two-letter words count there because fitTokens keeps them.
const fitTopicWords = (topics) => new Set(fitSyn(Array.isArray(topics) ? topics.filter(Boolean).join(' ') : String(topics || ''))
  .split(FIT_SPLIT_WORDS).filter(t => t.length > 2 && !FIT_STOP.has(t) && !FIT_GEO.has(t)).map(fitStem));
// E-GATE (D4): words a buyer adds to any service search ("ai consulting cost uae", "best ai consulting firm dubai"). They say how the person
// buys, not what they buy, so they are neutral like a place: "ai consulting cost uae" was refused as off topic on the word "cost" alone.
const FIT_BUYER = new Set(['cost', 'costs', 'price', 'prices', 'pricing', 'fee', 'fees', 'quote', 'quotes', 'cheap', 'cheapest', 'affordable', 'firm', 'near', 'nearby']);
const fitAnd = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// the short topic phrase (2 to 6 words, never prose) whose every word the keyword carries ("consultants" carries "consulting": the same stem rule as fitTopic)
const fitCarriedName = (toks, topics) => { const ks = toks.filter(t => !FIT_GEO.has(t)).map(fitStem);
  const hit = (x) => { const s = fitStem(x); return ks.some(k => k === s || (k.length >= 5 && s.length >= 5 && (k.indexOf(s) === 0 || s.indexOf(k) === 0))); };
  for (const t of (Array.isArray(topics) ? topics : [topics])) { const raw0 = String(t || '').replace(/\s+/g, ' ').trim(); if (!raw0) continue; const raw = fitSyn(raw0);
    const w = fitTokens(raw).filter(x => !FIT_GEO.has(x) && !/^\d+$/.test(x));
    if (w.length < 2 || w.length > 6) continue;
    if (w.every(hit)) return raw0; }
  return ''; };
// B-3: the topics as PHRASES (one service name, one configured keyword, one description), so a common word can be judged against the name
// it came from. `dist` = the phrase's own distinctive words (stemmed); prose (more than 6 of them) never vouches for a common word.
const fitTopicPhrases = (topics) => (Array.isArray(topics) ? topics.filter(Boolean).map(String) : [String(topics || '')])
  .map(t => { const w = fitSyn(t).split(FIT_SPLIT_WORDS).filter(x => x.length > 2 && !FIT_STOP.has(x) && !FIT_GEO.has(x) && !/^\d+$/.test(x));
    return { dist: [...new Set(w.filter(x => !FIT_GENERIC.has(x)).map(fitStem))], words: [...new Set(w.map(fitStem))] }; })
  .filter(p => p.dist.length).map(p => ({ ...p, prose: p.dist.length > 6 }));
function fitTopic(keyword, topics, ctx) {
  const o = ctx || {};
  const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
  const label = String(o.topic_label || 'what this website sells');
  const T = fitTopicWords(topics);
  const PH = fitTopicPhrases(topics);
  // With little on file the measure would refuse good keywords, so under topic_min_words (12) distinctive words it judges nothing: a site
  // whose services and description are a single line gets no topic refusals at all ("no evidence, no refusal").
  if (T.size < (typeof o.topic_min_words === 'number' ? o.topic_min_words : 12)) return { ok: true, reason: '', detail: T.size ? 'too few topic words on file (' + T.size + ') to judge topic distance' : 'no topics on file, so topic distance was not judged', share: null };
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading; a "number 1" claim says nothing about the subject
  const AR = fitArabic(keyword);
  const toks = fitTokens(fitSyn(AR.text).replace(/(^|\s)(no\.? ?1|number (one|1)|#1)(?=\s|$)/gi, ' '));
  const decl = o._decl || fitDeclared(o);
  for (const w of decl.words) T.add(w);
  const unread = new Set(AR.unread);
  let own = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t));   // F-KW: a year or a number ("2026", "3.0") is neutral, like a place; E-GATE: so is a buyer's word (cost, firm)
  // KW-GATE: a product category the client declared (erp for a Business Central partner, vat and invoicing next to e-invoicing) is a matched word of the keyword
  // a neighbouring tax word ("vat" next to e-invoicing compliance) counts only when the keyword asks for a service done for the buyer:
  // "vat registration uae" is the client's work, "uae vat", "vat tax uae" and "online vat calculator" are not
  const svcAsk = FIT_TAX_SERVICE.test(' ' + toks.join(' ') + ' ');
  const anchors = [...new Set(toks.filter(t => decl.anchors.has(t) || (svcAsk && (decl.svc || new Set()).has(t))))];
  const known = [...T];
  const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
  const matches = (t) => { const s = fitStem(t); return T.has(s) || known.some(x => stemHit(s, x)); };
  // B-3: a common word (FIT_COMMON) is on topic only through a service NAME the keyword carries whole, or two words of (prose never vouches)
  // ("business central partner uae" carries two words of "Dynamics 365 Business Central"; "intelligent software solutions" one of "Intelligent Document Processing")
  const ownStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !FIT_BUYER.has(t) && !/^\d+$/.test(t)).map(fitStem);
  const allStems = toks.filter(t => t.length > 2 && !FIT_GEO.has(t)).map(fitStem);
  const viaName = (t) => { const s = fitStem(t); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x))
    && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
  const matchOwn = (t) => FIT_COMMON.has(t) ? viaName(t) : matches(t);
  // a keyword made only of category and place words is a head term: it is on topic when at least two of those categories are the site's own
  // ("erp software uae", "best erp software dubai"), and too broad when only one is and there is no market in it either ("ai", "google ai")
  // an Arabic word the glossary cannot read is neither evidence nor a refusal once another word of the keyword matched
  if (unread.size && own.some(t => !unread.has(t) && matchOwn(t))) own = own.filter(t => !unread.has(t));
  if (!own.length) {
    const cats = [...new Set(toks.filter(t => (FIT_GENERIC.has(t) && !FIT_WIDE.has(t) && matches(t)) || decl.anchors.has(t)))];   // B-3: a wide word never stands for a category
    // MKT (2026-10-27): with the website's market given, only a place IN that market is "your market" ("erp software gcc" for a Pakistan site is not)
    const hasPlace = o.market ? fitMarket(keyword, o.market).inside.length > 0 : toks.some(FIT_REAL_GEO);
    if (cats.length >= 2 || (cats.length >= 1 && hasPlace)) return { ok: true, reason: '', detail: 'a category you sell (' + cats.join(', ') + ')' + (hasPlace ? ' in your market' : ''), share: 1 };
    // KW-GATE (review 13): "it company dubai" for an IT firm, "best ai companies uae" for an AI consultancy: a two-letter category the client
    // declared, with a word naming a seller. "ai", "ai uae", "ai online", "best ai apps" carry no seller and stay too broad.
    const wide = toks.filter(t => decl.wide.has(t));
    if (wide.length && FIT_SELLER.test(' ' + toks.join(' ') + ' ')) return { ok: true, reason: '', detail: 'a search for a provider of ' + wide[0].toUpperCase() + ', a category you sell', share: 1 };
    const carried = fitCarriedName(toks, topics);
    if (carried) return { ok: true, reason: '', detail: 'it names "' + carried + '", part of ' + label, share: 1 };
    // E-GATE (D4): the sentence names the words, not the keyword again (it read "... and the keywords you chose ("<the keyword itself>")")
    return { ok: false, reason: 'too broad', detail: (toks.length === 1 ? 'its one word, "' + toks[0] + '", is a category or a place' : 'it has only category or place words, ' + fitAnd(toks.map(t => '"' + t + '"'))) + ', so nothing in it points to ' + label, share: cats.length ? 0.5 : 0 };
  }
  const hits = own.filter(matchOwn);
  const share = Math.round(100 * (hits.length + anchors.length) / (own.length + anchors.length)) / 100;
  const readAs = AR.read ? ' (read as "' + AR.text + '")' : '';
  if (share < bar) return { ok: false, reason: 'off topic', detail: Math.round(share * 100) + '% of its own words match ' + label + ' (' + Math.round(bar * 100) + '% is the bar): '
    + own.filter(t => hits.indexOf(t) < 0).slice(0, 4).join(', ') + readAs + '. Add it to your services if you do sell it.', share };
  return { ok: true, reason: '', detail: Math.round(share * 100) + '% of its own words match ' + label + (anchors.length ? ' ("' + anchors.join('", "') + '" is a category you listed)' : ''), share };
}
// ---- F-KW (2026-10-20, findings 1 and 2): POSITIVE topic evidence, for the decisions that write on their own ----
// fitTopic answers "may we refuse it?" and, with fewer than 12 topic words on file, refuses nothing ("no evidence, no refusal"). That is the
// right rule for a refusal and the wrong one for writing a page on our own: a site that lists two services passed every keyword. fitEvidence
// answers "is there evidence it is the client's subject?": `in` = at least the topic bar of the keyword's own words is in the topics given (any
// number of topic words); `out` = with 12+ topic words on file the keyword misses the bar (a refusal); `unknown` = too little on file to say,
// which a caller must treat as NOT in topic (a suggestion at most) and say so in plain words.
// F-REH (2026-10-20, real-credit rehearsal): a DECLARED service's product-category word is positive evidence. "crm service provider uae" for a
// client who listed "CRM implementation" came back "not enough information": `crm` is a category word (FIT_GENERIC), which the share rule
// treats as neutral, so the keyword was judged on "provider" alone. When the client named the category in a service (ctx.services = the
// services they DECLARED, never the crawl's guesses), that word counts as one of the keyword's own words AND as a hit, at any number of topic
// words on file. Only product categories qualify: `ai`, `software`, `cloud` and the wide words never do ("character ai" stays off topic for an
// "AI consulting" site); a FIT_COMMON word ("sales", "central") still needs the whole service name, as in fitTopic.
const FIT_SERVICE_CATS = new Set(['erp', 'crm', 'hrms', 'hcm', 'wms', 'pos', 'vat', 'invoice', 'invoices', 'invoicing', 'einvoicing', 'accounting', 'accountants', 'payroll']);
// the declared product families (FIT_FAMILIES `cat`) of these services, read on the services alone (never the crawl)
const fitServiceFamilies = (services) => { const txt = (Array.isArray(services) ? services : [services]).filter(Boolean).map(x => fitSyn(x)).join(' | ');
  return txt ? FIT_FAMILIES.filter(f => f.cat && f.re.test(txt)) : []; };
const fitServiceAnchors = (keyword, services) => {
  const svc = new Set((Array.isArray(services) ? services : [services]).filter(Boolean).flatMap(x => fitTokens(fitSyn(x))).filter(t => FIT_SERVICE_CATS.has(t)).map(fitStem));
  for (const f of fitServiceFamilies(services)) f.anchors.forEach(a => svc.add(fitStem(a)));   // N1: Business Central / D365 Finance -> erp, D365 Sales -> crm
  if (!svc.size) return [];
  return [...new Set(fitTokens(fitSyn(keyword)).filter(t => FIT_SERVICE_CATS.has(t) && svc.has(fitStem(t))))];
};
function fitEvidence(keyword, topics, ctx) {
  const o = ctx || {};
  const T = fitTopicWords(topics);
  const anchors = fitServiceAnchors(keyword, o.services || []);
  // KW-GATE: judged on the topics alone here (no declared-category anchors), so a keyword that passes only through a declared category says so (basis below)
  const t = T.size ? fitTopic(keyword, topics, { ...o, topic_min_words: 1, _decl: { ...fitDeclared(o), anchors: new Set(), svc: new Set() } }) : { ok: false, share: null, detail: '' };
  if (t.ok && t.share != null) return { verdict: 'in', share: t.share, words: T.size, detail: t.detail, basis: 'topics' };
  // N1: the name of a standard the client works in (PINT-AE, Peppol, FATOORA for an e-invoicing service) makes the search the client's subject
  const subjToks = fitTokens(fitSyn(keyword));
  for (const f of fitServiceFamilies(o.services || [])) { const w = (f.subj || []).find(x => subjToks.includes(x));
    if (w) return { verdict: 'in', share: t.share == null ? null : t.share, words: T.size, basis: 'declared service', anchors: [w],
      detail: '"' + w + '" is part of a service you listed (' + (o.services || []).find(s => f.re.test(fitSyn(s))) + ')' }; }
  if (anchors.length) {
    // the share again, with the declared category word counted as the keyword's own and as matched
    const toks = fitTokens(fitSyn(keyword));
    const own = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^\d+$/.test(x));
    const PH = fitTopicPhrases(topics), known = [...T];
    const stemHit = (s, x) => x === s || (x.length >= 5 && s.length >= 5 && (s.indexOf(x) === 0 || x.indexOf(s) === 0));
    const ownStems = own.map(fitStem), allStems = toks.filter(x => x.length > 2 && !FIT_GEO.has(x)).map(fitStem);
    const viaName = (w) => { const s = fitStem(w); return PH.some(ph => !ph.prose && ph.dist.some(x => stemHit(s, x)) && (ph.dist.every(x => ownStems.some(k => stemHit(k, x))) || ph.words.filter(x => allStems.some(k => stemHit(k, x))).length >= 2)); };
    const hit = (w) => FIT_COMMON.has(w) ? viaName(w) : (T.has(fitStem(w)) || known.some(x => stemHit(fitStem(w), x)));
    const hits = own.filter(hit).length + anchors.length, all = own.length + anchors.length;
    const share = Math.round(100 * hits / all) / 100;
    const bar = typeof o.topic_bar === 'number' ? o.topic_bar : FIT_TOPIC_BAR;
    // N1: a category reached through a product the client listed is named with that product ("erp" for Dynamics 365 Business Central)
    const said = new Set((o.services || []).flatMap(x => fitTokens(fitSyn(x))).map(fitStem));
    const via = anchors.every(a => said.has(fitStem(a))) ? '' : ((o.services || []).find(s => fitServiceFamilies([s]).some(f => f.anchors.some(a => anchors.includes(a)))) || '');
    if (share >= bar) return { verdict: 'in', share, words: T.size, basis: 'declared service', anchors,
      detail: '"' + anchors.join('", "') + '" ' + (via ? 'is the category of ' + via + ', one of the services you listed' : 'is one of the services you listed') + (own.length ? ' (' + Math.round(share * 100) + '% of its own words match)' : '') };
  }
  if (!T.size) return { verdict: 'unknown', share: null, words: 0, detail: 'nothing is on file yet about what this website sells or which keywords you chose' };
  if (T.size >= 12) return { verdict: 'out', share: t.share == null ? null : t.share, words: T.size, detail: t.detail };
  return { verdict: 'unknown', share: t.share == null ? null : t.share, words: T.size, detail: 'too little is on file about what this website sells to tell whether this keyword is part of it' };
}
// ---- E-GATE (2026-10-21, pre-launch run RV-11): a search made by people looking for WORK or TRAINING, read from its results page ----
// The job-search rule (4b) reads the keyword's own words only, so it refused "ai consultant jobs" and "ai consultant salary" and let "ai
// consultant" through: research labelled it commercial, "buyers comparing providers", Easy, and it became the client's ladder head, while its
// results page was ae.indeed.com, usaii.org (a certification course) and upwork, and the questions people also ask were "What is AI
// consulting's salary?" and "How do I become an AI consultant?". fitCareer reads three kinds of evidence a caller may have:
//   pages   - the top results ({ domain, url, title } or domains): job boards, salary sites and course / certification sites, or a page whose
//             address or title is a job listing or a course;
//   paa     - the "people also ask" questions: pay, jobs, careers, becoming one, courses, certification;
//   related - the research pool: of the searches that contain all of this keyword's own words, the share that are about jobs, pay or courses.
// Points: 3+ such pages 1.5, 2 pages 1, 1 page 0.5; 2+ questions 1, one 0.5; related 40%+ of 4+ variants 1. A career search needs 1.5, so
// one kind of evidence alone is never enough unless the results page itself is mostly job and course pages. A keyword with a product or
// buyer word ("ai consulting services uae", "hire an ai consultant", "recruitment software") is never one. A site whose own short topics
// (a service name, a chosen keyword; never prose) are recruitment keeps its job searches, one that sells training keeps its course searches.
const FIT_JOB_HOSTS = /(^|\.)(naukrigulf|naukri|indeed|glassdoor|bayt|monster|monstergulf|foundit|gulftalent|ziprecruiter|jooble|careerjet|simplyhired|wellfound|laimoon|drjobpro|jobsdb|jobstreet|seek|reed|totaljobs|careerbuilder|dice|payscale|salary|salaryexplorer|ambitionbox|talent|adzuna|jobrapido|levels)\.[a-z.]+$/;
const FIT_COURSE_HOSTS = /(^|\.)(coursera|udemy|edx|simplilearn|udacity|usaii|iabac|greatlearning|mygreatlearning|upgrad|datacamp|skillshare|futurelearn|pluralsight|classcentral|emeritus|edureka|intellipaat|knowledgehut|careerfoundry|springboard|codecademy|alison)\.[a-z.]+$/;
const FIT_JOB_PATH = /\/(jobs?|careers?|vacanc[a-z]*|salar[a-z]*)(\/|$|-|\?)/i, FIT_COURSE_PATH = /\/(courses?|certifications?|learning)(\/|$|-|\?)/i;
const FIT_JOB_TITLE = /\b(jobs?|vacanc(y|ies)|hiring now|salar(y|ies))\b/i, FIT_COURSE_TITLE = /\b(courses?|certification|certificate program(me)?|program fee|bootcamp|diploma|degree)\b/i;
const FIT_JOB_Q = /\b(salary|salaries|earn|earns|earning|become|becoming|jobs?|careers?|qualifications?)\b/i, FIT_COURSE_Q = /\b(courses?|certifications?|degree|study)\b/i;
const FIT_JOB_KW = /\b(jobs?|careers?|vacanc(y|ies)|salary|salaries|internships?|cv|resume|become|becoming)\b/, FIT_COURSE_KW = /\b(courses?|certifications?|degree|diploma)\b/;
const FIT_BUYER_KW = /\b(services?|company|companies|firms?|agency|agencies|provider|providers|vendor|vendors|partners?|hire|cost|costs|price|prices|pricing|quote|quotes|outsourc\w*)\b/;
// KW-GATE (review 8): what a recruitment or a training business calls what it sells. Read from the client's own short topics (service names,
// chosen keywords; never prose), so "Manpower supply", "Executive search", "Employment agency" keep job searches and "Power BI workshops",
// "Corporate learning programs", "Excel bootcamps" keep course searches. One definition for rule 4b and for fitCareer.
const FIT_SELLS_JOBS = /\b(recruit\w*|staffing|staff augmentation|hiring|headhunt\w*|talent (acquisition|search|solutions)|manpower|employment (agenc\w*|services?)|placements?|executive search|job (board|portal)s?|careers? (services?|coaching))\b/;
const FIT_SELLS_COURSES = /\b(train\w*|courses?|educat\w*|academ\w*|tutor\w*|learning|e-?learning|workshops?|bootcamps?|class(es)?|institutes?|institution|certification (training|courses?|programs?|preparation))\b/;
const fitSells = (topics) => { const short = (Array.isArray(topics) ? topics : [topics]).filter(t => t && fitTokens(t).length <= 6).map(fitLow).join(' | ');
  return { jobs: FIT_SELLS_JOBS.test(short), courses: FIT_SELLS_COURSES.test(short) }; };
// KW-GATE (review 6): a word the keyword itself carries is not evidence about the results page ("certification" in "iso 27001 certification
// dubai" is in every buyer's title too). The title / question is read without the keyword's own words.
const fitWithout = (text, toks) => { let t = ' ' + fitLow(text) + ' '; for (const w of toks) t = t.split(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g')).join(' '); return t; };
function fitCareer(keyword, o) {
  o = o || {};
  const kw = fitLow(fitArabic(keyword).text).replace(/\s+/g, ' ').trim();
  const none = (why) => ({ career: false, points: 0, signals: [], detail: '', why });
  if (!kw) return none('no keyword');
  if (FIT_PRODUCT.test(' ' + kw + ' ') || FIT_BUYER_KW.test(' ' + kw + ' ')) return none('it carries a product or buyer word');
  const S = fitSells(o.topics);
  const sellsJobs = S.jobs, sellsCourses = S.courses;
  if (sellsJobs && sellsCourses) return none('this website sells recruitment and training');
  const kwToks = fitTokens(kw);
  const isJob = (p) => !sellsJobs && (FIT_JOB_HOSTS.test(p.domain) || FIT_JOB_PATH.test(p.path) || FIT_JOB_TITLE.test(fitWithout(p.title, kwToks)));
  const isCourse = (p) => !sellsCourses && (FIT_COURSE_HOSTS.test(p.domain) || FIT_COURSE_PATH.test(p.path) || FIT_COURSE_TITLE.test(fitWithout(p.title, kwToks)));
  const pages = (o.pages || []).map(p => typeof p === 'string' ? { domain: p, url: '', title: '' } : (p || {}))
    .map(p => ({ domain: fitHost(p.domain || p.url || ''), path: String(p.url || '').replace(/^https?:\/\/[^/]+/i, ''), title: String(p.title || '') })).filter(p => p.domain).slice(0, 10);
  const careerDom = [...new Set(pages.filter(p => isJob(p) || isCourse(p)).map(p => p.domain))];
  const qs = [...new Set((o.paa || []).map(q => String(q || '').trim()).filter(q => q && ((!sellsJobs && FIT_JOB_Q.test(fitWithout(q, kwToks))) || (!sellsCourses && FIT_COURSE_Q.test(fitWithout(q, kwToks))))))];
  const own = fitTokens(kw).filter(t => !FIT_GEO.has(t));
  const variants = [...new Set((o.related || []).map(r => fitLow(typeof r === 'string' ? r : (r || {}).keyword).replace(/\s+/g, ' ').trim()))]
    .filter(r => r && r !== kw && own.length && own.every(t => fitTokens(r).includes(t)));
  const careerVar = variants.filter(r => (!sellsJobs && FIT_JOB_KW.test(' ' + r + ' ')) || (!sellsCourses && FIT_COURSE_KW.test(' ' + r + ' ')));
  const pp = careerDom.length >= 3 ? 1.5 : careerDom.length === 2 ? 1 : careerDom.length === 1 ? 0.5 : 0;
  const qp = qs.length >= 2 ? 1 : qs.length === 1 ? 0.5 : 0;
  const rp = variants.length >= 4 && careerVar.length / variants.length >= 0.4 ? 1 : 0;
  const points = pp + qp + rp;
  const signals = [];
  if (careerDom.length) signals.push('job, salary or course pages rank for it (' + careerDom.slice(0, 4).join(', ') + ')');
  if (qs.length) signals.push('the questions people also ask are about pay, jobs or training ("' + qs[0].replace(/["\u201c\u201d]/g, '') + '")');
  if (rp) signals.push(careerVar.length + ' of the ' + variants.length + ' related searches are about jobs, pay or courses');
  if (points < 1.5) return { career: false, points, signals, detail: '', why: 'not enough evidence' };
  // KW-GATE (review 5): questions and related searches alone never make a career search: at least one job, salary or course page must rank for it
  if (!careerDom.length) return { career: false, points, signals, detail: '', why: 'no job, salary or course page ranks for it' };
  return { career: true, points, signals, why: '',
    detail: 'people searching it are mostly looking for work or training, not for a provider: ' + signals.join('; ') };
}
// ctx: { intent, own_domain, competitors: [domains, declared], serp_domains: [domains on the results page / auto-detected rivals], brands: { name: domain } (learned),
//       serp: [this keyword's own top domains, in rank order] (optional), protect: [words of the head term / seeds / services], relevance: fn (G19 hook) }
// F-10 (production review 2026-11-12, section 189): a search for one website by its ADDRESS ("zylo com", "zylo.com", "www zylo", "zylo co uk")
// is navigational whatever the search data says: people want that site, not a page of yours (the Recommendations told a client to move
// "otherbrand com" into the top 3). The same rule as the web app's addressSearchLabel (app/shared/src/search-advice.ts). "net" is left out
// ("asp net" is a subject), and so are "node.js" / "asp.net" (js and net are not a top-level domain people type here).
// Kept identical in effect to the app's addressSearchLabel after its review (2026-11-12): the whole search is a host ("zylo.com"); a name
// followed by com / net / org (org only after one word) or by "co" and a country ("zylo com pk", "zylo co uk"); "www" and one name. "info",
// "io" and "ai" as a separate word never ("vat info", "generative ai"); the label must be a distinctive name (4+ letters, the gate's own
// label rule), so "erp com", "company info", "non profit org" and "socket.io developers" are subjects, not addresses.
const FIT_CC = 'uk|ae|in|za|nz|au|pk|sa|qa|om|kw|bh|eg|jp|sg|my';
const FIT_HOST_ONLY = new RegExp('^(?:https?://)?(?:www\\.)?([a-z0-9-]+)\\.(?:com|net|org|io|ai|co|ae|sa|pk|qa|om|kw|bh|eg|in|uk|us|de|fr)(?:\\.(?:' + FIT_CC + '))?(?:/\\S*)?$');
const FIT_NAME_TAIL = new RegExp('^(\\S+(?:\\s\\S+)?)\\s(com|net|org|co)(?:\\s(' + FIT_CC + '))?$');
/** a search for one website by its address: the label typed ("zylo"), or '' (own = the site's own label, always an address of it) */
const fitAddressLabel = (query, own) => {
  let q = String(query == null ? '' : query).replace(/\s+/g, ' ').trim().toLowerCase();
  if (!q) return '';
  const www = /^www(\s|\.)/.test(q) && !/^www\.[a-z0-9-]+\.[a-z]/.test(q) ? (q = q.replace(/^www[\s.]+/, ''), true) : false;
  let label = '';
  const host = q.match(FIT_HOST_ONLY);
  if (host) label = host[1];
  else {
    const t = q.match(FIT_NAME_TAIL);
    if (t) { const words = t[1].split(' '); const tld = t[2]; if ((tld === 'co' && t[3]) || (tld !== 'co' && (tld !== 'org' || words.length === 1))) label = words.join(''); }
    else if (www && /^[a-z0-9-]+$/.test(q)) label = q;
  }
  if (!label) return '';
  if (own && own.length >= 4 && label.startsWith(own)) return label;
  return label.replace(/-/g, '').length >= 4 && fitOwnLabels(label + '.example', [], []).length ? label : '';
};
function fitGate(keyword, ctx) {
  ctx = ctx || {};
  // KW-GATE (2026-10-21): an Arabic keyword is judged on its English reading (fitArabic); the sentence says how it was read
  const AR = fitArabic(String(keyword || ''));
  const kw = AR.text.toLowerCase().replace(/\s+/g, ' ').trim();
  const res = (r) => (AR.read && r && r.ok === false && r.detail && !/read as "/.test(r.detail)) ? { ...r, detail: r.detail + ' (read as "' + AR.text + '")' } : r;
  const toks = fitTokens(kw); const squashed = toks.join('');
  if (!toks.length) return { ok: false, reason: 'empty', detail: 'no keyword' };
  const protect = [...new Set((ctx.protect || []).flatMap(p => fitTokens(p)))];
  const decl = fitDeclared(ctx);
  const has = (re) => re.test(' ' + kw + ' ');
  const contentWord = has(FIT_CONTENT), partnerWord = has(FIT_PARTNER), compareWord = has(FIT_COMPARE), portalWord = has(FIT_PORTAL);
  const topicsOn = !!(ctx.topics && (Array.isArray(ctx.topics) ? ctx.topics.length : String(ctx.topics).trim()));
  const sellsWhat = fitSells(ctx.topics || []);
  // 1. the website itself
  // F-KW (2026-10-20, finding 5): only a DISTINCTIVE label is a brand. On an exact-match domain the label is made of the very words the client
  //    sells ("erp-software.ae" -> "erpsoftware"), and "erp software uae" was refused as the site's own brand (fitOwnLabels above).
  // KW-GATE (2026-10-21): a label that is also a word of what the client declared is its TOPIC as well as its name: "peppol" for peppol.org
  //    (services "Peppol network", "Peppol access point certification") made "what is peppol", "peppol access point" and "peppol uae"
  //    navigational. Such a label is judged like any other topic word; a login, a job or a course search for it is still refused below.
  const ownLabels = fitOwnLabels(ctx.own_domain, toks, protect);
  // TR28-K L14: also across stop words
  for (const l of ownLabels) if ((toks.includes(l) || (squashed + ' ' + kw.replace(/[^\p{L}\p{N}]/gu, '')).includes(l)) && !decl.toks.has(l)) {
    if (has(FIT_JOBS) && !sellsWhat.jobs) return { ok: false, reason: 'job search', detail: 'people looking for work at this company (' + l + '), not buyers of what it sells' };
    return { ok: false, reason: 'own brand', detail: 'names the website itself (' + l + ')' };
  }
  // 1b. F-10 (section 189): a search for a website by its address (the website's own, or another one)
  { const own = fitHost(ctx.own_domain).split('.')[0]; const al = fitAddressLabel(kw, own); if (al) {
    return (own && (al === own || (own.length >= 4 && al.includes(own))))
      ? { ok: false, reason: 'own brand', detail: 'people looking for your own website by its address (' + kw + ')' }
      : { ok: false, reason: 'navigational', detail: 'people looking for one website by its address (' + kw + '), not for what you sell' }; } }
  // 2. the search data says navigational
  if (String(ctx.intent || '').toLowerCase() === 'navigational') return { ok: false, reason: 'navigational', detail: 'the search data classifies it as navigational (people look for one particular website)' };
  // 2b. MKT (2026-10-27, AUDIT M4): with the website's market given (ctx.market, ISO-2), a keyword that names only places outside it is a
  //     search of another market ("ai automation solutions gcc" for a Pakistan website). The keyword the client chose itself (ctx.protect,
  //     the whole keyword) is never refused here: the app asked them first, and they decided.
  if (ctx.market) {
    const mk = fitMarket(String(keyword || ''), ctx.market);
    const chosen = (ctx.protect || []).some(p => fitLow(p).replace(/\s+/g, ' ').trim() === fitLow(keyword).replace(/\s+/g, ' ').trim());
    if (!mk.ok && !chosen) return res({ ok: false, reason: 'other market', detail: 'a search about ' + fitAnd(mk.outside.map(w => '"' + w + '"')) + ', outside the market this website is measured in (' + mk.iso + ')' });
  }
  // 3. a public body or an identity document: "ministry of finance", "federal tax authority" (no content / buying word), "fta", "emaratax uae",
  //    "emirates id status" (the body alone, or with a portal / status word); "zatca e invoicing" and "fta vat registration" are topics and stay
  const govWord = (' ' + kw + ' ').match(FIT_GOV_WORDS);
  if (govWord && !contentWord) return { ok: false, reason: 'government', detail: 'a public body, not a topic (' + String(govWord[1] || govWord[0]).trim() + ')' };
  const govName = (' ' + kw + ' ').match(FIT_GOV_NAMES);
  if (govName) {
    const body = String(govName[1] || govName[0]).trim();
    const rest = toks.filter(t => !fitTokens(body).includes(t) && !FIT_GEO.has(t) && !/^(check|checking|card|number|no|online|status)$/.test(t));
    if (!rest.length || (portalWord && !contentWord)) return { ok: false, reason: 'government', detail: 'a public body or an identity document, not a topic (' + body + ')' };
    // R60 (2026-10-16, re-rating 2026-10-15): "mofa attestation dubai" and "how to check emirates id status with passport number" walked
    // through because one more word ("attestation", "passport") or a content word ("how to") made them look like a topic. A word that only
    // names what the public body does FOR A PERSON (attest a document, issue a passport or visa, renew a card, collect a fine, book an
    // appointment) adds no topic: the searcher still wants the body's own service, whatever "how to" is in front of it. "fta vat registration"
    // and "zatca e invoicing" keep a business topic word of their own, so they stay.
    if (rest.every(t => FIT_GOV_SERVICE.test(t))) return { ok: false, reason: 'government', detail: 'a service a public body provides to a person, not a topic for this website (' + body + ': ' + rest.join(' ') + ')' };
  }
  const serp = (ctx.serp || []).map(fitHost).filter(Boolean).slice(0, FIT_CFG.serp_top);
  // KW-GATE (review 2): a results page full of government sites says the searcher may want the public body, unless the keyword carries what
  //    the client declared it sells: "vat registration uae" for a VAT consultancy (tax.gov.ae, u.ae, mof.gov.ae, ey, pwc) is its own service
  const declaredHere = () => topicsOn && (toks.some(t => decl.anchors.has(t)) || fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, topic_min_words: 1, _decl: decl }).ok);
  if (serp.length >= FIT_CFG.serp_hold && serp.filter(fitGovHost).length >= FIT_CFG.serp_hold && !partnerWord && !declaredHere()) return { ok: false, reason: 'government', detail: 'the results page belongs to government sites (' + [...new Set(serp.filter(fitGovHost))].slice(0, 3).join(', ') + ')' };
  // B-3 (2026-10-17): what the site's own topics say it sells (empty when none are on file), for the two rules below
  const topicT = topicsOn ? fitTopicWords(ctx.topics) : null;
  const sells = (re) => !!topicT && [...topicT].some(w => re.test(w));
  // 3b. a document service a public body provides to a person, without the body's name ("uae document attestation"): refused unless the
  //     site's own topics say it sells that service (an attestation agency keeps it)
  const docSvc = toks.filter(t => FIT_DOC_SERVICE.test(t));
  if (docSvc.length && !sells(/^(attest|apostill|legali|notar)/)) {
    const restD = toks.filter(t => !FIT_GEO.has(t) && !FIT_DOC_SERVICE.test(t) && !FIT_GOV_SERVICE.test(t) && !FIT_GOV_NAMES.test(' ' + t + ' ')
      && !/^(online|services?|centre|center|centres|centers|near|price|prices|cost|costs|company|companies|agency|agencies|best|top|cheap|fast|same|day|requirements?|procedure|process|steps)$/.test(t));
    if (!restD.length) return { ok: false, reason: 'government', detail: 'a document service public bodies (a ministry, an embassy, a notary) provide to a person (' + docSvc.join(' ') + '), not a topic for this website' };
  }
  // 4. a login / portal / status task
  if (portalWord && !contentWord) return { ok: false, reason: 'portal', detail: 'a login, portal, status or application task: people want the owner\'s own site' };
  // 4b. a person looking for work (B-3): no product word in it, and the site's topics are not recruitment
  //     (KW-GATE review 8: manpower, employment agencies, executive search and placements are recruitment too)
  if (has(FIT_JOBS) && !has(FIT_PRODUCT) && !sellsWhat.jobs && !sells(/^(recruit|staff|hiring|job|career|headhunt|talent)/)) return res({ ok: false, reason: 'job search', detail: 'people looking for work, not buyers of what this website sells' });
  //     KW-GATE: a person looking for a course for themselves ("netsuite certification course"), unless the client sells training
  if (has(FIT_COURSE_ONLY) && !has(FIT_PRODUCT) && !has(FIT_BUYER_KW) && !sellsWhat.courses) return res({ ok: false, reason: 'job search', detail: 'people looking for a course or a certificate for themselves, not buyers of what this website sells' });
  // 4c. the same, read from the keyword's results page when the caller has it (E-GATE RV-11: ctx.career = { pages, paa, related })
  if (ctx.career && typeof ctx.career === 'object') { const c = fitCareer(kw, { ...ctx.career, topics: ctx.career.topics || ctx.topics || [] }); if (c.career) return { ok: false, reason: 'job search', detail: c.detail, career: c }; }
  // 5. another company's brand. A declared competitor's label counts anywhere in the keyword; a results-page label (often a dictionary word:
  //    facts.ae) only where a product name sits — first, or right before a category word ("facts erp", "best facts erp"; not "erp facts and figures")
  const rescue = partnerWord || compareWord;
  const leads = (l) => { const i = toks.indexOf(l); return i === 0 || (i > 0 && i + 1 < toks.length && (FIT_GENERIC.has(toks[i + 1]) || protect.includes(toks[i + 1]))); };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) if ((toks.includes(l) || squashed.includes(l)) && !compareWord) return { ok: false, reason: 'other brand', detail: 'names a competitor: ' + l + ' (' + fitHost(d) + ')' };
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) if (toks.includes(l) && leads(l) && !rescue) return { ok: false, reason: 'other brand', detail: 'names another company on the results page: ' + l + ' (' + fitHost(d) + ')' };
  // E-GATE (2026-10-21, pre-launch run RV-7): a learned name counts only through its DISTINCTIVE words. "Microsoft UAE" (seo_cache ai_brands:)
  // lost "microsoft" as a generic word and kept "uae", so every "... uae" keyword without a partner word ("ai for finance operations uae", "erp
  // software uae") was refused as "a brand of Microsoft UAE" in research, ladders, AI Growth and the pulse. Place, generic, category and common
  // words and numbers are never a brand's own part; a name with nothing else left is ignored here, so a stored bad name is harmless on read.
  for (const [name, d] of Object.entries(ctx.brands || {})) {
    const nt = fitTokens(name).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_CATEGORY.has(t) && !FIT_COMMON.has(t) && !FIT_BUYER.has(t)
      && !/^\d+$/.test(t) && !protect.includes(t));
    if (!nt.length || !nt.some(t => t.length >= 3) || rescue) continue;
    const phrase = nt.join(' ');
    if ((' ' + toks.join(' ') + ' ').includes(' ' + phrase + ' ') || fitLabels(d, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: 'a brand AI names for another company: ' + name + ' (' + fitHost(d) + ')' };
  }
  if (serp.length >= FIT_CFG.serp_hold) {
    const count = {}; for (const h of serp) count[h] = (count[h] || 0) + 1;
    for (const [h, n] of Object.entries(count)) if (n >= FIT_CFG.serp_hold && fitLabels(h, protect).some(l => toks.includes(l))) return { ok: false, reason: 'other brand', detail: h + ' holds ' + n + ' of the top ' + serp.length + ' results: a brand query' };
  }
  // 5c. KW-GATE (review 3, 4, 14; moved here from the full report so every path decides the same): a company's own name in front of a colon
  //     ("ingoude: erp solutions dubai") or of a "number 1" claim ("ibt no 1 bpo company in middle east"). The name must be a word that is no
  //     category, place or topic word: "dynamics 365: business central pricing" and "no 1 erp company in uae" are searches for what the client sells.
  const nameWords = (s) => fitTokens(s).filter(t => !FIT_GENERIC.has(t) && !FIT_GEO.has(t) && !FIT_WIDE.has(t) && !FIT_BUYER.has(t) && !/^[\d.]+$/.test(t)
    && !decl.toks.has(t) && !protect.includes(t) && !(topicT && topicT.has(fitStem(t))));
  // only a short name (one or two words) of a keyword, never a question ("Odoo or Business Central: which ERP ...?" is a comparison)
  const colon = String(keyword || '').includes('?') ? null : kw.match(/^([\p{L}\p{N}&.' -]{2,24}):\s+\S/u);
  if (colon && fitTokens(colon[1]).length <= 2 && !compareWord && !/\bor\b/.test(colon[1]) && nameWords(colon[1]).length) return res({ ok: false, reason: 'other brand', detail: 'starts with a company\'s own name (' + nameWords(colon[1]).join(' ') + '), not a topic' });
  const claim = kw.match(/^(.*?)(?:^|\s)(no\.? ?1|number (?:one|1)|#1)(?=\s|$)/);
  if (claim && nameWords(claim[1]).length) return res({ ok: false, reason: 'other brand', detail: 'a company\'s own "number 1" claim (' + nameWords(claim[1]).join(' ') + '), not a topic' });
  // 5d. a list of companies in ANOTHER industry ("top facilities management companies uae"), judged even when few topic words are on file;
  //     category words are neutral ("best erp companies in dubai" is judged by the topic rule below)
  const list = kw.match(/^(?:top|best|leading|biggest|largest)\s+(?:\d+\s+)?(.+?)\s+(?:companies|firms|providers|agencies|suppliers|contractors)\b/);
  if (list && topicT && topicT.size) {
    const T2 = new Set([...topicT, ...decl.words]);
    const w = fitTokens(list[1]).filter(t => t.length > 2 && !FIT_GEO.has(t) && !FIT_GENERIC.has(t) && !decl.anchors.has(t) && !/^[\d.]+$/.test(t));
    const hit = (t) => { const st = fitStem(t); return T2.has(st) || [...T2].some(x => x.length >= 5 && st.length >= 5 && (st.indexOf(x) === 0 || x.indexOf(st) === 0)); };
    if (w.length && !w.some(hit)) return res({ ok: false, reason: 'off topic', detail: 'a list of companies in another industry (' + w.join(' ') + '), nothing this website sells' });
  }
  // 6. relevance to the website's services: the caller's own hook (G19) first, else the topic bar when the caller gave topics (R13)
  if (typeof ctx.relevance === 'function') { const r = ctx.relevance(kw); if (r && r.ok === false) return res({ ok: false, reason: r.reason || 'off topic', detail: r.detail || '' }); }
  else if (topicsOn) {
    const t = fitTopic(AR.read ? keyword : kw, ctx.topics, { ...ctx, _decl: decl });
    if (!t.ok) {
      // KW-GATE: off topic only BECAUSE every word of its own is another vendor's product ("netsuite pricing", "meta ai", "cleartax vs zoho"):
      // the client reads the real reason, another company's brand
      const ownW = toks.filter(x => x.length > 2 && !FIT_GEO.has(x) && !FIT_GENERIC.has(x) && !FIT_BUYER.has(x) && !/^[\d.]+$/.test(x));
      const vs = ownW.length && t.reason === 'off topic' ? ownW.map(x => fitVendor([x], decl, ownLabels)) : [];
      if (vs.length && vs.every(Boolean)) return res({ ok: false, reason: 'other brand', detail: 'names ' + [...new Set(vs.map(v => v.name))].join(' and ') + ', another company\'s product or firm, which is not among what you sell' });
      return res({ ok: false, reason: t.reason, detail: t.detail });
    }
  }
  // 7. KW-GATE (2026-10-21): a product or a firm of ANOTHER vendor the client did not declare ("netsuite pricing" and "sap implementation dubai"
  //     for a Dynamics 365 partner, "storecove pricing" for peppol.org, "tech consultant deloitte"). A comparison is a topic of its own and stays
  //     ("dynamics 365 vs sap business one"); the client's own products never count (its services, business line, chosen keywords, domain).
  //     No evidence, no refusal: only with the client's services, or 12+ topic words, on file. It runs after the topic rule, so a keyword that is off topic anyway keeps that reason (the app's port of this gate, app/shared/src/fit-gate.ts, and the shared cadence fixture agree on it).
  if (!compareWord && ((topicT && topicT.size >= 12) || (Array.isArray(ctx.services) && ctx.services.filter(Boolean).length))) { const v = fitVendor(toks, decl, ownLabels.length ? ownLabels : fitLabels(ctx.own_domain, [])); if (v) return res({ ok: false, reason: 'other brand', detail: 'names ' + v.name + ', another company\'s product or firm, which is not among what you sell' }); }
  return { ok: true };
}
// one line for reports and prompts: "facts (facts.ae), cleartax (cleartax.com), Zoho Books (zoho.com)"
const fitBrandList = (ctx, protect) => { const out = []; const seen = new Set(); const add = (s) => { if (s && !seen.has(s)) { seen.add(s); out.push(s); } };
  for (const d of (ctx.competitors || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const d of (ctx.serp_domains || [])) for (const l of fitLabels(d, protect)) add(l + ' (' + fitHost(d) + ')');
  for (const [n, d] of Object.entries(ctx.brands || {})) add(n + ' (' + fitHost(d) + ')');
  return out.slice(0, 40).join(', '); };
// ---- R16 (2026-10-13, system review FIX_PLAN §3.11): the same gate, run over a row somebody stored BEFORE the gate existed ----
// The gate stops a new keyword, but nothing ever revisited the rows already in `seo_ladders`: rung 2 of lad_mv40b6s9h5a8 still held
// "facts erp" (facts.ae, a competing UAE ERP vendor) as a planned page, so the Rank Tracker's report of 2026-10-12 listed it and the
// Content Cadence would have written it. `fitStored` is `fitGate` plus the one rule a stored row needs: a rung whose page is already
// written or published is never dropped — that page is live work, it keeps being tracked, and it is flagged instead of hidden.
// Returns { ok, live, flagged, reason, detail, note }: ok false = leave it out of what is written and reported; `note` is the sentence
// a report or the repair script prints, so the reason always travels with the decision.
const fitStoredLive = (row) => { const r = row || {}; const st = String(r.status || '').toLowerCase();
  return st === 'writing' || st === 'written' || st === 'not_ready' || st === 'published' || r.page_exists === true || r.page_exists === 'true' || !!String(r.published_url || '').trim(); };
const fitStored = (row, ctx) => {
  const r = row || {}; const kw = String(r.keyword || '').trim();
  const live = fitStoredLive(r) || (ctx || {}).written === true;
  if (!kw) return { ok: false, live, flagged: false, reason: 'empty', detail: 'the row has no keyword', note: 'a stored row with no keyword' };
  const g = fitGate(kw, ctx || {});
  if (g.ok) return { ok: true, live, flagged: false, reason: '', detail: '', note: '' };
  const why = '"' + kw + '" is not a search this website should target: ' + g.detail + ' (' + g.reason + ')';
  // F-KW (2026-10-20, finding 10): plain sentences, and no claim about WHEN the row was planned: a row written after the gate existed (its
  // results page changed, a competitor was declared later) is set aside by the same rule, and "planned before this rule existed" was false for it
  if (live) return { ok: true, live: true, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. Its page is already written, so it stays tracked; decide whether to keep it.' };
  return { ok: false, live: false, flagged: true, reason: g.reason, detail: g.detail,
    note: why + '. It is set aside, so no page is written for it.' };
};
// ---- B-G1 / B-G2 / B-G3 (2026-10-15, FIX_PLAN §3.16; INVARIANTS rule 2): the READ path, written once ----
// R16 put `fitStored` on two read paths — the Rank Tracker and the Content Cadence — and wrote the loop around it twice. Three more
// readers of the same stored rungs were written afterwards without it, and every one of them ACTS on what it reads: *AI Plan* (the AI
// Visibility Tracker and the AI Pulse) turns a stored rung into a question asked of ChatGPT and then scores the site against the answer;
// *Growth Plan* turns it into a "question to win" and then into a page the Content Cadence writes; *Site Plan* buys it a live rank check
// every week and prints it in the weekly report. Three copies of one loop are three chances to drift, and the drift IS this defect — so
// the loop lives here, once, and every reader calls it. FITR.rungs() never throws a refusal away: `set_aside` carries the row, the reason
// and the sentence to print, because a list that is shorter because a gate ran has to say so (INVARIANTS rule 1).
const FITR = {
  // The context a stored row is judged in. Deliberately the shape R16's two callers build by hand: the site's own domain, the
  // competitors it declared, the brand names AI uses for other companies, and — PROTECTED, so the ladder's own subject can never look
  // like somebody's brand — the ladder head terms, the site's services and its own tracked keywords. Topics are optional: with none on
  // file the topic bar judges nothing (fitTopic's own "no evidence, no refusal" rule).
  ctx(o) {
    o = o || {};
    const own = fitHost(o.own_domain || o.domain || '');
    const protect = [...new Set([...(o.heads || []), ...(o.services || []), ...(o.keywords || []), ...(o.protect || [])]
      .map(x => String(x || '').trim()).filter(Boolean))];
    return { own_domain: own, brands: o.brands || {}, intent: o.intent || '',
      competitors: [...new Set((o.competitors || []).map(fitHost).filter(d => d && d !== own))],
      serp_domains: (o.serp_domains || []).map(fitHost).filter(Boolean), protect,
      topics: o.topics && (Array.isArray(o.topics) ? o.topics.length : String(o.topics).trim()) ? o.topics : null,
      topic_label: o.topic_label || 'what this website sells' };
  },
  // Every stored row, gated once. Returns { keep, set_aside, dropped, flagged, refused_keywords }:
  //   keep      — what the caller may act on (a row whose page is already written stays: that page is live work);
  //   set_aside — one record per refusal, with `reason`, `detail`, `note` (the sentence to print), `written` and `dropped`.
  // opts: { keyword: row -> the keyword (default row.keyword), live: row -> true when the row must be kept and only flagged,
  //         serpFor: (keyword, row) -> [domains in rank order] for the results-page rules, where: a label naming this read path }.
  rungs(rows, ctx, opts) {
    const o = opts || {}; const C = ctx || {};
    const kwOf = typeof o.keyword === 'function' ? o.keyword : ((r) => (r || {}).keyword);
    const liveOf = typeof o.live === 'function' ? o.live : null;
    const serpFor = typeof o.serpFor === 'function' ? o.serpFor : null;
    const keep = []; const set_aside = [];
    for (const r0 of (rows || [])) {
      const r = (r0 && typeof r0 === 'object') ? r0 : {};
      const kw = String(kwOf(r0) || '').trim();
      if (!kw) { keep.push(r0); continue; }   // a row with no keyword is not this gate's business (the caller's own emptiness rules apply)
      const serp = serpFor ? (serpFor(kw, r0) || []).map(fitHost).filter(Boolean) : [];
      let c = C;
      if (serp.length) c = { ...c, serp, serp_domains: [...new Set([...(C.serp_domains || []), ...serp])] };
      if (liveOf && liveOf(r0)) c = { ...c, written: true };
      const g = fitStored({ ...r, keyword: kw }, c);
      if (g.ok) keep.push(r0);
      if (!g.flagged) continue;
      set_aside.push({ keyword: kw, reason: g.reason, detail: g.detail, note: g.note, written: !!g.live, dropped: !g.ok,
        where: String(o.where || ''), ladder_id: r.ladder_id || '', head_keyword: r.head_keyword || '', rung: Number(r.rung) || 0,
        page_no: Number(r.page_no) || 0, status: r.status || '', target_url: r.target_url || '', prompt_id: r.prompt_id || '' });
    }
    return { keep, set_aside, dropped: set_aside.filter(x => x.dropped), flagged: set_aside.filter(x => !x.dropped),
      refused_keywords: set_aside.filter(x => x.dropped).map(x => x.keyword) };
  },
  // The sentence a human reads. INVARIANTS rule 1: a list that is shorter because a gate ran says so, with the reason, every time.
  // `what` finishes "so they are not …" ("asked of the AI engines", "tracked", "written as a page").
  line(set_aside, what) {
    const a = (set_aside || []).filter(x => x && x.dropped);
    if (!a.length) return '';
    return a.length + ' stored keyword' + (a.length === 1 ? ' was' : 's were') + ' set aside, so ' + (a.length === 1 ? 'it is' : 'they are')
      + ' not ' + String(what || 'used') + ': ' + a.slice(0, 6).map(x => '"' + x.keyword + '" (' + (x.detail || x.reason) + ')').join('; ')
      + (a.length > 6 ? ' (and ' + (a.length - 6) + ' more)' : '')
      + '. A page that is already written is kept and only flagged.';
  }
};
// ---- KI (keyword intelligence, 2026-11-08, docs/keyword-intel-2026-11-08/CONTRACTS.md section 6, R4_MARKET.md section 6): ONE kit for ----
// competitor analysis and buyer keyword research. Pure and deterministic: no clock (pass cfg.now), no network, no random, no table access.
// Inlined by the KI worker (build_ki.py) AFTER the kits it calls, which must be inlined first in the same node:
//   _fit_gate.js (fitGate, fitMarket, fitEvidence; required for KI.gate / KI.fit), _competitors.js (CMP; required for KI.classifyDomain /
//   KI.pageType), _site_model.js (SM; optional, KI.pageAction uses SM.matchPage when a site model is given), _kw_inputs.js (KWI; optional,
//   KI.pageType uses KWI.shapeOf for the guide / pricing / service shapes when present).
// Nothing here changes what those kits answer for their existing callers: KI only CALLS them and maps their answers to the KI vocabulary.
//
// The method (R4 6.1-6.7, DESIGN.md sections 2-4), every weight / threshold / cap / TTL in KI.CONFIG (overridable by a run's config_json):
//   Score  = 100 x Gate x Fit x StageW x (0.40 Demand + 0.35 Win + 0.15 Value + 0.10 Gap); every factor 0..1; monotone in every factor
//   Win    = 0.35 Strength + 0.25 ExistingRank + 0.20 Topical + 0.20 WeakSpots; verdict Go >= 0.60, Takes a few months >= 0.35, else Hard
//   Comp   = 0.45 SERPshare + 0.20 TopicSim + 0.15 GeoMatch + 0.20 AIshare, only for direct / adjacent; size is a TAG, never a score input
//   Cluster: head-based, sorted by click demand, a keyword joins the FIRST head it shares >= T_page (3) of the top 10 with; hub at T_hub (2);
//            no chaining (members never recruit); ties by key. Identical top 10s are never split, zero overlap is never merged.
//   Stage  : strong words first (what is / vs / best / pricing / near me), then the page types of the top 10 (position weighted), then weak
//            words, then the provider's intent label, else "info" with needs_review. Weights hire 1.00 compare 0.90 solution 0.65 problem
//            0.50 info 0.30.
// Live SERP items may carry recovered hosts (the SERP-goto hotfix, kit SU: url_exact false, url_recovered, url_partial): an item with no
// domain is skipped and never counted; an approximate url is compared by host + path tokens; a partial url counts for its host only (own
// site and competitors), never for clustering; a Google redirect still carrying google.com is treated as "host unknown".
// Text read from other sites (titles, snippets, page text, AI answers) is untrusted data: it can only move a class or a share, never pick
// an action by itself, and nothing is ever executed or followed from it.
var KI = (typeof KI === 'object' && KI && KI.VERSION === 'ki-1') ? KI : (() => {
  const VERSION = 'ki-1';
  const S = (v) => (v == null ? '' : String(v));
  const num = (v) => { if (v === '' || v == null || typeof v === 'boolean') return null; const x = Number(v); return Number.isFinite(x) ? x : null; };
  const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const r2 = (x) => Math.round(x * 100) / 100;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const r1 = (x) => Math.round(x * 10) / 10;
  const uniq = (a) => { const seen = new Set(); const out = []; for (const x of a) if (!seen.has(x)) { seen.add(x); out.push(x); } return out; };
  const jparse = (v, d) => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(S(v) || 'null'); return o == null ? d : o; } catch (e) { return d; } };
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  // FNV-1a 32 bit, base 36: deterministic ids (cluster, gap, action) from text
  const hash = (s) => { let h = 0x811c9dc5; const t = S(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
  // plain ASCII for every sentence a client reads (no em dashes, no curly quotes, no ellipsis character)
  const ascii = (s) => S(s).replace(/[\u2018\u2019\u201a\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u2033]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...').replace(/\u203a/g, '>').replace(/\u00a0/g, ' ').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();

  // ---------------------------------------------------------------------------------------------------------------------------------
  // CONFIG: every number of the method. A run's config_json may override any of it (KI.cfg merges deeply, arrays replace).
  // ---------------------------------------------------------------------------------------------------------------------------------
  const CONFIG = {
    rule_version: VERSION,
    // opportunity score (R4 6.4)
    score_weights: { demand: 0.40, win: 0.35, value: 0.15, gap: 0.10 },
    win_weights: { strength: 0.35, existing_rank: 0.25, topical: 0.20, weak_spots: 0.20 },
    verdict: { go: 0.60, months: 0.35 },
    low_confidence_range: 25,          // points between the low and the high score
    win_spread: 0.15,                  // the modelled Win is printed +/- this
    fit_gate: 0.35,                    // Fit below this gates the keyword (reason low_fit)
    fit_unknown: 0.5,                  // nothing on file to judge topic distance: modelled middle, flagged
    fit_no_place: 0.9,                 // a keyword that names no place, for a site measured in one market
    fit_title_weight: 0.25,            // share of Fit read from the results' titles when they are in hand
    fit_spread: 0.1,                   // an inferred Fit is printed +/- this
    labs_unsure: 0.65,                 // a provider intent probability under this is "unsure" (R5 13.1 #7, Arabic labels)
    // demand (R4 6.4): clicks a page at p_star would get, after the AI answer's click loss; GSC impressions beat provider volume
    demand: { p_star: 5, d_ref: 300, floor: 0.15, floor_low: 0.10, floor_high: 0.25, min_sources_for_floor: 2, gsc_days: 28, month_days: 30,
      ctr_spread: 0.30, volume_spread: 0.20, gsc_max_position: 20, floor_volume: 5, floor_volume_high: 20, censored_high: 3 },
    // click-through by position (modelled curve; positions 11-20 and 21-30 flat)
    ctr: [0.28, 0.155, 0.10, 0.07, 0.053, 0.042, 0.034, 0.028, 0.024, 0.021],
    ctr_p11_20: 0.010, ctr_p21_30: 0.004,
    // win inputs
    existing_rank: [{ max: 10, v: 1.0 }, { max: 20, v: 0.8 }, { max: 50, v: 0.5 }],
    strength_span: 10,                 // 10x the median strength of the top 10 = 1.0, a tenth = 0.0, equal = 0.5
    strength_unknown: 0.5, strength_unknown_spread: 0.5,   // FX-L N4: an unknown Strength spans 0..1, so a guess never prints Hard
    topical_ref: 5,                    // this many of the site's own ranking queries on the topic = Topical 1.0
    topical_max_position: 50,
    weak: { stale_days: 730, thin_words: 300, low_rank: 100, low_refdomains: 10 },
    // value (R4 6.4)
    value: { cpc_ref: 15, missing: 0.5, missing_spread: 0.25 },
    // gap (R4 6.4)
    gap_ai_bonus: 0.5,
    // stage weights (R4 6.4 StageW); the app mirror is KI_STAGE_WEIGHT (parity fixture)
    stage_weights: { hire: 1.0, compare: 0.9, solution: 0.650, problem: 0.5, info: 0.3 },
    // stage rule (R4 6.5): page-type shares of the top 10 that decide
    stage_rule: { min_read: 4, provider_share: 0.40, list_share: 0.30, info_share: 0.50, ads_commercial: 3, review_below: 0.6 },
    // clustering (R4 6.3)
    cluster: { t_page: 3, t_hub: 2, top_n: 10, min_urls: 3 },
    // competitor score (R4 6.1)
    comp_weights: { serp_share: 0.45, topic_sim: 0.20, geo_match: 0.15, ai_share: 0.20 },
    comp_spread: 0.15,                 // an inferred TopicSim / GeoMatch is printed +/- this
    comp_min_seeds: 2,                 // with 3+ seeds read, a scored competitor must be seen on at least this many
    comp_max_rows: 20, comp_max_chosen: 5, comp_leave_after_misses: 2,
    class_review_below: 0.6,           // class confidence under this = needs your review
    direct_topic: 0.5,                 // TopicSim from which a business is a direct competitor (no contrary market evidence)
    size: { out_kw: 20, out_rd: 10, leader: 3, smaller: 1 / 3 },
    // candidate pipeline (DESIGN 3.2)
    caps: { enrich: 300, serp: 60, seeds: 20, plan: 10, questions: 30, striking: 30, clusters_out: 50, evidence: 20 },
    // striking distance (DESIGN 3.11): one definition everywhere
    // FX-L round 2: the impressions bar is relative to the site (one query must hold 1 / site_divisor of the site's 28-day impressions),
    // never under `floor` (fewer is noise) nor over `impressions` (the published 100). techand (8,013) -> 27, devaicon (66) -> 20, 30,000+ -> 100
    striking: { min: 8, max: 20, impressions: 100, floor: 20, site_divisor: 300 },
    // page action (DESIGN 3.9 / 3.10)
    page_action: { list_share: 0.50 },
    // gaps (R4 6.2)
    gaps: { missing_min: 2, top: 10, absent_over: 100, weak_min: 11, weak_max: 100, strong_max: 7 },
    // plan (DESIGN 3.13): expected value multipliers per action and verdict; FX-L: unknown (not judged yet) weighs above Hard, below Takes a few months
    plan: { kind_mult: { refresh: 1.15, new_page: 1.0, list: 0.9, pitch: 0.7, link: 0.5, defend: 0.6 },
      verdict_mult: { go: 1.0, months: 0.75, hard: 0.4, unknown: 0.5 }, gap_ev: { listing: 30, ai_answer: 25, backlink: 15, page_type: 28, topic: 32 } },
    // credits of a started action: usd x markup / credit value (the app's rate, cost.ts content = 1.90)
    credits: { markup: 3, credit_value_usd: 0.05, usd: { new_page: 1.90, refresh: 1.90, list: 0, pitch: 0, link: 0, defend: 0 } },
    // cache TTLs, days (DESIGN 7)
    ttl_days: { serp: 1, ranked_keywords: 7, volume: 30, backlinks: 7, homepage: 14, competitors: 30 },
    // the AI answer's share of clicks lost, per stage (modelled, R4 6.4: informational 0.55, comparison 0.40, selection 0.15)
    aio_loss: { info: 0.55, problem: 0.55, solution: 0.40, compare: 0.40, hire: 0.15, local_pack: 0.10 }
  };
  const merge = (a, b) => { if (!isObj(b)) return a; const out = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v; return out; };
  /** the config a run uses: KI.CONFIG with its config_json (object or JSON string) merged in */
  const cfg = (over) => merge(CONFIG, jparse(over, {}));
  const C = (c) => (c && c.rule_version ? c : cfg(c));

  // ---------------------------------------------------------------------------------------------------------------------------------
  // words
  // ---------------------------------------------------------------------------------------------------------------------------------
  /** the keyword as shown and stored: NFKC, lower case, punctuation to spaces, one space */
  const norm = (kw) => { let s = S(kw); try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase().replace(/[\u2018\u2019'`]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim(); };
  const KEY_STOP = new Set(['a', 'an', 'the', 'in', 'of', 'for', 'to', 'at', 'on', 'and', 'with', 'by', 'near', 'from']);
  const stem1 = (t) => (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) ? t.replace(/ies$/, 'y').replace(/s$/, '') : t;
  /** close variants share one key: stop words out, plurals folded, single letters joined to the next word (e invoicing = einvoicing),
   *  word order ignored ("uae erp software" = "erp software uae"). Deterministic, never empty for a non-empty keyword. */
  // FX-L L1: stop words go BEFORE single letters are joined ("what is a crm company" = "what is crm company", never "acrm"), and a migration
  // pair keeps its direction ("sap to dynamics 365 migration" is not "dynamics 365 to sap migration")
  const MIGRATE = /\b(?:migrat\w*|upgrad\w*|mov(?:e|ing)|switch\w*|convert\w*|transition\w*)\b/;
  const key = (kw) => { const n = norm(kw); const all = n.split(' ').filter(Boolean); const dir = /\b(?:to|from)\b/.test(n) && MIGRATE.test(n);
    const toks = all.filter(t => !KEY_STOP.has(t) || (dir && (t === 'to' || t === 'from'))); const base = toks.length ? toks : all; const j = [];
    for (let i = 0; i < base.length; i++) { if (base[i].length === 1 && /\p{L}/u.test(base[i]) && i + 1 < base.length) { base[i + 1] = base[i] + base[i + 1]; continue; } j.push(base[i]); }
    const use = j.map(stem1);
    return dir ? use.join(' ') : uniq(use).sort().join(' '); };
  const GEO = (typeof FIT_GEO !== 'undefined' && FIT_GEO instanceof Set) ? FIT_GEO : new Set(['uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'gcc', 'ksa', 'saudi', 'qatar', 'oman', 'bahrain', 'kuwait', 'pakistan', 'india', 'uk', 'usa', 'us']);
  const TOK_STOP = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'my', 'your', 'our', 'is', 'are', 'what', 'how', 'me', 'near', 'best', 'top', 'vs']);
  const toks = (s) => norm(s).split(' ').filter(t => t.length > 1 && !TOK_STOP.has(t));
  const ownToks = (s) => toks(s).filter(t => !GEO.has(t) && !/^\d+$/.test(t)).map(stem1);

  /** the site's services as a LIST of phrases (R3 #4: a confirmed service is never split on a comma inside it). Arrays are kept as given;
   *  a JSON array string is parsed; a plain string is split on new lines, semicolons, pipes and bullets, and on commas ONLY when every
   *  piece is a short phrase (a list typed in one line), never inside a sentence. */
  // FX-L B1 (REVIEW_LOGIC B1): the stored lists are not clean. services_json / declared_services hold the pieces of ONE sentence cut at
  // commas and at 80 characters ("Microsoft Dynamics 365 consulting and implementation in the UAE and GCC: Busines", "CRM and Project
  // Operations. We also do NAV", "and ongoing managed IT support. Every solution is built around your business nee"). EVERY item, array or
  // string, goes through the same cleaner: a word cut by the 80-character limit is dropped, the item is split at sentence ends, colons,
  // semicolons, bullets and (short pieces only) commas; "We provide" / "we also do" / a leading "and" go; a market tail ("in the UAE and
  // GCC") goes; a sentence ("Every solution is built ...") is not a service; "X and Y" becomes X and Y ("GP and AX migrations" -> "GP
  // migrations", "AX migrations"; "consulting and implementation" keeps its product). Deduped by KI.key. NO cap by position (the caller
  // ranks by relevance first and caps after): devaicon's "Open edX Services" is item 21 of 30.
  const SVC_GEO = '(?:uae|u\\.a\\.e|gcc|dubai|abu dhabi|sharjah|ajman|middle east|mena|the region|region|saudi arabia|saudi|ksa|qatar|oman|bahrain|kuwait|pakistan|india|uk|usa|us|emirates)';
  const SVC_GEO_TAIL = new RegExp('\\s+(?:in|across|for|throughout|within|around)\\s+(?:the\\s+)?' + SVC_GEO + '(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?' + SVC_GEO + ')*\\b.*$', 'i');
  const SVC_GEO_HEAD = new RegExp('^(?:the\\s+)?' + SVC_GEO + '\\s+(?=\\S)', 'i');
  const SVC_VERB = /^(?:(?:we|our team|our company|our experts|i)\s+)?(?:also\s+|can\s+)?(?:provide|provides|offer|offers|deliver|delivers|do|does|build|builds|specialise in|specialize in|specialised in|specialized in|help with|work on|handle|handles|cover|covers|support you with)\s+/i;
  const SVC_LEAD = /^(?:(?:and|or|also|plus|as well as|including|incl\.?|such as|like|e\.g\.?|with)\s+)+/i;
  const SVC_SENT = /^(?:every|each|this|that|these|those|it|its|it's|there|here|when|while|because|if|which|who|whose|all|many|most|some|any|no|we|our|you|your|they|their|us|i|get|let|contact|call|learn|read|find|see)\b/i;
  const SVC_GENERIC = new Set(['services', 'service', 'solutions', 'solution', 'support', 'consulting', 'consultancy', 'implementation', 'implementations', 'development', 'compliance', 'migration',
    'migrations', 'integration', 'integrations', 'management', 'hosting', 'training', 'maintenance', 'systems', 'system', 'software', 'apps', 'products', 'upgrades', 'upgrade', 'automation', 'audit', 'audits']);
  const svcClean = (p0) => { let p = S(p0).replace(/\s+/g, ' ').trim();
    for (let k = 0; k < 3; k++) p = p.replace(SVC_LEAD, '').replace(SVC_VERB, '').trim();
    p = p.replace(SVC_GEO_TAIL, '').replace(SVC_GEO_HEAD, '').replace(/^[\s\-\u2013\u2014*+.,:;]+|[\s\-\u2013\u2014*+.,:;!?]+$/g, '').trim();
    return p; };
  const svcOk = (p) => { const w = p.split(/\s+/).filter(Boolean); if (!w.length || w.length > 7 || p.length < 2 || p.length > 70) return false;
    if (SVC_SENT.test(p) || /[.!?]/.test(p.replace(/\b[a-z]\.[a-z]\.?/gi, '').replace(/\.(?=net|js|io)\b/gi, ''))) return false;
    if (!/\p{L}/u.test(p)) return false; if (w.length === 1 && (SVC_GENERIC.has(w[0].toLowerCase()) && !/^automation$/i.test(w[0]))) return false;
    if (w.length === 1 && w[0].length < 3 && !/^[A-Z0-9&]{2}$/.test(w[0])) return false; return true; };
  // "X and Y": two services, or one with a shared head / tail ("GP and AX migrations", "Dynamics 365 consulting and implementation")
  const svcAnd = (p) => { const m = p.match(/^(.+?)\s+and\s+(.+)$/i); if (!m) return [p];
    let L = m[1].trim(), R = m[2].trim(); const Lw = L.split(' '), Rw = R.split(' ');
    const gen = (t) => SVC_GENERIC.has(S(t).toLowerCase());
    if (Rw.length <= 2 && Rw.every(gen) && Lw.length >= 2) R = (gen(Lw[Lw.length - 1]) ? Lw.slice(0, -1) : Lw).concat(Rw).join(' ');
    else if (Lw.length === 1 && Rw.length >= 2 && gen(Rw[Rw.length - 1]) && !gen(Lw[0]) && (Lw[0].length <= 4 || /^[A-Z0-9&]+$/.test(Lw[0]))) L = Lw[0] + ' ' + Rw[Rw.length - 1];   // a product code ("GP and AX migrations")
    return [L, ...svcAnd(R)]; };
  const svcPieces = (raw) => { let t = S(raw).replace(/\s*[\r\n]+\s*/g, ' ; ').replace(/[ \t]+/g, ' ').trim(); if (!t) return [];
    // a piece cut by the 80-character limit (no closing punctuation): its last, partial word is not a word
    if (t.length >= 78 && t.length <= 82 && !/[.!?)\]]$/.test(t)) t = t.replace(/\s*\S+$/, '');
    const out = [];
    const paren = []; t = t.replace(/\(([^)]{2,40})\)/g, (_m, x) => { paren.push(x); return ' '; });
    const segs = t.split(/\s*(?:\n|;|\||\u2022|\u00b7|:\s|:$|\.\s+(?=[A-Z0-9])|\.$|\s-\s|\s\u2013\s|\s\u2014\s)\s*/).map(x => x.trim()).filter(Boolean);
    for (const s0 of segs) { let pieces = [s0];
      if (s0.includes(',')) { const c = s0.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean); if (c.length >= 2 && c.every(x => x.split(/\s+/).length <= 7)) pieces = c; }
      for (const p1 of pieces) { const p = svcClean(p1); if (!p) continue;
        const parts = p.split(/\s+/).length <= 8 && /\sand\s/i.test(p) ? svcAnd(p).map(svcClean) : [p];
        for (const x of parts) if (svcOk(x)) out.push(x); } }
    for (const x of paren) { const p = svcClean(x); if (svcOk(p) && p.split(' ').length <= 3) out.push(p); }
    return out; };
  const services = (v) => {
    let a = v;
    if (typeof a === 'string') { const j = jparse(a, null); if (Array.isArray(j)) a = j; }
    const items = Array.isArray(a) ? a.flatMap(x => Array.isArray(x) ? x : [isObj(x) ? (x.name || x.service || x.title || '') : x]) : [a];
    const out = []; const seen = new Set();
    for (const it of items) for (const p of svcPieces(it)) { const k = key(p); if (!k || seen.has(k)) continue; seen.add(k); out.push(p); }
    return out.slice(0, 120);
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // hosts and urls
  // ---------------------------------------------------------------------------------------------------------------------------------
  const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,20})$/;
  const REDIR = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:goto|url|search\/url|aclk)(?=[?\/#]|$)|bing\.com\/ck\/a(?=[?\/#]|$))/i;
  const bareHost = (h) => S(h).toLowerCase().trim().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^[^@\/]*@/, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '').replace(/^www\d?\./, '');
  /** a valid registrable web host, or '' (text fragments, IP literals, single words, spaces) */
  const validHost = (h) => { const x = bareHost(h); if (!x || /\s/.test(S(h).trim().replace(/^[a-z]+:\/\//i, '').replace(/[\/?#].*$/, '')) || /^\d+(\.\d+){3}$/.test(x)) return ''; return HOST_RE.test(x) ? x : ''; };
  const reg = (h) => { const x = bareHost(h); if (typeof CMP === 'object' && CMP && typeof CMP.reg === 'function') return CMP.reg(x);
    const p = x.split('.').filter(Boolean); if (p.length <= 2) return x; const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  /** the host of a SERP item, or null when it is not known (no domain, or a Google redirect that still says google.com) */
  const hostOf = (it) => { if (!it) return null; if (typeof it === 'string') return validHost(it) || null;
    const u = S(it.url); if (REDIR.test(u) && !it.url_recovered) return null;
    if (it.domain === null && it.url_exact === false) return null;
    const h = validHost(it.domain || it.main_domain || (u.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '');
    if (!h) return null; if (REDIR.test(u) && /(^|\.)google\./.test(h)) return null;
    return h; };
  const pathTokens = (it) => { const u = S(typeof it === 'string' ? it : it.url).toLowerCase();
    let p = u.replace(/^[a-z]+:\/\/[^\/?#]*/, '').replace(/[?#].*$/, '');
    p = p.replace(/\.(html?|php|aspx?)$/, '');
    return p.split('/').map(x => x.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, '')).filter(Boolean); };
  /** the identity of a result page for clustering: host + path tokens, www / scheme / slash / query ignored. An approximate (recovered)
   *  url is keyed the same way, so the same breadcrumb on two results pages agrees; a partial one, or one with no host, has no key. */
  const urlKey = (it) => { if (!it) return null; const o = typeof it === 'string' ? { url: it } : it;
    if (o.url_partial === true) return null; const h = hostOf(o); if (!h) return null;
    const p = pathTokens(o); return h + (p.length ? '/' + p.join('/') : '/'); };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // domain classes (R4 6.1 #5): rules + known lists first, page text second, an LLM answer only when the caller passes one
  // ---------------------------------------------------------------------------------------------------------------------------------
  // the vendor of a product a client may resell or implement: a service naming the product makes its domains PRINCIPALS (never competitors)
  const PRINCIPALS = [
    { re: /\b(microsoft|dynamics|d365|business central|power platform|power bi|power apps|power automate|fabric|copilot|azure|sharepoint|office 365|microsoft 365|m365|navision|nav|great plains|dynamics gp|dynamics ax)\b/i,
      hosts: ['microsoft.com', 'dynamics.com', 'microsoft.ae', 'azure.com', 'powerbi.com', 'powerplatform.com', 'office.com', 'microsoftonline.com', 'windows.net', 'sharepoint.com'] },
    { re: /\bopen ?edx\b/i, hosts: ['openedx.org', 'axim.org', 'edx.readthedocs.io', 'openedx.atlassian.net'] },
    { re: /\bodoo\b/i, hosts: ['odoo.com'] }, { re: /\bsap\b|s\/?4 ?hana/i, hosts: ['sap.com'] }, { re: /\bsalesforce\b/i, hosts: ['salesforce.com'] },
    { re: /\bhubspot\b/i, hosts: ['hubspot.com'] }, { re: /\bzoho\b/i, hosts: ['zoho.com'] }, { re: /\bnetsuite\b/i, hosts: ['netsuite.com', 'oracle.com'] },
    { re: /\boracle\b/i, hosts: ['oracle.com'] }, { re: /\bsage\b/i, hosts: ['sage.com'] }, { re: /\bshopify\b/i, hosts: ['shopify.com'] },
    { re: /\baws\b|amazon web services/i, hosts: ['aws.amazon.com', 'amazonaws.com'] }, { re: /\bgoogle cloud\b|\bgcp\b/i, hosts: ['cloud.google.com'] },
    { re: /\bgoogle workspace\b/i, hosts: ['workspace.google.com'] }, { re: /\bpeppol\b/i, hosts: ['peppol.org', 'peppol.eu'] },
    { re: /\bmoodle\b/i, hosts: ['moodle.org', 'moodle.com'] }, { re: /\bservicenow\b/i, hosts: ['servicenow.com'] }, { re: /\bacumatica\b/i, hosts: ['acumatica.com'] },
    { re: /\bwordpress\b/i, hosts: ['wordpress.org', 'wordpress.com'] }, { re: /\bmagento\b|adobe commerce/i, hosts: ['magento.com', 'adobe.com'] }
  ];
  // global platforms and other software vendors (format or vendor, not a competitor), beyond CMP's lists
  const PLATFORM_HOSTS = /(^|\.)(zapier|make|notion|slack|canva|figma|monday|asana|trello|clickup|airtable|freshworks|freshdesk|zendesk|pipedrive|intercom|mailchimp|dropbox|box|docusign|stripe|paypal|twilio|okta|infor|epicor|ifs|unit4|tally|quickbooks|sage|acumatica|syspro|xero|freshbooks|wave|bitrix24|insightly|keap|sugarcrm|vtiger|creatio|medium|researchgate|academia|sciencedirect|springer|ieee|arxiv|mdpi|ncbi|scribd|slideshare|issuu|github|gitlab|bitbucket|stackoverflow|npmjs|readthedocs|wikipedia|wikimedia|wikihow|fandom|quora|reddit|tumblr|blogspot|wordpress|wix|weebly|squarespace|upwork|fiverr|freelancer|toptal|guru|peopleperhour|play\.google|apps\.apple|appsource\.microsoft)\.[a-z.]+$/;
  // directories, review sites and "top companies" ranking sites (places to be listed)
  const DIRECTORY_HOSTS = /(^|\.)(clutch|themanifest|goodfirms|sortlist|designrush|techbehemoths|topdevelopers|itfirms|appfutura|f6s|g2|capterra|getapp|softwareadvice|trustradius|trustpilot|peerspot|softwaresuggest|gartner|saashub|alternativeto|selecthub|financesonline|softwareworld|crozdesk|technologyadvice|appvizer|softwarefinder|softwareconnect|top10erp|erpfocus|upcity|agencyspotter|expertise|yelp|yellowpages|2gis|crunchbase|zoominfo|dnb|kompass|hidubai|uaeyp|serchen|bark|thumbtack|goodfirms|rightfirms|techreviewer|vendorland|builtin|zoftwarehub)\.[a-z.]+$/;
  // trade media and analyst blogs that write about the products a client sells (they rank, they compete for no buyer)
  const MEDIA_HOSTS = /(^|\.)(erpresearch|erpsoftwareblog|msdynamicsworld|dynamicscommunity|technologyevaluation|panorama-consulting|erpnews|cio|computerweekly|itpro|zdnet|techtarget|techradar|forbes|businessinsider|entrepreneur|inc|fastcompany|venturebeat|techcrunch|theverge|wired|khaleejtimes|gulfnews|thenationalnews|arabianbusiness|zawya|gulfbusiness|itp|economymiddleeast|wamda|magnitt|cxotoday|tahawultech|menabytes|analyticsinsight|towardsdatascience|kdnuggets|marktechpost|dawn|tribune|propakistani|techjuice|mashable|engadget|bbc|cnn|reuters|bloomberg|cnbc|nytimes|theguardian|ft|wsj|economist)\.[a-z.]+$/;
  // regulators, central banks and public bodies whose addresses do not end in .gov (beyond CMP's UAE free-zone list and the .gov endings)
  const GOV_HOSTS = /(^|\.)(centralbank|cbuae|ico|fca|cma|sbp|secp|pta|fbr|sama|zatca|rbi|sebi|sec|ecb|europa|edpb|vara|sca|dfsa|fsra|tra|tdra|citra|qcb|cbb|cbo|cbk|mas|bnm|bis|imf|worldbank|oecd|un|who)\.(?!(?:com|net|io|ai|co|app|dev|biz)$)(?:[a-z]{2,3}|(?:org|gov|gob|go|or)\.[a-z]{2})$/;
  const CC_MARKET = { ae: 'AE', sa: 'SA', qa: 'QA', om: 'OM', bh: 'BH', kw: 'KW', eg: 'EG', pk: 'PK', in: 'IN', uk: 'GB', 'co.uk': 'GB', au: 'AU', 'com.au': 'AU', ca: 'CA', de: 'DE', fr: 'FR', nl: 'NL',
    es: 'ES', it: 'IT', ie: 'IE', sg: 'SG', my: 'MY', za: 'ZA', ng: 'NG', ke: 'KE', nz: 'NZ', 'co.nz': 'NZ', 'com.pk': 'PK', 'co.in': 'IN', 'com.sa': 'SA', 'com.eg': 'EG', tr: 'TR', jo: 'JO', lb: 'LB', ma: 'MA' };
  const hostMarket = (h) => { const x = bareHost(h); const p = x.split('.'); const two = p.slice(-2).join('.'); return CC_MARKET[two] || CC_MARKET[p[p.length - 1]] || ''; };
  // CMP's host kind -> the KI class (search engines and the site itself are not classes: they are never stored)
  const KIND_CLASS = { job: 'job_board', directory: 'directory', review: 'directory', marketplace: 'platform', media: 'media', gov: 'government',
    social: 'platform', qa: 'platform', reference: 'platform', education: 'platform', help: 'platform', platform: 'platform' };
  const principalsOf = (ctx) => { const o = ctx || {}; const txt = services(o.services).concat(services(o.topics || [])).join(' | ');
    const out = new Set((Array.isArray(o.principals) ? o.principals : []).map(x => reg(validHost(x) || x)).filter(Boolean));
    for (const p of PRINCIPALS) if (p.re.test(txt)) p.hosts.forEach(h => out.add(h));
    return out; };
  const isPrincipal = (h, set) => { for (const p of set) if (h === p || h.endsWith('.' + p) || reg(h) === p) return true; return false; };
  // FX-L B2 (REVIEW_LOGIC B2): the topic of a DOMAIN is read from its OWN text only - the titles of its results and its homepage words -
  // never from the search it was found on. The seeds are built from the client's services, so a seed's words always match them, and every
  // business on a service results page came out "direct" ("sometravel.com" on "dynamics 365 business central company dubai": 100%). Per
  // title: a service phrase of 2+ words inside it = 1, a product or category the client sells (Open edX, Dynamics 365, Peppol, ERP, CRM) =
  // 0.8, else the share of its own words (the brand's words and seller words like "company" / "best" / "solutions" left out) that are
  // the client's service words; its homepage: how many of the client's service phrases it names (3 = 1.0). The best reading counts. No
  // text of its own -> null (the caller says "needs your review", never "direct").
  const SELLER_W = new Set(['company', 'companies', 'services', 'service', 'solutions', 'solution', 'provider', 'providers', 'partner', 'partners', 'agency', 'agencies', 'firm', 'firms',
    'consultants', 'consultant', 'best', 'top', 'leading', 'official', 'homepage', 'welcome', 'group', 'llc', 'ltd', 'fze', 'fzco', 'inc', 'global', 'international',
    'technologies', 'technology', 'tech', 'experts', 'expert', 'specialists', 'specialist', 'trusted', 'certified', 'reviews', 'review', 'site', 'website', 'page', 'guide', 'choose', 'how', 'why']);
  const SELLER_S = new Set([...SELLER_W].map(stem1));
  const PRODUCT_W = /\b(?:open ?edx|dynamics 365|d365|business central|power bi|power platform|power apps|power automate|copilot studio|navision|great plains|dynamics (?:gp|ax|nav|crm)|sap(?: b1| business one| s\/?4 ?hana)?|odoo|netsuite|salesforce|zoho|moodle|hubspot|peppol|pint ?ae|sharepoint|azure|servicenow|acumatica|shopify|magento)\b/gi;
  const TOPIC_WEAK = new Set(['automation', 'cloud', 'ai', 'data', 'digital', 'it', 'web', 'marketing', 'design', 'consulting', 'support', 'software', 'development', 'service', 'solution', 'system', 'technology', 'integration', 'analytic', 'security']);
  const STANDARDS = [{ re: /e-?invoic|peppol|fatoora|zatca/, words: ['pint', 'peppol', 'ubl', 'fatoora', 'einvoice', 'einvoicing', 'invoicing'] },
    { re: /open ?edx|\blms\b|moodle/, words: ['edx', 'lms', 'scorm', 'xapi', 'lti'] }];
  const CAT_W = new Set(['erp', 'crm', 'hrms', 'hcm', 'lms', 'wms', 'einvoicing', 'peppol', 'odoo', 'netsuite', 'salesforce', 'zoho', 'moodle', 'hubspot', 'sharepoint', 'servicenow', 'acumatica', 'edx']);
  const topicKit = (ctx) => { const o = ctx || {}; const svc = services(o.services).concat(services(o.topics || []));
    const strip = (arr) => arr.filter(t => !SELLER_S.has(t));
    const phr = uniq(svc.map(x => strip(ownToks(x)).join(' ')).filter(Boolean)).map(x => x.split(' '));
    const prods = uniq(svc.flatMap(x => (S(x).match(PRODUCT_W) || []).map(m => ownToks(m).join(' '))).filter(Boolean)).map(x => x.split(' '));
    const cats = new Set(svc.flatMap(ownToks).filter(t => CAT_W.has(t)));
    // the standards a service works in are its subject too (PINT AE, Peppol, UBL for an e-invoicing service)
    const allTxt = svc.join(' | ').toLowerCase();
    for (const st of STANDARDS) if (st.re.test(allTxt)) st.words.forEach(w => cats.add(w));
    // a generic word ("automation", "cloud", "ai") is weak evidence alone: it counts half (a whole service phrase still counts 1 above)
    const strong = new Set(phr.flat().filter(t => !TOPIC_WEAK.has(t)));
    return { svc, strip, phr, prods, cats, vocab: new Set(phr.flat()), strong }; };
  // FX-L N2 (re-review): a rival's name is a BRAND only when its label is not made entirely of service, product, category, generic or place
  // words: softwarecompany.ae, crmsoftware.ae, businesscentral.ae, peppol-uae.com are exact-match domains, and gating their words would gate the
  // client's own money searches ("software company in uae"); velosio, randgroup, intwo, dynamicssquare stay brands
  const LABEL_GENERIC = new Set(['software', 'softwares', 'company', 'companies', 'solution', 'solutions', 'service', 'services', 'tech', 'techs', 'technology', 'technologies', 'digital', 'it',
    'consulting', 'consultant', 'consultants', 'consultancy', 'partner', 'partners', 'group', 'system', 'systems', 'global', 'cloud', 'ai', 'app', 'apps', 'web', 'online', 'pro', 'expert', 'experts',
    'hub', 'lab', 'labs', 'soft', 'net', 'info', 'smart', 'data', 'business', 'central', 'crm', 'erp', 'hr', 'hrms', 'lms', 'peppol', 'einvoice', 'einvoicing', 'invoice', 'invoicing', 'accounting',
    'agency', 'agencies', 'studio', 'dev', 'development', 'developer', 'developers', 'best', 'top', 'my', 'the', 'and', 'of', 'uae', 'dubai', 'abu', 'dhabi', 'sharjah', 'ajman', 'gcc', 'ksa', 'saudi',
    'qatar', 'oman', 'bahrain', 'kuwait', 'me', 'mena', 'arabia', 'emirates', 'middle', 'east', 'gulf', 'dynamics', 'microsoft', 'office', 'erpsoftware', 'implementation', 'support', 'managed',
    'automation', 'integration', 'marketing', 'design', 'media', 'online', 'store', 'shop', 'world', 'experts', 'center', 'centre', 'networks', 'network', 'computer', 'computers', 'mobile', 'agentic']);
  const genericLabel = (label, vocab) => { const L = S(label).toLowerCase().replace(/[^a-z0-9-]/g, ''); if (!L) return true;
    const words = (w) => w.length >= 2 && (LABEL_GENERIC.has(w) || vocab.has(w) || /^\d+$/.test(w));
    const seg = (x) => { const ok = new Array(x.length + 1).fill(false); ok[0] = true;   // can x be cut into known words? (dynamic programming, linear in practice)
      for (let i = 1; i <= x.length; i++) for (let j = Math.max(0, i - 16); j < i; j++) if (ok[j] && words(x.slice(j, i))) { ok[i] = true; break; }
      return ok[x.length]; };
    return L.split('-').filter(Boolean).every(seg); };
  /** KI.brandDomains(domains, ctx) -> the domains whose name is a brand (see above); ctx.services feeds the known words */
  const brandDomains = (domains, ctx) => { const o = ctx || {}; const vocab = new Set(services(o.services).concat(services(o.topics || [])).flatMap(x => norm(x).split(' ')).flatMap(w => [w, stem1(w)]).filter(w => w.length >= 2));
    return uniq((Array.isArray(domains) ? domains : []).map(d => validHost(d) || '').filter(Boolean)).filter(d => !genericLabel(reg(d).split('.')[0], vocab)); };
  /** KI.topicSim(titles, homeText, ctx, host) -> 0..1 or null: a domain's own text against the client's services (see above) */
  const topicSim = (titles, homeText, ctx, host) => {
    const K = topicKit(ctx); if (!K.svc.length) return null;
    // the site's own name in a title ("... | Rand Group", "Edly - ...") is left out: the title segment whose letters ARE the host's label
    const lab = S(validHost(host) || host).split('.')[0].replace(/[^a-z0-9]/g, '');
    const sq = (x) => norm(x).replace(/[^a-z0-9]/g, '');
    const noBrand = (text) => { const seg = S(text).split(/\s+[|\-\u2013\u2014:\u00b7]\s+/).map(x => x.trim()).filter(Boolean);
      const keep = seg.filter(x => { const q = sq(x); return !(lab.length >= 3 && q && x.split(/\s+/).length <= 4 && (q === lab || lab.includes(q) || q.includes(lab))); });
      return (keep.length ? keep : seg).join(' '); };
    const own = (text) => uniq(K.strip(ownToks(noBrand(text))));
    const one = (text) => { const tw = own(text); if (!tw.length) return null; const set = new Set(tw); const has = (p) => p.length && p.every(t => set.has(t));
      if (K.phr.some(p => p.length >= 2 && has(p))) return 1;
      if (K.prods.some(has) || tw.some(t => K.cats.has(t))) return 0.8;
      return r2(tw.reduce((x, t) => x + (K.strong.has(t) ? 1 : K.vocab.has(t) ? 0.5 : 0), 0) / tw.length); };
    const ts = (Array.isArray(titles) ? titles : [titles]).filter(t => S(t).trim()).slice(0, 8).map(one).filter(x => x != null);
    let hs = null; if (S(homeText).trim()) { const set = new Set(ownToks(homeText)); const hit = (p) => p.length && p.every(t => set.has(t));
      hs = clip((K.phr.filter(p => p.length >= 2 && hit(p)).length + K.prods.filter(hit).length) / 3, 0, 1); }
    const all = ts.concat(hs == null ? [] : [hs]); return all.length ? Math.max(...all) : null; };
  /** KI.classifyDomain(host, ctx) -> { class, basis, confidence, reasons, valid, host, reg, store, needs_review }
   *  ctx: { own_domain, market (ISO2), services (list), topics, principals, declared: [domains], user: { domain: class },
   *         appearances: [{ keyword, position, type, title, url }] (this domain on the run's results pages; titles are untrusted text),
   *         pages: [{ url, title, text }] (its own pages read, untrusted), llm: { class, confidence } (only when an LLM was asked) }
   *  store=false for anything that may never become a competitor row: text fragments, search engines, the site itself. */
  const CLASS_IDS = ['direct', 'adjacent', 'principal', 'directory', 'publisher_list', 'platform', 'government', 'job_board', 'media', 'education'];
  // FX-L 2026-11-10 (Trial classification ~50% wrong among `direct` on production results): classes generalised beyond the fixed host lists,
  // from the evidence held per host - its name's words, its results' titles and paths. A job board, a recruiter or a staffing firm; a news,
  // update or magazine site; a directory or "yellow pages"; a training provider, school or university are never competitors, whatever topic
  // their pages share with the client.
  const JOB_LABEL = /job|career|recruit|staff|talent|manpower|hiring|vacanc|trabajo|empleo|emploi|lavoro|naukri|bayt/;
  const DIR_LABEL = /yellowpages|yellowpage|directory|directories|listing|listings|agencies|companies|firms|vendors|suppliers|businesslist|bizlist|finder/;
  const MEDIA_LABEL = /news|update|updates|times|daily|journal|magazine|gazette|tribune|herald|insider|today|weekly|chronicle|blog/;
  const EDU_LABEL = /university|universit|college|academy|academi|institute|school|campus/;   // not 'learning' / 'training': LMS vendors are often named so
  const JOB_T = /\b(?:jobs?|vacanc(?:y|ies)|hiring|careers?|salar(?:y|ies)|recruit(?:ment|ing|er|ers)?|job openings?)\b/i;
  const EDU_T = /\b(?:course|courses|training|trainers?|certification|certificate|bootcamp|academy|university|college|diploma|degree|classes|workshop)\b/i;
  const NEWS_T = /\b(?:released|publishes|published|announces|announced|launches|launched|unveils|news|updates?|v\d+\.\d+)\b/i;
  const classifyDomain = (host, ctx) => {
    const o = ctx || {}; const raw = S(host).trim();
    const h = validHost(raw);
    const out = (cls, basis, conf, reasons, extra) => ({ class: cls, basis, confidence: r2(conf), reasons, valid: !!h, host: h || raw, reg: h ? reg(h) : '', store: !!cls,
      needs_review: !!cls && conf < C(o.cfg).class_review_below, ...(extra || {}) });
    if (!h) return { ...out(null, 'rule', 1, ['not a web address: ' + ascii(raw).slice(0, 60)]), valid: false, store: false, reject: 'fragment' };
    const own = validHost(o.own_domain);
    if (own && (h === own || h.endsWith('.' + own) || reg(h) === reg(own))) return { ...out(null, 'rule', 1, ['your own site']), store: false, reject: 'own_site' };
    const R = reg(h);
    // the client's or a platform admin's own word is final
    const user = isObj(o.user) ? (o.user[h] || o.user[R]) : null;
    if (user && CLASS_IDS.includes(user)) return out(user, 'user', 1, ['set by you']);
    const pset = principalsOf(o);
    if (isPrincipal(h, pset)) return out('principal', 'rule', 0.95, ['the maker of a product you sell or implement']);
    const kind = (typeof CMP === 'object' && CMP && CMP.kindOfHost) ? CMP.kindOfHost(h, own) : 'business';
    if (kind === 'search') return { ...out(null, 'rule', 1, ['a search engine, never a competitor']), store: false, reject: 'search_engine' };
    if (kind === 'unknown') return { ...out(null, 'rule', 1, ['not a web address']), valid: false, store: false, reject: 'fragment' };
    const declared = (Array.isArray(o.declared) ? o.declared : services(o.declared)).map(x => reg(validHost(x) || x)).filter(Boolean);
    if (kind === 'gov' || GOV_HOSTS.test(h)) return out('government', 'rule', 0.95, ['a government, regulator or public body']);
    if (kind === 'job' || /(^|\.)(indeed|naukri|naukrigulf|bayt|glassdoor|monster|gulftalent|rozee|mustakbil|wuzzuf)\./.test(h)) return out('job_board', 'rule', 0.95, ['a job board']);
    if (DIRECTORY_HOSTS.test(h)) return out('directory', 'rule', 0.9, ['a directory or review site where companies are listed']);
    if (MEDIA_HOSTS.test(h)) return out('media', 'rule', 0.85, ['a news, trade media or analyst site']);
    if (PLATFORM_HOSTS.test(h) || /^(?:about\.me|linktr\.ee|carrd\.co|bio\.link|beacons\.ai)$/.test(h)) return out('platform', 'rule', 0.9, ['a global platform or another company\'s software']);
    const ccOnly = /^[a-z0-9-]+\.[a-z]{2}$/.test(R) && !/\.(io|ai|co|me|tv|ly|fm)$/.test(R);
    if (kind !== 'business' && !(kind === 'platform' && ccOnly)) return out(KIND_CLASS[kind] || 'platform', 'rule', 0.9, [(typeof CMP === 'object' && CMP.LABEL && CMP.LABEL[kind]) || kind]);
    if (declared.includes(R)) return out('direct', 'declared', 0.9, ['declared by you as a competitor']);
    // FX-L 2026-11-10: the host's own name, then the titles of its results
    const label = R.split('.')[0];
    const eduTld = /(^|\.)(ac|edu)\.[a-z]{2}$|\.edu$/.test(h);
    if (JOB_LABEL.test(label)) return out('job_board', 'rule', 0.8, ['its name is a job board, recruiter or staffing firm']);
    if (eduTld || EDU_LABEL.test(label)) return out('education', 'rule', 0.8, ['its name is a school, university or training provider']);
    if (DIR_LABEL.test(label)) return out('directory', 'rule', 0.8, ['its name is a directory or listing site']);
    if (MEDIA_LABEL.test(label)) return out('media', 'rule', 0.75, ['its name is a news, update or blog site']);
    const tts = uniq((Array.isArray(o.appearances) ? o.appearances : []).map(a => S(a && a.title)).filter(Boolean));
    const share = (re) => tts.length ? tts.filter(t => re.test(t)).length / tts.length : 0;
    if (tts.length && share(JOB_T) >= 0.5) return out('job_board', 'page', tts.length >= 2 ? 0.8 : 0.65, ['its results read are job listings (' + tts.filter(t => JOB_T.test(t)).length + ' of ' + tts.length + ')']);
    if (tts.length && share(EDU_T) >= 0.5) return out('education', 'page', tts.length >= 2 ? 0.8 : 0.65, ['its results read are courses or training (' + tts.filter(t => EDU_T.test(t)).length + ' of ' + tts.length + ')']);
    if (tts.length >= 2 && share(NEWS_T) >= 0.5) return out('media', 'page', 0.7, ['its results read are news or update articles']);
    // page signals: what this domain's results on the run's pages are, and what its own pages say (untrusted text)
    const apps = (Array.isArray(o.appearances) ? o.appearances : []).filter(Boolean);
    // a comparison ("X vs Y") is an article, not a list of companies: it never makes its site a list publisher (FX-L 2026-11-10)
    const cmpOnly = (t) => /\b(?:vs\.?|versus|compared|comparison|face-off)\b/i.test(S(t)) && !LIST_NUM.test(S(t)) && !LIST_PLURAL.test(S(t));
    const typed = apps.map(a => { let t = S(a.type) || (a.url || a.title ? pageType({ url: a.url, domain: h, title: a.title }, o) : ''); if (t === 'list' && cmpOnly(a.title)) t = 'guide'; return { a, t }; }).filter(x => x.t);
    const types = typed.map(x => x.t);
    const nList = types.filter(t => t === 'list').length, nProv = types.filter(t => t === 'provider' || t === 'vendor').length;
    const nGuide = types.filter(t => t === 'guide' || t === 'news' || t === 'video').length;
    const reasons = [];
    // FX-L H3: a list publisher needs two list pages, or one list of PRODUCTS; one list of providers on a site is often that provider's own
    // article ("Best Open edX Service Providers in 2026 - Edly"), so it is read on its topic below, at review confidence
    let oneSellerList = false;
    if (types.length >= 1 && nList === types.length && nProv === 0) {
      if (types.length >= 2) return out('publisher_list', 'page', 0.8, ['every result of it read is a list of companies or products (' + nList + ')']);
      if (!LIST_SELLERS.test(S(typed[0].a.title))) return out('publisher_list', 'page', 0.55, ['its one result read is a list of products or tools']);
      oneSellerList = true;
    }
    if (typeof o.llm === 'object' && o.llm && CLASS_IDS.includes(o.llm.class)) {
      const lc = clip(num(o.llm.confidence) == null ? 0.5 : num(o.llm.confidence), 0, 1);
      return out(o.llm.class, 'llm', lc, ['an AI reading of its pages (' + Math.round(lc * 100) + '% sure)']);
    }
    // FX-L B2: its OWN text only (titles of its results, its pages), never the search it was found on
    const pageText = (Array.isArray(o.pages) ? o.pages : []).map(p => S(p.title) + ' ' + S(p.text).slice(0, 3000)).join(' | ');
    const sim = topicSim(apps.map(a => S(a.title)), pageText, o, h);
    const hm = hostMarket(h); const mkt = S(o.market).toUpperCase();
    const geoOff = !!(hm && mkt && hm !== mkt);
    const gm = hm === mkt && mkt ? 1 : 0.5;
    if (sim != null) reasons.push(Math.round(sim * 100) + '% topic match with your services (its own titles and pages)');
    if (hm) reasons.push('web address in ' + hm);
    if (oneSellerList) reasons.push('its one result read is a list of providers (it may be a competitor\'s own article)');
    const capC = (c) => (oneSellerList ? Math.min(c, 0.55) : c);
    if (sim === 0) return out('adjacent', 'page', 0.35, reasons.concat(['nothing in its own titles or pages matches your services: not counted as a competitor until you confirm']), { topic_sim: 0, geo_match: geoOff ? 0 : gm });
    if (geoOff) return out('adjacent', 'page', capC(0.7), reasons.concat(['based in another market']), { topic_sim: sim, geo_match: 0 });
    // FX-L 2026-11-10: `direct` needs PROVIDER evidence - a service / product page of its own among its results, or a homepage that names the
    // client's services; a site seen only through articles, guides or lists is a close competitor for you to confirm
    const homeSim = pageText.trim() ? topicSim([], pageText, o, h) : null;
    const provEv = nProv > 0 || (homeSim != null && homeSim >= 0.67);
    if (sim != null && sim >= C(o.cfg).direct_topic && provEv) return out('direct', 'page', capC(nProv ? 0.8 : 0.7), reasons, { topic_sim: sim, geo_match: gm });
    if (sim != null && sim >= C(o.cfg).direct_topic) return out('adjacent', 'page', 0.55, reasons.concat(['only its articles or lists were seen, no service page of its own: needs your review']), { topic_sim: sim, geo_match: gm });
    if (sim != null) return out('adjacent', 'page', capC(0.6), reasons.concat(['sells something that overlaps']), { topic_sim: sim, geo_match: gm });
    // no text of its own: never "direct" from where it was found
    return out('adjacent', 'rule', 0.4, reasons.concat([apps.length ? 'seen on your service searches, but no title or page of its own was read: needs your review' : 'not enough evidence yet']), { topic_sim: null, geo_match: gm });
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // page type of one SERP item (R4 6.5 #1)
  // ---------------------------------------------------------------------------------------------------------------------------------
  const PAGE_TYPES = ['provider', 'vendor', 'list', 'directory', 'guide', 'forum', 'job_board', 'government', 'news', 'video', 'other'];
  // FX-L H3 (REVIEW_LOGIC H3): a list needs a number ("Top 10 ...", "8 Best ..."), "list of", "alternatives" / "vs", or a PLURAL seller or
  // product noun as the head ("best CRM companies", "top ERP tools"); "Best ERP Software Company in Dubai" and "Leading CRM Solutions
  // Provider in Dubai" are a provider describing itself (singular seller), and a homepage is never a list without a number
  const LIST_NUM = /\b(?:top\s*\d+\+?|\d+\+?\s+(?:best|top|leading|greatest|biggest|largest|most)|list of)\b/i;
  const LIST_SELLERS = /\b(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|integrators|resellers|specialists|experts|studios|contractors)\b/i;
  const LIST_PLURAL = /\b(?:best|top|leading|biggest|largest|popular|recommended)\s+(?:[\w&.+-]+\s+){0,6}?(?:companies|firms|agencies|providers|consultants|consultancies|vendors|partners|developers|integrators|resellers|specialists|studios|contractors|tools|platforms|softwares|apps|alternatives|options|picks|choices)\b(?!\s+(?:company|firm|agency|provider|partner|consultant|consultancy|developer|integrator|reseller|vendor|specialist)\b)/i;
  const LIST_OTHER = /\balternatives\b|\b(?:vs\.?|versus)\b|\bcompared\b|\bcomparison\b/i;
  const LIST_YEAR = /\b(?:best|top)\s+(?:[\w&.+-]+\s+){0,5}?(?:software|tools|apps|systems|platforms)\b.*\b20\d\d\b/i;
  const LIST_SLUG = /(?:^|\/)(?:\d+-)?(?:top|best)-(?:[a-z0-9]+-){0,6}?(?:\d+|companies|firms|agencies|providers|consultants|vendors|partners|developers|integrators|tools|platforms|softwares|apps|alternatives)(?:-|\/|$)|(?:^|\/)top-(?:[a-z0-9]+-){0,4}?software(?!-(?:company|provider|partner|development|house))(?:-|\/|$)/;
  const isListTitle = (t, p, noHead) => { const home = p === '/' || !S(p).replace(/\//g, '');
    if (LIST_NUM.test(t)) return true; if (home) return false;
    // FX-L 2026-11-10: a title whose FIRST part names plural sellers as its head ("AI Companies UAE", "System Integrators Companies in Sharjah",
    // "Microsoft Office 365 Distributors And Suppliers In Sharjah") lists businesses
    const first = S(t).split(/\s+[|\-\u2013\u2014:]\s+/)[0];
    if (!noHead && /^(?:[\w&.+'-]+\s+){0,6}?(?:companies|agencies|firms|providers|vendors|developers|consultants|integrators|suppliers|distributors|resellers)\b(?:\s+\S+){0,5}$/i.test(first.trim()) && !/\b(?:company|agency|firm|provider|partner)\b/i.test(first)) return true;
    return LIST_PLURAL.test(t) || LIST_OTHER.test(t) || LIST_YEAR.test(t) || LIST_SLUG.test(p); };
  const GUIDE_T = /\b(?:what is|what are|what's|what it means|what you need to know|how to|how does|why|guide|tutorial|explained|overview|introduction|definition|meaning|vs|difference|everything you need|complete|ultimate|101|beginner|faq|examples?|review|reviews|pdf)\b|\?/i;
  const GUIDE_P = /\/(?:blog|blogs|insights?|articles?|news|resources?|learn|guides?|knowledge|academy|wiki|faq|post|posts|stories|publication|science|document|presentation|docs?)(?:\/|$)/;
  const SERVICE_P = /\/(?:services?|solutions?|products?|software|platform|industries|consulting|implementation|offerings?|what-we-do|capabilities|expertise|partners?)(?:\/|$|-)/;
  const SERVICE_T = /\b(?:services?|solutions?|software|platform|partner|consult(?:ing|ancy|ants?)|implementation|agency|company|developers?|development|hosting|support|integrat(?:ion|or)s?|provider)\b/i;
  const VIDEO_H = /(^|\.)(youtube|youtu|vimeo|dailymotion|tiktok)\.[a-z.]+$/;
  const pageType = (it, ctx) => {
    if (!it) return null; const h = hostOf(it); if (!h) return null;
    const t = S(it.title); const u = S(it.url).toLowerCase(); const p = '/' + pathTokens(it).join('/');
    const kind = (typeof CMP === 'object' && CMP && CMP.kindOfHost) ? CMP.kindOfHost(h, (ctx || {}).own_domain) : 'business';
    if (S(it.type) === 'video' || VIDEO_H.test(h) || /\/watch(?:$|\/)|\/videos?\//.test(p)) return 'video';
    if (kind === 'gov' || /(^|\.)(gov|gouv|gob|mil)(\.[a-z]{2})?$/.test(h)) return 'government';
    if (kind === 'job' || ((typeof CMP === 'object' && CMP.kindOfResult) ? CMP.kindOfResult(u, t, '') === 'job' : /\b(jobs?|vacanc|careers?)\b/i.test(t))) return 'job_board';
    const hasUrl = /^https?:\/\/[^\/]+/i.test(u) && !REDIR.test(u);   // FX-L 2026-11-10: a result with no readable address (a goto redirect) has an unknown path, not a homepage
    if (isListTitle(t, hasUrl ? p : 'x/unknown', DIRECTORY_HOSTS.test(h) || kind === 'directory' || kind === 'review') && !/\b(what is|how to)\b/i.test(t)) return 'list';   // a directory's category page stays a directory
    if (DIRECTORY_HOSTS.test(h) || kind === 'directory' || kind === 'review') return 'directory';
    if (kind === 'qa' || kind === 'social' || /\/(?:forums?|community|communities|questions|discussion|threads?|pulse)\//.test(p) || /(^|\.)(community|forums?|answers|techcommunity)\./.test(h)) return 'forum';
    if (kind === 'media' || MEDIA_HOSTS.test(h)) return 'news';
    if (kind === 'reference' || kind === 'education' || /(^|\.)(wikipedia|researchgate|sciencedirect|springer|ieee|arxiv|mdpi|scribd|slideshare|readthedocs)\./.test(h)) return 'guide';
    const pset = principalsOf(ctx || {}); const R0 = reg(h);
    const ccOnly = /^[a-z0-9-]+\.[a-z]{2}$/.test(R0) && !/\.(io|ai|co|me|tv|ly|fm)$/.test(R0);
    const vendorHost = isPrincipal(h, pset) || (kind === 'platform' && !ccOnly) || PLATFORM_HOSTS.test(h);
    const guide = GUIDE_T.test(t) || GUIDE_P.test(p) || /\b(?:documentation|docs|knowledge base|help center|support article)\b/i.test(t) || /^(?:learn|docs|support|help|developer|developers|community|techcommunity)\./.test(h);   // FX-L L4: a maker's documentation is a guide
    if (vendorHost) return guide && !/\/(?:products?|pricing|solutions?)(?:\/|$)/.test(p) ? 'guide' : 'vendor';
    if (guide && !(SERVICE_P.test(p) && !GUIDE_P.test(p))) return 'guide';
    if (SERVICE_P.test(p) || SERVICE_T.test(t) || (hasUrl && (p === '/' || !p.replace(/\//g, '')))) return 'provider';
    if (typeof KWI === 'object' && KWI && KWI.shapeOf) { const sh = KWI.shapeOf(u, t); if (sh === 'Guide or article') return 'guide'; if (sh === 'Service or product page' || sh === 'Pricing page' || sh === 'Homepage') return 'provider'; }
    return t || p.length > 1 ? 'provider' : 'other';
  };
  /** the top 10 as stored (top10_json): [{ url, host, type, pos, exact }], items with no host skipped, positions kept */
  const top10 = (items, ctx, c0) => { const c = C(c0); const out = []; const seen = new Set();
    (Array.isArray(items) ? items : []).filter(x => x && (!x.type || /organic|video|local|^(provider|vendor|list|directory|guide|forum|job_board|government|news|video|other)$/.test(S(x.type))))
      .map((x, i) => ({ x, pos: num(x.rank_group) || num(x.pos) || num(x.position) || num(x.p) || (i + 1) }))
      .sort((a, b) => a.pos - b.pos)
      .forEach(({ x, pos }) => { if (out.length >= c.cluster.top_n || pos > c.cluster.top_n) return; const h = hostOf(x.u ? { ...x, url: x.u } : x); if (!h) return;
        const o = x.u ? { ...x, url: x.u, title: x.t } : x; const k = urlKey(o) || ('~' + h + '#' + pos); if (seen.has(k)) return; seen.add(k);
        const ty = PAGE_TYPES.includes(S(x.type)) ? S(x.type) : pageType(o, ctx);
        out.push({ url: S(o.url), host: h, type: ty, pos, exact: o.url_exact !== false }); });
    return out; };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // intent and stage (R4 6.5): strong words, then what ranks, then weak words, then the provider's label
  // ---------------------------------------------------------------------------------------------------------------------------------
  const W_INFO = /^(?:what|who|why|when|where|which|is|are|does|do|can|should|will)\b|\b(?:what is|what are|meaning|definition|define|explained|examples?|history|types of|benefits of|advantages|disadvantages|pros and cons|methodolog(?:y|ies)|models?|frameworks?|languages?|life ?cycle|sdlc|tutorial|course|courses|certification|jobs?|salary|salaries|careers?)\b/;
  const W_QUESTION = /^(?:what|who|why|when|where|which|is|are|does|do|can|should|will|how)\b/;
  // a product noun, a project noun, or the name of a product a client may sell (the PRINCIPALS list): people who know the solution they want
  const W_PRODUCT = /\b(?:software|system|systems|platform|platforms|tool|tools|app|apps|module|modules|erp|crm|hrms|lms|implementation|migration|integration|upgrade|hosting)\b/;
  const W_COMPARE = /\b(?:best|top|vs|versus|alternatives?|compare|comparison|pricing|price|prices|cost|costs|fees?|quote|quotes|reviews?|rated|cheapest|affordable|ranking|rankings|list of)\b/;
  const W_PROBLEM = /\b(?:deadline|deadlines|penalt(?:y|ies)|fines?|mandate|mandatory|requirements?|compliance|compliant|rules|regulations?|law|problem|problems|issues?|errors?|not working|fix|risks?|challenges?|audit|phase 2|go live|obligations?)\b/;
  const W_SELLER_ONE = /\b(?:company|agency|firm|provider|partner|consultant|consultancy|contractor|developer|vendor|integrator|reseller|specialist|expert|freelancer|house|studio|near me|hire|hiring a)\b/;
  const W_SELLER_MANY = /\b(?:companies|agencies|firms|providers|partners|consultants|consultancies|contractors|developers|vendors|integrators|resellers|specialists|experts|studios)\b/;
  const W_SERVICE = /\b(?:(?:implementation|consulting|development|managed|support|migration|outsourcing|integration|maintenance|hosting|upgrade) services?|services? providers?|it services|managed services)\b/;
  const W_SOLUTION = /\b(?:software|system|systems|platform|platforms|tool|tools|solution|solutions|app|apps|application|module|modules|features?|implementation|migration|integration|upgrade|automation|development|hosting|cloud|erp|crm|hrms|lms|setup|process|services?)\b/;
  const W_NAV = /\b(?:log ?in|sign ?in|portal|login|download)\b/;
  const STAGE_INTENT = { hire: 'commercial', compare: 'commercial', solution: 'commercial', problem: 'informational', info: 'informational' };
  const TYPE_WORD = { provider: 'company service pages', vendor: 'software makers\' pages', list: 'lists', directory: 'directories', guide: 'guides or articles',
    forum: 'forum or social posts', job_board: 'job boards', government: 'government pages', news: 'news or media pages', video: 'videos', other: 'other pages' };
  const STAGE_WORD = { hire: 'people looking to hire', compare: 'people comparing options', solution: 'people looking for a solution', problem: 'people with a problem to solve', info: 'people learning about the topic' };
  const posW = (pos, i) => 1 / Math.sqrt(Math.max(1, num(pos) || (i + 1)));
  /** KI.stage(top10, keyword, labsIntent, ctx?) -> { stage, intent, confidence, evidence (text), shares, needs_review, by }
   *  top10: stored items ({ type, pos }) or raw SERP items (typed here); labsIntent: 'commercial' | ... or { label, probability }. */
  const stage = (topItems, keyword, labsIntent, ctx) => {
    const c = C((ctx || {}).cfg); const R = c.stage_rule;
    const kw = norm(keyword); const has = (re) => re.test(kw);
    const items = (Array.isArray(topItems) ? topItems : []).filter(Boolean).slice(0, c.cluster.top_n)
      .map((x, i) => ({ type: PAGE_TYPES.includes(S(x.type)) ? S(x.type) : pageType(x, ctx), pos: num(x.pos) || num(x.rank_group) || num(x.position) || (i + 1) }))
      .filter(x => x.type);
    const total = items.reduce((s, x, i) => s + posW(x.pos, i), 0);
    const share = (set) => total ? items.reduce((s, x, i) => s + (set.includes(x.type) ? posW(x.pos, i) : 0), 0) / total : 0;
    const sh = { provider: share(['provider', 'directory']), list: share(['list']), info: share(['guide', 'news', 'video', 'forum']), vendor: share(['vendor']) };
    const counts = {}; for (const x of items) counts[x.type] = (counts[x.type] || 0) + 1;
    const ctext = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => n + ' ' + (n === 1 ? TYPE_WORD[k].replace(/s$/, '').replace(/ pages$/, ' page') : TYPE_WORD[k])).join(', ');
    const li = isObj(labsIntent) ? S(labsIntent.label) : S(labsIntent); const lp = isObj(labsIntent) ? num(labsIntent.probability) : null;
    const nav = has(W_NAV) || li === 'navigational';
    const res = (st, conf, by, why) => { const informational = st === 'solution' && items.length >= R.min_read && sh.info >= R.info_share;
      const intent = nav && st !== 'hire' && st !== 'compare' ? 'navigational' : (informational ? 'informational' : (st === 'hire' && /\b(?:hire|buy|quote|near me)\b/.test(kw) ? 'transactional' : STAGE_INTENT[st]));
      const ev = (items.length ? items.length + ' results read: ' + ctext : 'results page not read') + ' -> ' + STAGE_WORD[st] + (why ? ' (' + why + ')' : '');
      return { stage: st, intent, confidence: r2(conf), evidence: ascii(ev), shares: { provider: r2(sh.provider), list: r2(sh.list), info: r2(sh.info), vendor: r2(sh.vendor) }, counts,
        read: items.length, needs_review: conf < R.review_below, by }; };
    if (!kw) return res('info', 0, 'none', 'no keyword');
    const serpOk = items.length >= R.min_read;
    // the SERP's own reading, when there is enough of it
    let serp = '';
    if (serpOk) {
      if (sh.list >= R.list_share && (sh.list >= sh.provider || has(W_SELLER_MANY) || has(W_COMPARE))) serp = 'compare';
      else if (sh.provider >= R.provider_share) serp = 'hire';
      else if (sh.info >= R.info_share) serp = 'info';
      else if (sh.vendor + sh.provider >= R.provider_share) serp = 'solution';
    }
    // 1. strong words (R4 6.5 #3)
    if (has(W_COMPARE) && !(/^(?:what|how|why|is|are)\b/.test(kw) && !/\b(?:best|top|vs|versus|alternatives?|cost|costs|price|pricing)\b/.test(kw))) return res('compare', serp === 'compare' ? 0.9 : 0.8, 'words', 'a comparison word');
    if (has(W_INFO) && (W_QUESTION.test(kw) || (!has(W_SELLER_ONE) && !has(W_SELLER_MANY)))) return res(has(W_PROBLEM) ? 'problem' : 'info', serp === 'info' || !serpOk ? 0.85 : 0.7, 'words', 'a learning word');
    if (/\bnear me\b/.test(kw)) return res('hire', 0.9, 'words', 'near me');
    // 2. what ranks
    const local = (typeof fitMarket === 'function') ? (fitMarket(kw, (ctx || {}).market || '').places || []).length > 0 : [...kw.split(' ')].some(t => GEO.has(t));
    const sellerOne = has(W_SELLER_ONE) || has(W_SERVICE), sellerMany = has(W_SELLER_MANY);
    if (serp === 'compare') return res('compare', sellerMany || sellerOne ? 0.85 : 0.75, 'serp', '');
    if (serp === 'hire') return res(has(W_PROBLEM) && !sellerOne ? 'problem' : 'hire', sellerOne || local ? 0.85 : 0.75, 'serp', '');
    const product = has(W_PRODUCT) || PRINCIPALS.some(p => p.re.test(kw));
    if (serp === 'info') return res(has(W_PROBLEM) ? 'problem' : (product ? 'solution' : 'info'), 0.75, 'serp', '');
    if (serp === 'solution') return res(sellerOne ? 'hire' : 'solution', 0.7, 'serp', '');
    // 3. weaker words
    if (sellerMany) return res('compare', 0.7, 'words', 'several sellers named');
    if (sellerOne) return res('hire', 0.75, 'words', 'a seller named');
    if (has(W_PROBLEM)) return res('problem', 0.7, 'words', 'a problem word');
    if ((has(W_SOLUTION) || product) && local) return res('hire', 0.65, 'words', 'a service in a place');
    if (has(W_SOLUTION) || product) return res('solution', 0.65, 'words', product && !has(W_SOLUTION) ? 'a product name' : 'a solution word');
    // 4. the provider's intent label (R5 13.1 #7: under 0.65 it is unsure)
    const unsure = lp != null && lp < c.labs_unsure;
    if (li === 'transactional') return res('hire', unsure ? 0.5 : 0.6, 'labs', 'provider intent');
    if (li === 'commercial') return res(local ? 'hire' : 'solution', unsure ? 0.5 : 0.6, 'labs', 'provider intent');
    if (li === 'informational' || li === 'navigational') return res('info', unsure ? 0.5 : 0.6, 'labs', 'provider intent');
    if (local) return res('hire', 0.55, 'words', 'a place named');
    return res('info', 0.4, 'default', 'no evidence');
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // gate and fit (the shared fit gate, mapped to the KI reasons)
  // ---------------------------------------------------------------------------------------------------------------------------------
  const CAREER_W = /\s(?:jobs?|careers?|vacanc(?:y|ies)|hiring|recruit(?:ing|ment)?|salar(?:y|ies)|internships?|job description|cv|resume|apply now|walk in|openings?|course|courses|certification|training institute)\s/;
  const SELLS_WORK = /\b(?:recruit\w*|staffing|manpower|headhunt\w*|executive search|employment agenc\w*|training|courses?|academy|education)\b/;
  const GATE_REASON = { 'other market': 'other_market', 'job search': 'career', 'other brand': 'other_brand', 'government': 'government', 'portal': 'portal',
    'navigational': 'navigational', 'own brand': 'own_brand', 'off topic': 'off_topic', 'too broad': 'too_broad', 'empty': 'empty' };
  const GATE_TEXT = { other_market: 'outside your market', career: 'someone looking for a job or a course', other_brand: 'another company\'s brand', government: 'a government service',
    portal: 'someone looking for a login or a portal', navigational: 'someone looking for one particular website', own_brand: 'your own brand (tracked, not a new opportunity)',
    practitioner: 'someone already using the product, looking for its documentation or settings', not_a_search: 'not a search people make', off_topic: 'not something you sell', too_broad: 'too broad to point to what you sell', empty: 'no keyword', low_fit: 'too far from what you sell', avoid: 'you or our check said not to write it' };
  /** the gate ctx from a site: { own_domain, market, services (list), topics, competitors, serp_domains, brands, intent, protect, serp, career, avoid } */
  const gctx = (ctx) => { const o = ctx || {}; const svc = services(o.services); const topics = uniq(svc.concat(services(o.topics || [])));
    return { own_domain: o.own_domain || o.domain || '', market: S(o.market || '').toUpperCase().slice(0, 2), services: svc, topics, competitors: o.competitors || [],
      serp_domains: o.serp_domains || [], brands: o.brands || {}, intent: o.intent || '', protect: o.protect || [], serp: o.serp || [], career: o.career || null }; };
  // ---- KI-GATE2: who is searching (job seekers, students, people using the product, another language, a packaged product the site does not sell)
  const BUYER_RX = /\s(?:company|companies|agency|agencies|firm|firms|partner|partners|provider|providers|vendor|vendors|reseller|resellers|consultant|consultants|consultancy|consulting|service|services|implementation|implementer|implementers|outsourc\w*|cost|costs|price|prices|pricing|quote|quotes|licen[cs]es?|licensing|subscription|best(?!\spractices?)|top|vs|versus|compare|comparison|alternatives?|reviews?|near me|support|managed|migration|migrate|upgrade|integration|integrator|integrators|hire|rates?|benefits|advantages|demo)\s/;
  // studying or working, not buying: coursework theory, exams, courses, definitions (the CAREER_W words above stay as they were)
  const STUDY_RX = /\s(?:sdlc|life cycle|lifecycle|methodolog(?:y|ies)|manifesto|waterfall|v model|design patterns?|user stories|wbs|raci|flowchart|syllabus|scrum|kanban|extreme programming|xp|adaptive software development|asd|clean room|cleanroom|interview questions?|exam|exams|certified|associate|tutorials?|course|courses|bootcamp|degree|university|college|nyu|wgu|computer science|thesis|assignment|homework|stands for|abbreviation|acronym|full form|meaning|definition|define|development models?|life ?cycle models?|process models?|phases|hierarchy|team building|team members)\s|\s(?:mb|pl|az|dp|ai|sc|ms|md|ab|da)\s\d{3}\s/;
  const STRONG_BUYER_RX = /\s(?:company|companies|agency|agencies|firm|firms|partner|partners|provider|providers|vendor|vendors|consultant|consultants|consultancy|consulting|service|services|implementation|outsourc\w*|cost|costs|price|prices|pricing|quote|quotes|hire|rates?)\s/;
  const STRONG_STUDY_RX = /\s(?:sdlc|life cycle|lifecycle|methodolog(?:y|ies)|manifesto|waterfall|v model|design patterns?|patterns|user stories|wbs|raci|flowchart|syllabus|scrum|kanban|extreme programming|agile|steps|languages|programme|niches|ideas|opportunities|standards?|interview questions?|exam|exams|tutorials?|course|courses|stands for|abbreviation|acronym|full form|cross functional)\s|\s(?:mb|pl|az|dp|ai|sc|ms|md|ab|da)\s\d{3}\s/;
  // a search for one company: its photos, its phone number, its page on a social site; an event, not a purchase
  const NAV_RX = /\s(?:photos|pictures|contact number|phone number|whatsapp|office address|linkedin|glassdoor|facebook|instagram)\s$/;
  const EVENT_RX = /\s(?:conference|summit|expo|exhibition|webinar|meetup|hackathon|tenders?|rfq)\s/;
  // training is studying unless it is a model's training or a training platform (Open edX, an LMS)
  const TRAIN_RX = /\s(?!(?:model|data|ai|ml|llm)\s)\S+\straining(?!\s(?:platform|software|system|lms|management))\s|^\straining\s/;
  // a job title on its own (places and seniority dropped), with no buyer word: "software developer", "finance operations specialist"
  const ROLE_RX = /\s(?:developer|developers|engineer|engineers|programmer|programmers|analyst|analysts|specialist|specialists|architect|architects|technician|technicians|leader|lead|officer|administrator|admin|intern|interns|professionals|associate)$/;
  // using the product, not buying a service around it: docs, files, specs, settings, an admin's how-to
  const DOCS_RX = /\s(?:documentation|docs|user guide|user manual|manual|manuals|guide pdf|pdf|ppt|pptx|download|downloads|cookbook|ebook|template|templates|xls|xlsx|sample|samples|icon|icons|logo|png|svg|jpg|screenshot|sdk|software development kit|api documentation|api reference|api|xml|xsd|json|schema|validator|validation rules?|specification|specifications|spec|data dictionary|mandatory fields|code list|codes|unit of measure|scheme id|as4|ubl|bis\d*|edi|test bed|testbed|ip ranges?|ip address(?:es)?|security roles?|backup policy|update schedule|release plan|release notes|release wave|roadmap|provisioning|installation|install|setup guide|configure|configuration|excel add in|add in|email templates|table browser|task recorder|error|errors|architecture|best practices|kpis?|key performance indicators|cheat sheet|shortcuts?|login|sign in|workflow|workflows|format|formats|number|news|countries|dictionary|members|check|international|document types|questionnaire|estimation|estimates|tools for)\s|\s(?<!low |no )code\s|\s(?:expense|asset|inventory|warehouse|case|document|cash flow|budget)\s(?:management\s)?(?:in\s|for\s)?(?:microsoft\s)?(?:d365|dynamics)\s|\show to (?:manage|use|create|set up|setup|configure|install|find|enable|add|delete|export|import|connect|get started)\s|\sbook(?!\s(?:a|demo|call|meeting|consultation))\s|\s\d+ \d+\s|\s0\d{3}\s/;
  const KI_PLACES = [['BE', /\s(?:belgium|belgian|belgie|belgique|brussels|bruxelles|antwerp|ghent)\s/], ['PL', /\s(?:poland|polska|warsaw|krakow)\s/], ['RO', /\s(?:romania|bucharest)\s/],
    ['NL', /\s(?:nederland|dutch)\s/], ['LU', /\sluxembourg\s/], ['DK', /\s(?:denmark|danish|copenhagen)\s/], ['SE', /\s(?:sweden|swedish|stockholm)\s/], ['NO', /\s(?:norway|norwegian|oslo)\s/],
    ['FI', /\s(?:finland|finnish|helsinki)\s/], ['CH', /\s(?:switzerland|swiss|zurich|geneva)\s/], ['AT', /\s(?:austria|vienna)\s/], ['PT', /\s(?:portugal|lisbon)\s/], ['GR', /\s(?:greece|athens)\s/],
    ['CZ', /\s(?:czech|czechia|prague)\s/], ['HU', /\s(?:hungary|budapest)\s/], ['GH', /\s(?:ghana|accra)\s/],
    ['US', /\s(?:tx|dallas|austin|atlanta|denver|miami|phoenix|san diego|san jose|new jersey|virginia)\s/], ['IN', /\s(?:kerala|kochi|jaipur|gujarat|chandigarh|indore)\s/]];
  const KI_PLACES_RX = new RegExp(KI_PLACES.map(([, rx]) => rx.source).join('|'));
  // another language (the market is measured in English): Dutch, French, German, Spanish words a search in English never carries
  const FOREIGN_RX = /\s(?:verplicht|verplichting|facturen|factuur|facturatie|facture|factures|facturation|cest|qu est|quest|wat is|wat zijn|was ist|rechnung|rechnungen|pflicht|obligatoire|obligatorio|factura|facturas|facturacion|que es|voor|pour|und|het|een|welke|hoe)\s/;
  // a packaged product of a category the site does not sell, with no build / implement word ("hrms software in dubai" for a software house)
  const PRODUCT_CAT_RX = /\s(game development|game|hrms|hris|hr|payroll|attendance|time attendance|applicant tracking|ats|pos|point of sale|accounting|bookkeeping|inventory|stock|erp|crm|school management|hospital management|clinic management|property management|queue management|fleet management|warehouse management|lms|learning management|project management|document management|billing|invoicing|e invoicing|trading|real estate)\s(?:software|system|systems|app|apps|application|applications|tool|tools|platform|platforms|solution|solutions)(?:\s|$)/;
  const BUILD_RX = /\s(?:development|developer|developers|develop|custom|customi[sz]ed|bespoke|build|building|agency|outsourc\w*|implementation|partner|partners|consultant|consultants|integration|company|companies)\s/;
  // generic English names of a vendor's products count as the product only with the vendor named ("finance operations" alone is not F&O)
  const GENERIC_SVC = /^(?:finance (?:and )?operations|project operations|nav|sales|customer service|field service|commerce|supply chain(?: management)?|human resources|marketing|managed support|managed services|post go live|support|operations|fabric)$/;   // CRM is a category a client sells whatever the vendor: not here
  const GENERIC_IN = /\b(?:finance (?:and )?operations|project operations|customer service|field service|supply chain(?: management)?|human resources|managed support|managed services|post go live)\b/g;
  const ANCHOR_RX = /\s(?:dynamics|d365|microsoft|ms|msft|fno|f and o|f o|ax|navision|business central|power|copilot|azure|365|sharepoint)\s/;
  const SERVICE_PRE = /\s(?:in|on|with|using|to|for)\s(?:microsoft\s)?(?:d365|dynamics(?:\s365)?|business central|power bi|power apps|power automate|finance and operations|fno|sharepoint)\b/;
  const PRODUCT_TAIL_RX = /\s(?:d365|dynamics(?:\s365)?|business central|finance and operations|fno|power bi)\s(?:\S+\s){0,3}(?:development|intercompany|mobile app|asset management|expense management|human resources|consolidation|budgeting|electronic reporting|business units?|task recorder|table browser)\s|\sbusiness units?\s(?:\S+\s){0,2}(?:d365|dynamics)/;
  const SCOPE_LEAD = /^(?:modules?|editions?|features?|apps|capabilities|what is new|whats new)$/;
  const CAT_COVER = { erp: /dynamics|business central|finance (?:and |& )?operations|\berp\b|sap\b|odoo|netsuite/, crm: /\bcrm\b|dynamics 365 sales|salesforce/, lms: /open edx|\blms\b|learning platform|e learning/,
    'learning management': /open edx|\blms\b|learning/, invoicing: /invoic|peppol/, 'e invoicing': /invoic|peppol/, billing: /invoic|billing/, accounting: /business central|accounting/, bookkeeping: /business central|accounting/,
    inventory: /business central|finance (?:and |& )?operations|inventory|supply chain/, stock: /business central|finance (?:and |& )?operations|inventory/, 'project management': /project operations|project management/,
    hr: /human resources|\bhr\b|payroll/, hrms: /human resources|\bhrms\b|payroll/, hris: /human resources|\bhris\b/, payroll: /payroll/, 'document management': /document|sharepoint/ };
  const anchored = (keyword, o) => { const kt = ' ' + norm(keyword) + ' '; if (ANCHOR_RX.test(kt)) return o;
    // a generic product name is dropped from the services, and from inside a longer service name ("Dynamics 365 Finance & Operations" -> "Dynamics 365")
    const keep = (v) => services(v).filter(x => !GENERIC_SVC.test(norm(x))).map(x => norm(x).replace(GENERIC_IN, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.split(' ').length >= 1 && x.length > 2);
    return { ...o, services: keep(o.services), topics: keep(o.topics || []) }; };
  const inTopic = (text, o) => { const g = gctx(o); if (typeof fitEvidence !== 'function' || !g.topics.length || !S(text).trim()) return false;
    return fitEvidence(S(text), g.topics, { services: g.services, market: g.market }).verdict === 'in'; };
  const TAIL_OK = /^(?:for|uae|dubai|abu|dhabi|sharjah|gcc|middle|east|company|companies|services?|solutions?|partner|partners|provider|providers|agency|agencies|consultant|consultants|consulting|experts?|specialists?|team|teams|support|implementation|migration|upgrade|integration|cost|price|pricing|plans?|licen[cs]e|licensing|modules?|editions?|features?|overview|benefits|advantages|demo|trial|review|reviews|vs|comparison|alternatives?|outsourcing|offshore|nearshore|custom|bespoke|enterprise|small|business|businesses|startups?|sme|smes|online|cloud|managed|it|ai|uk|rates?|near|me|best|top|leading|list|in|the|and|of|a|an|to|on|with|by|at|via|penalt(?:y|ies)|fines?|deadlines?|mandate|mandatory|requirements?|rules|regulations?|compliance|law|customi[sz]ation|expertise|experience|timeline|readiness)$/;
  const serviceTail = (kt, o) => { const phr = uniq(services(o.services).map(x => norm(x)).filter(x => x.split(' ').length >= 2)).sort((a, b) => b.length - a.length);
    const t = kt.trim(); const ph = phr.find(x => t === x || t.startsWith(x + ' ')); if (!ph) return null;
    const rest = t.slice(ph.length).trim().split(' ').filter(Boolean); const svcW = new Set(services(o.services).concat(services(o.topics || [])).join(' ').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));
    if (!rest.length || rest.length > 3 || rest.some(w => TAIL_OK.test(w) || /^\d+$/.test(w) || svcW.has(w))) return null;   // a tail word that is itself one of the services is the service
    if (typeof fitPlaces === 'function' && fitPlaces(rest.join(' ')).length) return null;
    return { words: rest.join(' '), anchor: ANCHOR_RX.test(' ' + ph + ' ') || /\s(?:peppol|pint)\s/.test(' ' + ph + ' ') }; };
  // KI-JUDGE (2026-11-12): a word rule about WHO is searching is a second opinion (soft): keyword research hands the search to the judge with
  // its results page and the judge decides; another market or language is final (hard)
  const fail = (reason, detail, text) => ({ gate: 'fail', reason, text: text || GATE_TEXT[reason], detail: ascii(detail), soft: reason !== 'other_market' });
  const whoSearches = (keyword, o) => {
    const kt = ' ' + norm(keyword) + ' '; const buyer = BUYER_RX.test(kt);
    const svcText = services(o.services).concat(services(o.topics || [])).join(' | ').toLowerCase();
    if (FOREIGN_RX.test(kt)) return fail('other_market', 'it is written in another language: ' + (kt.match(FOREIGN_RX) || [''])[0].trim(), 'a search in another language');
    // markets the shared fit gate does not list (kept here so no other path of the engine changes): the European markets e-invoicing
    // searches name most, and more US / Indian places; a website measured in one of them is never stopped by its own country
    const xm = kt.match(KI_PLACES_RX); if (xm) { const iso = (KI_PLACES.find(([, rx]) => rx.test(xm[0])) || [''])[0]; const mk = S(o.market || '').toUpperCase().slice(0, 2);
      if (iso && iso !== mk) return fail('other_market', 'a search about ' + xm[0].trim() + ', outside the market this website is measured in (' + (mk || 'its market') + ')'); }
    if (!SELLS_WORK.test(svcText) && !STRONG_BUYER_RX.test(kt)) {
      const m = buyer ? kt.match(STRONG_STUDY_RX) : (kt.match(STUDY_RX) || kt.match(STRONG_STUDY_RX) || kt.match(TRAIN_RX)); if (m) return fail('career', 'it reads as studying or an exam: ' + m[0].trim());
    }
    if (!buyer) { const bare = (typeof fitDropPlaces === 'function' ? fitDropPlaces(keyword, (typeof fitPlaces === 'function' ? fitPlaces(keyword) : []).map(x => x.word)) : S(keyword));
      const bt = ' ' + norm(bare).replace(/\s(?:i|ii|iii|iv|v|senior|junior|sr|jr|lead|principal|chief)$/g, '') + ' ';
      if (ROLE_RX.test(bt.trimEnd()) && !/\sfor hire\s|\sfreelance\s/.test(kt)) return fail('career', 'it names a job title: ' + (bt.trimEnd().match(ROLE_RX) || [''])[0].trim()); }
    if (!buyer) { const m = kt.match(DOCS_RX); if (m) return fail('practitioner', 'it reads as someone using the product: ' + m[0].trim(), GATE_TEXT.practitioner); }
    // "<a task> in <the product>": an admin's how-to, unless the task itself is something the site sells ("e invoicing in dynamics 365")
    // a product followed by one of its own modules or a developer's task ("dynamics 365 finance and operations intercompany")
    if (!buyer && PRODUCT_TAIL_RX.test(kt)) return fail('practitioner', 'it is a task or a module inside the product: ' + (kt.match(PRODUCT_TAIL_RX) || [''])[0].trim(), GATE_TEXT.practitioner);
    if (!buyer) { const i = kt.search(SERVICE_PRE); if (i > 0) { const lead = kt.slice(0, i).trim(); if (lead && lead.split(' ').length <= 5 && !SCOPE_LEAD.test(lead) && !inTopic(lead, o))
      return fail('practitioner', 'it is a task inside the product: ' + lead, GATE_TEXT.practitioner); } }
    if (NAV_RX.test(kt)) return fail('other_brand', 'it looks for one company: ' + (kt.match(NAV_RX) || [''])[0].trim());
    if (!STRONG_BUYER_RX.test(kt) && EVENT_RX.test(kt)) return fail('off_topic', 'an event or a tender, not a buyer search: ' + (kt.match(EVENT_RX) || [''])[0].trim());
    // the results page names one company for it: a top-3 website whose name the search carries (not the client, not a directory or a social site)
    const sh = (Array.isArray(o.serp_hosts) ? o.serp_hosts : []).slice(0, 3);
    for (const h0 of sh) { const h = S(h0).toLowerCase().replace(/^www\./, ''); const label = h.split('.')[0]; if (!label || label.length < 4 || h === S(o.own_domain || o.domain).toLowerCase().replace(/^www\./, '')) continue;
      if (/^(?:linkedin|facebook|instagram|youtube|twitter|clutch|goodfirms|glassdoor|indeed|google|wikipedia|reddit|quora|microsoft|amazon|apple)$/.test(label)) continue;
      if (kt.includes(' ' + label + ' ') && !svcText.includes(label)) return fail('other_brand', 'it looks for ' + h + ' by name (that website is a top result for it)'); }
    const pc = kt.match(PRODUCT_CAT_RX);
    if (pc && !BUILD_RX.test(kt.replace(pc[0], ' '))) { const cat = pc[1]; const covered = CAT_COVER[cat] ? CAT_COVER[cat].test(svcText) : svcText.includes(cat);
      if (!covered) return fail('off_topic', 'a packaged ' + cat + ' product, which is not something you sell'); }
    // a service name followed by a word that is neither a buyer's, a place, an audience ("for startups") nor a scope word: a concept or a
    // product detail ("software development standard", "dynamics 365 finance and operations workflow"), not a search for a provider
    if (!buyer) { const tail = serviceTail(kt, o); if (tail) return tail.anchor ? fail('practitioner', 'a detail of the product: ' + tail.words, GATE_TEXT.practitioner)
      : fail('career', 'it reads as studying the subject: ' + tail.words); }
    return null;
  };
  /** KI.gate(keyword, ctx) -> { gate: 'pass' | 'fail', reason, text, detail }. The KI write path's gate (gate_lint pair: write KI.gate, read KI.readable). */
  const gate = (keyword, ctx) => {
    const o = ctx || {}; const k = key(keyword);
    const avoid = o.avoid instanceof Set ? o.avoid : new Set((Array.isArray(o.avoid) ? o.avoid : []).map(key));
    if (!k) return { gate: 'fail', reason: 'empty', text: GATE_TEXT.empty, detail: 'no keyword' };
    if (avoid.has(k)) return { gate: 'fail', reason: 'avoid', text: GATE_TEXT.avoid, detail: 'a stored AVOID verdict for this keyword (it needs an explicit override)' };
    if (typeof fitGate !== 'function') return { gate: 'fail', reason: 'empty', text: 'the fit gate is not available', detail: 'fit gate kit not inlined (fails closed)' };
    // FX-L 2026-11-10 (Trial: "software development company sharjah careers" passed): a search with a job / career / pay / study word is
    // someone looking for work or a course, unless the site sells recruitment or training
    const kn = ' ' + norm(keyword) + ' ';
    if (CAREER_W.test(kn) && !SELLS_WORK.test(services(o.services).concat(services(o.topics || [])).join(' | ').toLowerCase()))
      return { gate: 'fail', reason: 'career', text: GATE_TEXT.career, detail: 'it names a job, a career, pay or a course: ' + ascii((kn.match(CAREER_W) || [''])[0]).trim() };
    // KI-GATE2 (2026-11-11, docs/keyword-intel-2026-11-08/fixes/GATE2.md; measured on 800 labelled Trial searches): who is searching, before
    // what. Each rule names what it read; a buyer word (company, partner, services, cost, best, vs ...) always lets the search through to the
    // topic gate below, so "microsoft certified partner dubai" or "dynamics 365 support services" are never caught by a study or a docs word.
    const intent = whoSearches(keyword, o);
    if (intent) return intent;
    const g = fitGate(S(keyword), gctx(anchored(keyword, o)));
    if (g && g.ok) return { gate: 'pass', reason: '', text: '', detail: '' };
    const reason = GATE_REASON[(g || {}).reason] || 'off_topic';
    // KI-JUDGE: "not something you sell" / "too broad" read from the words alone are a second opinion; another market, a brand, a portal,
    // a government service, a navigational or an own-brand search are final
    return { gate: 'fail', reason, text: GATE_TEXT[reason], detail: ascii((g || {}).detail || ''), soft: reason === 'off_topic' || reason === 'too_broad' };
  };
  const BUYER_W = new Set(['provider', 'providers', 'company', 'companies', 'service', 'services', 'partner', 'partners', 'agency', 'agencies', 'firm', 'firms', 'vendor', 'vendors',
    'best', 'top', 'leading', 'cost', 'costs', 'price', 'prices', 'pricing', 'hire', 'expert', 'experts', 'specialist', 'specialists', 'consultant', 'consultants', 'solution',
    'solutions', 'list', 'cheap', 'affordable', 'quote', 'near', 'me', 'online', 'free', 'reviews', 'review', 'what', 'how', 'why', 'which']);
  const BUYER_S = new Set([...BUYER_W].map(stem1));
  const containFit = (keyword, g, pages) => {
    const kt = uniq(ownToks(keyword).filter(t => !BUYER_S.has(t))); if (!kt.length || !g.topics.length) return null;
    const K = topicKit({ services: g.services, topics: g.topics }); const set = new Set(kt); const has = (p) => p.length && p.every(t => set.has(t));
    const ph = K.phr.filter(p => p.length >= 2 && has(p)).sort((a, b) => b.length - a.length)[0];
    if (ph) return { fit: 1, detail: '"' + ph.join(' ') + '" is one of your services' };
    const pr = K.prods.find(has) || (kt.find(t => K.cats.has(t)) ? [kt.find(t => K.cats.has(t))] : null);
    if (pr) return { fit: 0.85, detail: '"' + pr.join(' ') + '" is a product or category you sell' };
    const docs = K.phr.concat((Array.isArray(pages) ? pages : []).map(x => uniq(ownToks(S(x && (x.title || x.h1 || '')) + ' ' + pathTokens(S(x && x.url)).join(' ').replace(/-/g, ' ')))).filter(d => d.length));
    if (!docs.length) return null;
    const df = (t) => docs.filter(d => d.includes(t)).length; const Nd = docs.length;
    const w = (t) => { const f = df(t); return Math.log(1 + Nd / (1 + f)); };
    const tot = kt.reduce((x, t) => x + (df(t) ? w(t) : Math.log(1 + Nd)), 0); const got = kt.filter(t => df(t) > 0).reduce((x, t) => x + w(t), 0);
    return { fit: tot > 0 ? r3(got / tot) : 0, detail: kt.filter(t => df(t) > 0).length + ' of its ' + kt.length + ' own words are in your services or pages' }; };
  /** KI.fit(keyword, ctx, top10?) -> { fit, low, high, basis, detail }: the keyword's (and its results' titles') share of what the site sells,
   *  x the place match (a place in the market 1, no place fit_no_place). The gate stays the hard stop; this is the continuous part above it. */
  const fit = (keyword, ctx, topItems) => {
    const o = ctx || {}; const c = C(o.cfg); const g = gctx(o);
    let base = null, basis = 'inferred', detail = '';
    if (typeof fitEvidence === 'function' && g.topics.length) { const e = fitEvidence(S(keyword), g.topics, { services: g.services, market: g.market });
      if (e.verdict === 'in') base = num(e.share) == null ? 1 : clip(num(e.share), 0, 1); else if (e.verdict === 'out') base = num(e.share) == null ? 0 : clip(num(e.share), 0, 1); detail = ascii(e.detail || ''); }
    // FX-L H8 (REVIEW_LOGIC H8): the service phrase INSIDE a longer search counts ("peppol access point provider uae" for an e-invoicing /
    // Peppol service; the qualifier words must not dilute it): a service phrase of 2+ words contained = 1, a product or category the site
    // sells = 0.85, else an IDF-weighted share of the search's own words (buyer words left out) found in the site's services and page
    // titles (a word every service carries weighs little, a word no service or page carries weighs most). The highest reading counts.
    const cn = containFit(keyword, g, o.pages);
    if (cn && cn.fit != null && (base == null || cn.fit > base)) { base = cn.fit; basis = 'inferred'; detail = cn.detail; }
    let unknown = false;
    if (base == null) { base = c.fit_unknown; unknown = true; detail = detail || 'too little on file about what you sell to judge it'; }
    const titles = (Array.isArray(topItems) ? topItems : []).map(x => S(x && (x.title || x.t))).filter(Boolean).slice(0, 10);
    if (titles.length >= 3 && typeof fitEvidence === 'function' && g.topics.length) {
      const inn = titles.filter(t => fitEvidence(t, g.topics, { services: g.services, market: g.market }).verdict === 'in').length / titles.length;
      base = (1 - c.fit_title_weight) * base + c.fit_title_weight * inn;
    }
    let geo = 1;
    if (g.market && typeof fitMarket === 'function') { const m = fitMarket(S(keyword), g.market); geo = !m.ok ? 0 : (m.inside.length ? 1 : c.fit_no_place); }
    const f = clip(base * geo, 0, 1); const sp = unknown ? c.fit_spread * 1.5 : c.fit_spread;
    return { fit: r3(f), low: r3(clip(f - sp, 0, 1)), high: r3(clip(f + sp, 0, 1)), basis, unknown, geo, detail };
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // candidates (DESIGN 3.1-3.2)
  // ---------------------------------------------------------------------------------------------------------------------------------
  const SOURCES = ['gsc', 'paa', 'related', 'forum', 'autocomplete', 'labs_ideas', 'labs_suggestions', 'labs_related', 'competitor', 'gap', 'tracked', 'ladder', 'seed'];
  // independent evidence families for the demand floor: three Labs endpoints are one provider; our own lists are no evidence of demand
  // FX-L H7: People also ask, related searches and forum threads come from the SAME results page: one family, not three
  const FAMILY = { gsc: 'gsc', paa: 'serp_page', related: 'serp_page', forum: 'serp_page', autocomplete: 'autocomplete', labs_ideas: 'labs', labs_suggestions: 'labs', labs_related: 'labs', competitor: 'competitor', gap: 'competitor' };
  const families = (row) => uniq(((row && (Array.isArray(row.sources) ? row.sources : jparse(row.sources_json, []))) || []).map(s => FAMILY[S(isObj(s) ? s.source : s)]).filter(Boolean));
  /** KI.mergeCandidates(sourceLists) -> rows { keyword, kw_key, sources: [{ source, fetched_at, detail }], source_count, families, volume, volume_basis,
   *  volume_source, cpc, kd, gsc_impressions, gsc_clicks, gsc_position, gsc_page, labs_intent, aio }. sourceLists: { source: [rows | strings] } or
   *  [{ source, rows, fetched_at }]. Close variants merge on KI.key; the shown keyword is the first one met in SOURCES order. Sorted by kw_key. */
  const mergeCandidates = (lists) => {
    const groups = Array.isArray(lists) ? lists.map(g => ({ source: S(g && g.source), rows: (g && g.rows) || [], fetched_at: S(g && g.fetched_at) }))
      : Object.entries(lists || {}).map(([s, rows]) => ({ source: s, rows: rows || [], fetched_at: '' }));
    groups.sort((a, b) => (SOURCES.indexOf(a.source) < 0 ? 99 : SOURCES.indexOf(a.source)) - (SOURCES.indexOf(b.source) < 0 ? 99 : SOURCES.indexOf(b.source)) || a.source.localeCompare(b.source));
    const by = new Map();
    for (const g of groups) {
      if (!SOURCES.includes(g.source)) continue;
      for (const r0 of g.rows) {
        const r = isObj(r0) ? r0 : { keyword: r0 }; const kw = norm(r.keyword || r.query || r.question || r.suggestion || r.text); if (!kw) continue;
        const k = key(kw); const row = by.get(k) || { keyword: kw, kw_key: k, sources: [], volume: null, volume_basis: '', volume_source: '', cpc: null, kd: null,
          gsc_impressions: null, gsc_clicks: null, gsc_position: null, gsc_page: '', labs_intent: '', aio: null, trend: null };
        const fa = S(r.fetched_at || g.fetched_at);
        if (!row.sources.some(s => s.source === g.source)) row.sources.push({ source: g.source, fetched_at: fa, detail: ascii(S(r.detail || r.from || '')).slice(0, 120) });
        if (g.source === 'gsc') { const im = num(r.impressions), cl = num(r.clicks), po = num(r.position);
          if (im != null && (row.gsc_impressions == null || im > row.gsc_impressions)) { row.gsc_impressions = im; row.gsc_clicks = cl; row.gsc_position = po; row.gsc_page = S(r.page || r.url); } }
        const vol = num(r.volume != null ? r.volume : r.search_volume);
        if (vol != null && row.volume == null) { row.volume = vol; row.volume_basis = 'provider_estimate'; row.volume_source = S(r.volume_source || (/^labs/.test(g.source) || g.source === 'competitor' || g.source === 'gap' ? 'DataForSEO keyword data' : 'Google Ads')); }
        if (row.cpc == null && num(r.cpc) != null) row.cpc = num(r.cpc);
        if (row.kd == null && num(r.kd != null ? r.kd : r.keyword_difficulty) != null) row.kd = num(r.kd != null ? r.kd : r.keyword_difficulty);
        if (!row.labs_intent && S(r.intent || r.main_intent)) row.labs_intent = S(r.intent || r.main_intent).toLowerCase();
        if (row.aio == null && typeof r.aio === 'boolean') row.aio = r.aio;
        if (row.trend == null && r.trend) row.trend = r.trend;
        by.set(k, row);
      }
    }
    return [...by.values()].map(r => ({ ...r, source_count: r.sources.length, families: families(r) })).sort((a, b) => a.kw_key.localeCompare(b.kw_key));
  };
  /** KI.prescore(row, cfg) -> 0..100, the cheap order before money (DESIGN 3.2: fit is IN it, R1 #4): gated rows 0; Fit x a word-based stage
   *  weight x (0.5 demand proxy + 0.3 independent sources + 0.2 Search Console). Ties are broken by the caller on kw_key. */
  const prescore = (row, c0) => {
    const c = C(c0); const r = row || {};
    if (S(r.gate) === 'fail') return 0;
    const f = num(r.fit) == null ? c.fit_unknown : clip(num(r.fit), 0, 1);
    const st = r.stage && c.stage_weights[r.stage] != null ? r.stage : stage([], r.keyword, r.labs_intent, {}).stage;
    const sw = c.stage_weights[st];
    const im = num(r.gsc_impressions), vol = num(r.volume);
    const dem = clip(Math.log10(1 + (im != null ? im * c.demand.month_days / c.demand.gsc_days : vol != null ? vol : 0)) / Math.log10(1 + 1000), 0, 1);
    const fam = (Array.isArray(r.families) ? r.families : families(r)).length;
    const p = 100 * f * sw * (0.5 * dem + 0.3 * clip(fam / 3, 0, 1) + 0.2 * (im != null && im > 0 ? 1 : 0));
    return r1(p);
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // clustering (R4 6.3)
  // ---------------------------------------------------------------------------------------------------------------------------------
  const keysOf = (row, c) => { const t = Array.isArray(row.top10) ? row.top10 : jparse(row.top10_json, []);
    return uniq((Array.isArray(t) ? t : []).slice(0, c.cluster.top_n).map(x => (isObj(x) && x.exact === false && !x.url_partial) ? urlKey({ url: x.url, domain: x.host, url_exact: false }) : urlKey(isObj(x) ? (x.u ? { ...x, url: x.u } : (x.host && !x.domain ? { ...x, domain: x.host } : x)) : x)).filter(Boolean)); };
  /** KI.cluster(rows, cfg) -> rows (same order as given) with cluster_id, is_head, cluster_size, cluster_demand, hub_id, shared_with_head,
   *  borderline. Demand for ordering: row.click_demand, else KI.demand([row]).clicks. Head-based, no chaining; rows with fewer than
   *  min_urls known results are their own head (not compared). Deterministic: same rows in any order -> same ids. */
  const cluster = (rows, c0) => {
    const c = C(c0); const T = c.cluster.t_page, H = c.cluster.t_hub;
    const list = (Array.isArray(rows) ? rows : []).map((r, i) => { const kk = S(r.kw_key) || key(r.keyword);
      const d = num(r.click_demand) != null ? num(r.click_demand) : demand([r], c).clicks; return { i, r, kk, d: d || 0, keys: new Set(keysOf(r, c)) }; });
    const order = list.slice().sort((a, b) => b.d - a.d || a.kk.localeCompare(b.kk));
    const heads = []; const res = new Map();
    for (const e of order) {
      if (e.keys.size < c.cluster.min_urls) {
        // FX-L M5: identical results pages are never split, even when fewer than min_urls of their addresses are keyable
        const twin = e.keys.size ? heads.find(h => h.e.keys.size === e.keys.size && [...e.keys].every(k => h.e.keys.has(k))) : null;
        if (twin) { res.set(e.i, { cluster_id: twin.id, is_head: false, hub_id: '', shared_with_head: e.keys.size, borderline: false, compared: true }); continue; }
        const id = 'c_' + hash(e.kk); heads.push({ e, id, compared: false }); res.set(e.i, { cluster_id: id, is_head: true, hub_id: '', shared_with_head: null, borderline: false, compared: false }); continue; }
      let joined = null, hub = null, border = false;
      for (const h of heads) { if (!h.compared) continue; let n = 0; for (const k of e.keys) if (h.e.keys.has(k)) n++;
        if (n === T || n === T - 1) border = true;
        if (n >= T) { joined = { h, n }; break; } if (n >= H && !hub) hub = h; }
      if (joined) res.set(e.i, { cluster_id: joined.h.id, is_head: false, hub_id: '', shared_with_head: joined.n, borderline: joined.n === T, compared: true });
      else { const id = 'c_' + hash(e.kk); heads.push({ e, id, compared: true }); res.set(e.i, { cluster_id: id, is_head: true, hub_id: hub ? hub.id : '', shared_with_head: null, borderline: border, compared: true }); }
    }
    const size = {}, dem = {}; for (const e of list) { const id = res.get(e.i).cluster_id; size[id] = (size[id] || 0) + 1; dem[id] = (dem[id] || 0) + e.d; }
    return list.map(e => { const x = res.get(e.i); return { ...e.r, kw_key: e.kk, ...x, cluster_size: size[x.cluster_id], cluster_demand: r1(dem[x.cluster_id]) }; });
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // factors (R4 6.4)
  // ---------------------------------------------------------------------------------------------------------------------------------
  const ctrAt = (p, c) => { const n = Math.round(num(p) || 0); if (n >= 1 && n <= 10) return c.ctr[n - 1]; if (n <= 20 && n > 10) return c.ctr_p11_20; if (n <= 30 && n > 20) return c.ctr_p21_30; return 0; };
  /** KI.demand(cluster, cfg) -> { demand, low, high, clicks, basis, floor, note }: cluster = rows (or { members }). Click demand per month at
   *  p_star after the AI answer's loss; Search Console impressions (28 days, scaled to a month) beat provider volume; no volume anywhere but
   *  >= 2 independent sources -> the floor, "evidenced, volume not measured". */
  const demand = (cl, c0) => {
    const c = C(c0); const D = c.demand; const rows = Array.isArray(cl) ? cl : ((cl && (cl.members || cl.rows)) || (cl ? [cl] : []));
    let clicks = 0, lo = 0, hi = 0, any = false, measured = false, est = false, censored = false; let fams = new Set();
    const ctr = ctrAt(D.p_star, c);
    const keepOf = (st0) => { const st = c.aio_loss[st0] != null ? st0 : 'info'; return c.aio_loss[st]; };
    for (const r of rows) {
      if (!r) continue; families(r).forEach(f => fams.add(f)); (Array.isArray(r.families) ? r.families : []).forEach(f => fams.add(f));
      const loss = keepOf(r.stage);
      const aio = r.aio === true ? 1 : r.aio === false ? 0 : null;
      const im = num(r.gsc_impressions); const vol = num(r.volume); const gp = num(r.gsc_position);
      // FX-L H7 (REVIEW_LOGIC H7): Search Console impressions are the demand only where the site is seen (page 1-2, position <= 20); further
      // down they are censored by the site's own position (a result at #50 is rarely shown), so the larger of them and the provider's volume
      // counts; a measured 0 is a measured 0 (no floor)
      const imM = im != null && im > 0 ? im * D.month_days / D.gsc_days : null;
      let v = null, vlo = null, vhi = null;
      if (imM != null && (gp == null || gp <= (D.gsc_max_position || 20))) { v = imM; vlo = v; vhi = v; measured = true; }
      else if (imM != null && vol != null && vol > 0) { if (vol >= imM) { v = vol; vlo = Math.max(imM, vol * (1 - D.volume_spread)); vhi = vol * (1 + D.volume_spread); est = true; } else { v = imM; vlo = imM; vhi = imM * (1 + D.volume_spread); measured = true; censored = true; } }
      else if (imM != null) { v = imM; vlo = imM; vhi = imM * (D.censored_high || 3); measured = true; censored = true; }
      else if (vol != null && vol > 0) { v = vol; vlo = vol * (1 - D.volume_spread); vhi = vol * (1 + D.volume_spread); est = true; }
      else if (vol === 0) { v = 0; vlo = 0; vhi = 0; est = true; }
      if (v == null) continue; any = true;
      const keep = aio == null ? 1 - loss * 0.5 : 1 - loss * aio;
      const keepLo = aio == null ? 1 - loss : keep, keepHi = aio == null ? 1 : keep;
      clicks += v * ctr * keep; lo += vlo * ctr * (1 - D.ctr_spread) * keepLo; hi += vhi * ctr * (1 + D.ctr_spread) * keepHi;
    }
    const sc = (x) => clip(Math.log10(1 + x) / Math.log10(1 + D.d_ref), 0, 1);
    if (!any) {
      // FX-L H7: the floor is the demand of a SMALL measured volume (floor_volume, default 5 a month), so an unmeasured search can never
      // outrank a measured 10; its range runs from 0 to the demand of floor_volume_high (20)
      const ok = fams.size >= D.min_sources_for_floor;
      const fv = (x) => sc(x * ctr * (1 - c.aio_loss.info * 0.5));
      const fl = Math.min(D.floor, fv(D.floor_volume || 5)), fh = Math.min(D.floor_high, fv(D.floor_volume_high || 20));
      return ok ? { demand: r3(fl), low: 0, high: r3(fh), clicks: 0, basis: 'modelled', floor: true, note: 'evidenced, volume not measured (' + fams.size + ' independent sources)' }
        : { demand: 0, low: 0, high: r3(fl), clicks: 0, basis: 'modelled', floor: false, note: 'no volume and fewer than ' + D.min_sources_for_floor + ' independent sources' };
    }
    return { demand: r3(sc(clicks)), low: r3(sc(lo)), high: r3(sc(hi)), clicks: r1(clicks), basis: 'modelled', floor: false,
      note: measured ? (censored ? 'from your Search Console impressions (a lower bound: your page is beyond page two)' : est ? 'from your Search Console impressions and provider volume' : 'from your Search Console impressions') : 'from provider volume (an estimate)' };
  };
  const existingRank = (p, c) => { const n = num(p); if (n == null || n <= 0) return 0; for (const b of c.existing_rank) if (n <= b.max) return b.v; return 0; };
  /** KI.win(row, site, cfg) -> { win, low, high, strength, existing_rank, topical, weak_spots, position, position_basis, parts (text) }
   *  row: { keyword, gsc_position, gsc_impressions, position (a SERP reading), top10, strength?, topical? }
   *  site: { domain, refdomains, rank, queries: [{ query, impressions, position }] } */
  const win = (row, site, c0) => {
    const c = C(c0); const r = row || {}; const s = site || {}; const own = validHost(s.domain || s.own_domain);
    const items = Array.isArray(r.top10) ? r.top10 : jparse(r.top10_json, []);
    // ExistingRank: Search Console first, then the reading of the results page (host only, so a recovered url still counts)
    let pos = null, pbasis = '';
    if (num(r.gsc_position) != null && num(r.gsc_position) > 0) { pos = num(r.gsc_position); pbasis = 'measured'; }
    else if (num(r.position) != null && num(r.position) > 0) { pos = num(r.position); pbasis = 'measured'; }
    else if (own) { const hit = (items || []).find(x => { const h = hostOf(x.u ? { ...x, url: x.u } : (x.host && !x.domain ? { ...x, domain: x.host } : x)); return h && (h === own || reg(h) === reg(own)); });
      if (hit) { pos = num(hit.pos) || num(hit.rank_group) || num(hit.position); pbasis = 'measured'; } }
    const er = existingRank(pos, c);
    // Strength: the site's referring domains (or rank) against the median of the top 10, log ratio
    let st = null, stLo = null, stHi = null, stBasis = 'modelled';
    if (num(r.strength) != null) { st = clip(num(r.strength), 0, 1); stLo = clip(st - 0.1, 0, 1); stHi = clip(st + 0.1, 0, 1); stBasis = S(r.strength_basis) || 'modelled'; }
    else if (num(s.refdomains) != null && num(r.market_refdomains_median) != null && !(items || []).some(x => num(x.refdomains) != null) && num(r.top10_refdomains_median) == null) {
      // FX-L 2026-11-10: no results page read for this search, but the client's referring domains and the median of the results pages read in this
      // market are known: Strength is read against the market, with a wider range (+/- 0.2) than against its own page
      st = clip(0.5 + 0.5 * Math.log10((1 + num(s.refdomains)) / (1 + num(r.market_refdomains_median))) / Math.log10(c.strength_span), 0, 1); stLo = clip(st - 0.2, 0, 1); stHi = clip(st + 0.2, 0, 1); stBasis = 'modelled'; }
    else {
      const med = (vals) => { const v = vals.filter(x => x != null).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
      const pair = num(s.refdomains) != null ? [num(s.refdomains), num(r.top10_refdomains_median) != null ? num(r.top10_refdomains_median) : med((items || []).map(x => num(x.refdomains)))]
        : num(s.rank) != null ? [num(s.rank), num(r.top10_rank_median) != null ? num(r.top10_rank_median) : med((items || []).map(x => num(x.rank)))] : [null, null];
      if (pair[0] != null && pair[1] != null) { st = clip(0.5 + 0.5 * Math.log10((1 + pair[0]) / (1 + pair[1])) / Math.log10(c.strength_span), 0, 1); stLo = clip(st - 0.1, 0, 1); stHi = clip(st + 0.1, 0, 1); stBasis = 'modelled'; }
    }
    const stUnknown = st == null;
    // FX-L H2 / M1: an unknown Strength is the middle with its whole plausible span (never a constant presented as a judgement); a page the
    // site already has in the top 10 / top 20 is itself evidence that it is not weaker than most of these results
    if (stUnknown) { st = c.strength_unknown; stLo = clip(st - c.strength_unknown_spread, 0, 1); stHi = clip(st + c.strength_unknown_spread, 0, 1);
      if (pos != null && pos <= 10) stLo = Math.max(stLo, 0.5); else if (pos != null && pos <= 20) stLo = Math.max(stLo, 0.4); st = Math.max(st, stLo); }
    // Topical: the site's own ranking queries on this topic (Search Console)
    let tp = null;
    if (num(r.topical) != null) tp = clip(num(r.topical), 0, 1);
    else { const kt = ownToks(r.keyword); const need = Math.max(1, Math.ceil(kt.length / 2));
      const qs = (Array.isArray(s.queries) ? s.queries : []).filter(q => q && num(q.impressions) > 0 && num(q.position) != null && num(q.position) <= c.topical_max_position)
        .filter(q => { const qt = new Set(ownToks(q.query || q.keyword)); return kt.length && kt.filter(t => qt.has(t)).length >= need; });
      tp = kt.length ? clip(uniq(qs.map(q => key(q.query || q.keyword))).length / c.topical_ref, 0, 1) : 0; }
    // WeakSpots: the share of the top 10 that is thin, stale, off-intent, forum / UGC (hire / compare only) or low authority
    const W = c.weak; const nowMs = c.now ? Date.parse(c.now) : NaN; const stg = S(r.stage);
    const onIntent = { hire: ['provider', 'directory', 'list'], compare: ['list', 'directory', 'provider'], solution: ['vendor', 'provider', 'guide', 'list'], problem: ['guide', 'news', 'government', 'provider'], info: ['guide', 'news', 'video', 'government'] }[stg] || null;
    const it2 = (items || []).filter(x => x && (x.host || x.domain || x.url));
    const weakOne = (x) => { const ty = S(x.type);
      if ((stg === 'hire' || stg === 'compare') && ty === 'forum') return true;
      if (num(x.words) != null && num(x.words) < W.thin_words) return true;
      const d = Date.parse(S(x.date || x.updated || x.timestamp)); if (Number.isFinite(nowMs) && Number.isFinite(d) && nowMs - d > W.stale_days * 864e5) return true;
      if (onIntent && ty && !onIntent.includes(ty) && ty !== 'other') return true;
      if (num(x.rank) != null && num(x.rank) < W.low_rank) return true; if (num(x.refdomains) != null && num(x.refdomains) < W.low_refdomains) return true;
      return false; };
    const ws = it2.length ? it2.filter(weakOne).length / it2.length : 0;
    const ww = c.win_weights;
    const core = (sv) => ww.strength * sv + ww.existing_rank * er + ww.topical * tp + ww.weak_spots * ws;
    const w = clip(core(st), 0, 1);
    // FX-L M1: the range is what is not measured (Strength's span), not a constant: a measured Strength keeps its own +/- 0.1
    const lo = clip(Math.min(core(stLo), w), 0, 1), hi = clip(Math.max(core(stHi), w), 0, 1);
    const parts = [];
    parts.push(pos != null ? 'you are at position ' + Math.round(pos) + (pbasis === 'measured' && num(r.gsc_position) != null ? ' (your Search Console)' : '') : 'you do not rank for it yet');
    parts.push(stUnknown ? 'your strength against these results is not measured yet' : 'strength ' + Math.round(st * 100) + '% against the top results (referring domains)');
    if (tp > 0) parts.push('your site already ranks for related searches');
    if (ws > 0) parts.push(Math.round(ws * it2.length) + ' of the top ' + it2.length + ' results are weak spots');
    return { win: r3(w), low: r3(lo), high: r3(hi), strength: r3(st), strength_known: !stUnknown, existing_rank: er, topical: r3(tp), weak_spots: r3(ws), position: pos, position_basis: pbasis, parts };
  };
  /** KI.value(row, site, cfg) -> { value, low, high, basis }: the owner's value for the matching service, else CPC on a log scale, else 0.5 */
  const value = (row, site, c0) => {
    const c = C(c0); const r = row || {}; const sv = (site && site.service_values) || {};
    const kt = new Set(ownToks(r.keyword));
    for (const [svc, v] of Object.entries(sv).sort((a, b) => a[0].localeCompare(b[0]))) { const st = ownToks(svc); if (num(v) != null && st.length && st.every(t => kt.has(t))) { const x = clip(num(v), 0, 1); return { value: x, low: x, high: x, basis: 'measured', source: 'owner' }; } }
    const cpc = num(r.cpc);
    // FX-L L2: a CPC of 0 is "no advertiser data", not a value of 0 (it scored below an unknown CPC)
    if (cpc != null && cpc > 0) { const x = clip(Math.log10(1 + cpc) / Math.log10(1 + c.value.cpc_ref), 0, 1); return { value: r3(x), low: r3(x), high: r3(x), basis: 'provider_estimate', source: 'cpc' }; }
    const m = c.value.missing; return { value: m, low: clip(m - c.value.missing_spread, 0, 1), high: clip(m + c.value.missing_spread, 0, 1), basis: 'modelled', source: 'none' };
  };
  /** KI.gap(row, chosen, cfg) -> { gap, competitors: [{ domain, position }] }: the share of the chosen competitors in the top 10 (+0.5 when one is cited in AI answers for it) */
  const gapFactor = (row, chosen, c0) => {
    const c = C(c0); const r = row || {}; const ch = uniq((Array.isArray(chosen) ? chosen : []).map(d => reg(validHost(isObj(d) ? d.comp_domain || d.domain : d) || '')).filter(Boolean));
    if (!ch.length) return { gap: 0, competitors: [] };
    const items = Array.isArray(r.top10) ? r.top10 : jparse(r.top10_json, []);
    const seen = new Map(); for (const x of (items || [])) { const h = hostOf(x.u ? { ...x, url: x.u } : (x.host && !x.domain ? { ...x, domain: x.host } : x)); if (!h) continue; const R = reg(h);
      const ps = num(x.pos) || num(x.rank_group) || num(x.position); if (ps != null && ps > c.gaps.top) continue;   // FX-L M4: the top 10 only
      if (ch.includes(R) && !seen.has(R)) seen.set(R, ps); }
    const ai = (Array.isArray(r.ai_cited) ? r.ai_cited : []).map(d => reg(validHost(d) || '')).some(d => ch.includes(d));
    return { gap: r3(clip(seen.size / ch.length + (ai ? c.gap_ai_bonus : 0), 0, 1)), competitors: [...seen.entries()].map(([domain, position]) => ({ domain, position })) };
  };
  const fnum = (x, d) => { if (isObj(x)) return num(x.demand != null ? x.demand : x.win != null ? x.win : x.value != null ? x.value : x.gap != null ? x.gap : x.fit); return num(x) == null ? d : num(x); };
  const rng = (row, k, v) => { const rr = (row && row._ranges && row._ranges[k]) || (row && isObj(row[k]) ? [row[k].low, row[k].high] : null) || [num(row && row[k + '_low']), num(row && row[k + '_high'])];
    const lo = num(rr[0]), hi = num(rr[1]); return [lo == null ? v : Math.min(lo, v), hi == null ? v : Math.max(hi, v)]; };
  /** KI.score(row, cfg) -> { score, low, high, mid, factors: { gate, fit, stageW, demand, win, value, gap }, low_confidence, reason }
   *  row: { gate, fit, stage, demand, win, value, gap } (numbers, or the objects KI.demand / KI.win / KI.value / KI.fit return) with optional
   *  ranges (_ranges: { demand: [lo, hi], ... } or demand_low / demand_high). Gated -> 0, 0, 0 with the reason. */
  const score = (row, c0) => {
    const c = C(c0); const r = row || {};
    const f = clip(fnum(r.fit, c.fit_unknown), 0, 1); const lowFit = f < c.fit_gate; const g = S(r.gate) === 'fail' || lowFit ? 0 : 1;
    const sw = c.stage_weights[S(r.stage)] != null ? c.stage_weights[S(r.stage)] : c.stage_weights.info;
    const d = clip(fnum(r.demand, 0), 0, 1), w = clip(fnum(r.win, 0), 0, 1), v = clip(fnum(r.value, c.value.missing), 0, 1), gp = clip(fnum(r.gap, 0), 0, 1);
    const W = c.score_weights;
    const at = (ff, dd, wi, vv) => 100 * g * ff * sw * (W.demand * dd + W.win * wi + W.value * vv + W.gap * gp);
    const s = at(f, d, w, v);
    const [fl, fh] = rng(r, 'fit', f), [dl, dh] = rng(r, 'demand', d), [wl0, wh0] = rng(r, 'win', w), [vl, vh] = rng(r, 'value', v);
    // FX-L M1: a Win object carries its own range (Strength's span); only a bare number is printed +/- win_spread
    const winRanged = isObj(r.win) && num(r.win.low) != null && num(r.win.high) != null;
    const wl = winRanged ? wl0 : Math.min(wl0, clip(w - c.win_spread, 0, 1)), wh = winRanged ? wh0 : Math.max(wh0, clip(w + c.win_spread, 0, 1));
    const lo = at(clip(fl, 0, 1), clip(dl, 0, 1), wl, clip(vl, 0, 1)), hi = at(clip(fh, 0, 1), clip(dh, 0, 1), wh, clip(vh, 0, 1));
    const out = { score: r1(s), low: r1(Math.min(lo, s)), high: r1(Math.max(hi, s)), factors: { gate: g, fit: r3(f), stageW: sw, demand: r3(d), win: r3(w), value: r3(v), gap: r3(gp) },
      reason: g ? '' : (S(r.gate) === 'fail' ? S(r.gate_reason) : 'low_fit') };
    out.mid = r1((out.low + out.high) / 2); out.low_confidence = (out.high - out.low) > c.low_confidence_range;
    return out;
  };
  /** KI.verdict(row) -> go | months | hard | gated: from the Win factor only (no model types a verdict, R1 #7) */
  const verdict = (row, c0) => { const c = C(c0); const r = row || {}; if (S(r.gate) === 'fail') return 'gated';
    if (fnum(r.fit, null) != null && fnum(r.fit, null) < c.fit_gate) return 'gated';
    // FX-L H2 / L8: no Win is "not judged yet", never Hard; a Win read with an unknown Strength is judged only when both ends of its
    // range give the same word
    const w = fnum(r.win, null); if (w == null || !Number.isFinite(w)) return 'unknown';
    const word = (x) => x >= c.verdict.go ? 'go' : x >= c.verdict.months ? 'months' : 'hard';
    if (isObj(r.win) && r.win.strength_known === false && num(r.win.low) != null && num(r.win.high) != null && word(num(r.win.low)) !== word(num(r.win.high))) return 'unknown';
    return word(w); };
  const VERDICT_WORDS = { go: 'Go', months: 'Takes a few months', hard: 'Hard for your website now', gated: 'Not for you', unknown: 'Not judged yet' };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // competitors (R4 6.1 #2, #6)
  // ---------------------------------------------------------------------------------------------------------------------------------
  /** KI.sizeTag(client, comp, cfg) -> peer | leader | smaller | out_of_reach | unknown, from { keywords, refdomains } of both sides */
  const sizeTag = (client, comp, c0) => {
    const c = C(c0); const a = client || {}, b = comp || {};
    const rk = num(a.keywords) != null && num(b.keywords) != null ? (num(b.keywords) + 1) / (num(a.keywords) + 1) : null;
    const rr = num(a.refdomains) != null && num(b.refdomains) != null ? (num(b.refdomains) + 1) / (num(a.refdomains) + 1) : null;
    if (rk == null && rr == null) return 'unknown';
    if (rk != null && rr != null && rk > c.size.out_kw && rr > c.size.out_rd) return 'out_of_reach';
    const m = Math.max(rk == null ? 0 : rk, rr == null ? 0 : rr), n = Math.min(rk == null ? Infinity : rk, rr == null ? Infinity : rr);
    if (m > c.size.leader) return 'leader';
    if (n < c.size.smaller && m < 1) return 'smaller';
    return 'peer';
  };
  /** KI.scoreCompetitors(domains, seeds, cfg) -> rows (sorted: scored first by score, then serp_share, then domain)
   *  domains: [{ domain, class, class_basis, class_confidence, topic_sim, geo_match, ai_share, declared, status, keywords, refdomains }] or
   *           strings; empty = every host on the seeds, classified with cfg.ctx (KI.classifyDomain).
   *  seeds: [{ keyword, top10: [items], demand?: click demand weight, stage?: 'hire' ... }]
   *  SERPshare(d) = sum_k w_k x CTR(pos_dk) / sum_k w_k x CTR(1), w_k = demand x stage weight. Only direct / adjacent are scored. */
  const scoreCompetitors = (domains, seeds, c0) => {
    const c = C(c0); const ctx = (c0 && c0.ctx) || c.ctx || {}; const W = c.comp_weights;
    const sd = (Array.isArray(seeds) ? seeds : []).filter(s => s && S(s.keyword)).map(s => ({ keyword: norm(s.keyword), w: Math.max(0, num(s.demand) == null ? 1 : num(s.demand)) * (c.stage_weights[S(s.stage)] != null ? c.stage_weights[S(s.stage)] : 1), items: Array.isArray(s.top10) ? s.top10 : jparse(s.top10_json, []) }));
    // FX-L M3: the share is over the seeds whose results page was READ (an unread seed is not "absent"), and says how many were not read
    const readSd = sd.filter(s => (s.items || []).length > 0); const unread = sd.length - readSd.length;
    const denom = readSd.reduce((x, s) => x + s.w * c.ctr[0], 0);
    const best = new Map();   // reg -> Map(seed index -> { pos, url })
    sd.forEach((s, si) => { for (const [i, x0] of (s.items || []).entries()) { const x = x0 && x0.u ? { ...x0, url: x0.u } : (x0 && x0.host && !x0.domain ? { ...x0, domain: x0.host } : x0); const h = hostOf(x); if (!h) continue;
      const R = reg(h); const pos = num(x.pos) || num(x.rank_group) || num(x.position) || (i + 1); if (pos > c.cluster.top_n) continue;
      const m = best.get(R) || new Map(); const prev = m.get(si); if (!prev || pos < prev.pos) m.set(si, { pos, url: S(x.url), exact: x.url_exact !== false, title: S(x.title), type: S(x.type) }); best.set(R, m); } });
    let list = (Array.isArray(domains) ? domains : []).map(d => isObj(d) ? d : { domain: d }).filter(d => S(d.domain || d.comp_domain));
    if (!list.length) list = [...best.keys()].sort().map(d => ({ domain: d }));
    const read = readSd.length; const minSeeds = read >= 3 ? c.comp_min_seeds : 1;
    const rows = []; const seenD = new Set();
    for (const d0 of list) {
      const vh = validHost(d0.domain || d0.comp_domain); if (!vh) continue; const R = reg(vh); if (seenD.has(R)) continue; seenD.add(R);
      const m = best.get(R) || new Map();
      const apps = [...m.entries()].sort((a, b) => a[0] - b[0]).map(([si, v]) => ({ keyword: sd[si].keyword, position: v.pos, url: v.url, title: v.title, type: v.type }));
      let cls = d0.class, cb = d0.class_basis, cc = num(d0.class_confidence), reasons0 = [];
      let ts = num(d0.topic_sim), gm = num(d0.geo_match);
      if (!CLASS_IDS.includes(cls)) { const k = classifyDomain(R, { ...ctx, appearances: apps, cfg: c }); if (!k.store) continue; cls = k.class; cb = k.basis; cc = k.confidence; reasons0 = k.reasons;
        if (ts == null && num(k.topic_sim) != null) ts = num(k.topic_sim); if (gm == null && num(k.geo_match) != null) gm = num(k.geo_match); }
      const credit = [...m.entries()].reduce((x, [si, v]) => x + sd[si].w * ctrAt(v.pos, c), 0);
      const ss = denom > 0 ? clip(credit / denom, 0, 1) : 0;
      const scored = (cls === 'direct' || cls === 'adjacent') && !(ts != null && ts === 0);   // FX-L B2: nothing of its own matches your services -> not counted
      const aiS = num(d0.ai_share);
      const tsU = ts == null, gmU = gm == null;
      const T = tsU ? 0.5 : clip(ts, 0, 1), G = gmU ? 0.5 : clip(gm, 0, 1), A = aiS == null ? 0 : clip(aiS, 0, 1);
      const sc = (t, g, a) => 100 * (W.serp_share * ss + W.topic_sim * t + W.geo_match * g + W.ai_share * a);
      const sp = c.comp_spread;
      const s = scored ? sc(T, G, A) : null;
      const lo = scored ? sc(clip(T - (tsU ? 0.5 : sp), 0, 1), clip(G - (gmU ? 0.5 : 0), 0, 1), aiS == null ? 0 : A) : null;
      const hi = scored ? sc(clip(T + (tsU ? 0.5 : sp), 0, 1), clip(G + (gmU ? 0.5 : 0), 0, 1), aiS == null ? 0.25 : A) : null;
      const enough = m.size >= minSeeds || !!d0.declared;
      const reasons = [];
      const unreadTxt = unread ? ' (' + unread + ' not read)' : '';
      if (read) reasons.push(m.size ? 'in the top 10 for ' + m.size + ' of ' + read + ' of your service searches read' + unreadTxt + (S(c.market_name || ctx.market_name) ? ' in ' + ascii(c.market_name || ctx.market_name) : '') : 'not in the top 10 of the ' + read + ' service searches read' + unreadTxt);
      if (d0.declared) reasons.push('declared by you');
      if (scored && !enough) reasons.push('seen on too few of your searches to count yet');
      reasons.push(...reasons0.map(ascii));
      rows.push({ comp_domain: R, class: cls, class_basis: cb || 'rule', class_confidence: cc == null ? null : r2(cc), scored: scored && enough,
        score: scored && enough ? r1(s) : null, score_low: scored && enough ? r1(lo) : null, score_high: scored && enough ? r1(hi) : null,
        serp_share: r3(ss), topic_sim: tsU ? null : r3(T), geo_match: gmU ? null : r3(G), ai_share: aiS == null ? null : r3(A),
        size_tag: sizeTag(c.client || ctx.client || {}, { keywords: d0.keywords, refdomains: d0.refdomains }, c),
        seeds_seen: m.size, seeds_total: read, seeds_unread: unread, reasons, evidence: apps.slice(0, c.caps.evidence).map(a => ({ seed: a.keyword, position: a.position, url: a.url })),
        declared: !!d0.declared, status: S(d0.status) || (d0.declared ? 'chosen' : 'candidate'), status_by: S(d0.status_by) || (d0.declared ? 'declared' : 'auto') });
    }
    rows.sort((a, b) => (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || b.serp_share - a.serp_share || a.comp_domain.localeCompare(b.comp_domain));
    return rows;
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // striking distance, page action, gaps, plan
  // ---------------------------------------------------------------------------------------------------------------------------------
  /** KI.striking(row, site, cfg) -> bool: Search Console position 8-20 with >= 100 impressions in 28 days (>= 30 for a small site) */
  const strikingBar = (total, c0) => { const c = C(c0); const t = num(total); const Z = c.striking;
    return t == null || !(t > 0) ? Z.impressions : clip(Math.round(t / (Z.site_divisor || 300)), Z.floor == null ? 20 : Z.floor, Z.impressions); };
  const striking = (row, site, c0) => { const c = C(c0); const r = row || {}; const p = num(r.gsc_position), im = num(r.gsc_impressions);
    if (p == null || im == null) return false;
    return p >= c.striking.min && p <= c.striking.max && im >= strikingBar((site || {}).total_impressions, c); };
  /** KI.pageAction(cluster, site, cfg) -> { action: new | refresh | list | none, page_url, reason, list_hosts, cannibal: [urls] }
   *  cluster: { keyword | head, members: [rows], top10 } (or a head row with top10); site: { domain, model (SM), pages: [{ url, title }], queries } */
  const pageAction = (cl, site, c0) => {
    const c = C(c0); const k = cl || {}; const s = site || {}; const own = validHost(s.domain || s.own_domain);
    const members = Array.isArray(k.members) && k.members.length ? k.members : [k];
    const head = S(k.keyword || k.head || (members[0] || {}).keyword);
    if (S(k.gate) === 'fail' || S(k.verdict) === 'gated') return { action: 'none', page_url: '', reason: 'not for you', list_hosts: [], cannibal: [] };
    const items = (Array.isArray(k.top10) ? k.top10 : jparse(k.top10_json, [])) || [];
    const typed = items.map(x => (x && PAGE_TYPES.includes(S(x.type))) ? x : { ...x, type: pageType(x && x.u ? { ...x, url: x.u } : x, { own_domain: own }) }).filter(x => x && x.type);
    const lists = typed.filter(x => x.type === 'list' || x.type === 'directory');
    // pages of the site that earn impressions for any member (Search Console): two different pages = cannibalisation
    const gp = uniq(members.map(m => S(m.gsc_page)).filter(Boolean).concat((Array.isArray(s.queries) ? s.queries : []).filter(q => q && S(q.page) && num(q.impressions) > 0 && members.some(m => key(m.keyword) === key(q.query))).map(q => S(q.page))));
    const gpKeys = uniq(gp.map(u => urlKey(u) || u));
    const cannibal = gpKeys.length >= 2 ? gp.slice(0, 5) : [];
    const ownItem = own ? typed.find(x => { const h = hostOf(x.u ? { ...x, url: x.u } : (x.host && !x.domain ? { ...x, domain: x.host } : x)); return h && (h === own || reg(h) === reg(own)); }) : null;
    let match = '';
    if (typeof SM === 'object' && SM && s.model && typeof SM.matchPage === 'function') { try { const m = SM.matchPage(s.model, head); match = m ? S(m.url) : ''; } catch (e) { match = ''; } }
    if (!match && Array.isArray(s.pages)) { const kt = ownToks(head); const need = Math.max(2, Math.ceil(kt.length * 0.75));
      const best = s.pages.map(p => { const pt = new Set(ownToks(S(p.title) + ' ' + pathTokens(S(p.url)).join(' ').replace(/-/g, ' '))); return { url: S(p.url), n: kt.filter(t => pt.has(t)).length }; })
        .filter(p => p.url && p.n >= Math.min(need, kt.length) && kt.length).sort((a, b) => b.n - a.n || a.url.localeCompare(b.url))[0];
      match = best ? best.url : ''; }
    // FX-L L5: for a buyer stage (hire / compare / solution) the page is a service page when one exists; a blog post is flagged
    const cand = uniq(gp.concat(ownItem && ownItem.exact !== false ? [S(ownItem.url)] : [], match ? [match] : []).filter(Boolean));
    const isBlog = (u) => GUIDE_P.test('/' + pathTokens(u).join('/'));
    const buyer = ['hire', 'compare', 'solution'].includes(S(k.stage || (members[0] || {}).stage));
    let page = (buyer ? (cand.find(u => !isBlog(u)) || cand[0]) : cand[0]) || '';
    const blogNote = buyer && page && isBlog(page) ? ' (it is a blog post: people searching this want a service page)' : '';
    // KI-ONEURL (2026-11-11, the ladder rules LRU, v5/code/_ladder_rules.js): a "-2" / "-copy" variant of a live page is never the page to work
    // on (the original is), and an address another search already holds (a ladder page, or a stronger cluster of this run) is not taken
    // again unless this page already ranks for this search; then it gets its own page. The same search may always improve its own page.
    let note = '', shared = false, blocked = null;
    const LR = (typeof LRU === 'object' && LRU) ? LRU : null;
    const known = (Array.isArray(s.pages) ? s.pages : []).map(x => ({ url: S(x && x.url), title: S(x && x.title) })).filter(x => x.url);
    if (LR && page) { const orig = LR.copyOf(page, known);
      if (orig) { const abs = /^https?:\/\//i.test(orig) ? orig : ('https://' + LR.urlKey(orig)); note = ' (' + LR.pathOf(page) + ' is a copy of ' + LR.pathOf(abs) + ': improve the original, and redirect the copy to it)'; page = abs; } }
    if (LR && page) { const mine = members.map(m => S(m.keyword)).filter(Boolean);
      const o = LR.ownerOf(page, head, s.owners || [], mine);
      if (o) { const qs = (Array.isArray(s.queries) ? s.queries : []).filter(q => q && LR.urlKey(q.page) === LR.urlKey(page)).map(q => ({ query: q.query, impressions: q.impressions, position: q.position }));
        const ranks = mine.some(kw => LR.ranksFor(page, kw, { pages: [{ url: page, queries: qs }] }));
        const holder = o.by === 'ladder' ? 'your keyword ladder for "' + S(o.keyword) + '"' : 'the stronger search "' + S(o.keyword) + '"';
        // a ladder page for a buyer's search and this buyer's search are one page (a second would compete with it); otherwise its own page
        const sameKind = o.by === 'ladder' && LR.isCommercial(LR.stageOf(S(o.keyword))) && LR.isCommercial(S(k.stage || (members[0] || {}).stage));
        if (ranks) { shared = true; note = ' (that page already ranks for it, so it stays there; it also serves ' + holder + ': one page leads, the other searches link to it)'; }
        else if (sameKind) { shared = true; note = ' (that page is ' + holder + ', a search of the same kind: work this search into it as a section, not a second page that would compete with it)'; }
        else { blocked = { reason: 'your page ' + LR.pathOf(page) + ' already belongs to ' + holder + ': one search, one page, so this search needs a page of its own', owner: S(o.keyword) }; page = ''; } } }
    if (typed.length && lists.length / typed.length >= c.page_action.list_share)
      return { action: 'list', page_url: page, reason: lists.length + ' of the top ' + typed.length + ' results are lists or directories: get onto them' + (page ? ' (and keep your page)' : '') + (blocked ? ' (' + blocked.reason + ')' : note),
        list_hosts: uniq(lists.map(x => hostOf(x.u ? { ...x, url: x.u } : (x.host && !x.domain ? { ...x, domain: x.host } : x))).filter(Boolean)).slice(0, 10), cannibal };
    if (blocked) return { action: 'new', page_url: '', reason: blocked.reason, list_hosts: [], cannibal, owner: blocked.owner };
    if ((gp.length || ownItem) && page) return { action: 'refresh', page_url: page, reason: 'your site already ranks for it' + blogNote + note, list_hosts: [], cannibal, shared };
    if (match && page) return { action: 'refresh', page_url: page, reason: 'your site has a page for it' + blogNote + note, list_hosts: [], cannibal, shared };
    if (gp.length || ownItem) return { action: 'new', page_url: '', reason: 'your site shows for it, but the page could not be identified: a page of its own answers it', list_hosts: [], cannibal };   // FX-L L6: no refresh without a target
    return { action: 'new', page_url: '', reason: 'no page of yours answers it', list_hosts: [], cannibal };
  };
  const credits = (kind, c) => { const usd = num((c.credits.usd || {})[kind]) || 0; if (!(usd > 0)) return 0;
    return Math.max(1, Math.ceil(Math.round(usd * c.credits.markup / c.credits.credit_value_usd * 100) / 100 - 1e-9)); };
  const GAP_ACTION = { missing: 'new_page', untapped: 'new_page', weak: 'refresh', striking: 'refresh', strong: 'defend', topic: 'new_page', page_type: 'new_page', ai_answer: 'pitch', listing: 'list', backlink: 'link' };
  /** KI.gaps(client, chosen, keywordRows, extra) -> gap rows as stored (seo_ki_gaps; JSON columns as strings)
   *  client: { site_id, domain, market, run_id, now }; chosen: [domains]; keywordRows: rows with top10 + client position (gsc_position or
   *  position, or the client in top10) + page_action / cluster_id; extra: { topics, page_types, ai_answers, listings, backlinks, sample: { n, m } } */
  const gaps = (client, chosen, keywordRows, extra, c0) => {
    const c = C(c0); const cl = client || {}; const own = validHost(cl.domain); const G = c.gaps; const x = extra || {};
    const ch = uniq((Array.isArray(chosen) ? chosen : []).map(d => reg(validHost(isObj(d) ? d.comp_domain || d.domain : d) || '')).filter(Boolean));
    const out = []; const seen = new Set(); let unread = 0;
    const sample = isObj(x.sample) && num(x.sample.n) != null && num(x.sample.m) != null && num(x.sample.n) < num(x.sample.m) ? 'sample of ' + num(x.sample.n) + ' of ' + num(x.sample.m) : '';
    const push = (type, kw, o) => { const id = 'g_' + type + '_' + hash([cl.domain, cl.market, type, key(kw), S(o.target)].join('|'));
      if (seen.has(id)) return; seen.add(id);
      const action = o.action || GAP_ACTION[type];
      out.push({ gap_id: id, site_id: S(cl.site_id), domain: S(cl.domain), market: S(cl.market), type, keyword: norm(kw), cluster_id: S(o.cluster_id),
        competitor_domains_json: JSON.stringify(uniq(o.comps || []).slice(0, 10)), client_position: o.pos == null ? null : o.pos, evidence_json: JSON.stringify(o.evidence || []).slice(0, 4000),
        sample_note: o.sample != null ? o.sample : '', action, action_target: S(o.target), credits: credits(action, c), status: 'open', run_id: S(cl.run_id), created_at: S(cl.now || c.now), updated_at: S(cl.now || c.now) }); };
    for (const r of (Array.isArray(keywordRows) ? keywordRows : [])) {
      if (!r || S(r.gate) === 'fail') continue;
      const items = (Array.isArray(r.top10) ? r.top10 : jparse(r.top10_json, [])) || [];
      const inTop = new Map(); let ownPos = null;
      for (const [i, it0] of items.entries()) { const it = it0 && it0.u ? { ...it0, url: it0.u } : (it0 && it0.host && !it0.domain ? { ...it0, domain: it0.host } : it0); const h = hostOf(it); if (!h) continue;
        const p = num(it.pos) || num(it.rank_group) || num(it.position) || (i + 1); if (p > G.top) continue; const R = reg(h);
        if (own && (R === reg(own))) { if (ownPos == null || p < ownPos) ownPos = p; continue; }
        if (ch.includes(R) && !inTop.has(R)) inTop.set(R, p); }
      const pos = num(r.gsc_position) != null ? num(r.gsc_position) : num(r.position) != null ? num(r.position) : ownPos;
      const comps = [...inTop.keys()]; const ev = [...inTop.entries()].map(([d, p]) => ({ domain: d, position: p }));
      // FX-L H6: "missing" / "untapped" need the client MEASURED absent: a known position over 100, or the provider's intersection (it
      // excludes the client's pages), or a results page read with the client not on it while the site's Search Console reading is complete
      // and has no row for it. An unknown position is "not read", never "not in the top 100".
      const srcs = (Array.isArray(r.sources) ? r.sources : jparse(r.sources_json, [])) || [];
      const fromGap = srcs.some(x => S(isObj(x) ? x.source : x) === 'gap');
      const known = pos != null || fromGap || (!!r.serp_read && cl.gsc_complete === true && num(r.gsc_impressions) == null);
      if (!known) { if (comps.length) unread++; continue; }
      const absent = pos == null || pos > G.absent_over;
      const sNote = fromGap ? sample : '';   // FX-L L7: "sample of N of M" is about the provider's intersection only
      const listAct = S(r.page_action) === 'list' ? 'list' : '';
      if (striking(r, cl, c)) push('striking', r.keyword, { pos, comps, evidence: ev, cluster_id: r.cluster_id, target: S(r.gsc_page || r.page_url), action: 'refresh', sample: '' });
      else if (comps.length >= G.missing_min && absent) push('missing', r.keyword, { pos, comps, evidence: ev, cluster_id: r.cluster_id, action: listAct || 'new_page', target: '', sample: sNote });
      else if (comps.length === 1 && absent) push('untapped', r.keyword, { pos, comps, evidence: ev, cluster_id: r.cluster_id, action: listAct || 'new_page', sample: sNote });
      else if (comps.length >= 1 && pos != null && pos >= G.weak_min && pos <= G.weak_max) push('weak', r.keyword, { pos, comps, evidence: ev, cluster_id: r.cluster_id, action: S(r.page_url) ? 'refresh' : (listAct || 'new_page'), target: S(r.page_url), sample: '' });
      else if (pos != null && pos <= G.strong_max && comps.length >= 1) push('strong', r.keyword, { pos, comps, evidence: ev, cluster_id: r.cluster_id, action: 'defend', target: S(r.page_url || r.gsc_page), sample: '' });
    }
    for (const t of (x.topics || [])) if (t && num(t.competitor_pages) >= 2 && !t.client_page) push('topic', t.keyword || t.head, { comps: t.competitors || [], cluster_id: t.cluster_id, evidence: t.evidence || [] });
    for (const t of (x.page_types || [])) if (t && (t.competitors || []).length && !t.client_has) push('page_type', t.keyword || t.service, { comps: t.competitors, evidence: [{ page_type: S(t.type) }], target: S(t.type) });
    for (const t of (x.ai_answers || [])) if (t && (t.competitors || []).some(d => ch.includes(reg(validHost(d) || ''))) && !t.client_named) push('ai_answer', t.keyword || t.question, { comps: t.competitors, evidence: [{ question: ascii(t.question || '').slice(0, 200) }] });
    for (const t of (x.listings || [])) { const h = validHost(t && t.domain); if (h && (t.lists_competitors || []).length && !t.lists_client) push('listing', t.keyword || '', { comps: t.lists_competitors, evidence: [{ list: h }], target: h, action: 'list' }); }
    for (const t of (x.backlinks || [])) { const h = validHost(t && t.domain); if (h && (t.links_to || []).filter(d => ch.includes(reg(validHost(d) || ''))).length >= 2 && !t.links_client) push('backlink', '', { comps: t.links_to, evidence: [{ referring_domain: h }], target: h, action: 'link' }); }
    const sorted = out.sort((a, b) => a.type.localeCompare(b.type) || a.keyword.localeCompare(b.keyword) || a.gap_id.localeCompare(b.gap_id));
    return sorted;
  };
  /** KI.gapsUnread(...same args) -> how many keyword rows with a competitor in the top 10 were left out because the client's position was not read */
  const gapsUnread = (client, chosen, keywordRows, cfg0) => { const c = C(cfg0); const own = validHost((client || {}).domain);
    const ch = uniq((Array.isArray(chosen) ? chosen : []).map(d => reg(validHost(isObj(d) ? d.comp_domain || d.domain : d) || '')).filter(Boolean)); let n = 0;
    for (const r of (Array.isArray(keywordRows) ? keywordRows : [])) { if (!r || S(r.gate) === 'fail') continue; const items = (Array.isArray(r.top10) ? r.top10 : jparse(r.top10_json, [])) || [];
      let ownSeen = false, comp = false; for (const it0 of items) { const it = it0 && it0.host && !it0.domain ? { ...it0, domain: it0.host } : it0; const h = hostOf(it); if (!h) continue; const p = num(it.pos) || 99; if (p > c.gaps.top) continue;
        if (own && reg(h) === reg(own)) ownSeen = true; else if (ch.includes(reg(h))) comp = true; }
      const srcs = (Array.isArray(r.sources) ? r.sources : jparse(r.sources_json, [])) || []; const fromGap = srcs.some(x => S(isObj(x) ? x.source : x) === 'gap');
      const pos = num(r.gsc_position) != null ? num(r.gsc_position) : num(r.position);
      if (comp && !ownSeen && pos == null && !fromGap && !(r.serp_read && (client || {}).gsc_complete === true && num(r.gsc_impressions) == null)) n++; }
    return n; };
  const KIND_TITLE = { refresh: (k) => 'Improve your page for "' + k + '"', new_page: (k) => 'Write a page for "' + k + '"', list: (k) => 'Get onto the lists that rank for "' + k + '"',
    pitch: (k) => 'Get named in AI answers for "' + k + '"', link: (k) => 'Ask ' + k + ' for a link', defend: (k) => 'Keep your place for "' + k + '"' };
  const STAGE_WHY = { hire: 'people searching it are looking to hire', compare: 'people searching it are comparing providers', solution: 'people searching it are looking for a solution',
    problem: 'people searching it have a problem to solve', info: 'people searching it are learning about the topic' };
  /** KI.plan(clusters, gaps, cfg) -> <= 10 actions { action_id, kind, title, why, target, credits, cluster_id | gap_id, ev }, ranked by expected value
   *  clusters: head rows { keyword, cluster_id, score (number or KI.score object), verdict, stage, page_action, page_url, gsc_position,
   *  gsc_impressions, striking, cluster_size, demand_note }; gaps: KI.gaps rows. Plain ASCII words. */
  const plan = (clusters, gapRows, c0, bal) => {
    const c = C(c0); const P = c.plan; const acts = []; const byCluster = new Set();
    for (const h of (Array.isArray(clusters) ? clusters : [])) {
      if (!h || S(h.gate) === 'fail' || S(h.verdict) === 'gated') continue;
      const sc = isObj(h.score) ? h.score : { score: num(h.score), mid: num(h.score_mid) != null ? num(h.score_mid) : num(h.score_low) != null && num(h.score_high) != null ? (num(h.score_low) + num(h.score_high)) / 2 : num(h.score) };
      const mid = num(sc.mid) != null ? num(sc.mid) : num(sc.score); if (!(mid > 0)) continue;
      const pa = S(h.page_action); const kind = pa === 'list' ? 'list' : pa === 'refresh' ? 'refresh' : pa === 'none' ? '' : 'new_page'; if (!kind) continue;
      const v = VERDICT_WORDS[S(h.verdict)] ? S(h.verdict) : 'unknown'; const ev = mid * (P.kind_mult[kind] || 1) * (P.verdict_mult[v] != null ? P.verdict_mult[v] : 0.4) * (h.striking ? 1.2 : 1);
      const kw = norm(h.keyword);
      const why = [];
      if (h.striking && num(h.gsc_position) != null) why.push('your page is at position ' + Math.round(num(h.gsc_position)) + ' in your Search Console' + (num(h.gsc_impressions) != null ? ' with ' + Math.round(num(h.gsc_impressions)) + ' impressions in 28 days' : '') + ', a few places from page one');
      else if (num(h.gsc_position) != null) why.push('you are at position ' + Math.round(num(h.gsc_position)) + ' in your Search Console');
      if (STAGE_WHY[S(h.stage)]) why.push(STAGE_WHY[S(h.stage)]);
      if (kind === 'list') why.push('the results page is mostly lists and directories, so a listing reaches these buyers sooner than a new page');
      if (num(h.cluster_size) > 1) why.push('one page can answer ' + num(h.cluster_size) + ' searches that Google treats as the same');
      if (S(h.demand_note)) why.push(S(h.demand_note));
      why.push('verdict: ' + VERDICT_WORDS[v] + ', score ' + Math.round(mid) + (num(sc.low) != null && num(sc.high) != null ? ' (' + Math.round(num(sc.low)) + '-' + Math.round(num(sc.high)) + ')' : ''));
      const target = kind === 'refresh' ? S(h.page_url) : kind === 'list' ? (Array.isArray(h.list_hosts) ? h.list_hosts.slice(0, 5).join(', ') : '') : kw;
      acts.push({ action_id: 'a_' + hash('c|' + S(h.cluster_id || key(kw)) + '|' + kind), kind, title: ascii(KIND_TITLE[kind](kw)), why: ascii(why.join('; ').replace(/^./, m => m.toUpperCase()) + '.'),
        target: ascii(target), credits: credits(kind, c), cluster_id: S(h.cluster_id), ev: r1(ev) });
      if (h.cluster_id) byCluster.add(S(h.cluster_id));
    }
    for (const g of (Array.isArray(gapRows) ? gapRows : [])) {
      if (!g || S(g.status) === 'dismissed' || S(g.status) === 'done') continue;
      if (g.cluster_id && byCluster.has(S(g.cluster_id))) continue;
      const base = P.gap_ev[S(g.type)]; if (base == null) continue;
      const comps = jparse(g.competitor_domains_json, []) || []; const kind = S(g.action) === 'new_page' ? 'new_page' : S(g.action);
      if (!KIND_TITLE[kind]) continue;
      const ev = base * (P.kind_mult[kind] || 1) * (1 + Math.min(4, comps.length) * 0.1);
      const subj = kind === 'link' ? S(g.action_target) : (S(g.keyword) || S(g.action_target));
      const why = { listing: 'this list or directory ranks for your service searches and names ' + comps.length + ' of your competitors, not you',
        ai_answer: 'AI answers for this question name ' + comps.slice(0, 3).join(', ') + ' and not you', backlink: 'this site links to ' + comps.length + ' of your competitors and not to you',
        page_type: 'your competitors have a ' + S(g.action_target) + ' page for this service and you do not', topic: 'at least two of your competitors rank with a page on this topic and you have none' }[S(g.type)] || '';
      acts.push({ action_id: 'a_' + hash('g|' + S(g.gap_id)), kind, title: ascii(KIND_TITLE[kind](subj)), why: ascii((why.replace(/^./, m => m.toUpperCase()) + '.' + (S(g.sample_note) ? ' (' + S(g.sample_note) + ')' : ''))),
        target: ascii(S(g.action_target)), credits: credits(kind, c), gap_id: S(g.gap_id), ev: r1(ev) });
    }
    const seenT = new Set();
    const ranked = acts.sort((a, b) => b.ev - a.ev || a.title.localeCompare(b.title) || a.action_id.localeCompare(b.action_id))
      .filter(a => !(a.kind === 'refresh' && !S(a.target)))   // FX-L L6: an "Improve your page" with no page is not an action
      .filter(a => { const k = a.kind === 'refresh' ? 'refresh|' + (urlKey(S(a.target)) || S(a.target)) : a.kind + '|' + a.title; if (seenT.has(k)) return false; seenT.add(k); return true; });
    // CR17-F (section 196): with the client's services, the picks keep a balance between them (KI.balance); without, the order of value as before
    if (bal && Array.isArray(bal.services) && bal.services.length) {
      const subj = (a) => { const h = (Array.isArray(clusters) ? clusters : []).find(x => x && a.cluster_id && S(x.cluster_id) === a.cluster_id); const g = (Array.isArray(gapRows) ? gapRows : []).find(x => x && a.gap_id && S(x.gap_id) === a.gap_id);
        return h ? S(h.keyword) : g ? S(g.keyword) || S(g.action_target) : S(a.target); };
      for (const a of ranked) a.service = serviceOf(subj(a), bal.services);
      return balance(ranked, { services: bal.services, lead: bal.lead, n: c.caps.plan, get: (a) => a.service }).picked;
    }
    return ranked.slice(0, c.caps.plan);
  };

  // ---- CR17-F (2026-11-17, client report C5, section 196): which of the client's services a search belongs to, and a balanced pick ----
  // devaicon.com's research kept 129 searches: 90 generic software development, 12 AI / automation (its lead services), 5 Open edX (a real, smaller
  // service); its top 45 by score held no Open edX search and few AI ones. Each kept search now carries the service it belongs to, and the
  // recommended picks keep a balance: the lead services (the ones the client names first) take at least half, no one service more than 40%
  // (unless it is the only one), every service with a passing search at least one place, and a search that matches no service ("generic") at
  // most a fifth.
  //  * KI.serviceOf(keyword, services) -> the service family it belongs to ('' = none): the service whose words it holds most of (service and
  //    seller words aside), folded into the most general service it contains ("custom software development" -> "software development")
  //  * KI.balance(items, { services, lead, n, get }) -> { picked, shares } (items in value order; get(item) = its service)
  const svcToks = (x) => uniq(ownToks(x).filter(t => !SELLER_S.has(t)));
  const serviceOf = (keyword, svcs) => {
    const list = services(svcs); if (!list.length) return '';
    const kw = new Set(ownToks(keyword).flatMap(t => [t, stem1(t)]));
    let best = null;
    list.forEach((sv, i) => { const t = svcToks(sv); if (!t.length) return; const hit = t.filter(w => kw.has(w)).length;
      if (hit < t.length) return;   // every word of the service is in the search ("open edx services company" -> Open edX Services)
      if (!best || hit > best.hit || (hit === best.hit && t.length < best.n)) best = { sv, hit, n: t.length, i }; });
    if (!best) return '';
    // the family: the most general service whose words are all in this one ("Custom Software Development" -> "software development")
    const bt = svcToks(best.sv); let fam = best;
    list.forEach((sv, i) => { const t = svcToks(sv); if (t.length && t.length < fam.n && t.every(w => bt.includes(w))) fam = { sv, hit: t.length, n: t.length, i }; });
    return S(fam.sv);
  };
  const balance = (items, o) => {
    const arr = (Array.isArray(items) ? items : []).filter(Boolean); const n = Math.max(1, Math.min(Number(o && o.n) || 10, arr.length)); const get = (o && o.get) || ((x) => S(x.service));
    const leadSet = new Set(services((o && o.lead) || []).map(x => key(x)));
    const fam = new Map(); for (const x of arr) { const k = S(get(x)); fam.set(k, (fam.get(k) || 0) + 1); }
    const real = [...fam.keys()].filter(k => k);
    const isLead = (k) => !!k && (leadSet.has(key(k)) || [...leadSet].some(l => l && (key(k).includes(l) || l.includes(key(k)))));
    const cap = real.length <= 1 ? n : Math.max(1, Math.floor(n * 0.4)); const capGeneric = real.length ? Math.max(1, Math.floor(n * 0.2)) : n;
    const picked = []; const cnt = new Map(); const take = (x) => { picked.push(x); const k = S(get(x)); cnt.set(k, (cnt.get(k) || 0) + 1); };
    const roomFor = (k) => (cnt.get(k) || 0) < (k ? cap : capGeneric);
    // 1. every real service with a passing search: its best item (lead services first)
    for (const k of real.slice().sort((a, b) => (isLead(b) ? 1 : 0) - (isLead(a) ? 1 : 0))) { if (picked.length >= n) break; const x = arr.find(y => S(get(y)) === k); if (x) take(x); }
    // 2. the lead services up to half, best value first
    const leadWant = Math.ceil(n * 0.5);
    for (const x of arr) { if (picked.length >= n) break; if (picked.includes(x)) continue; const k = S(get(x)); if (!isLead(k)) continue;
      if (picked.filter(y => isLead(S(get(y)))).length >= leadWant) break; if (roomFor(k)) take(x); }
    // 3. the rest in value order, within the caps
    for (const x of arr) { if (picked.length >= n) break; if (picked.includes(x)) continue; if (roomFor(S(get(x)))) take(x); }
    // 4. still short (every service at its cap): value order
    for (const x of arr) { if (picked.length >= n) break; if (!picked.includes(x)) take(x); }
    const order = new Map(arr.map((x, i) => [x, i]));
    const out = picked.sort((a, b) => order.get(a) - order.get(b));
    const shares = {}; for (const x of out) { const k = S(get(x)) || 'generic'; shares[k] = (shares[k] || 0) + 1; }
    return { picked: out, shares };
  };

  // ---------------------------------------------------------------------------------------------------------------------------------
  // the read path and the labels
  // ---------------------------------------------------------------------------------------------------------------------------------
  /** KI.readable(row, ctx) -> bool: the ONE read gate for every consumer (CONTRACTS section 2). Fails closed: false unless ctx.killed is
   *  exactly false and ctx.mode is 'on'; a keyword row that is gated (or fails the fit gate again with ctx.fit, a gate ctx) is never read;
   *  a competitor row is read only with a valid host that is not a search engine, the site itself or a dismissed row. */
  const readable = (row, ctx) => {
    const o = ctx || {}; const r = row || {};
    if (o.killed !== false) return false;
    if (S(o.mode).toLowerCase() !== 'on') return false;
    if (r.comp_domain != null) { if (S(r.status) === 'dismissed') return false; const k = classifyDomain(S(r.comp_domain), { own_domain: o.own_domain || r.domain, services: [], cfg: o.cfg });
      return !!k.valid && k.reject !== 'search_engine' && k.reject !== 'own_site' && CLASS_IDS.includes(S(r.class)); }
    if (S(r.gate) !== 'pass') return false;
    if (o.fit && S(r.keyword)) { const g = gate(r.keyword, o.fit); if (g.gate !== 'pass') return false; }
    return true;
  };
  const LABELS = { measured: 'measured', provider_estimate: 'estimate from <source>', modelled: 'our estimate', inferred: 'our reading of the results' };
  /** KI.label(basis, source?, fetched_at?) -> { basis, text, date }: one of measured / provider_estimate / modelled / inferred, with the words
   *  the app shows (app/shared/src/ki.ts KI_BASIS / kiBasisLabel); anything else -> { basis: 'none', text: 'not available' } */
  const label = (basis, source, fetchedAt) => { const b = S(basis); const d = S(fetchedAt).slice(0, 10);
    if (!LABELS[b]) return { basis: 'none', text: 'not available', date: '' };
    const t = b === 'provider_estimate' ? 'estimate from ' + (ascii(source) || 'our data provider') : LABELS[b];
    return { basis: b, text: t + (d && (b === 'measured' || b === 'provider_estimate') ? ' on ' + d : ''), date: d }; };

  return { VERSION, CONFIG, cfg, norm, key, services, validHost, reg, hostOf, urlKey, classifyDomain, CLASS_IDS, PAGE_TYPES, pageType, top10, stage,
    gate, fit, GATE_TEXT, mergeCandidates, families, prescore, cluster, demand, win, value, gap: gapFactor, score, verdict, VERDICT_WORDS, sizeTag,
    scoreCompetitors, striking, strikingBar, pageAction, gaps, gapsUnread, plan, readable, label, ascii, hash, topicSim, brandDomains, serviceOf, balance };
})();
// ---- link kit (v4.10, inlined by build_monitors.py): reads a fetched page the way a link checker does — the links to a site with their rel,
// anchor and placement, page facts (noindex, canonical, outbound links, language) and contact e-mails. Regex only: the n8n sandbox has no URL
// constructor and no DOM. Hosts are compared without "www." (crawls report www. URLs while canonicals often use the bare host).
const LK = (() => {
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param']);
  const ent = (() => {
    const N = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', pound: '£', deg: '°' };
    return (s) => String(s == null ? '' : s).replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]*));/g, (m, h, d, n) => {
      if (h !== undefined || d !== undefined) { const cp = h !== undefined ? parseInt(h, 16) : Number(d); if (cp === 160) return ' '; try { return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m; } catch (e) { return m; } }
      const k = n.toLowerCase(); return Object.prototype.hasOwnProperty.call(N, k) ? N[k] : m;
    });
  })();   // R62: named + decimal + hex, one pass (the same body as v5/code/_entities.js)
  const text = (s) => ent(String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const attr = (attrs, name) => { const m = String(attrs || '').match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? ent(m[1] ?? m[2] ?? m[3] ?? '') : null; };
  const hostOf = (u) => { const m = String(u || '').trim().match(/^(?:[a-z][a-z0-9+.-]*:)?\/\/(?:[^@\/?#]*@)?([^\/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '').replace(/\.$/, '') : ''; };
  // RV-8 (2026-10-21): suffixes that are sold one level down like a TLD ("ggmap.us.com" is a site of its own; "us.com" is nobody). Without them
  // the disavow file held `domain:us.com`, which would disavow every *.us.com site. The country second levels (co.uk, com.au, co.ae ...)
  // are the rule below; these are the private ones a link profile meets.
  const MULTI = new Set(['us.com', 'uk.com', 'eu.com', 'de.com', 'br.com', 'cn.com', 'gb.com', 'gr.com', 'hu.com', 'jpn.com', 'kr.com', 'no.com', 'qc.com', 'ru.com', 'sa.com', 'se.com', 'uy.com', 'za.com', 'ae.org', 'us.org', 'gb.net', 'uk.net', 'se.net', 'jp.net', 'in.net', 'eu.org']);
  const regDomain = (h) => { const p = String(h || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean); if (p.length <= 2) return p.join('.');
    if (MULTI.has(p.slice(-2).join('.'))) return p.slice(-3).join('.');
    const sld = /^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/; return (sld.test(p[p.length - 2]) && p[p.length - 1].length === 2) ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
  // a public (or privately sold) suffix on its own: never a site, never a line in a disavow file
  const isSuffix = (d) => { const p = String(d || '').toLowerCase().replace(/^www\./, '').split('.').filter(Boolean); if (p.length < 2) return true;
    return p.length === 2 && (MULTI.has(p.join('.')) || (/^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/.test(p[0]) && p[1].length === 2)); };
  // the ledger key of a linking host: its registrable domain, except on hosting platforms where every subdomain is a different site
  const PLATFORM = /\.(blogspot\.[a-z.]+|wordpress\.com|tumblr\.com|medium\.com|substack\.com|github\.io|gitlab\.io|wixsite\.com|weebly\.com|webflow\.io|squarespace\.com|netlify\.app|vercel\.app|pages\.dev|herokuapp\.com|web\.app|firebaseapp\.com|blogger\.com|livejournal\.com|over-blog\.com|jimdosite\.com|site123\.me|webnode\.[a-z]+|strikingly\.com|carrd\.co|notion\.site|super\.site|hashnode\.dev|dev\.to|translate\.goog)$/;
  const refKey = (h) => { const x = String(h || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, ''); return PLATFORM.test(x) ? x : regDomain(x); };
  const sameSite = (host, domain) => { const h = String(host || '').toLowerCase().replace(/^www\./, ''), d = String(domain || '').toLowerCase().replace(/^www\./, ''); return !!h && !!d && (h === d || h.endsWith('.' + d)); };
  // D23 (2026-10-11 system review): one list of tracking parameters, for comparing URLs (normUrl) and for the URLs we store and show
  // (cleanUrl). `srsltid` (Google Shopping) and `utm_source=chatgpt.com` were kept in stored links before, so the same page counted
  // twice and outreach quoted a tagged URL.
  const TRACK = /^(utm_[a-z_]*|srsltid|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|ref|ref_src|referrer|_hsenc|_hsmi|hsa_[a-z]+|spm|at_[a-z_]+|mkt_tok)$/i;
  const dropTrack = (q) => String(q || '').replace(/^\?/, '').split('&').filter(kv => kv && !TRACK.test(kv.split('=')[0])).join('&');
  const normUrl = (u) => { const s = String(u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/#.*$/, '');
    const i = s.indexOf('?'); const q = i < 0 ? '' : dropTrack(s.slice(i)); const base = (i < 0 ? s : s.slice(0, i)).replace(/\/+$/, '');
    return base + (q ? '?' + q : ''); };
  // the URL as we keep it (scheme and host as they are, the real query kept): for from_url, source_url and anything a person opens
  const cleanUrl = (u) => { const s = String(u || '').trim().replace(/#.*$/, ''); const i = s.indexOf('?');
    if (i < 0) return s; const q = dropTrack(s.slice(i)); return s.slice(0, i) + (q ? '?' + q : ''); };
  const decodeAll = (s) => { let x = String(s || ''); for (let i = 0; i < 3; i++) { try { const y = decodeURIComponent(x); if (y === x) break; x = y; } catch (e) { break; } } return x; };
  // where on the page an index sits: the innermost structural element decides (an "aside" inside "main" is a sidebar, a "header" inside "article" is nav)
  // the innermost structural element decides: an "aside" inside "main" is a sidebar, a "header" inside "article" is nav
  // whole class / id / role tokens, not substrings: page builders put "widget" or "header" in every wrapper (Elementor's "elementor-widget-container")
  function placeOf(stack) {
    const is = (toks, re) => toks.some(t => re.test(t));
    for (let i = stack.length - 1; i >= 0; i--) {
      const { tag } = stack[i]; const toks = stack[i].cls.split(/[\s"'=]+/).filter(t => t && !/^(class|id|role|itemprop)$/.test(t));
      if (is(toks, /^(comments?|comment-[a-z-]+|[a-z-]+-comments?|commentlist|disqus[a-z_-]*|reply|respond)$/)) return 'comment';
      if (tag === 'footer' || is(toks, /^(footer|site-footer|[a-z]+-footer|footer-[a-z-]+|colophon|site-info|copyright|contentinfo)$/)) return 'footer';
      if (tag === 'aside' || is(toks, /sidebar|^(widget|widget-area|widget_[a-z_-]+|secondary|blogroll|related|related-posts|yarpp[a-z-]*|jp-relatedposts|partner-logos|sponsors?|complementary)$/)) return 'sidebar';
      if (tag === 'nav' || tag === 'header' || is(toks, /^(nav|navbar|navigation|menu|[a-z]+-menu|menu-[a-z-]+|[a-z]+-nav|nav-[a-z-]+|breadcrumbs?|masthead|topbar|banner|site-header|header|[a-z]+-header)$/)) return 'nav';
      if (tag === 'article' || tag === 'main' || is(toks, /^(article|entry|entry-content|post|post-content|[a-z]+-content|content|story|prose|main|articlebody|blog-post|single-post|hentry)$/)) return 'content';
    }
    return 'body';
  }
  // one walk over the tags up to `upto` (or the whole page): calls onA(index, stack) at every <a>; scripts / styles skipped
  function walkTags(html, upto, onA) {
    const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g; const stack = []; let m; let low = null;
    while ((m = re.exec(html)) && m.index < upto) {
      const close = m[1] === '/', tag = m[2].toLowerCase(), attrs = m[3] || '';
      if (!close && (tag === 'script' || tag === 'style' || tag === 'template')) { if (low === null) low = html.toLowerCase(); const end = low.indexOf('</' + tag, re.lastIndex); if (end < 0 || end > upto) break; re.lastIndex = end; continue; }
      if (!close && tag === 'a' && onA) onA(m.index, stack);
      if (VOID.has(tag) || /\/\s*$/.test(attrs)) continue;
      if (close) { let at = -1; for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { at = i; break; } if (at >= 0) stack.length = at; }
      else stack.push({ tag, cls: ((attrs.match(/\b(?:class|id|role|itemprop)\s*=\s*["'][^"']*["']/gi) || []).join(' ')).toLowerCase() });
    }
    return stack;
  }
  // where on the page an index sits (one link: verify)
  function placementAt(html, idx) { return placeOf(walkTags(html, idx, null)); }
  // where every link of a page sits, in one walk (many links: the Link Builder's dead-link check; v4.13 — placementAt per link re-walked the
  // page each time: 11 minutes on real list pages, live 2026-10-11)
  function anchorPlacements(html) { const out = new Map(); walkTags(String(html || ''), Infinity, (i, stack) => out.set(i, placeOf(stack))); return out; }
  // every <a> on the page that points to the site (directly, or through a redirect / tracking URL that carries it)
  function linksTo(html, domain) {
    const out = []; const re = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi; let m;
    while ((m = re.exec(html))) {
      const href = attr(m[1], 'href'); if (!href) continue;
      const h = hostOf(href); let indirect = false; let to = href;
      if (!sameSite(h, domain)) { const dec = decodeAll(href); const i = dec.toLowerCase().search(new RegExp('https?:\\/\\/(?:[a-z0-9-]+\\.)*' + String(domain).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\/?#:&]|$)', 'i'));
        if (i < 0 || h === '') continue; indirect = true; to = dec.slice(i).split(/[&\s"'<>]/)[0]; }
      const rel = String(attr(m[1], 'rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
      const img = (m[2].match(/<img\b[^>]*>/i) || [])[0]; const anchor = text(m[2]).slice(0, 160) || (img ? '[image] ' + String(attr(img, 'alt') || '').slice(0, 120) : '');
      out.push({ href: to, rel, anchor, image: !!img && !text(m[2]), indirect, index: m.index });
    }
    return out;
  }
  function pageFacts(html, headers, url) {
    const H = {}; for (const [k, v] of Object.entries(headers || {})) H[String(k).toLowerCase()] = String(v);
    const robots = [...String(html).matchAll(/<meta\b[^>]*>/gi)].map(x => x[0]).filter(t => /name\s*=\s*["']?(robots|googlebot)\b/i.test(t)).map(t => String(attr(t, 'content') || '').toLowerCase()).join(',') + ',' + String(H['x-robots-tag'] || '').toLowerCase();
    const canonTag = [...String(html).matchAll(/<link\b[^>]*>/gi)].map(x => x[0]).find(t => /rel\s*=\s*["']?canonical\b/i.test(t)); const canonical = canonTag ? attr(canonTag, 'href') || '' : '';
    const own = hostOf(url); const hosts = new Set(); let anchors = 0;
    for (const a of String(html).matchAll(/<a\b([^>]*)>/gi)) { anchors++; const h = hostOf(attr(a[1], 'href')); if (h && !sameSite(h, regDomain(own))) hosts.add(regDomain(h)); }
    const body = text((String(html).match(/<body\b[\s\S]*$/i) || [html])[0]);
    return { title: text((String(html).match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).slice(0, 160), lang: String(attr((String(html).match(/<html\b[^>]*>/i) || [''])[0], 'lang') || '').slice(0, 10),
      noindex: /noindex|\bnone\b/.test(robots), nofollow_page: /nofollow|\bnone\b/.test(robots), canonical, canonical_elsewhere: !!canonical && /^(https?:)?\/\//i.test(canonical) && normUrl(canonical) !== normUrl(url),
      outbound_domains: hosts.size, anchors, words: body ? body.split(' ').length : 0,
      js_shell: anchors < 3 && body.split(' ').length < 80 && /<script\b/i.test(html) && (/<(div|main|body)\b[^>]*\bid\s*=\s*["']?(root|app|__next|__nuxt|svelte|main-app)\b/i.test(html) || /enable javascript|requires javascript|javascript is (disabled|required)/i.test(body)) };   // a client-rendered app, not just a short page
  }
  const contextAt = (html, idx, len = 170) => text(String(html).slice(Math.max(0, idx - 1500), idx + 1500).replace(/^[^<]*>/, '')).slice(0, 2 * len + 40);
  const challenge = (status, html) => { const s = Number(status) || 0; const h = String(html || '').slice(0, 60000);
    return /cf-browser-verification|challenge-platform|cf_chl_|Just a moment\.\.\.|Attention Required! \| Cloudflare|Enable JavaScript and cookies to continue|_Incapsula_Resource|Request unsuccessful\. Incapsula|px-captcha|perimeterx|datadome|captcha-delivery|Access Denied<\/title>|Pardon Our Interruption/i.test(h) || ((s === 403 || s === 429 || s === 503) && h.length < 30000); };
  // e-mail addresses an outreach could go to (mailto first, then text), without image names, tracking and platform addresses
  function emailsIn(html, domain) {
    const BAD = /\.(png|jpe?g|gif|webp|svg|css|js)$|@(sentry|wixpress|example|domain|email|yoursite|sentry-next)\.|^(no-?reply|donotreply|privacy|abuse|postmaster|webmaster|dpo|legal|gdpr|unsubscribe)@|@2x|u00/i;
    const found = new Map(); const add = (e, w) => { const x = ent(String(e || '')).toLowerCase().replace(/^mailto:/, '').split('?')[0].trim(); if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(x) || BAD.test(x)) return; found.set(x, Math.max(found.get(x) || 0, w + (sameSite(x.split('@')[1], domain) ? 2 : 0) + (/^(editor|editorial|news|press|media|pr|content|hello|info|contact|partnerships?|marketing)@/.test(x) ? 1 : 0))); };
    for (const m of String(html).matchAll(/href\s*=\s*["']mailto:([^"'>\s]+)/gi)) add(m[1], 3);
    for (const m of text(html).matchAll(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi)) add(m[0], 1);
    for (const m of String(html).matchAll(/"email"\s*:\s*"([^"]+)"/gi)) add(m[1], 2);
    return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 3);
  }
  // BL-C (backlinks upgrade 2026-12-10, contract 4 "ledger truth"): the Backlink Monitor reads a linking page WITHOUT following redirects, so a
  // page that answers 301 / 302 says where it goes. 46 of techand.ai's 50 linking pages answered a redirect to one link-farm doorway on another
  // site (cvgorilla.com/?src=<host>) and were shown live: the link is not on any page of the site we were told about. hopOf(page, url, domain):
  // { kind: 'away' (another site: the link is not here), 'to_site' (the redirect goes to the client: a redirect link), 'same' (the same site:
  // read the next hop), 'none' (no redirect) , to }. Callers that follow redirects themselves (the Link Builder) never see a 3xx here.
  const headerOf = (page, name) => { const h = (page && page.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? String(h[k] == null ? '' : h[k]).trim() : ''; };
  const absUrl = (loc, from) => { const l = String(loc || '').trim(); if (!l) return ''; if (/^https?:\/\//i.test(l)) return l; if (/^\/\//.test(l)) return 'https:' + l;
    const o = (String(from || '').match(/^https?:\/\/[^\/?#]+/i) || [''])[0]; if (!o) return ''; if (l.startsWith('/')) return o + l;
    const base = String(from || '').replace(/[?#].*$/, '').replace(/[^\/]*$/, ''); return (base.length > o.length ? base : o + '/') + l; };
  // FX-E (R-1): a redirect to a bot check, sign-in, consent or infrastructure host is a wall (blocked), never a miss
  const WALL_H = /(^|\.)(perfdrive\.com|shieldsquare\.net|captcha-delivery\.com|hcaptcha\.com|recaptcha\.net|challenges\.cloudflare\.com|login\.(microsoftonline|live|microsoft)\.com|(accounts|consent)\.google\.com|consent\.(youtube|yahoo)\.com|guce\.[a-z0-9.-]+|okta(preview)?\.com|auth0\.com|onelogin\.com|duosecurity\.com|incapsula\.com|imperva\.com|perimeterx\.net|datadome\.co)$|^(log(in|on)|sign-?in|accounts?|auth|sso|idp|consent|cmp|captcha|challenge|validate|security-check)\./i;
  const WALL_P = /^\/(cdn-cgi\/|captcha|challenge|log-?in|sign-?in|sso|auth|oauth|saml|adfs|account\/login|users?\/(login|sign_in)|wp-login|consent|cookie-?consent|gdpr|_incapsula)/i;
  const isWall = (to) => { const h = hostOf(to); return !!h && (WALL_H.test(h) || isInfra(h) || WALL_P.test((String(to).match(/^https?:\/\/[^\/?#]+(\/[^?#]*)/i) || [])[1] || '')); };
  function hopOf(page, url, domain) {
    const status = Number((page || {}).statusCode || (page || {}).status || 0);
    if (!(status >= 300 && status < 400)) return { kind: 'none', to: '' };
    const to = absUrl(headerOf(page, 'location'), url); const th = hostOf(to);
    if (!to || !th) return { kind: 'none', to: '', status };
    if (domain && sameSite(th, domain)) return { kind: 'to_site', to, status };
    if (isWall(to)) return { kind: 'wall', to, status };
    const fh = hostOf(url);
    if (fh && refKey(th) === refKey(fh)) return { kind: 'same', to, status };
    return { kind: 'away', to, status };
  }
  // one fetched page against the site: was the link found, how, and where
  function verify(page, domain, opts = {}) {
    const status = Number(page.statusCode || page.status || 0); const html = String(page.body ?? page.data ?? '');
    const err = page.error ? String(page.error.message || page.error.description || page.error).slice(0, 160) : '';
    if (err && !html) { const gone = /ENOTFOUND|getaddrinfo ENOTFOUND|NXDOMAIN|certificate has expired|ERR_TLS_CERT_ALTNAME|ECONNREFUSED/i.test(err); return { verify: gone ? 'gone' : 'error', status, error: err }; }
    // BL-C: a redirect we did not follow. Another site = the link is not here (a miss toward "lost = two misses"); to the client = a redirect
    // link; the same site with no next hop read = not checked (an error, never a miss)
    if (status >= 300 && status < 400) { const h = hopOf(page, opts.url || '', domain);
      if (h.kind === 'away') return { verify: 'redirected_away', status, redirect_to: h.to.slice(0, 300) };
      if (h.kind === 'wall') return { verify: 'blocked', status, error: 'redirect to a wall', redirect_to: h.to.slice(0, 300) };
      if (h.kind === 'to_site') return { verify: 'found', status, to_url: h.to.slice(0, 300), anchor: '', rel: 'redirect', placement: 'body', image: false, links_on_page: 1, context: '', redirect_to: h.to.slice(0, 300) };
      return { verify: 'error', status, error: 'redirect not followed', redirect_to: h.to.slice(0, 300) }; }
    if (status === 404 || status === 410) return { verify: 'gone', status };
    if (challenge(status, html)) return { verify: 'blocked', status };
    if (status >= 500 || (status && status >= 400)) return { verify: 'error', status };
    const facts = pageFacts(html, page.headers, opts.url || '');
    const links = linksTo(html, domain);
    if (!links.length) return { verify: facts.js_shell ? 'js' : 'missing', status, ...facts };
    const best = links.map(l => ({ ...l, placement: placementAt(html, l.index), follow: !l.rel.some(r => r === 'nofollow' || r === 'sponsored' || r === 'ugc') && !l.indirect && !facts.nofollow_page }))
      .sort((a, b) => (b.follow - a.follow) || ((b.placement === 'content') - (a.placement === 'content')))[0];
    const relKind = best.rel.includes('sponsored') ? 'sponsored' : best.rel.includes('ugc') ? 'ugc' : (best.rel.includes('nofollow') || facts.nofollow_page) ? 'nofollow' : best.indirect ? 'redirect' : 'follow';
    return { verify: 'found', status, ...facts, to_url: best.href, anchor: best.anchor, rel: relKind, placement: best.placement, image: best.image, links_on_page: links.length, context: contextAt(html, best.index) };
  }
  // a page that names the brand: with or without a link to the site (unlinked mentions are the warmest outreach)
  function mention(page, domain, brandRes, url) {
    const v = verify(page, domain, { url: url || '' }); const html = String(page.body ?? page.data ?? '');
    if (v.verify === 'found') return { ...v, named: true };
    if (v.verify !== 'missing') return { ...v, named: false };
    const t = text(html); let at = -1; for (const re of brandRes) { const i = t.search(re); if (i >= 0 && (at < 0 || i < at)) at = i; }
    return { ...v, named: at >= 0, context: at >= 0 ? t.slice(Math.max(0, at - 160), at + 200) : '' };
  }
  // what kind of site a referrer is: GA4 referrals include e-mail, chat, search and payment hosts that are not links on the web
  const KIND = [
    ['search', /(^|\.)(google|bing|yahoo|duckduckgo|baidu|yandex|ecosia|qwant|brave|startpage|naver|seznam|search\.yahoo|aol|ask)\.[a-z.]+$/],
    ['ai', /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|claude\.ai|deepseek\.com|grok\.com|meta\.ai|you\.com|poe\.com|phind\.com|mistral\.ai|kagi\.com)$/],
    ['mail', /(^|\.)(mail\.google|outlook\.(live|office|office365)|mail\.yahoo|webmail|zimbra|roundcube|teams\.(microsoft|live)|teams\.public\.onecdn\.static\.microsoft|statics\.teams\.cdn\.office\.net|slack|discord|web\.whatsapp|web\.telegram|zoom\.us|mail\.)/],
    ['tool', /(^|\.)(stripe|paypal|checkout|accounts\.google|login\.microsoftonline|okta|auth0|hubspot|salesforce|zendesk|intercom|calendly|docs\.google|drive\.google|sharepoint|notion\.so|trello|asana|atlassian|github\.dev|localhost|127\.0\.0\.1|translate\.goog|googleusercontent|ampproject|webcache)\b/],
    ['social', /(^|\.)(linkedin|lnkd|facebook|fb|instagram|twitter|x|t|tiktok|youtube|youtu|pinterest|reddit|quora|threads|snapchat|tumblr|medium|vk|weibo|wechat|telegram|t\.co)\.[a-z.]+$|^(t\.co|lnkd\.in|youtu\.be|fb\.me)$/],
  ];
  // infrastructure: CDNs, storage, link shorteners and whole hosting platforms (the Common Crawl graph reports "blogspot.com" or
  // "amazonaws.com" as one domain) — they appear in link graphs but nobody there can be asked for a link (live finding 2026-10-08)
  const INFRA = /(^|\.)(amazonaws\.com|cloudfront\.net|akamai(hd|edge|ized)?\.net|edgesuite\.net|azureedge\.net|azurewebsites\.net|windows\.net|googleusercontent\.com|googleapis\.com|gstatic\.com|ggpht\.com|appspot\.com|app\.link|bit\.ly|t\.co|goo\.gl|ow\.ly|lnkd\.in|tinyurl\.com|rebrand\.ly|blogspot\.com|wordpress\.com|wixsite\.com|weebly\.com|squarespace\.com|github\.io|gitlab\.io|herokuapp\.com|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|doubleclick\.net|addthis\.com|sharethis\.com|cdninstagram\.com|fbcdn\.net|jsdelivr\.net|cloudflare\.com|wp\.com|gravatar\.com|archive\.org|translate\.goog)$/i;
  const isInfra = (d) => INFRA.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  // auto-generated pages that name every domain (WHOIS, "site worth", site statistics, similar-site lists): not mentions, not prospects
  // (live finding 2026-10-08: whois.com came back as an "unlinked mention" of techand.ai)
  const SCRAPER = /(^|[.-])(whois|who\.is|worth|siteprice|sitestats?|site-?info|hypestat|similarsites?|sitelike|sitesimilar|websiteoutlook|statshow|domaintools|robtex|builtwith|urlscan|siteindices|dnslytics|ipaddress|host\.io|domainbigdata|webstatsdomain|siteliner|rank2traffic|websiteinformer|informer|valuation|traffic-?estimate|seo-?analy[sz]er|seositecheckup|sitechecker|webrank|domainstats)/i;
  const isScraper = (d) => SCRAPER.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  // LG-FX M1 (launch gaps review 2026-12-16): LINK-DUMP pages, one named rule for every gate (CPL.junk for competitors' links, LK.junkLink for
  // the ledger and won links, OK.badHost for the Link Builder, which knows the host only). A page anyone (or a spammer) can put a link on is
  // no lesson, no prospect and no win, whatever its spam score. Live 2026-12-16 (DataForSEO, the exact B3 requests, complyance.io and
  // cleartax.com / carmatec.com): social-bookmark sites (socialbookmarkssite.com spam 20, video-bookmark.com spam 25); about 15 hacked sites
  // each carrying an injected "telegram-seo-linkk-mass-backlinking-black-seo-4-N" page (spam 0 to 25); a link seller's post
  // ("...-our-link-building-services-..."); a spam download page on a hacked test host (certtest.bart.gov/download/...). Every spam cap missed
  // them. The signals:
  // - the host: a social-bookmarking / link-submission name. Bare "bookmark" is NOT enough (bookmark.com is a website builder,
  //   bookmarkcontent.com a content agency): the word must come with a link-dump companion, or be "bookmarking" itself;
  // - the page address: Pligg / bookmark-script story pages (/story12345/..., /story.php?title=...), per-user bookmark lists, and link-selling
  //   or black-hat slugs (mass-backlinking, black-seo, seo-linkk, buy-backlinks, link-building-services, backlink-package ...);
  // - the anchor or title (when the caller has them): the same link-selling words;
  // - a test / staging copy of a site (certtest., staging., uat. ...): nobody reads it, a link there is an injection or a leak.
  // (the code is kept short on purpose: the link kit is inlined into 17 nodes of the main workflow, which has a size guard)
  const DUMP_LABEL = /bookmarking|social-?bookmark|(?:^|-)(?:video|free|top|best|seo|dofollow|web|links?|news|story|social)-?bookmarks?|bookmarks?-?(?:sites?|lists?|zones?|hubs?|dir|feeds?|seo|links?|spot|4[a-z]+|wiki|planet|tube|maps?|submit)(?:-|$|\d)|linkdir(?:-|$|\d|s)|link-?director|submit-?(?:urls?|links?|sites?|your-?site|articles?)|addurl|add-url|pligg/;
  const DUMP_PATH = /^\/(?:story\d+(?:\/|$)|story\.php\?(?:title|id)=|bookmarks?\/\d|user\/[^\/?#]+\/bookmarks?\/?(?:$|\?))/i;
  const DUMP_SLUG = /\b(?:mass ?backlink|black ?(?:hat ?)?seo|seo ?linkk|buy ?(?:cheap ?)?backlinks?|link ?building ?services?|backlinks? ?(?:service|package)s?)/i;
  const TEST_HOST = /^(?:cert)?test\d*$|^staging|^uat\d*$|^preprod$/;
  // d: a host or registrable domain, url: the linking page (optional), text: its anchor / title (optional) -> '' or the reason in plain words
  const linkDump = (d, url, text) => { const h = String(d || hostOf(url)).toLowerCase().replace(/^www\./, ''), u = hostOf(url) || h, p = /:\/\//.test(url || '') ? pathOf(url) + (String(url).match(/\?[^#]*/) || [''])[0] : '';
    if (h.split('.').slice(0, -1).some(l => DUMP_LABEL.test(l))) return 'a social-bookmarking or link-submission site (anyone can post a link there)';
    if (u.split('.').length > 2 && u !== regDomain(u) && TEST_HOST.test(u.split('.')[0])) return 'a test copy of a website (nobody reads it)';
    if (DUMP_PATH.test(p)) return 'a social-bookmarking story page (anyone can post a link there)';
    return DUMP_SLUG.test((p.replace(/\?.*/, '') + ' ' + (text || '')).replace(/[-_\/.]+/g, ' ')) ? 'a page planted by a link spammer or selling links' : ''; };
  // LG-FX (coordinator, live 2026-12-16): a JOB page in a competitor's or our link data (bossjob.my, jobspipe.dev/hiring/..., prupro.com/internships/...,
  // remoteok.com/@user): an employer page or a listing names the company, nobody there adds a link. isJobBoard (the app's equal copy) plus job
  // words in the host name, or a job path with a job title. Not spam: it is just not a site to pitch or learn from.
  // a job word in the host name ("career" alone is not one: fastlanecareer.com is a blog about prices) counts with a job / employer path, or
  // on its own when only the host is known (OK.badHost); jobber.com (field-service software) is not a job site
  const JOB_LABEL = /jobs|^job(?!ber)|job$|hiring|recruit|remoteok|remotive/;
  const jobPage = (u, title) => { const h = hostOf(u) || String(u || '').toLowerCase().replace(/^www\./, '').replace(/\/.*/, ''), p = /:\/\//.test(u || '') ? pathOf(u) : '';
    return isJobBoard(u, title) || (h.split('.').slice(0, -1).some(l => JOB_LABEL.test(l)) ? !p || p === '/' || /\/(?:@|employers?\/|compan(?:y|ies)\/|hiring\/|jobs?\/|careers?\/|internships?\/)/i.test(p + '/')
      : /\/(?:hiring|internships?)\//i.test(p) && /\b(?:intern|hiring|jobs?)\b/i.test(title || '')); };
  // G18-1 (2026-10-12, the accuracy set): a SEARCH-RESULTS page of someone else's site. Its content is whatever was typed into a search box,
  // it is noindex or canonicalised away on most sites, and Google passes nothing from it — yet robuta.com/?q=business+impact came back as
  // techand.ai's best link (SEO value 57, above OpenPeppol's members list at 35) because only whois / stats / valuation hosts counted as
  // scrapers. The shapes: a path segment "search" / "suche" / "recherche" / "busca" (/search, /en/search/), a search script
  // (/search.php, /results.aspx), or a query that carries the search term (?q= / ?s= / ?query= / ?search= / ?keyword= / ?term= / ?k=).
  // Query keys only, never a value, and only on a whole key, so ?qid=, ?src= and ?ref= are not searches. The caller decides what to do with
  // it (Parse Backlinks labels such a page "scraper" when nothing ties the host to our topics, so LK.values' cap of 5 applies).
  const SEARCH_PATH = /(^|\/)(search|searchresults|suche|recherche|busca|buscar|zoeken)(\/|\.(php|html?|aspx?|jsp)$|$)/i;   // "results" alone is left out on purpose: /results/ is a real page on plenty of sites
  const SEARCH_Q = /^(q|s|k|kw|query|search|searchterm|search_term|searchword|keyword|keywords|term|suche|wd)$/i;
  const isSearchPage = (u) => { const s = String(u || '').trim(); if (!s) return false;
    const noHost = s.replace(/^[a-z][a-z0-9+.-]*:\/\/[^\/?#]*/i, ''); const i = noHost.indexOf('?');
    const path = (i < 0 ? noHost : noHost.slice(0, i)).replace(/#.*$/, '');
    if (SEARCH_PATH.test(path)) return true;
    if (i < 0) return false;
    return noHost.slice(i + 1).replace(/#.*$/, '').split('&').some(kv => kv.includes('=') && SEARCH_Q.test(kv.split('=')[0]) && kv.split('=').slice(1).join('=').length > 0); };
  // press-release wires: a competitor's link there is a paid release (usually nofollow), not a site to pitch (live finding 2026-10-08:
  // prnewswire.co.uk and kyodonewsprwire.jp ranked among techand.ai's top gap prospects once Ahrefs DR was on)
  const WIRE = /(^|\.)(prnewswire|businesswire|globenewswire|einpresswire|einnews|accesswire|newswire|prweb|prlog|openpr|newsfilecorp|issuewire|presswire|kyodonewsprwire|marketwired|newsdirect|pressat|24-7pressrelease|prunderground|send2press|realwire|pressebox|presseportal|newsvoir|prfire|cision)\.[a-z.]+$/i;
  const isWire = (d) => WIRE.test(String(d || '').toLowerCase().replace(/^www\./, ''));
  const domainKind = (d, site) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); if (!x) return 'unknown'; if (site && sameSite(x, site)) return 'self'; for (const [k, re] of KIND) if (re.test(x)) return k; return 'web'; };
  // A link's value on three scales, 0-100 each (a link can matter for one and not the others):
  // - seo: what it passes in search. Weighted signals (authority 30, relevance 20, traffic of the linking page 15, placement 10, editorial
  //   integrity 10, cleanliness 10, anchor 5) times hard gates — a lost link, a noindex page or a canonical pointing elsewhere passes (almost)
  //   nothing; rel nofollow / ugc / sponsored are hints (partial weight). Missing inputs count as average.
  // - referral: the visits it sends (GA4 referral sessions a year; key events add).
  // - brand: earned media and sources AI assistants cite (editorial / press / resource / listing, AI-cited domains, authority).
  // authority: DataForSEO rank 0-1000 (or a Tranco position); relevance 0-1 (Link Analyst 0-3 / 3, else topic words); link_type from the analyst.
  function values(l) {
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const auth = Math.max(l.authority > 0 ? clamp((Number(l.authority) - 40) / 520) : 0, l.tranco > 0 ? clamp(1 - Math.log10(Number(l.tranco)) / 6.2) * 0.9 : 0);
    const authKnown = l.authority > 0 || l.tranco > 0;
    const rel = l.relevance == null || l.relevance === '' ? 0.5 : clamp(Number(l.relevance));
    const visits = Number(l.visits) || 0, kw = Number(l.page_keywords) || 0;
    const traffic = kw > 0 ? clamp(Math.log10(1 + kw) / 2.5) : visits > 0 ? 0.5 : 0.2;
    // client reports 2026-11-11 (188): a row an index named with no page we ever read (no address, no visits, never found) is not an average
    // link: its placement and editorial weight are unknown, so they count below average (devaicon: 775 such rows reached 50 and filled "Best")
    const unseen = !l.from_url && !(Number(l.visits) > 0) && l.verify !== 'found';
    const place = unseen ? 0.4 : ({ content: 1, body: 0.65, sidebar: 0.4, nav: 0.3, footer: 0.2, comment: 0.1 }[l.placement || 'body'] ?? 0.6);
    const editorial = (unseen ? 0.6 : 1) * (l.original === false ? 0.4 : 1) * (Number(l.sitewide) >= 20 ? 0.5 : 1) * (['guest_post', 'sponsored'].includes(l.link_type) ? 0.4 : 1);
    const clean = clamp(1 - (Number(l.spam) || 0) / 100) * (Number(l.outbound) > 150 ? 0.5 : Number(l.outbound) > 60 ? 0.8 : 1);
    const anchor = l.anchor_kind === 'money' && rel < 0.5 ? 0.2 : 1;
    let seo = 100 * (0.3 * (authKnown ? auth : 0.15) + 0.2 * rel + 0.15 * traffic + 0.1 * place + 0.1 * editorial + 0.1 * clean + 0.05 * anchor);
    const gate = (l.status === 'lost' ? 0 : 1)   // a link missed once (at risk) keeps its value until a second miss confirms the loss
      * (l.noindex ? 0.1 : 1) * (l.canonical_elsewhere ? 0.3 : 1)
      * (l.kind === 'social' ? 0.3 : ({ follow: 1, redirect: 0.8, ugc: 0.3, nofollow: 0.3, sponsored: 0.15 }[l.rel] ?? 0.8));   // social profile links are nofollow; a rel nobody checked yet counts 0.8
    seo *= gate;
    const cap = { scraper: 5, spam: 0, directory: 40, profile: 35, comment: 15, forum: 50 }[l.link_type || ''];
    if (cap != null) seo = Math.min(seo, cap);
    const keyEvents = Number(l.key_events) || 0;
    const referral = visits > 0 ? Math.min(100, 22 * Math.log10(1 + visits) + (keyEvents > 0 ? 15 + 10 * Math.log10(1 + keyEvents) : 0)) : 0;
    const earned = { editorial: 1, press: 1, resource: 0.8, listing: 0.85, partner: 0.6, forum: 0.45, profile: 0.35, directory: 0.3 }[l.link_type || ''] ?? (l.kind === 'social' ? 0.3 : l.placement === 'content' ? 0.5 : 0.25);
    const brand = l.link_type === 'spam' || l.link_type === 'scraper' ? 0 : Math.min(100, 100 * (0.55 * earned + 0.25 * (authKnown ? auth : 0.15) + (l.ai_cited ? 0.25 : 0)));
    return { seo: Math.round(seo), referral: Math.round(referral), brand: Math.round(brand) };
  }
  const quality = (l) => values(l).seo;
  // anchor kinds (a money-keyword anchor from an off-topic page is a flag; branded / URL / generic anchors are natural)
  const anchorKind = (anchor, domain, brands = []) => { const a = String(anchor || '').toLowerCase().trim(); if (!a || /^\[image\]/.test(a)) return 'image_or_empty';
    const label = String(domain || '').toLowerCase().replace(/^www\./, '').split('.')[0];
    if (a.includes(String(domain).toLowerCase()) || /^(https?:\/\/|www\.)/.test(a)) return 'url';
    if ((label.length >= 4 && a.replace(/[^a-z0-9]/g, '').includes(label)) || brands.some(b => b && a.includes(String(b).toLowerCase()))) return 'brand';
    if (/^(click here|here|this|read more|more|website|link|source|visit( site| website)?|learn more|this article|this post|view|official site|homepage)$/.test(a)) return 'generic';
    return 'money'; };
  // ---- footprint gate (D3, 2026-10-11) ----
  // Link farms sell the same page on many domains: one PBN network linked techand.ai from 16 domains with one path (/all/2835/13.html) and
  // one anchor ("High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network Service …"), some on casino hosts; the index flagged 4 and
  // the other 12 ranked above peppol.org as "best links" (live 2026-10-11). A cluster is: the same page path or the same keyword anchor on 3+
  // referring sites, an anchor or page title that advertises link selling or gambling, a gambling host, or a page path shared with such a
  // page. Members get link_type "spam" (SEO and brand value 0), stay out of best links, alerts and impact tracking and go on the disavow
  // candidates (review-only). Bounds: a path with one plain segment (/partners, /links) or made of generic words (/en/partners) never
  // clusters, nor do brand / URL / generic anchors or anchors under 4 words (every partner page and every brand mention would); an anchor
  // that is one of the site's own page titles is a citation, not a footprint. One list of link-selling words for every consumer (SPAM_RE).
  const SPAM_RE = /\b(?:pbn|private blog network|buy (?:cheap |quality |high[- ]quality )?(?:backlinks?|links?)|backlinks? (?:service|package|for sale|provider)|dofollow (?:backlinks?|links?)|high[- ]quality (?:backlinks?|links?)|link ?farms?|guest post services?|link building services?|da ?\d{1,2}\W{0,3}pa ?\d{1,2}|casinos?|betting|slots?|gambling|poker|jackpot|sportsbook|bookmakers?|porn|xxx|viagra|cialis|payday loans?|escorts?|essay writing)\b/i;
  // BL-C (contract 4, part 4 of the backlinks audit): a SOLD-LINK ADVERT that names the client's domain inside its text ("Premium Link Building
  // Services to Help devaicon.com Websites Rank Higher", 496 devaicon.com rows; "High Quality Dofollow Backlinks DA 50 PA 40 Premium PBN Network
  // Service devaicon.com Rank First Page ...", 31). anchorKind read the domain and called it a naked web address ("url"): 540 rows. It is an
  // advert: at least three words of its own besides the domain and the link-selling words (SPAM_RE) or the advert words below.
  const SOLD_AD = /\b(?:premium|backlinks?|dofollow|rank (?:higher|first)|first page|da ?\d{1,2}|pa ?\d{1,2}|seo (?:services?|packages?)|telegram|whatsapp|niche edits?|guest posts?)\b/i;
  const soldAnchor = (anchor, domain) => { const a = String(anchor || '').toLowerCase().replace(/\s+/g, ' ').trim(); const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    if (!a || !d || !a.includes(d)) return false;
    const rest = a.split(d).join(' ').replace(/https?:\/\/|www\./g, ' ').replace(/\s+/g, ' ').trim();
    if (rest.split(' ').filter(w => /[a-z]/.test(w)).length < 3) return false;
    return SPAM_RE.test(rest) || SOLD_AD.test(rest); };
  const GAMBLING = /casino|poker|gambl|jackpot|sportsbook|bookmaker|roulette|blackjack|baccarat|betwinner|1xbet|mostbet|melbet|parimatch|bet365|betway|unibet|bwin|slotgacor/i;   // unambiguous substrings only ("alphabet" is not a bet)
  const isGambling = (d) => { const x = String(d || '').toLowerCase().replace(/^www\./, ''); return GAMBLING.test(x) || x.split(/[.-]/).some(t => /^(bets?|betting|slots?|lotto|lottery|toto|togel|judi|gacor)$/.test(t)); };
  const GENERIC = /^(en|de|fr|es|it|ar|nl|pt|ru|zh|ja|blog|news|partners?|links?|resources?|clients?|about|about-us|directory|members?|sponsors?|vendors?|tools?|category|tag|page|pages|home|contact|sitemap|index|posts?|articles?|press|media|portfolio|services?|products?|solutions?|team|company)$/;
  const footPath = (u) => { const p = String(u || '').replace(/^https?:\/\/[^\/?#]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase().replace(/\/index\.(html?|php)$/, ''); const seg = p.split('/').filter(Boolean);
    if (!seg.length || seg.every(x => GENERIC.test(x)) || (seg.length === 1 && !/\d/.test(p))) return ''; return p; };
  // rows: anything with ref_domain (or from_url), from_url, anchor and page_title / title. Returns Map ref_domain → reason.
  function footprints(rows, opts = {}) {
    const out = new Map(); const set = (d, why) => { if (d && !out.has(d)) out.set(d, why); };
    const titles = (opts.titles || []).map(t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(t => t.length >= 8);
    const items = []; const byPath = new Map(), byAnchor = new Map();
    for (const r of rows || []) { if (!r) continue; const d = String(r.ref_domain || refKey(hostOf(r.from_url)) || '').toLowerCase(); if (!d) continue;
      const path = footPath(r.from_url); const a = String(r.anchor || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const ak = a && a.split(' ').length >= 4 && anchorKind(a, opts.domain || '', opts.brands || []) === 'money' && !titles.some(t => t.includes(a) || a.includes(t)) ? a : '';
      items.push({ d, path, ak, r });
      if (path) { if (!byPath.has(path)) byPath.set(path, new Set()); byPath.get(path).add(d); }
      if (ak) { if (!byAnchor.has(ak)) byAnchor.set(ak, new Set()); byAnchor.get(ak).add(d); } }
    for (const [p, ds] of byPath) if (ds.size >= 3) for (const d of ds) set(d, 'the same page path on ' + ds.size + ' sites (' + p.slice(0, 60) + ')');
    for (const [a, ds] of byAnchor) if (ds.size >= 3) for (const d of ds) set(d, 'the same keyword anchor on ' + ds.size + ' sites ("' + a.slice(0, 60) + '")');
    for (const x of items) { const txt = String(x.r.anchor || '') + ' | ' + String(x.r.page_title || x.r.title || '');
      if (opts.domain && soldAnchor(x.r.anchor, opts.domain)) set(x.d, 'a sold-link advert that names your site ("' + String(x.r.anchor || '').replace(/\s+/g, ' ').slice(0, 60) + '")');
      else if (SPAM_RE.test(txt)) set(x.d, 'the anchor or page title sells links or gambling ("' + String(x.r.anchor || x.r.page_title || x.r.title || '').replace(/\s+/g, ' ').slice(0, 60) + '")');
      else if (isGambling(x.d)) set(x.d, 'a gambling site'); }
    for (const [p, ds] of byPath) if (ds.size >= 2 && [...ds].some(d => out.has(d))) for (const d of ds) set(d, 'shares its page path with a link-farm page (' + p.slice(0, 60) + ')');
    return out;
  }
  // client reports 2026-11-11 (section 188, devaicon.com: 774 of 1,289 rows): an AUTOMATIC REPORT PAGE (a site checker / WHOIS / "worth" /
  // trust checker on an established domain, or a name made of SEO-tool words on a new cheap ending that only a link index has named and our
  // own check never found a link on). Every site gets hundreds; Google ignores them. Same rule as the app (app/shared/src/backlinks.ts
  // isAutoReportSite); keep the two equal.
  const AR_CHEAP_TLD = new Set(['shop', 'store', 'site', 'online', 'website', 'space', 'xyz', 'top', 'icu', 'click', 'link', 'fun', 'buzz', 'monster', 'cfd', 'sbs', 'cyou', 'bond', 'quest', 'rest', 'lol', 'pw', 'cam', 'bar', 'mom', 'vip', 'win', 'bid', 'loan', 'work', 'party']);
  const AR_TOOL_WORD = /seo|traffic|backlink|rank|serp|visit|audit|analy[sz]|metric|stat|report|monitor|check|crawl|index|domain|url|page|site|web|link|organic|keyword|score|worth|value|bot|hits|click|track|insight|spy|lookup|search|position|authority|referr|views?|boost|signal|scan|tool|data|info|trend|rate|test|review|list|dir|catalog|submit/;
  // review D11: a token counts only as a whole part of the name (followed by a dot or a hyphen), so worthington.edu, informer.ae,
  // valuationexperts.com, webrankinfo.com or builtwithdesign.co are not report pages; the bare words worth / informer / valuation are gone
  const AR_REPORT_HOST = /(^|[.-])(whois|who\.is|siteprice|sitestats?|site-?info|hypestat|similarsites?|sitelike|sitesimilar|websiteoutlook|statshow|domaintools|robtex|builtwith|urlscan|siteindices|dnslytics|ipaddress|host\.io|domainbigdata|webstatsdomain|siteliner|rank2traffic|websiteinformer|traffic-?estimate|seo-?analy[sz]er|seositecheckup|sitechecker|domainstats|scamadviser|scam-?detector|trustscam|isitlegit|urlvoid|siteadvisor|scamdoc|gridinsoft)(?=[.-])/;
  const isAutoReport = (domain, row) => { const d = String(domain || '').toLowerCase().trim().replace(/^www\./, '').replace(/\.$/, ''); if (!d) return false; const r = row || {};
    if (Number(r.visits) > 0 || /\.(?:edu|gov|mil|ac\.[a-z]{2}|edu\.[a-z]{2}|gov\.[a-z]{2})$/.test(d)) return false;   // review D11: real people came, or a public body
    if (AR_REPORT_HOST.test(d)) return true;
    const dot = d.lastIndexOf('.'); if (dot < 0) return false;
    let src = r.sources; if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { src = src.split(/[,\s]+/); } }
    const onlyIndex = Array.isArray(src) && src.length > 0 && src.every(x => String(x) === 'dfs');
    return AR_CHEAP_TLD.has(d.slice(dot + 1)) && AR_TOOL_WORD.test(d.slice(0, dot)) && onlyIndex && r.verify !== 'found' && !(Number(r.visits) > 0); };
  // ---- CR17-E (client report 2026-11-17, devaicon.com C4; build section 195): what a WON link is ----
  // Live, three "links won this month" were domain collisions: a bebee.com job listing that names the client (a Search Console sample row,
  // no address of ours, never read by us), another bebee page, and github.com/hassan1818 (a developer's profile, nofollow) matched to a
  // github.com prospect about an Open edX theme. Nobody had been written to. The rule now, one for every path (Backlink Monitor, Link
  // Builder, Reply Reader, the app): a link counts as WON only when (1) we contacted that site (contacted_at: our sender, or "I sent it
  // myself" in the app), (2) our own reading found a link to the client's host on a page of that site, and (3) that page passes the junk
  // gates below. A clean link nobody asked for is "already links to you" (the Backlinks page's business, never a link-building result);
  // a link on a junk page is "found, low value". A won link turns lost when its ledger row is lost (two misses).
  // Job boards and job pages: a scraped listing names the employer, nobody there adds a link (bebee "Machine Learning Engineer - DEVAICON").
  const JOB_HOST = /(^|\.)(bebee|indeed|glassdoor|rozee|naukri|naukrigulf|bayt|monster|ziprecruiter|jooble|careerjet|simplyhired|wuzzuf|gulftalent|mustakbil|jobstreet|seek|reed|totaljobs|stepstone|dice|jobrapido|adzuna|neuvoo|careerbuilder|jobsdb|laimoon|workable|recruitee|smartrecruiters|greenhouse|lever|wellfound)\.[a-z.]+$|^(jobs|careers)\.[a-z0-9-]+\.[a-z.]+$/;
  const JOB_PATH = /(^|\/)(jobs?|job-listings?|vacanc(?:y|ies)|careers?\/jobs?)(\/|$)/i;
  const JOB_TITLE = /\b\d+\+?\s+[^|]{0,60}\bjobs?\b|\bjobs?\s*(?:\||$)|\bjobs? in\b|\bhiring\b|\bvacanc(?:y|ies)\b|\bapply now\b|\|\s*bebee\b/i;
  const pathOf = (u) => String(u || '').replace(/^[a-z][a-z0-9+.-]*:\/\/[^\/?#]*/i, '').replace(/[?#].*$/, '');
  const isJobBoard = (u, title) => { const h = hostOf(u) || String(u || '').toLowerCase().replace(/^www\./, '').replace(/[\/?#].*$/, ''); if (!h) return false;
    if (JOB_HOST.test(h)) return true;
    const path = /^[a-z][a-z0-9+.-]*:\/\//i.test(String(u || '')) ? pathOf(u) : '';
    return (/(^|\.)linkedin\.[a-z.]+$/.test(h) && /^\/jobs(\/|$)/i.test(path)) || (JOB_PATH.test(path) && JOB_TITLE.test(String(title || ''))); };
  // A profile on a platform (a person's or a company's own page there) or anything on a code host: the page belongs to whoever posted it,
  // so a link there is theirs to keep, not a placement anyone won (github.com/hassan1818, linkedin.com/in/..., medium.com/@...).
  const PROFILE = [
    [/(^|\.)(github\.com|gitlab\.com|bitbucket\.org|sourceforge\.net)$/, /./, 'a code host'],
    [/(^|\.)linkedin\.[a-z.]+$/, /^\/(in|pub|company|school|showcase)\//i, 'a profile'],
    [/(^|\.)(x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|threads\.net|pinterest\.[a-z.]+|behance\.net|dribbble\.com|about\.me|linktr\.ee|producthunt\.com)$/, /^\/[^\/]+\/?$|^\/@/, 'a profile'],
    [/(^|\.)medium\.com$/, /^\/@/, 'a profile'], [/(^|\.)youtube\.com$/, /^\/(@|channel\/|c\/|user\/)/i, 'a channel page'],
    [/(^|\.)reddit\.com$/, /^\/(u|user)\//i, 'a profile'], [/(^|\.)quora\.com$/, /^\/profile\//i, 'a profile'], [/(^|\.)stackoverflow\.com$/, /^\/users\//i, 'a profile'],
    [/(^|\.)crunchbase\.com$/, /^\/person\//i, 'a profile'], [/(^|\.)dev\.to$/, /^\/[^\/]+\/?$/, 'a profile'],
  ];
  const profilePage = (u) => { const h = hostOf(u); if (!h) return ''; const path = pathOf(u) || '/';
    for (const [hr, pr, what] of PROFILE) if (hr.test(h) && pr.test(path)) return what + ' on ' + regDomain(h);
    return ''; };
  // the one junk gate for a page that links to the client (o: a ledger row or a fresh reading: ref_domain, from_url, page_title, link_type,
  // noindex, canonical_elsewhere, sources, verify, visits; opts.farms: LK.footprints' map) -> '' or the reason in plain words
  function junkLink(o, opts = {}) {
    const r = o || {}; const url = String(r.from_url || r.url || ''); const d = String(r.ref_domain || refKey(hostOf(url)) || '').toLowerCase();
    if (r.link_type === 'spam' || (opts.farms && opts.farms.has && opts.farms.has(d))) return 'a link-farm or spam page';
    if (r.link_type === 'scraper' || isScraper(d) || isAutoReport(d, r)) return 'an automatic report page';
    if (isGambling(d)) return 'a gambling site';
    if (isWire(d)) return 'a press-release wire';
    if (isInfra(d)) return 'a hosting or link-shortener page';
    const dump = linkDump(d, url, [r.anchor, r.page_title || r.title].filter(Boolean).join(' ')); if (dump) return dump;   // LG-FX M1: the one link-dump rule
    const kind = domainKind(d); if (['search', 'ai', 'mail', 'tool'].includes(kind)) return 'not a website page';
    if (jobPage(url || d, r.page_title || r.title)) return 'a job listing';   // LG-FX: + job words in the host, job paths with a job title
    const prof = profilePage(url); if (prof) return prof;
    if (isSearchPage(url)) return "a search-results page of someone else's site";
    if (r.noindex === true || r.noindex === 'true') return 'a page search engines are told not to index';
    if (r.canonical_elsewhere === true || r.canonical_elsewhere === 'true') return 'a page that points search engines to another address';
    return '';
  }
  // o: { prospect: { prospect_domain, status, contacted_at, won_at, verified_at, type, source_url }, rows: ledger rows (any site; filtered here),
  //      site: the client's domain, reading: a fresh LK.verify result with its url (optional), contacted: true when the caller knows we wrote
  //      (optional), won_url: the page the won link was found on (the Link Builder's checks.won.url; else the prospect's source_url), farms, now,
  //      max_age_days (a ledger reading older than this is not evidence, default 35) }
  // -> { state: won | already_links | low_value | lost | not_found, won, contacted, reason, url, rel, gone, before_contact }
  // FX-LINKS (review R2, 2026-11-18):
  //  * M1: a won link is `lost` only when the ledger row of THE WON PAGE is lost (the Backlink Monitor's own two-miss rule on that page) and it
  //    was lost AFTER the win; a lost row of another page of the domain, or one lost before the win (the reason we pitched "restore the
  //    link"), is not about this link. A link never confirmed by our check (a person's claim, verified_at empty) cannot be lost either.
  //  * L3: a link the ledger saw before anyone wrote to them is `already_links` (not a result), except for a pitch to restore a link (type
  //    lost) and for a prospect that was already won or lost (its win stands while the link is there; a lost one comes back when found).
  //  * L1: `gone` says every ledger row of the domain to us is lost: a stale reading (older than max_age_days) is "read again", never "gone".
  function wonCheck(o) {
    const x = o || {}; const p = x.prospect || {}; const site = String(x.site || '').toLowerCase().replace(/^www\./, '');
    const pd = String(p.prospect_domain || '').toLowerCase().replace(/^www\./, ''); const key = refKey(pd), reg = regDomain(pd);
    const contacted = !!x.contacted || !!String(p.contacted_at || '').trim();
    const now = x.now ? new Date(x.now).getTime() : Date.now(); const maxAge = (Number(x.max_age_days) || 35) * 864e5;
    const ofSite = (r) => { const rd = String(r.ref_domain || '').toLowerCase(); const h = hostOf(r.from_url || r.url); return !!pd && (rd === key || (!!reg && regDomain(rd) === reg) || (!!h && (sameSite(h, reg) || refKey(h) === key))); };
    const mine = (x.rows || []).filter(r => r && ofSite(r));
    const toUs = (u) => !!site && sameSite(hostOf(u), site);
    const fresh = (r) => { const t = Date.parse(r.verified_at || r.last_seen || ''); return !Number.isFinite(t) || now - t <= maxAge; };
    const was = String(p.status || '');
    const ct = Date.parse(String(p.contacted_at || ''));
    // L3: when the ledger first saw this page link to us (a fresh reading takes the ledger row of the same page)
    const firstSeen = (e) => { const own = Date.parse(String(e.first_seen || '')); if (Number.isFinite(own)) return own;
      const u = normUrl(e.from_url || e.url || ''); const r = u ? mine.find(m => normUrl(m.from_url) === u && m.status !== 'lost') : null; return r ? Date.parse(String(r.first_seen || '')) : NaN; };
    const beforeContact = (e) => { if (!Number.isFinite(ct) || ['won', 'lost'].includes(was) || String(p.type || '') === 'lost') return false; const f = firstSeen(e); return Number.isFinite(f) && f < ct - 864e5; };
    const ev = [];
    if (x.reading && x.reading.verify === 'found') ev.push({ ...x.reading, from_url: x.reading.url || x.reading.from_url || '', ref_domain: key, page_title: x.reading.title || x.reading.page_title || '' });
    for (const r of mine) if (r.status !== 'lost' && r.verify === 'found' && toUs(r.to_url) && fresh(r)) ev.push(r);
    const judged = ev.map(e => ({ e, junk: junkLink(e, { farms: x.farms }) }));
    const clean = judged.find(j => !j.junk);
    const toUsRows = mine.filter(r => !r.to_url || toUs(r.to_url));
    const gone = toUsRows.length > 0 && toUsRows.every(r => r.status === 'lost');
    if (clean) {
      const early = contacted && beforeContact(clean.e);
      const won = contacted && !early;
      return { state: won ? 'won' : 'already_links', won, contacted, gone: false, before_contact: early,
        reason: won ? 'our check found your link on their page' : early ? 'they linked to you before anyone wrote to them: not a link-building result' : 'they link to you, but nobody was written to: not a link-building result',
        url: String(clean.e.from_url || ''), rel: String(clean.e.rel || '') };
    }
    if (judged.length) return { state: 'low_value', won: false, contacted, gone: false, before_contact: false, reason: 'a link to you is there, but on ' + judged[0].junk + ': it does not count', url: String(judged[0].e.from_url || ''), rel: String(judged[0].e.rel || '') };
    if (was === 'won' && String(p.verified_at || '').trim()) {
      const wonUrl = normUrl(x.won_url || p.source_url || ''); const wonT = Date.parse(String(p.won_at || p.verified_at || ''));
      const lostT = (r) => Date.parse(String(r.lost_at || r.verified_at || r.last_seen || ''));
      const about = mine.filter(r => r.status === 'lost' && (!r.to_url || toUs(r.to_url)) && (wonUrl ? normUrl(r.from_url) === wonUrl : gone) && (!Number.isFinite(wonT) || (Number.isFinite(lostT(r)) && lostT(r) > wonT)));
      const lost = about[0];
      if (lost) return { state: 'lost', won: false, contacted, gone, before_contact: false, reason: 'the link is gone (' + String(lost.lost_reason || 'missing twice').replace(/_/g, ' ') + ')', url: String(lost.from_url || ''), rel: '' };
    }
    return { state: 'not_found', won: false, contacted, gone, before_contact: false, reason: 'no link to you was found on their pages', url: '', rel: '' };
  }
  // FX-LINKS (review R2 M2, 2026-11-18): a note a PERSON wrote on a prospect ("who you contacted, replies, follow-up dates") is never
  // overwritten by the engine or the app: our own line goes after it, behind "Our check: ", and replaces only our earlier line. A note that is
  // ours (empty, or one of the sentences the engine / the app write) is replaced as before.
  const NOTE_MARK = '\nOur check: ';
  const SYS_NOTE = /^(not a won link:|won \d{4}-\d\d-\d\d|won again \d{4}|they link(ed)? to you|a link to you is there|no link to you|our check found|sent by you from your own e-mail|you said the link is live|not a fit \(marked|the AI question|the draft written for them earlier was withdrawn|the link builder writes to them|set aside:|found again)/i;
  const personNote = (n) => { const t = String(n || '').split(NOTE_MARK)[0].trim(); return !!t && !SYS_NOTE.test(t); };
  const noteWith = (old, add, max = 300) => {
    const own = String(old || '').split(NOTE_MARK)[0].trim(); const a = String(add || '').trim();
    if (!personNote(own)) return a.slice(0, max);
    if (!a) return own.slice(0, Math.max(max, own.length));
    return own.length + NOTE_MARK.length + a.length <= max ? own + NOTE_MARK + a : own.length + NOTE_MARK.length + 20 <= max ? own + NOTE_MARK + a.slice(0, max - own.length - NOTE_MARK.length) : own;   // the person's text is never cut
  };
  return { hopOf, absUrl, soldAnchor, isJobBoard, profilePage, junkLink, linkDump, jobPage, wonCheck, noteWith, personNote, text, ent, attr, hostOf, regDomain, isSuffix, refKey, sameSite, isInfra, isScraper, isAutoReport, isSearchPage, isWire, normUrl, cleanUrl, placementAt, anchorPlacements, linksTo, pageFacts, contextAt, challenge, emailsIn, verify, mention, domainKind, quality, values, anchorKind, SPAM_RE, isGambling, footPath, footprints };
})();

// ---- outreach kit (v4.13 Link Builder, LINK_BUILDER_SPEC.md; inlined after the link kit): contacts, qualification, topic fit, our page and
// the link text to ask for. Regex only (the n8n sandbox has no URL / DOM).
// ---- C-2 / C-8 (re-rating 2026-10-17): one answer to "is this site a rival?", for every path that labels a site a PR target or a prospect ----
// The 2026-10-17 run told the customer to "ask the editor of flick.network to add Tech& to this list" (AI Growth) ten minutes after the AI
// visibility run listed flick.network among "businesses AI recommends instead of you", while the Link Builder refused the same site as a
// competitor; AI visibility labelled erp-dubai.ae ("ERPNext Implementation Partner in UAE & Dubai") and penieltech.com ("Odoo
// Implementation in Umm Al Quwain") "site (PR target)" and wrote them as prospects; the Link Builder qualified erp-dubai.ae, penieltech.com,
// halsimplify.com (HAL ERP) and pactsoft.ae (named by the AI answers as "PACT REVENU") as `needs_contact`. Four paths, four rival sets.
// This kit is the shared part, inlined by itself into AI Metrics and through the outreach kit (OK) everywhere else:
//  * RV.set(...)        - one rival set: the declared competitors, the businesses AI names (the Answer Analyst's `ai_brands:` aliases, the
//                         stored `rival_sources_json` / `competitors_json`), and the sites that outrank you (stored SERP competitors).
//                         `business` rivals (declared, named by AI, or selling what you sell) are never a pitch, not even their own
//                         "best X" list - a competitor ranks itself first and does not add you; a SERP-only rival (a publisher that
//                         outranks you) keeps the old rule: its list page is still fair to pitch.
//  * RV.providerOf(...) - a site that sells your CATEGORY whatever product names it uses: its page title, URL or its own about / contact
//                         text says "<category word> <provider word>" ("ERPNext Implementation Partner", "Odoo Implementation", "ERP
//                         Software", "IT Company"). The services list of a site names products (Azure, Dynamics 365 Finance …), which is
//                         why the service-overlap rule never matched an ERP or e-invoicing implementer that names other products.
//                         A roundup ("Top 10 …", "Best …") and a directory of providers (plural: "Service Providers", "Partners") is
//                         not a provider claim.
// CMP: inlined once above (section 196)
// CR17-F (2026-11-17, section 196): the one role classifier (CMP.role, v5/code/_competitors.js) comes with this kit; the build inlines it once per node.
const RV = (() => {
  const S = (v) => String(v == null ? '' : v);
  const norm = (h) => S(h).toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '').replace(/\.$/, '');
  const reg = (h) => { const x = norm(h); const p = x.split('.').filter(Boolean); if (p.length <= 2) return x;
    const sl = p.slice(-2).join('.'); return /^(co|com|org|net|gov|ac|edu|ltd|plc|sch|nic|mil)\.[a-z]{2}$/.test(sl) ? p.slice(-3).join('.') : sl; };
  // the categories a business can sell, each a family of words that name it (products of the category count: Odoo is an ERP)
  const FAMILIES = {
    erp: { label: 'ERP', words: ['erp', 'erpnext', 'odoo', 'netsuite', 'business central', 'dynamics 365', 'dynamics', 'sap business one', 'sap', 'acumatica', 'sage x3', 'tally', 'zoho books', 'oracle fusion', 'epicor', 'infor'] },
    einvoicing: { label: 'e-invoicing', words: ['e-invoicing', 'einvoicing', 'e invoicing', 'e-invoice', 'einvoice', 'peppol', 'asp'] },
    crm: { label: 'CRM', words: ['crm', 'salesforce', 'hubspot'] },
    it: { label: 'IT services', words: ['it'] },
    ai: { label: 'AI', words: ['ai', 'artificial intelligence', 'machine learning', 'copilot', 'generative ai'] },
    cloud: { label: 'cloud', words: ['azure', 'cloud', 'aws', 'cloud migration'] },
  };
  // singular provider words only: "Service Providers", "Partners", "Companies" are a directory OF providers, not a provider
  const PROV = '(software|system|systems|solution|solutions|platform|provider|partner|implementation|implementer|consulting|consultancy|consultant|services|service|reseller|integrator|company|agency|firm|expert)';
  // for the broad categories (AI, cloud, IT) only the words of a business that SELLS the work: "AI platform" or "cloud software" is too
  // often a news headline; "AI consulting", "Cloud Services", "IT Company" is a provider
  const PROV_SELL = '(consulting|consultancy|consultant|company|agency|partner|implementation|implementer|services|service|reseller|integrator|firm|expert)';
  const BROAD = new Set(['ai', 'cloud', 'it']);
  const BROAD_WORK = '(?:development|developer|automation|agents?|agentic|apps?|software|chatbots?|engineering|integration|transformation|solutions?|ml|machine[\\s-]+learning|data|analytics|migration|conversational|generative|workflow)';   // CR26-R: the work a broad category names
  const NOT_AFTER = '(?![\\s-]+(?:providers|partners|companies|vendors|consultants|firms|agencies|experts|list|lists|directory|rules?|requirements?|deadlines?|guide))';
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+');
  const ROUNDUP = /\b(best|top\s*\d+|top ten|alternatives?|round-?up|shortlist|directory|listing|list of|compar(?:e|ed|ison)|vs)\b/i;
  const SINGULAR_BEST = /^\s*(?:the\s+)?(?:#\s?1\s+|no\.?\s?1\s+)?(?:best|top|leading|#\s?1)\s+(?:[\w&.\/+-]+\s+){0,4}?(?:company|agency|firm|partner|consultancy|consultant|provider|developer|integrator|implementer|studio)\b(?!s)(?![\s-]+(?:list|lists|directory|guide))/i;   // CR26-R: one company's own title   // 'Top ERP System' is a vendor's SEO title, not a list (R89)
  const res = {};
  const reOf = (fam, w) => { const k = fam + ':' + w; if (res[k]) return res[k];
    // "IT" is only the category in capitals ("IT Company", "IT Services"), never the pronoun
    const P = BROAD.has(fam) ? PROV_SELL : PROV;
    // CR26-R (section 209): a broad category may carry up to two words of the WORK it names before the provider word ("AI Development
    // Company", "AI Agent Development Company", "AI Automation Agency": sparkixtech.com, rixdigi.com, masterofcode.com were drafted as pitches),
    // never any word ("AI Startup Company raises" stays a headline)
    const MID = BROAD.has(fam) ? '(?:[\\s-]+' + BROAD_WORK + '){0,2}' : '(?:[\\s-]+[A-Za-z0-9&.]+){0,1}?';
    return (res[k] = fam === 'it' ? new RegExp('\\bIT[\\s-]+' + P + '(?:[\\s-]+' + P + ')?\\b' + NOT_AFTER, 'gi')
      : new RegExp('\\b' + esc(w) + '\\b' + MID + '[\\s-]+' + P + '(?:[\\s-]+' + P + ')?\\b' + NOT_AFTER, 'gi')); };
  // the categories THIS site sells: a family is active when one of its words is in the site's own topics or services
  const families = (o) => { const t = ' ' + [...(o.topics || []), ...(o.services || []), ...(o.terms || [])].map(S).join(' | ').toLowerCase() + ' ';
    return Object.keys(FAMILIES).filter(f => f === 'it' ? /\bit (consult|servic|solution|support|compan|managed)/.test(t) || /\bmanaged it\b/.test(t)
      : FAMILIES[f].words.some(w => new RegExp('(^|[^a-z0-9])' + esc(w) + '([^a-z0-9]|$)').test(t))); };
  // a CLAIM in a title is the category phrase standing for what the page sells: at the end, before a separator, a place or a year
  // ("ERPNext Implementation Partner in UAE", "Elate ERP | ERP Software in Dubai") - not a topic phrase inside a sentence ("ERP software for
  // distributors in the UAE: what to ask" is an article). The address and the site's own pages are read without that condition.
  const TAIL = /^\s*(?:$|[|\-\u2013\u2014:,(&]|(?:in|across|for (?:businesses|companies|smes|smbs|startups|small businesses|enterprises))\b|(?:uae|dubai|saudi|ksa|qatar|oman|bahrain|kuwait)\b|\d{4}\b)/i;   // CR26-R: + startups / SMBs ("AI Development Company for Startups & SMBs")
  // CR26 fix round (REVIEW_ENGINE L7): a magazine's article title opens with the category and goes on to the article ("AI Development Services:
  // what UAE firms need to know", "AI Development Company: 7 questions to ask"): a colon followed by an article's words is no provider's claim
  const ARTICLE_AFTER = /^\s*:\s*(?:what|how|why|when|which|who|where|is|are|do|does|can|should|will|everything|things|tips|guide\b|a\s+(?:guide|complete|practical|buyer|beginner|short|quick)|the\s+(?:guide|complete|buyer|ultimate|definitive|real)|\d+\s+(?:things|ways|tips|questions|steps|reasons|mistakes|trends|signs|lessons|facts|myths)|key\s|explained|trends|myths|lessons|faqs?\b|pros\b|costs?\b|benefits\b|risks?\b|challenges?\b|opportunit)/i;
  const ARTICLE_ANY = /\b(?:need to know|explained|a guide|the guide|what to (?:ask|look for|expect)|how to choose|lessons from)\b/i;
  const claims = (text, fams, strict) => { const out = []; const src = S(text);
    for (const f of fams) for (const w of FAMILIES[f].words) { const re = reOf(f, w); re.lastIndex = 0;
      const m = [...src.matchAll(re)].find(x => (f !== 'it' || src.slice(x.index, x.index + 2) === 'IT') && (!strict || (TAIL.test(src.slice(x.index + x[0].length)) && !ARTICLE_AFTER.test(src.slice(x.index + x[0].length)) && !ARTICLE_ANY.test(src))));
      if (m) { out.push({ family: f, label: FAMILIES[f].label, phrase: m[0].replace(/\s+/g, ' ').trim().slice(0, 80) }); break; } }
    return out; };
  const QSLUG = /^(?:how|what|which|who|why|when|where|is|are|do|does|can|should|choosing|choose|guide|tips|checklist)\b/i;
  const slugWords = (u) => S(u).replace(/^https?:\/\/[^\/]+/i, '').replace(/[\/_?.&=#-]+/g, ' ').trim();
  // CR17-F: a host whose ONE role (CMP.role) is not `competitor` is never a rival or a provider of your category; NOT_RIVAL stays the floor
  const roleCtx = (c) => ({ own_domain: c.own || c.own_domain || '', services: [...(c.services || []), ...(c.terms || [])], topics: c.topics || [], principals: c.principals || [], not_competitors: c.not_competitors || [], declared: c.declared_ctx || [] });
  const nonCompetitor = (d, c) => typeof CMP === 'object' && CMP && CMP.role ? CMP.role(d, roleCtx(c || {})).role !== 'competitor' : false;
  const NOT_RIVAL_HOST = (d, c) => NOT_RIVAL.test(reg(d)) || NOT_RIVAL.test(norm(d)) || nonCompetitor(d, c);
  // ---- C-8 leftover (F-L, 2026-10-18): the STOREFRONT of the page itself. halsimplify.com (HAL ERP) and tradeshift.com (an e-invoicing
  // network) were qualified from an article and a buyer's guide whose titles and addresses claim nothing - but the same page's own menu sells
  // the category ("Conversational ERP", "E-invoicing (VAT CARE)", "HAL vs Odoo / SAP B1 / Microsoft Dynamics"; "Compliance for e-Invoicing
  // Software") and the page asks the reader to "Request a demo". Both halves are required: a menu that names the category (a provider phrase,
  // or two different words of a specific category: ERP / e-invoicing / CRM products - never the broad AI / cloud / IT words a news menu
  // carries) AND a sales call to action (demo, trial, pricing, quote, sales). A ministry, a publisher, a guide site or a directory has the
  // first at most; a roundup page is not judged here at all (the caller exempts lists, and a "Best …" title is skipped below).
  const STRONG_CTA = /\b(?:request|book|get|schedule)(?:\s+a|\s+your)?\s+demo\b|\bfree\s+trial\b|\bstart\s+(?:for\s+)?free\b|\bpricing\b|\bget\s+a\s+quote\b|\b(?:contact|talk\s+to)\s+sales\b/i;
  const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  const textOf = (h) => S(h).replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, k) => k[0] === '#' ? ' ' : (ENT[k.toLowerCase()] || ' ')).replace(/\s+/g, ' ').trim();
  const menuOf = (html) => (S(html).match(/<(nav|header)\b[\s\S]*?<\/\1>/gi) || []).slice(0, 6).map(textOf).join(' | ').slice(0, 12000);
  const storefront = (c, fams) => {
    const html = S(c.page_html); if (html.length < 200) return '';
    const menu = menuOf(html); if (menu.length < 20) return '';
    // "pricing" counts only as a menu link: an article body says "pricing" whenever it discusses cost; a demo / trial / quote / sales button
    // counts anywhere on the page
    const cta = (menu.match(STRONG_CTA) || textOf(html).replace(/\bpricing\b/gi, ' ').match(STRONG_CTA) || [])[0]; if (!cta) return '';
    const said = claims(menu, fams, false);
    let what = said.length ? said[0].label + ' ("' + said[0].phrase + '")' : '';
    if (!what) {
      const hits = []; for (const f of fams.filter(x => !BROAD.has(x))) for (const w of FAMILIES[f].words) {
        const k = w.toLowerCase().replace(/[\s-]+/g, '');   // "e-invoicing", "e invoicing" and "einvoicing" are one word
        if (new RegExp('(^|[^a-z0-9])' + esc(w) + '([^a-z0-9]|$)', 'i').test(menu) && !hits.some(h => h.k === k)) hits.push({ f, w, k }); }
      if (hits.length >= 2) what = [...new Set(hits.map(h => FAMILIES[h.f].label))].join(' / ') + ' (its menu names ' + hits.slice(0, 4).map(h => '"' + h.w + '"').join(', ') + ')';
    }
    return what ? 'its own site menu sells ' + what + ' and the page asks visitors to "' + cta.replace(/\s+/g, ' ').trim() + '"' : '';
  };
  // o: { title, url, site_text, page_html, topics, services, domain } -> '' or the reason it is a competing provider of your category
  const providerOf = (o) => {
    const c = o || {}, fams = families(c); if (!fams.length) return '';
    if (c.domain && NOT_RIVAL_HOST(c.domain, c)) return '';   // a platform, an official body, a news site, a directory or a consultancy is never a provider of your category
    const title = S(c.title);
    // a question ("Which e-invoicing provider are you using?" on a forum) asks about providers; it does not claim to be one
    // CR26-R (section 209): "Best AI Development Company in Abu Dhabi - Tomsher Technologies" is a provider's own SEO title (ONE company, the
    // writer's), not a roundup or a question: a singular provider noun after "best" / "top" / "#1" is a claim
    const bestSelf = SINGULAR_BEST.test(title);
    const question = /\?\s*$/.test(title) || (!bestSelf && /^(which|what|who|how|where|why|is|are|do|does|can|should|best)\b/i.test(title));
    const roundT = ROUNDUP.test(title) && !bestSelf;
    if (title && !roundT && !question) { const t = claims(title, fams, true); if (t.length) return 'its page title says it sells ' + t[0].label + ' ("' + title.slice(0, 90) + '")'; }
    if (!roundT && !question) { const sf = storefront(c, fams); if (sf) return sf; }   // C-8 leftover: the page's own menu + a sales call to action
    // CR26-R: an address that asks or guides ("how-to-choose-an-ai-automation-partner") is a buyer's article, not a provider's own page
    const slug = slugWords(c.url); if (slug && !ROUNDUP.test(slug) && !QSLUG.test(slug)) { const t = claims(slug, fams); if (t.length) return 'its page address says it sells ' + t[0].label + ' (' + S(c.url).replace(/^https?:\/\/(www\.)?/i, '').slice(0, 90) + ')'; }
    const site = S(c.site_text).slice(0, 60000); if (site.length < 200) return '';
    // its own about / contact pages: two different phrases presenting it as a provider of your category
    const seen = new Map();
    for (const f of fams) for (const w of FAMILIES[f].words) { const re = new RegExp(reOf(f, w).source, 'gi');
      for (const m of site.matchAll(re)) { if (f === 'it' && site.slice(m.index, m.index + 2) !== 'IT') continue; const ph = m[0].replace(/\s+/g, ' ').trim().toLowerCase(); if (!seen.has(ph)) seen.set(ph, FAMILIES[f].label); if (seen.size >= 6) break; } }
    if (seen.size < 2) return '';
    const ph = [...seen.keys()].slice(0, 2);
    return 'its own site presents it as a provider of ' + [...new Set(seen.values())].slice(0, 2).join(' / ') + ' ("' + ph.join('", "') + '")';
  };
  // the one rival set. Each input is a list of domains or {domain, why}; `kind` says whether it is a business rival or a SERP-only one.
  const set = (o) => {
    const c = o || {}, own = reg(c.own), m = new Map();
    const add = (d, kind, why) => { const x = reg(d && typeof d === 'object' ? (d.domain || d.host) : d); if (!x || !/\./.test(x) || x === own) return;
      const old = m.get(x); if (old && old.kind === 'business') return; m.set(x, { domain: x, kind, why: S(why || (d && d.why)) }); };
    for (const d of (c.declared || [])) add(d, 'business', 'a competitor you declared');
    // CR17-F: a directory, a platform, a software maker, an authority or the platform you build on is never a rival, however it was met
    const biz = (d) => !nonCompetitor(d && typeof d === 'object' ? (d.domain || d.host) : d, c);
    for (const d of (c.ai || [])) if (biz(d)) add(d, 'business', 'a business AI recommends instead of you');
    for (const d of (c.serp || [])) if (biz(d)) add(d, 'serp', 'a site that outranks you for one of your own keywords');
    const of = (h) => m.get(reg(h)) || null;
    return { of, has: (h) => !!of(h), business: (h) => { const e = of(h); return !!e && e.kind === 'business'; }, size: m.size, entries: () => [...m.values()] };
  };
  // the businesses AI recommends instead of the site, as the AI Visibility Tracker last stored them: its latest seo_ai_visibility row
  // (rival_sources_json: the cited rivals, vendors and every named business; competitors_json: the share-of-voice rows) and the Answer
  // Analyst's learned names (seo_cache `ai_brands:<site>`). Official bodies, platforms, news sites, directories and consultancies are never
  // "rivals" (they keep their own kind); neither is the site itself.
  const NOT_RIVAL = /\.gov(\.[a-z]{2})?$|(^|\.)u\.ae$|\.int$|\.edu(\.[a-z]{2})?$|(^|\.)(youtube|linkedin|facebook|instagram|x|twitter|tiktok|reddit|quora|wikipedia|medium|github|google|bing|apple|amazon)\.[a-z.]+$|(^|\.)(gulfnews|khaleejtimes|thenationalnews|zawya|arabianbusiness|gulfbusiness|reuters|bloomberg|forbes|cnbc|bbc|ft|wsj|techcrunch|entrepreneur|economist|businessinsider|thenational|arabnews)\.[a-z.]+$|(^|\.)(g2|capterra|clutch|trustpilot|goodfirms|getapp|softwareadvice|crunchbase|yelp)\.[a-z.]+$|(^|\.)(deloitte|pwc|kpmg|ey|gartner|forrester|mckinsey|accenture|statista|bcg|bain|idc)\.[a-z.]+$/i;
  const parseJ = (v, d) => { if (v && typeof v === 'object') return v; try { return JSON.parse(S(v) || ''); } catch (e) { return d; } };
  const aiRivals = (o) => {
    const c = o || {}, sid = S(c.site_id), own = reg(c.own), out = new Map();
    const add = (d, why) => { const x = reg(d); if (!x || !/\./.test(x) || x === own || NOT_RIVAL.test(x) || nonCompetitor(x, c) || out.has(x)) return; out.set(x, { domain: x, why }); };   // CR17-F: CMP.role, with the client's services and its not-a-competitor list
    const rows = (c.vis_rows || []).filter(r => r && S(r.site_id) === sid && S(r.checked_at)).sort((a, b) => S(b.checked_at).localeCompare(S(a.checked_at)));
    const v = rows[0];
    if (v) {
      for (const r of (parseJ(v.rival_sources_json, []) || [])) add(r && (r.domain || r), r && r.kind === 'vendor' ? 'sells what you sell: ' + S(r.why) : 'a business AI recommends instead of you');
      for (const r of (parseJ(v.competitors_json, []) || [])) add(r && r.domain, 'a business AI recommends instead of you (' + (Number(r && r.mentions) || 0) + ' answers)');
    }
    const cache = (c.cache_rows || []).find(r => r && S(r.key) === 'ai_brands:' + sid);
    const names = cache ? parseJ(cache.value, {}) : {};
    for (const [nm, d] of Object.entries(names || {})) add(d, 'a business AI recommends instead of you (named "' + S(nm).slice(0, 40) + '")');
    return [...out.values()];
  };
  // C-10: a national news publisher of the market is in the market whatever its domain ending (gulfnews.com is a UAE paper; the link gap
  // refused it as "neither its name, its page nor its country ties it to dynamics 365 partner uae")
  const MARKET_MEDIA = { AE: /(^|\.)(gulfnews|khaleejtimes|thenationalnews|thenational|zawya|arabianbusiness|gulfbusiness|emirates247|wam|albayan|alkhaleej|emaratalyoum|timeoutdubai|whatson|constructionweekonline|itp|tahawultech|gulfmagazine|edgemiddleeast)\.[a-z.]+$/i,
    SA: /(^|\.)(arabnews|saudigazette|argaam|okaz|aleqt|spa)\.[a-z.]+$/i, QA: /(^|\.)(gulf-times|thepeninsulaqatar|qna|alraya)\.[a-z.]+$/i,
    GB: /(^|\.)(bbc|theguardian|telegraph|thetimes|ft|independent|cityam)\.[a-z.]+$/i, IN: /(^|\.)(timesofindia|economictimes|livemint|thehindu|business-standard|moneycontrol)\.[a-z.]+$/i };
  const marketMedia = (d, iso) => { const re = MARKET_MEDIA[S(iso).toUpperCase()]; return !!re && re.test(norm(d)); };
  // CR17-F (2026-11-17, client report C5, section 196): a link prospect found through an AI question keeps that question's topic after the panel
  // retired it (AI-FOCUS retired devaicon's 12 Open edX questions on 2026-10-27; 25 of its 54 prospects still came from them). RV.retiredSource
  // (prospect, prompts) -> the retired question it came from, or null: its question (the quoted text of `detail`, "for \"...\"") or its topics
  // ("about a, b") match stored questions, and every one of them is retired. A prospect already pitched, replied or won is never retired.
  const PITCHED = /^(contacted|replied|won|sent|followup|follow_up|in_progress|approved|scheduled)$/;
  const retiredSource = (pr, prompts) => {
    const r = pr || {}; if (S(r.retired_at) || PITCHED.test(S(r.status).toLowerCase()) || S(r.contacted_at)) return null;
    const lo = (x) => S(x).toLowerCase().replace(/\s+/g, ' ').trim();
    const det = S(r.detail); const q = lo((det.match(/for "([^"]{12,})"/) || [])[1] || '');
    const about = lo((det.match(/\babout ([^—"]+?)(?: — |$)/) || [])[1] || '').split(/\s*,\s*/).filter(x => x.length >= 3);
    const mine = (prompts || []).filter(x => x && S(x.site_id) === S(r.site_id) && S(x.prompt));
    const hits = mine.filter(x => (q && lo(x.prompt).startsWith(q.replace(/\s*$/, ''))) || (about.length && about.some(t => t === lo(x.keyword) || t === lo(x.topic))));
    if (!hits.length || hits.some(x => S(x.status || 'active') !== 'retired')) return null;
    return hits.sort((a, b) => S(b.retired_at).localeCompare(S(a.retired_at)))[0];
  };
  return { set, providerOf, storefront, menuOf, families, reg, aiRivals, marketMedia, ROUNDUP, FAMILIES, NOT_RIVAL, nonCompetitor, retiredSource };
})();
const OK = (() => {
  const STOP = new Set('a an and are as at be but by for from has have how i in into is it its of on or our that the their this to was what when where which who why will with you your best top guide vs new more most about all can do does get here how'.split(' '));
  const words = (s) => String(s || '').toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w));
  const stem = (w) => w.length > 5 ? w.replace(/(ingly|ings|ing|ments|ment|ations|ation|ions|ion|ies|ers|er|ed|es|s|e)$/, '') : w;   // invoice / invoices / invoicing → invoic (S30: a 5-letter prefix matched consultancy ~ consumer)
  // shared distinctive words, weighted by how rare each word is among the site's own pages (a site's topic words appear everywhere: IDF)
  function fit(a, b, df, nDocs) {
    const A = new Set(words(a).map(stem)), B = new Set(words(b).map(stem)); if (!A.size || !B.size) return 0;
    let num = 0, den = 0; const w = (t) => Math.log(1 + (nDocs || 1) / (1 + ((df && df.get(t)) || 0)));
    for (const t of B) { den += w(t); if (A.has(t)) num += w(t); }
    return den ? Math.round(100 * num / den) / 100 : 0;
  }
  // contacts on a page: who to write to, best first (a named person or the author on their own domain, then editorial, then general)
  const ROLE = { editorial: /^(editor|editors|editorial|news|newsroom|press|media|pr|content|stories|tips|submissions?|contribute|features)@/, general: /^(info|hello|hi|contact|team|office|enquir(y|ies)|inquir(y|ies)|admin|marketing|partnerships?|partner|sales|business|support|help)@/ };
  const BAD = /^(no-?reply|donotreply|privacy|abuse|postmaster|webmaster|dpo|legal|gdpr|unsubscribe|jobs|careers|hr|recruit(ing|ment)?|billing|invoices?|accounts?payable|security|noc)@/;
  const kindOf = (e) => ROLE.editorial.test(e) ? 'editorial' : ROLE.general.test(e) ? 'general' : /^[a-z]+([._-][a-z]+)?@/.test(e) ? 'person' : 'other';
  function contactsIn(html, domain, url) {
    const out = []; const seen = new Set(); const add = (e, w, src) => { const x = String(e || '').toLowerCase().trim(); if (seen.has(x) || BAD.test(x)) return; seen.add(x); out.push({ email: x, kind: kindOf(x), own: LK.sameSite(x.split('@')[1], domain), w, source_url: src }); };
    for (const e of LK.emailsIn(html, domain)) add(e, 1, url);
    return out; }
  // only addresses on the prospect's own domain: a page often lists other companies' addresses (live 2026-10-11: an address on a provider's
  // own site was stored as the Ministry of Finance's contact, because the Ministry's provider list names that provider)
  const rankContacts = (list) => uniqContacts([...list].filter(c => c.own).sort((a, b) => (b.own - a.own) || ({ person: 3, editorial: 2, general: 1, other: 0 }[b.kind] - { person: 3, editorial: 2, general: 1, other: 0 }[a.kind]) || (b.w - a.w))).slice(0, 3);   // TR28-G L22: one contact per address
  // the author's page and the contact form of a prospect page
  function authorUrl(html, base) {
    const h = String(html || ''); let u = '';
    const rel = h.match(/<a\b[^>]*\brel\s*=\s*["'][^"']*\bauthor\b[^"']*["'][^>]*>/i); if (rel) u = LK.attr(rel[0], 'href') || '';
    if (!u) { const m = h.match(/"author"\s*:\s*(?:\[\s*)?\{[^{}]*?"url"\s*:\s*"([^"]+)"/i); if (m) u = m[1]; }
    if (!u) { const m = h.match(/<a\b[^>]*href\s*=\s*["']([^"']*\/(?:author|authors|writer|team|people|profile)\/[^"'#?]+)["']/i); if (m) u = m[1]; }
    if (!u) return ''; if (/^\/\//.test(u)) u = 'https:' + u; else if (/^\//.test(u)) u = String(base || '').replace(/^(https?:\/\/[^\/]+).*$/i, '$1') + u;
    return /^https?:\/\//i.test(u) ? u.slice(0, 300) : ''; }
  const OFF_TOPIC = 0.25;   // gap / competitor / resource / broken prospects below this topic match are not pitched (live 2026-10-11: Navan, Stripe, WEF from the Common Crawl gap)
  const contactForm = (html, url) => /<form\b[\s\S]{0,4000}?<textarea\b/i.test(String(html || '')) && /contact|enquir|inquir|get-in-touch|reach|write-for-us|contribute/i.test(String(url || '')) ? url : '';
  // signs a site sells links or is a link farm (Google: "sites used for the purpose of passing outgoing links"; research 2026-10-10)
  function sellSignals(html, facts, o) {
    const t = LK.text(html).toLowerCase().slice(0, 60000); const r = [];
    if (/(sponsored|guest) post[^.]{0,80}(\$|usd|eur|£|price|pricing|rate card|fee)|(\$|usd)\s?\d+[^.]{0,40}(per|a) (post|article|link)|dofollow (link|backlink)s? (guaranteed|included)|buy (a )?(guest post|backlink)|link insertion/.test(t)) r.push('sells posts or links');
    // LIVE1 (2026-11-07): read without the choices of a form's drop-down (<select>): code-brew.ae, a software firm, was refused as gambling
    // because its quote form's "Industry" list offers "Fantasy & Betting"; the options a form offers are not what the page is about
    const tg = /<select\b/i.test(String(html || '')) ? LK.text(String(html).replace(/<select\b[\s\S]*?<\/select>/gi, ' ')).toLowerCase().slice(0, 60000) : t;
    if (/\b(casino|betting|sportsbook|cbd oil|essay writing|payday loan|escort|replica watches)\b/.test(tg)) r.push('gambling / CBD / essay-mill topics');
    if (facts && facts.outbound_domains > 150) r.push(facts.outbound_domains + ' different sites linked from one page');
    if (/(write for us|guest post|sponsored post|contribute)[^.]{0,150}(\$\s?\d|usd\s?\d|€\s?\d|£\s?\d|\bfee\b|\bpaid\b|\bpricing\b)|(\$\s?\d+|\bfee\b)[^.]{0,80}(guest post|sponsored post|write for us)/.test(t)) r.push('paid guest posts');   // a price next to the offer (S30: "with prices and setup time" on an ordinary list page)
    const pay = paysToList(html, o); if (pay && !r.length) r.push(pay);   // BL-B: a list that charges companies to be on it (Google's link-spam policy)
    return r; }
  // BL-B (2026-12-10, orchestrator: dubaitop10.ae passed every draft check, but such "top 10" sites charge to list a company): a list page
  // that charges for inclusion is a paid link. Signals, any one: a paid / featured listing offered for money; "get listed" / "list your
  // company" next to a price (AED, USD, $, per year, /month); a link from the list page to its "get listed" / "list your company" / listing
  // pricing page (never a bare "get listed": the big directories list for free); an "advertise" or "pricing" link only when the site itself is a list site (its name says top / best / list / directory),
  // because ordinary news sites carry "Advertise with us" in every footer. Only list pages are judged (a news story or a blog post is not).
  const LIST_SITE_RE = /(top|best)\d|\d(best|top)|^(top|best)[a-z]|(directory|directories|listings?|rankings?|toplist)/;
  const OFFER_RE = /\b(get (?:your (?:company|business|firm|agency) )?listed|list your (?:company|business|firm|agency|brand)|add your (?:company|business|firm|agency|listing)|submit your (?:company|business|firm|agency|listing)|featured (?:listing|spot|placement)|claim (?:a|your) (?:featured |top )?(?:spot|position))\b/i;
  const PRICE_RE = /(\$|usd|aed|€|£|pkr|sar|eur)\s?\d|\d[\d,.]*\s?(aed|usd|dirhams?|pkr|sar|eur)\b|\bper (year|month|annum)\b|\/\s?(year|yr|month|mo)\b|\b(annual|yearly|monthly) (fee|plan|package)\b/i;
  function paysToList(html, o) {
    const h = String(html || ''); if (!h) return '';
    const x = o || {}; const title = String(x.title || (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim(); const url = String(x.url || '');
    const t = LK.text(h).slice(0, 60000);
    const why = 'sells posts or links: a list that charges companies to be on it (a paid link breaks Google\'s rules)';
    const listed = isRoundup({ title, url }) || /\b(top|best)\s+\d+\b|\b\d+\s+(best|top)\b/i.test(title);
    if (!listed) return '';
    if (PAID_LISTING_RE.test(t)) return why;
    for (const m of t.matchAll(new RegExp(OFFER_RE.source, 'gi'))) { const win = t.slice(Math.max(0, m.index - 140), m.index + m[0].length + 140); if (PRICE_RE.test(win)) return why; }
    const dom = String(x.domain || ((url.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '')).toLowerCase().replace(/^www\./, '');
    const listSite = LIST_SITE_RE.test(dom.split('.')[0] || '');
    for (const a of h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = ((a[1].match(/\bhref\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '').toLowerCase(); const txt = LK.text(a[2]).toLowerCase().trim();
      if (/(featured-?listing|listing-?(pricing|plans?|packages?|fees?)|(pricing|plans?|packages?)-?(for-?)?listing)/.test(href) || /\b(featured listing|listing (plans?|packages?|pricing|fees?))\b/.test(txt)) return why;   // a free "get listed" link alone is not paid (Clutch, G2)
      if (listSite && (/\/(advertise|advertising|advertise-with-us|pricing|plans|packages|sponsor(ship)?)(\/|$|\?|#|\.html?)/.test(href) || /^(advertise( with us)?|pricing|our packages|sponsorship)$/.test(txt))) return why;
    }
    return ''; }
  // the recipient's country from the top-level domain (else the site's own market) — for the consent rules the app applies
  const CC = { de: 'DE', at: 'AT', ch: 'CH', fr: 'FR', uk: 'GB', ie: 'IE', es: 'ES', it: 'IT', nl: 'NL', be: 'BE', se: 'SE', no: 'NO', dk: 'DK', fi: 'FI', pl: 'PL', pt: 'PT', cz: 'CZ', gr: 'GR', ro: 'RO', hu: 'HU',
    ae: 'AE', sa: 'SA', qa: 'QA', kw: 'KW', bh: 'BH', om: 'OM', eg: 'EG', jo: 'JO', in: 'IN', pk: 'PK', sg: 'SG', my: 'MY', au: 'AU', nz: 'NZ', ca: 'CA', us: 'US', za: 'ZA', ng: 'NG', ke: 'KE', br: 'BR', mx: 'MX', jp: 'JP', cn: 'CN', tr: 'TR' };
  const countryOf = (domain) => { const d = String(domain || '').toLowerCase(); const m = d.match(/\.([a-z]{2})$/); return m && CC[m[1]] ? CC[m[1]] : ''; };
  // our page to point to and the link text to ask for (LINK_BUILDER_SPEC.md §5). pages: [{ url, title, keyword, kind, page_type, position,
  // rds, kw_share, pitched }] (kind: home | hub | guide | answer | article | case | money); p: the prospect { type, text, dead_text, to_url }
  const HOME_TYPES = new Set(['mention', 'list', 'listing', 'press', 'digest', 'podcast', 'ai_list']);   // L5: an answer in the press and a guest appearance name the business, so they point at the homepage
  // CR17-E (client report 2026-11-17, C4; build section 195): the link text is REAL text, never a kind. Live every card read "Link text: Your
  // brand name" (a label for the kind `brand`) although "Devaicon" was on file. Brand = the business name; title = our page's own title
  // without the brand suffixes ("Open edX Services | Devaicon" -> "Open edX Services"); url = the bare address. Never a search keyword.
  const normName = (s) => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9&]+/g, '');
  function stripBrand(title, brand, domain) {
    const segs = LK.ent(title).replace(/\s+/g, ' ').trim().split(/\s+[|–—-]\s+|\s*\|\s*/).map(x => x.trim()).filter(Boolean);
    const b = normName(brand), lab = normName(String(domain || '').replace(/^www\./, '').split('.')[0]);
    const keep = segs.filter(x => { const n = normName(x); return n && n !== b && n !== lab && n !== normName(domain); });
    return (keep[0] || '').slice(0, 90);
  }
  const bareUrl = (u) => String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  // -> { kind: brand | title | url | as before, text }: the text an editor would write anyway (Google's link spam policy names optimised
  // anchor text in requested links); with no title on record the brand stands in, with no brand on file the bare address does
  function anchorText(kind, page, brand, domain) {
    const k = String(kind || 'brand');
    if (k === 'as before') return { kind: k, text: '' };
    if (k === 'url') return { kind: 'url', text: bareUrl((page && page.url) || '') || bareUrl(domain) };
    if (k === 'title') { const t = stripBrand(page && page.title, brand, domain); if (t) return { kind: 'title', text: t }; }
    const b = String(brand || '').trim();
    return b && normName(b) !== normName(domain) ? { kind: 'brand', text: b.slice(0, 80) } : { kind: 'url', text: bareUrl((page && page.url) || '') || bareUrl(domain) };
  }
  // an editorial "top / best X companies" article (an ai_source or list page) asks for the page that sells X; a directory profile, a mention
  // or a journalist answer names the business (the homepage)
  const EDITORIAL_LIST = /\b(top\s*\d+|top ten|best|leading|companies|firms|agencies|providers|vendors|alternatives?|vs\.?|versus|compar(?:e|ed|ison))\b/i;
  const NO_PAGE = 'no_matching_page';
  // a page of ours aimed at ANOTHER market than their page (a Pakistan list pitched our UAE page): half the score
  const PLACES = /\b(uae|u\.a\.e|dubai|abu dhabi|sharjah|emirates|pakistan|lahore|karachi|islamabad|saudi|ksa|riyadh|jeddah|qatar|doha|kuwait|bahrain|oman|egypt|cairo|india|uk|london|usa|canada|australia|singapore|gcc)\b/gi;
  const placesOf = (t) => new Set((String(t || '').toLowerCase().match(PLACES) || []).map(x => x.replace(/\./g, '')));
  const otherMarket = (probe, x) => { const a = placesOf(probe), b = placesOf([x.title, String(x.url || '').replace(/[\/_.-]+/g, ' ')].join(' ')); return a.size > 0 && b.size > 0 && ![...b].some(w => a.has(w)); };
  function pickTarget(p, pages, df, nDocs, home, brand, domain) {
    const done = (r) => { const pg = r.url ? (pages.find(x => x.url === r.url) || { url: r.url, title: r.title || '' }) : null; const a = r.url ? anchorText(r.anchor, pg, brand, domain || '') : { kind: '', text: '' }; return { ...r, anchor: a.kind || r.anchor, anchor_text: a.text }; };
    if (p.type === 'lost' && p.to_url) return done({ url: p.to_url, reason: 'the page it used to link to', anchor: 'as before', fit: 1 });
    const inner = (pages || []).filter(x => x.url && x.kind !== 'home');
    const fitOf = (probe, x) => fit(probe, [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' '), df, nDocs);   // the URL's words too: titles come from Search Console queries (live 2026-10-11)
    if ((p.type === 'list' || p.type === 'ai_list') && EDITORIAL_LIST.test(String(p.text || ''))) {
      const best = inner.filter(x => (x.kind === 'money' || x.kind === 'service') && !otherMarket(p.text, x)).map(x => ({ x, f: fitOf(p.text, x) })).filter(s => s.f >= 0.4).sort((a, b) => b.f - a.f)[0];
      if (best) return done({ url: best.x.url, reason: 'their article lists providers of what this page sells (topic match ' + Math.round(best.f * 100) + '%)', anchor: 'brand', fit: best.f, title: best.x.title });
    }
    if (HOME_TYPES.has(p.type)) return done({ url: home, reason: p.type === 'list' || p.type === 'ai_list' ? 'lists link to the homepage' : 'a mention or a listing names the business: the homepage', anchor: 'brand', fit: 1 });
    const probe = p.type === 'broken' ? (p.dead_text || p.text) : ['gap', 'comp_new'].includes(p.type) ? p.text + ' ' + (p.topics || '') : p.text;   // they link to competitors for OUR topics: aim at our page on them
    const scored = inner.map(x => {
      const f = fit(probe, [x.title, x.keyword, String(x.url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/[\/_.-]+/g, ' ')].join(' '), df, nDocs);   // the URL's words too: titles come from Search Console queries (live 2026-10-11)
      const pos = Number(x.position) || 0; const band = pos >= 4 && pos <= 15 ? 1 : pos >= 16 && pos <= 30 ? 0.6 : pos >= 1 && pos <= 3 ? 0.3 : 0.4;
      const rds = Number(x.rds) || 0; const need = rds === 0 ? 1 : rds <= 5 ? 0.9 : rds <= 20 ? 0.7 : 0.5;
      const type = x.kind === 'money' ? 0.6 : 1;   // publishers link to guides; the guide links on to the service page
      const paced = (Number(x.pitched) || 0) >= (rds < 20 ? 4 : Math.max(4, Math.round(rds * 0.2)));
      return { x, f, score: paced ? 0 : f * band * need * type * (otherMarket(probe, x) ? 0.5 : 1), band, pos, rds, paced };
    }).filter(s => s.f >= 0.2 && s.score > 0).sort((a, b) => b.score - a.score);
    if (!scored.length) {
      // CR17-E: no silent homepage. Live 7 of devaicon's 20 open pitches went to the homepage "because no page matched" (an "Open edX vs
      // Moodle" article while /capabilities/open-edx-services exists). The homepage stays only when it really is about their topic.
      const hp = (pages || []).find(x => x.kind === 'home') || { url: home, title: '' };
      const hf = fit(probe, [hp.title, brand, ...(pages || []).filter(x => x.kind === 'home').map(x => x.keyword)].join(' '), df, nDocs);
      if (hf >= 0.4) return done({ url: home, reason: 'your homepage is about their topic (topic match ' + Math.round(hf * 100) + '%)', anchor: 'brand', fit: hf });
      const topic = topicPhrase(probe);   // TR28-G M34: words, never an address
      return { url: '', hold: NO_PAGE, reason: 'no page of yours covers their topic' + (topic ? ' ("' + topic + '")' : '') + ': publish one first, then this pitch can go out', anchor: '', anchor_text: '', fit: 0 };
    }
    const s = scored[0]; const why = [s.pos >= 4 && s.pos <= 15 ? 'ranks #' + s.pos + ' (close to the top)' : s.pos ? 'ranks #' + s.pos : 'not ranking yet', s.rds ? s.rds + ' linking sites' : 'no links yet', 'topic match ' + Math.round(s.f * 100) + '%'];
    return done({ url: s.x.url, reason: why.join(' · '), anchor: (Number(s.x.kw_share) || 0) > 0.15 ? 'brand' : 'title', fit: s.f, title: s.x.title });
  }
  // government sites list providers through accreditation or an application, never through a pitch (the listings checklist covers them).
  // CR17-E (195): the fit gate's own government list (v5/code/_fit_gate.js fitGovHost; build section 195 asserts these four patterns are
  // the fit gate's, character for character). This kit had a shorter rule of its own, so u.ae (the UAE government portal) was a pitch.
  const GOV_RE = [/(^|\.)gov(\.[a-z]{2,3})?$/, /(^|\.)(gouv|gob|go|gv)\.[a-z]{2}$/, /(^|\.)mil(\.[a-z]{2})?$/, /(^|\.)(u\.ae|government\.ae|dubai\.ae|abudhabi\.ae|sharjah\.ae|ajman\.ae|rak\.ae|tax\.gov\.ae|europa\.eu)$/];
  const isGov = (d) => { const h = String(d || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/[\/?#].*$/, '').replace(/:\d+$/, '').replace(/^(www|m|app|en|ar)\./, '');
    return GOV_RE.some(re => re.test(h)) || /(^|\.)govt(\.[a-z]{2})?$/.test(h)
      || (typeof CMP === 'object' && !!CMP && typeof CMP.regulator === 'function' && CMP.regulator(h)); };   // CR26-R (section 209): + the regulators (rulebook.centralbank.ae was `needs_contact`, score 100)
  // ---- who is never worth a pitch (D13, live 2026-10-11) ----
  // a mailbox provider, a generated contact / company database, a CDN or a statistics page: they turn up in link data as hosts, but there is
  // nobody there who could add a link (outlook.com and zoominfo.com were listed as broken-link prospects)
  const MAILHOST = /^(gmail\.com|googlemail\.com|outlook\.[a-z.]{2,6}|hotmail\.[a-z.]{2,6}|live\.[a-z.]{2,6}|msn\.com|yahoo\.[a-z.]{2,6}|ymail\.com|aol\.com|icloud\.com|me\.com|gmx\.[a-z.]{2,5}|web\.de|mail\.(com|ru)|email\.com|protonmail\.com|proton\.me|tutanota\.com|yandex\.[a-z.]{2,5}|fastmail\.com|rediffmail\.com|qq\.com|naver\.com|163\.com|office\.com|office365\.com|microsoftonline\.com|sharepoint\.com|mimecast\.com)$/i;
  const DATABROKER = /^(zoominfo\.[a-z.]+|apollo\.io|lusha\.com|rocketreach\.co|signalhire\.com|leadiq\.com|cognism\.com|seamless\.ai|hunter\.io|snov\.io|clearbit\.com|uplead\.com|datanyze\.com|contactout\.com|anymailfinder\.com|skrapp\.io|getprospect\.com|kaspr\.io|lead411\.com|slintel\.com|6sense\.com|owler\.com|dnb\.com|bizapedia\.com|opencorporates\.com|zaubacorp\.com|tofler\.in|signal\.ai)$/i;
  function badHost(domain) {
    const d = String(domain || '').toLowerCase().trim().replace(/^www\./, '');
    if (!d || !/\./.test(d)) return '';
    if (MAILHOST.test(d)) return 'a mailbox provider (' + d + '), not a website whose editor could add a link';
    if (DATABROKER.test(d)) return 'a contact / company database (' + d + '): its pages are generated, nobody there edits them';
    if (LK.isInfra(d)) return 'infrastructure (' + d + ': a CDN, a hosting platform or a link shortener), not a site to write to';
    if (LK.isScraper(d)) return 'an automatically generated statistics page (' + d + '), not a site to write to';
    if (LK.jobPage(d, '')) return 'a job board (' + d + '): its pages are job listings, nobody there adds a link';   // CR17-E: bebee.com was drafted a pitch
    if (LK.linkDump(d)) return 'a social-bookmarking or link-submission site (' + d + '): anyone can post a link there, a pitch earns nothing';   // LG-FX M1: the one link-dump rule
    return '';
  }
  // a bare homepage is no place for a link to add: only a listing, a list, a mention or a journalist request is pitched on the front page
  const HOME_OK = new Set(['mention', 'list', 'listing', 'ai_list', 'press', 'digest', 'podcast', 'lost', 'reclaim']);   // L5: a show's front page is where its contact and its guest invitation live
  const isHomeUrl = (u) => /^https?:\/\/[^\/?#]+\/?([?#]|$)/i.test(String(u || ''));
  const homepageOnly = (type, url) => (isHomeUrl(url) && !HOME_OK.has(String(type || '')))
    ? 'only their homepage was found: a front page has no section a link could be added to (find the page on your topic first)' : '';
  // "accredited / pre-approved / certified provider" lists: a business gets on them by applying with the accreditation, never by a pitch —
  // and asking to be added without it claims something we cannot stand behind (live 2026-10-11: two ASP lists were asked to add Tech&)
  const ACCRED_RE = /\b(accredited|accreditation|pre-?approved|approved|certified|licen[cs]ed|authori[sz]ed|registered)\b[^.\n]{0,40}\b(service providers?|providers?|asps?|partners?|vendors?|suppliers?|list|lists|directory|register|registry)\b|\b(service providers?|providers?|asps?|partners?|vendors?)\b[^.\n]{0,25}\b(accredited|pre-?approved|approved|certified|licen[cs]ed)\b/i;
  const accreditedList = (text) => ACCRED_RE.test(String(text || ''));
  // the facts on file say the business itself holds an accreditation ("none" / "not accredited" / "applying" do not)
  const accredited = (fact) => { const f = String(fact || '').trim(); if (!f) return false;
    if (/^(no\b|none|not\b|non-|never|pending|in progress|planned|applying|applied|n\/?a|unknown|tbc|tbd)/i.test(f)) return false;
    return /accredit|certif|licen|authoris|authoriz|approved|peppol|iso ?\d|registered|member/i.test(f); };
  // a prospect that sells what we sell: a declared competitor, or their own page offering our services with the signals of a vendor selling
  // them. A publisher writing about our topic has the words but not the signals; a list that leaves us out, a mention or a journalist
  // request is still pitched when the publisher also sells something (the ask there is "add us", not "link to us").
  const VENDOR_RE = /(book|schedule|request)(?: a| your)? (?:demo|call|consultation)|free trial|start (?:for )?free|talk to (?:sales|an expert|our advisor)|our (?:software|platform|product|products|solution|solutions|services|suite)|request (?:a )?quote|why choose us|our (?:clients|customers) (?:include|trust)|pricing plans?|per user ?\/ ?month|we (?:provide|offer|deliver|implement|build) /gi;
  const SELL_EXEMPT = new Set(['list', 'listing', 'ai_list', 'mention', 'press', 'digest', 'podcast', 'lost', 'reclaim']);   // L5: a journalist request and a podcast that takes guests are asked "will you cover us", not "link to us" — the declared-competitor check above still runs
  const THEIRS_RE = /\b(solutions?|services?|software|platform|suite|provider|providers|consultan\w+|implementation|company)\b/i;
  // R4 (2026-10-13, re-rating): the gate only read the prospect's page, so a competitor's *guide* passed. Live, flick.network was a `ready`
  // resource prospect with a drafted sequence while the same run's Rank Tracker had just found it at #1 for the ladder head "e invoicing in
  // uae", and basware.com (an AP / e-invoicing vendor) reached `needs_contact`. The refusal now matches the prospect's REGISTRABLE domain
  // against the declared competitors (seo_monitors.competitors) and the SERP competitors the ladder / verdict measured, and says which it was.
  // A list page ("best X", a directory, a mention, a journalist request) stays pitchable even on a rival's domain: the ask there is "add us to
  // your list", which is legitimate; pitching their guide or resource page is not.
  const LIST_TYPES = new Set(['list', 'listing', 'ai_list', 'mention', 'press']);
  const domOf = (c) => String((c && typeof c === 'object' ? (c.domain || c.d || c.host) : c) || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, '').replace(/\.$/, '');
  // R21 (2026-10-14, the second re-rating): three prospects that sell exactly what the owner sells reached `ready`, two of them as drafted
  // pitches waiting for the owner. `ae.invoiceq.com` had been recorded ABOVE techand.ai for "peppol uae" on two days, yet `invoiceq.com`
  // was pitched for a brand link to the home page: the stored SERP host was matched as it stands, so a rival on a SUBDOMAIN was a
  // different site. Every host on both sides is now reduced to its registrable domain before it is matched (the host the rank check
  // really saw is quoted in the reason), and a prospect whose own page sells our service is refused on that evidence alone - whether or
  // not it is on the declared list and whether or not the rank checks happened to see it.
  const rivalEntry = (c, label) => {
    const x = domOf(c); if (!x) return null;
    const o = (c && typeof c === 'object') ? c : {};
    const pos = Number(o.position || o.p) || 0; const kw = String(o.keyword || '').slice(0, 60);
    const reg = LK.regDomain(x) || x;
    const seen = String(o.host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '') || x;   // the host the rank check really showed
    const where = ((seen !== reg ? seen + ' ranks ' : '') + (pos ? '#' + pos : '') + (kw ? ' for "' + kw + '"' : '')).trim();
    return { domain: reg, host: seen, why: label + ((pos || seen !== reg) ? ' (' + where + ')' : '') };
  };
  // C-2 / C-8 (re-rating 2026-10-17): the one rival set (RV, v5/code/_rivals.js) - a declared competitor or a business AI recommends
  // instead of you (`ai_rivals`: the Answer Analyst's aliases and the stored AI-visibility rivals) is a BUSINESS rival; a site that only
  // outranks you is a SERP rival. `kind` says which, because only a SERP rival's "best X" list stays pitchable.
  function rivalOf(o) {
    const d = String(o.domain || '').toLowerCase().replace(/^www\./, ''); const dr = LK.regDomain(d);
    // LIVE1 (2026-11-07): a social or professional network is never a competitor (linkedin.com, where any author posts, was refused as "a site
    // that outranks you" because a LinkedIn article ranked #3 for one of the client's keywords); what its pages say is judged by the other rules
    if (d && LK.domainKind(d) === 'social') return null;
    // CR17-F (2026-11-17, client report C5, section 196): only a COMPETITOR (CMP.role, the one classifier) is a rival. clutch.co, edx.org,
    // github.com, brandmentions.pk's agency list, openedx.org and Microsoft (for a Microsoft partner) outranked the client or were named by
    // AI, and were left out as "a competing site of yours". What they really are is said by competitorCheck below.
    if (d && !isRivalRole(o, d)) return null;
    const hit = (list, label, kind) => {
      for (const c of (list || [])) { const x = domOf(c); if (!x || !d) continue;
        if (LK.sameSite(d, x) || LK.sameSite(x, d) || (dr && dr === LK.regDomain(x))) { const e = rivalEntry(c, (c && typeof c === 'object' && c.why) || label); return e ? { ...e, kind } : null; }
      }
      return null;
    };
    return hit(o.competitors, 'a competitor of yours', 'business') || hit(o.ai_rivals, 'a business AI recommends instead of you', 'business')
      || hit(o.serp_rivals, 'a site that outranks you for one of your own keywords', 'serp');
  }
  // a rival's "best X" list is still fair game - but only when the page really IS such a list. A mention, a resource page or the rival's
  // own front page is not: "add us to your list" has somewhere to go, "link to our guide" has not.
  const ROUNDUP_RE = /\b(best|top\s*\d+|top ten|alternatives?|round-?up|shortlist|directory|listing|list of|compar(?:e|ed|ison)|vs)\b/i;
  const isRoundup = (o) => ROUNDUP_RE.test(String(o.title || '')) || ROUNDUP_RE.test(String(o.url || o.page_url || '').replace(/[\/_?.&=-]+/g, ' '))
    || (typeof CMP === 'object' && !!CMP && !!CMP.listPage && CMP.listPage(o.title, o.url || o.page_url));   // CR17-F: "AI / Automation Agencies in Pakistan", /agencies/...
  // ---- R86 (2026-10-16, re-rating defect C-10): the competitor test judged only the prospect PAGE. daxin-global.ae (whose own pages
  // sell Odoo, Dynamics 365, Business Central and e-invoicing in Dubai) and qzinfomatics.com ("Microsoft Dynamics 365 Partner in Dubai")
  // reached `ready` because their blog article named too few of the customer's 30 services to reach the 45% bar — a bar over a
  // 30-service list is the problem, not its value. The SITE is now judged too, on the pages the run already fetched for contacts
  // (about / contact / home): a business whose own pages offer at least SITE_MIN_SERVICES of our services — each service matched by
  // all of its words, single-word services left out because one word ("builder", "finance") proves nothing — with the signals of a
  // vendor selling them, in our market (the country named, or its domain ending), is a competing provider whatever its article is.
  const SITE_MIN_SERVICES = 2, SITE_MIN_SIGNALS = 2;
  const SITE_EXEMPT = new Set(['lost', 'reclaim', 'digest', 'podcast']);   // a lost link, a journalist request, a show: the ask is not "link to our page"
  const MARKET = { AE: ['uae', 'u\\.a\\.e', 'dubai', 'abu dhabi', 'sharjah', 'ajman', 'united arab emirates', 'emirates'], SA: ['ksa', 'saudi', 'riyadh', 'jeddah', 'dammam'], QA: ['qatar', 'doha'],
    KW: ['kuwait'], BH: ['bahrain', 'manama'], OM: ['oman', 'muscat'], EG: ['egypt', 'cairo'], GB: ['uk', 'united kingdom', 'london', 'england'], US: ['usa', 'united states'], IN: ['india'], PK: ['pakistan'],
    SG: ['singapore'], AU: ['australia'], CA: ['canada'], DE: ['germany', 'deutschland'] };
  const TLD_OF = Object.fromEntries(Object.entries(CC).map(([k, v]) => [v, k]));
  const marketRe = (o) => { const iso = String(o.country_iso || '').toUpperCase(); const words = [...(MARKET[iso] || []), ...(o.country ? [String(o.country).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')] : [])];
    return words.length ? new RegExp('(^|[^a-z])(' + words.join('|') + ')($|[^a-z])', 'i') : null; };
  function siteOffer(o) {
    const text = String(o.site_text || '').slice(0, 60000); if (text.length < 200) return null;
    const T = new Set(words(text).map(stem));
    const offered = []; const seen = new Set();
    for (const sv of (o.terms || [])) { const st = [...new Set(words(sv).map(stem))]; const key = st.slice().sort().join(' ');
      if (st.length < 2 || seen.has(key)) continue; seen.add(key); if (st.every(w => T.has(w))) offered.push(String(sv)); }
    const signals = [...new Set((text.match(VENDOR_RE) || []).map(x => x.toLowerCase().replace(/\s+/g, ' ').trim()))];
    const re = marketRe(o); const iso = String(o.country_iso || '').toUpperCase(); const d = String(o.domain || '').toLowerCase();
    const local = !re ? true : re.test(text) || (TLD_OF[iso] ? d.endsWith('.' + TLD_OF[iso]) : false);
    return { offered, signals, local, pages: (o.site_pages || []).slice(0, 3) };
  }
  // CR17-F: the one role of a prospect's site, with the client's own services (the platform it builds on) and choices
  const roleCtxOf = (o) => ({ services: [...(o.terms || []), ...(o.services || [])], topics: o.topics || [], declared: (o.competitors || []).map(domOf).filter(Boolean),
    not_competitors: o.not_competitors || [], principals: o.principals || [], url: o.url || o.page_url || '' });
  const roleOfSite = (o, d) => (typeof CMP === 'object' && CMP && CMP.role) ? CMP.role(d, roleCtxOf(o)) : null;
  const isRivalRole = (o, d) => { const r = roleOfSite(o, d); return !r || r.role === 'competitor'; };
  /** OK.competitorCheck(o) -> { code, role, reason }: why the competitor gate leaves a prospect out ('' when it does not). `code` is one of
   *  CMP.LEFT_OUT's keys (competitor, competitor_list, listing, your_platform, software), stored by the Link Builder as reason_code; `reason` is
   *  the sentence sellsSame always returned (a competitor's wording is unchanged). */
  function competitorCheck(o) {
    const type = String(o.type || '');
    const d = String(o.domain || '').toLowerCase().replace(/^www\./, '');
    const r = d ? roleOfSite(o, d) : null;
    const LO = (typeof CMP === 'object' && CMP && CMP.LEFT_OUT) || {};
    // a directory, the partner directory of the platform you build on, that platform's maker or a software maker: never "a competing site";
    // a list, a mention, a journalist request, a show or a lost link on them is still asked (the ask there is "add us" / "put it back")
    if (r && !SELL_EXEMPT.has(type)) {
      const pd = typeof CMP === 'object' && CMP.partnerDirectory && CMP.partnerDirectory(o.url || o.page_url || '');
      if (r.role === 'listing' || (pd && ['your_platform', 'software'].includes(r.role))) return { code: 'listing', role: r.role, reason: LO.listing || 'a directory: add yourself to it instead' };
      if (r.role === 'your_platform') return { code: 'your_platform', role: r.role, reason: LO.your_platform || 'the platform you work with, not a competitor' };
      if (r.role === 'software') return { code: 'software', role: r.role, reason: LO.software || 'a software maker, not a competitor' };
    }
    // a platform, a publisher, an authority or a site the client marked not a competitor: the other rules judge its page, never this one
    if (r && r.role !== 'competitor') return { code: '', role: r.role, reason: '' };
    const why = sellsSameBiz(o);
    return { code: why ? (/its own list ranks itself/.test(why) ? 'competitor_list' : 'competitor') : '', role: r ? r.role : '', reason: why };
  }
  function sellsSame(o) { return competitorCheck(o).reason; }
  function sellsSameBiz(o) {
    const type = String(o.type || '');
    const rival = rivalOf(o);
    // a SERP rival's "best X" list is fair game (a publisher that outranks you); a business rival's own list is not - it ranks itself first
    // and does not add a competitor (C-2: flick.network, named by AI instead of you, was pitched "ask the editor to add you to this list")
    if (rival && rival.kind === 'serp' && (LIST_TYPES.has(type) || type === 'ai_source') && isRoundup(o)) return '';
    if (rival) return 'a competing site of yours (' + rival.domain + '): ' + rival.why + (rival.kind === 'business' && isRoundup(o) ? ', and its own list ranks itself, not you' : ', and a competitor does not link to your page');
    const site = (SITE_EXEMPT.has(type) || (LIST_TYPES.has(type) && isRoundup(o))) ? null : siteOffer(o);
    if (site && site.offered.length >= SITE_MIN_SERVICES && site.signals.length >= SITE_MIN_SIGNALS && site.local)
      return 'a competing provider: their own site' + (site.pages.length ? ' (' + site.pages.join(', ') + ')' : '') + ' offers ' + site.offered.length + ' of your services ("'
        + site.offered.slice(0, 3).join('", "') + '"' + (site.offered.length > 3 ? ' …' : '') + ') with the signals of a vendor selling them ("' + site.signals.slice(0, 2).join('", "') + '")'
        + (o.country ? ' in ' + o.country : '');
    // C-8 (after the service-overlap evidence above, which names what their site offers): a site that sells your CATEGORY (ERP, e-invoicing, IT, AI, cloud) by its title, its address or its own about / contact text,
    // whatever product names it uses - erp-dubai.ae "ERPNext Implementation Partner", penieltech.com "Odoo Implementation"
    if (!SITE_EXEMPT.has(type) && typeof RV !== 'undefined') {
      const cat = RV.providerOf({ domain: o.domain, title: o.title, url: o.url || o.page_url, site_text: o.site_text, page_html: o.page_html, topics: o.topics, services: o.terms });   // C-8 leftover (F-L): page_html = the prospect page itself (its menu + sales buttons)
      if (cat) return 'a competing provider: ' + cat + (typeof CMP === 'object' && !!CMP && CMP.listPage(o.title, o.url || o.page_url) ? ', and its own list ranks itself, not you' : '');   // CR26-R: a provider's list of companies is its own list (rixdigi.com)
    }
    const terms = [...new Set((o.terms || []).flatMap(t => words(t).map(stem)))];
    if (terms.length < 2) return '';
    const title = String(o.title || ''); const text = String(o.text || '').slice(0, 30000);
    const T = new Set(words(title + ' ' + text).map(stem));
    const share = terms.filter(t => T.has(t)).length / terms.length;
    const signals = [...new Set((text.match(VENDOR_RE) || []).map(x => x.toLowerCase().replace(/\s+/g, ' ').trim()))];
    const theirs = THEIRS_RE.test(title) && words(title).map(stem).some(w => terms.includes(w));
    const topic = Number(o.fit) > 0 ? Number(o.fit) : 0;   // the topic match this run measured on their page, where it read one
    // their page sells our service: our words AND the signals of a vendor selling them, confirmed by the title or by that measured match
    // (deloitte.com at 54% and alaan.com at 65% were `ready` on 2026-10-14 with no title THEIRS_RE could read)
    if (!(signals.length >= 2 && share >= 0.45 && (theirs || topic >= 0.5))) return '';
    if (SELL_EXEMPT.has(type) && (!LIST_TYPES.has(type) || isRoundup(o))) return '';   // a roundup, a journalist request, a podcast, a lost link: the ask there is not "link to our guide"
    return 'a competing provider: their page sells what you sell (' + Math.round(share * 100) + '% of your service words'
      + (topic ? ', topic match ' + Math.round(topic * 100) + '%' : '') + ', "' + signals.slice(0, 2).join('", "') + '")';
  }
  // does a page name the business? Punctuation in a name ("Tech&") breaks \b, so every name is matched by its letter / digit runs with a
  // little punctuation allowed between them, and the domain counts as a name too.
  // P34-2 (live 2026-10-12): "Tech&" collapses to the four-letter run "tech", which matched the plain word "tech" on three unrelated
  // pages and claimed listings the site does not have — SaaSHub ("Tech Alternatives", 20x "tech", 0x "techand"), AlternativeTo and the
  // UAE Ministry of Finance accredited-provider list. A name decides that on its own only when it is distinctive: the domain, or letter /
  // digit runs of at least MIN_NAME_RUN characters. A shorter name is matched only with its own punctuation in place ("Tech&", "Tech &"),
  // never as the bare letters, so the stripped-ampersand form is never evidence on its own. (Entities are decoded by LK.text first.)
  const MIN_NAME_RUN = 5;
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function nameRe(n) {
    const s = String(n || '').trim(); const runs = s.toLowerCase().match(/[a-z0-9]+/g) || [];
    if (!runs.length) return null;
    const isDomain = runs.length >= 2 && /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(s);
    if (isDomain || runs.join('').length >= MIN_NAME_RUN) return new RegExp('(^|[^a-z0-9])' + runs.join('[^a-z0-9]{0,3}') + '($|[^a-z0-9])', 'i');
    if (!/[^a-z0-9\s]/i.test(s)) return null;   // four letters and nothing else: too common a word to claim anything by itself
    return new RegExp('(^|[^a-z0-9])' + s.toLowerCase().split(/\s+/).map(reEsc).join('\\s*'), 'i');
  }
  function namesUs(text, names) {
    const t = String(text || '');
    for (const n of (names || [])) { const re = nameRe(n); if (re && re.test(t)) return String(n); }
    return '';
  }
  // ---- the cold link gap: who is never pitched when all we know is the domain (P34-4, live 2026-10-12) ----
  // The full SEO report's "Link opportunities" told the owner to "reach out with a listing request, partnership or useful resource" to
  // mof.gov.ae (a ministry you join by accreditation), backlinkcheckers.space and buyhighda.space (sites whose business is selling
  // links). The Backlink Monitor refuses all three on the same data; this is the rule both of them use. The spam score is the link
  // index's own 0-100 (DataForSEO `backlinks_spam_score`).
  const SELLWORD = /(backlink|dofollow|link ?building|link ?farm|guest ?post|high ?da|seo ?link|buy ?link|authority ?link|link ?juice|link ?exchange|pbn)/i;
  function noPitch(domain, o) {
    const x = o || {}; const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    if (!d || !/\./.test(d)) return 'not a website';
    if (isGov(d)) return 'a government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)';
    const bad = badHost(d); if (bad) return bad;
    if (LK.isWire(d)) return 'a press-release wire (' + d + '): a link there is a paid release, not an editorial link';
    if (LK.isGambling(d)) return 'a gambling site (' + d + ')';
    const name = d.replace(/\.[a-z.]{2,}$/, '').replace(/[.-]+/g, ' ');
    if (SELLWORD.test(name)) return 'its own name offers links ("' + name.slice(0, 40) + '"): a site that sells links passes nothing on and risks a penalty';
    if (Number(x.spam) >= 30) return 'a spam score of ' + Math.round(Number(x.spam)) + ' of 100 in the link index';
    if (!x.accredited && accreditedList(String(x.title || '') + ' ' + name)) return 'a list of accredited / approved providers: you get on it by applying with the accreditation, and the facts on file do not say you hold one';
    return '';
  }
  // and whether anything ties a bare domain to our topics: a topic word inside its own name, a title we know for it, or our own market's
  // domain ending (the 25% rule the Link Builder applies to the page it fetches, OFF_TOPIC)
  function gapTopic(domain, o) {
    const x = o || {}; const d = String(domain || '').toLowerCase().replace(/^www\./, '');
    const name = d.replace(/\.[a-z.]{2,}$/, '').replace(/[.-]+/g, ' ');
    const topicStems = new Set(words(x.topics || '').map(stem).filter(w => w.length >= 4));
    if (words(name).map(stem).some(w => topicStems.has(w))) return { ok: true, why: 'its name carries your topic' };
    const f = x.title ? fit(x.topics, x.title, x.df, x.docs) : 0;
    if (f >= OFF_TOPIC) return { ok: true, why: 'its page matches your topics (' + Math.round(100 * f) + '%)' };
    const tld = String(x.country_tld || '').toLowerCase();
    if (tld.length === 2 && tld !== 'us' && d.endsWith('.' + tld)) return { ok: true, why: 'a site in your market (.' + tld + ')' };
    return { ok: false, why: 'off topic for you: neither its name, its page nor its country ties it to ' + (String(x.topic_label || '') || 'your topics') };
  }
  // ---- LIVE1 (2026-11-07, the first live AI ranking run): a placement AI ranking would pitch, through the Link Builder's own verdicts and rules,
  // BEFORE it is chosen. Live, AI ranking chose five lists the Link Builder had already refused (competitors' own lists, paid guest posts) or
  // had already written to, so the Link Builder drafted none. Read from the stored rows only (no fetch): the Link Builder's latest verdict on
  // this site's page (not_fit, with its reason), any earlier pitch to the same site (a drafted sequence, a sent or answered e-mail, a stored
  // draft), and the rules that need no page: a mailbox / database / CDN host, a government site, a bare homepage, a competing site.
  // -> { refused: '' | why, contact: 'email' | 'form' | '', email, form }. A contact form only is allowed: the caller marks it a manual step.
  // the platforms the Link Builder never reads for a pitch (LB_Page_Requests' BIG list, kept identical; harness LIVE1-3 compares the two): a page
  // there belongs to whoever posted it, nobody edits it for a pitch, and the Link Builder would never qualify or draft it
  const PLATFORM = /(^|\.)(google|youtube|facebook|linkedin|wikipedia|amazon|apple|microsoft|reddit|quora|instagram|twitter|x|tiktok|medium|github|pinterest|bing|yahoo|duckduckgo)\.[a-z.]+$/i;
  const PITCHED = new Set(['drafted', 'needs_edit', 'approved', 'scheduled', 'sending', 'sent', 'replied', 'won', 'bounced', 'opted_out', 'stopped', 'contacted', 'declined']);
  const pkey = (u) => String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  function placementVet(o) {
    const x = o || {}; const host = domOf(x.domain || LK.hostOf(x.url)); const d = LK.regDomain(host) || host; if (!d) return { refused: 'no site address', contact: '', email: '', form: '' };
    const mine = (r) => { const y = domOf(r && r.prospect_domain); return !!y && (LK.sameSite(y, d) || LK.regDomain(y) === d); };
    const outs = (x.outreach || []).filter(mine), pros = (x.prospects || []).filter(mine);
    const when = (r) => String(r.drafted_at || r.contacted_at || r.checked_at || r.updated_at || r.updatedAt || '').slice(0, 10);
    const pitched = outs.find(r => PITCHED.has(String(r.status || '')) || String(r.sequence_json || '').length > 2 || !!String(r.drafted_at || ''))
      || pros.find(r => PITCHED.has(String(r.status || '')) || !!String(r.contacted_at || '') || !!String(r.drafted_at || '') || !!String(r.outreach_body || '').trim());
    if (pitched) return { refused: 'the Link Builder already wrote to ' + d + (when(pitched) ? ' (' + when(pitched) + ')' : '') + ': one pitch per site, nothing new to send', contact: '', email: '', form: '' };
    const nf = outs.filter(r => String(r.status || '') === 'not_fit' && (String(r.type || '') === 'ai_source' || (pkey(r.page_url) && pkey(r.page_url) === pkey(x.url))))
      .sort((a, b) => String(b.checked_at || b.updatedAt || '').localeCompare(String(a.checked_at || a.updatedAt || '')))[0];
    if (nf) return { refused: 'the Link Builder ruled it out' + (when(nf) ? ' on ' + when(nf) : '') + ': ' + String(nf.fit_reason || 'not a fit').slice(0, 240), contact: '', email: '', form: '' };
    const why = badHost(d) || (PLATFORM.test(host) || PLATFORM.test(d) ? 'a platform page (' + d + '): the Link Builder does not pitch a platform, a post there belongs to whoever wrote it' : '') || (isGov(d) ? 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)' : '') || homepageOnly('ai_source', x.url)
      || sellsSame({ type: 'ai_source', domain: d, competitors: x.competitors || [], serp_rivals: x.serp_rivals || [], ai_rivals: x.ai_rivals || [], topics: x.topics || [], title: x.title || '', url: x.url || '', terms: x.terms || [] });
    if (why) return { refused: why, contact: '', email: '', form: '' };
    const jl = (v) => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const email = String(x.contact_email || '').trim() || (outs.map(r => String(r.contact_email || '') || String((jl(r.contacts_json)[0] || {}).email || '')).find(Boolean) || '') || (pros.map(r => String(r.contact_email || '')).find(Boolean) || '');
    const form = email ? '' : (String(x.contact_url || '').trim() || outs.map(r => String(r.contact_form_url || '')).find(Boolean) || pros.map(r => String(r.contact_url || '')).find(Boolean) || '');
    return { refused: '', contact: email ? 'email' : form ? 'form' : '', email, form };
  }
  // ---- CR17-E (client report 2026-11-17, C4e; build section 195): one verdict per WEBSITE, kept across runs ----
  // Live, abstract-technology.de was "Ready to send" (its blog post, type ai_source) and "Checked and left out: a competing provider" (its
  // free-trial page, type resource) on the same screen: each (site, type) row was judged alone. A reason that is about the WEBSITE (a
  // competitor, a government portal, a platform, a job board, a site that sells links, too little authority) now applies to every row and
  // type of that registrable domain, this run and every later run (stored verdicts are re-read each run with a code), and stored rows are
  // re-judged under the current rules without fetching anything, so a row qualified before a rule existed heals by itself.
  const REASON_CODES = [
    ['client_declined', /marked (in the app|not a fit)|not a fit \(marked/i],
    ['government', /government site/i],
    ['platform', /a platform page|a code host on|a profile on|a channel page on/i],
    ['job_board', /job board|job listing/i],
    ['not_a_site', /mailbox provider|contact \/ company database|infrastructure \(|statistics page|not a website/i],
    ['competitor_list', /its own list ranks itself/i],
    ['competitor', /competing (site|provider)|competitor of yours|recommends instead of you/i],
    ['listing', /a directory or list where companies are listed/i],
    ['your_platform', /the maker of the platform you work with/i],
    ['software', /a software maker, not a competitor/i],
    ['sells_links', /sells posts or links|paid guest posts|offers links|link-farm|spam score|gambling|essay-mill|press-release wire|different sites linked from one page/i],
    ['low_authority', /too little authority/i],
    ['accreditation', /accredited \/ approved providers/i],
    ['no_matching_page', /no page of yours covers their topic/i],
    ['off_topic', /off topic|off your topics/i],
    ['language', /another language/i],
    ['page_gone', /answers 4\d\d|does not answer|page itself is gone/i],
    ['homepage_only', /only their homepage/i],
    ['page_changed', /no longer carr|dead link is no longer/i],
    ['writer_skip', /^writer:/i],
  ];
  const reasonCode = (why) => { const t = String(why || ''); if (!t.trim()) return ''; for (const [c, re] of REASON_CODES) if (re.test(t)) return c; return 'other'; };
  const DOMAIN_CODES = new Set(['government', 'platform', 'job_board', 'not_a_site', 'competitor', 'competitor_list', 'sells_links', 'low_authority']);
  // the topic floor for pitches that ask "link to our page" (0.25 let course listings, a stock exchange and accounting bodies through at 30-33%)
  const TOPIC_FLOOR = 0.4, TOPIC_FLOOR_TYPES = new Set(['resource', 'ai_source', 'gap', 'comp_new']);
  // the link index's own authority (DataForSEO domain rank 0-1000; 0 = unknown, never a refusal)
  const MIN_RANK = 40;
  const lowAuthority = (rank) => { const r = Number(rank) || 0; return r > 0 && r < MIN_RANK ? 'too little authority to pass anything on (rank ' + Math.round(r) + ' of 1,000 in the link index)' : ''; };
  const PLATFORM_WHY = (d) => 'a platform page (' + d + '): a post there belongs to whoever wrote it, nobody edits it for a pitch';
  // a stored row judged again under today's rules, with nothing fetched: '' when it still passes. row: { prospect_domain, type, page_url,
  // page_title }; c: { competitors, serp_rivals, ai_rivals, topics, terms, accredited, spam, rank }
  const NO_REQUALIFY = new Set(['press', 'digest', 'podcast', 'redirect', 'reclaim']);
  function requalify(row, c) {
    const x = row || {}; const o = c || {}; const d = domOf(x.prospect_domain); const type = String(x.type || '');
    if (!d || !/\./.test(d) || NO_REQUALIFY.has(type)) return '';
    if (isGov(d)) return 'government site: you get on its lists by applying or being accredited, not by a pitch (see the listings checklist)';
    const bad = badHost(d); if (bad) return bad;
    const host = LK.hostOf(x.page_url) || d;
    if (PLATFORM.test(d) || PLATFORM.test(host)) return PLATFORM_WHY(LK.regDomain(d) || d);
    if (LK.isJobBoard(x.page_url || d, x.page_title)) return 'a job listing (' + d + '): nobody there adds a link';
    const np = noPitch(d, { title: x.page_title, spam: o.spam, accredited: !!o.accredited }); if (np) return np;
    const la = lowAuthority(o.rank); if (la) return la;
    return sellsSame({ type, domain: d, competitors: o.competitors || [], serp_rivals: o.serp_rivals || [], ai_rivals: o.ai_rivals || [], topics: o.topics || [], title: x.page_title || '', url: x.page_url || '', terms: o.terms || [] });
  }
  // rows: every outreach row of a site (this run's and the stored ones) -> Map registrable domain -> { why, code, type } for the domain-level
  // verdicts; the newest verdict wins, a verdict the client gave on one pitch stays on that pitch
  function domainVerdicts(rows) {
    const m = new Map();
    for (const r of [...(rows || [])].sort((a, b) => String(a.checked_at || '').localeCompare(String(b.checked_at || '')))) {
      if (String(r.status || '') !== 'not_fit') continue; const code = String(r.reason_code || '') || reasonCode(r.fit_reason); if (!DOMAIN_CODES.has(code)) continue;
      const d = LK.regDomain(domOf(r.prospect_domain)); if (d) m.set(d, { why: String(r.fit_reason || ''), code, type: String(r.type || '') });
    }
    return m;
  }
  // ---- TR28-G (tester report 2026-11-28) -------------------------------------------------------------------------------------------
  // M34: ONE rule for a link address read from a page or a link index. A href with a stray quote ("…/cloud-migration/%22") is the
  // page's typo, not a dead page; a host without a dot ("http://b", "https://automatem") is no website at all.
  const cleanHref = (u) => String(u || '').trim().replace(/(?:%22|%27|%3[cCeE]|["'<>\\])+$/, '');
  const webUrl = (u) => { const c = cleanHref(u); return c === String(u || '').trim() && /^https?:\/\/(?:[^@\/?#\s]*@)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?=[\/?#]|$)/i.test(c); };
  // the topic a person reads in "no page of yours covers their topic (...)": words, never an address or our own row note
  const topicPhrase = (t) => { const w = String(t || '').replace(/https?:\/\/\S+|\bhttps?:?(?=\s|$)|\bcited for \d+ question\(s\) on \d+ engine\(s\)/gi, ' ').split(/\s+/).filter(x => x && !/[\/.:%]/.test(x));
    const out = []; for (const x of w) { if (out.join(' ').length + x.length > 70) break; if (!out.some(y => y.toLowerCase() === x.toLowerCase())) out.push(x); } return out.length >= 2 ? out.join(' ') : ''; };
  // M31: a brand name found in a page's text. A name of under 8 letters ("Tech&") is a common phrase ("Canada Tech& AI Innovation
  // Conference") and counts only beside the domain or a longer name; a match whose word is mixed case inside ("Lu- deVaicon-" in an OCR
  // scan) is not the name.
  const letters = (n) => (String(n).toLowerCase().match(/[a-z0-9]/g) || []).length;
  function brandIn(text, names, domain) {
    const t = String(text || ''); const all = [...new Set([domain, ...(names || [])].map(x => String(x || '').trim()).filter(Boolean))];
    const hit = (n) => { const re = nameRe(n); if (!re) return false; const g = new RegExp(re.source, 'gi'); let m;
      while ((m = g.exec(t))) { const word = (m[0].match(/[A-Za-z0-9][\s\S]*[A-Za-z0-9&]|[A-Za-z0-9]/) || [''])[0]; if (!/^[a-z][a-z0-9]*[A-Z]/.test(word)) return true; if (g.lastIndex === m.index) g.lastIndex++; } return false; };
    const strong = all.filter(n => /\.[a-z]{2,}$/i.test(n) || letters(n) >= 8).find(hit);
    if (strong) return strong;
    return '';
  }
  // L22: a quote for a first line is a sentence somebody wrote, never a run of menu items ("CBS Brochure – pdf Quick links ERP Software
  // Dubai UAE HRMS Software Dubai …")
  const proseQuote = (q) => { const w = String(q || '').trim().split(/\s+/); if (w.length < 8 || w.length > 70 || !/[.!?]["”')]*$/.test(String(q).trim())) return false;
    let run = 0, caps = 0, turns = 0, pairs = 0; const T = (x) => /^[A-Z][a-z]/.test(x);
    for (let i = 1; i < w.length; i++) { const x = w[i]; if (/^[A-Z0-9&]/.test(x)) { caps++; run++; if (run >= 4) return false; } else run = 0;
      if (T(x) && /[a-z]$/.test(w[i - 1])) turns++; if (T(x) && i > 1 && T(w[i - 1])) pairs++; }
    return caps / w.length < 0.45 && !(turns >= 2 && pairs >= 2); };   // menu items run together: "with ease Finance Tools Empower"
  // M31: a resource page names itself one (a links / resources / tools / reading list page, a guide or a list)
  const RESOURCE_RE = /\b(resources?|useful links|links|directory|tools|toolkit|reading list|further reading|bibliograph\w*|recommended|guides?|lists?|top \d+|best|vs\.?|versus|compar\w+)\b/i;
  // BL-B (2026-12-10, P2-12): a resource page is a page that LINKS OUT to several third-party sites and calls itself a list / resources /
  // guide. Production exec 24354: a news item ("Electra Announces Key Leadership Appointments", timesofdubai.ae) passed on its 8+ outbound
  // links alone (ads, social, sister titles), and two vendor product pages passed on their titles. Now: at least RESOURCE_MIN_OUT other sites
  // linked, never a news announcement, never a vendor's product / pricing page.
  const RESOURCE_MIN_OUT = 3;
  const NEWS_RE = /\b(announces?|announced|announcement|appoints?|appointed|appointments?|press release|acquires?|acquisition of|earnings|quarterly results|final results|succession|joins as|steps down|names new|launches|unveils?)\b/i;
  const NEWS_PATH = /\/(?:news|press|press-releases?|newsroom|media-centre|media-center|pr)\/(?:\d{4}\/)?/i;
  const PRODUCT_RE = /\b(pricing|price list|plans and pricing|free trial|request a demo|book a demo|buy now|add to cart|download now|product tour|features and benefits|datasheet|data sheet)\b/i;
  const PRODUCT_TITLE = /\b(software|platform|solution|app|suite|edition|module|add-?on|plugin)\b\s*(?:[|–—-]|$)/i;
  const isNewsItem = (title, url) => NEWS_RE.test(String(title || '')) || (NEWS_PATH.test(String(url || '').replace(/^https?:\/\/[^\/]+/i, '')) && !RESOURCE_RE.test(String(title || '')));
  const isProductPage = (title, url, text) => PRODUCT_RE.test(String(title || '') + ' ' + String(url || '')) || (PRODUCT_TITLE.test(String(title || '')) && !RESOURCE_RE.test(String(title || '')))
    || (PRODUCT_RE.test(String(text || '').slice(0, 4000)) && !RESOURCE_RE.test(String(title || '')));
  const isResourcePage = (title, url, text, outbound, blocked) => !blocked && Number(outbound) >= RESOURCE_MIN_OUT && !isNewsItem(title, url) && !isProductPage(title, url, text)
    && (RESOURCE_RE.test(String(title || '') + ' ' + String(url || '')) || /\b(resource list|useful links|further reading|reading list|recommended (?:reading|resources|tools))\b/i.test(String(text || '').slice(0, 20000)) || Number(outbound) >= 8);
  // BL-B (research 2D): a prospect AI answers already cite for the site's questions is worth more than one nobody reads ("AI cites this
  // review 4x", "Cited 3x in AI answers"): the citations multiply its place in the writer's queue, up to 1.5x. A tie-breaker, never a pass.
  const aiCitations = (detail) => { const m = String(detail || '').match(/\b(?:cites? this[^0-9]{0,40}|cited\s+)(\d{1,4})\s*x\b/i); return m ? Number(m[1]) || 0 : 0; };
  const aiBoost = (origin, detail) => { if (!/^ai_/.test(String(origin || ''))) return 1; const n = aiCitations(detail); return n ? 1 + Math.min(0.5, 0.1 * n) : 1; };
  // ---- BL-B (2026-12-10, contract 2): directories and listings are the client's own to-dos, never "not a fit" ----------------------
  // Production 2026-12-10: 11 outreach rows refused as "a directory ... add yourself to it instead" and 6 link-gap sites that link to 2 or 3
  // competitors but not to us (topsoftwarecompanies.co, techreviewer.co, appdevelopmentcompanies.co, topdevelopers.co, hiredeveloper.ae,
  // partnerbase.com) were left out, so nobody was ever asked to claim or submit the free profile. A directory / "top companies" list /
  // company-profile site is a to-do (status `todo`) with its address and plain steps. A paid placement is never one: a page that shows a
  // price, a "sponsored" or "featured" paid slot next to the listing stays refused.
  const DIR_LABEL = /(directory|directories|listings?|reviews|reviewer|ratings|firms|companies|agencies|vendors)$|^partners?base$|^(top|best)[a-z]*(companies|firms|agencies|developers|vendors|partners)|^hire(developers?|devs?|talent|coders?|programmers?)/;
  const DIR_TITLE = /\b(directory|marketplace|company profiles?|business listings?|find (?:a|the) (?:partner|provider|company|developer|agency))\b|\b(?:top|best|leading)\s+(?:\d+\s+)?[\w\s&.,-]{0,50}?\b(?:companies|firms|agencies|providers|developers|vendors|partners|consultants)\b|\bhire (?:top |the best )?(?:remote )?(?:developers?|talent|programmers?)\b/i;
  /** OK.isDirectorySite(domain, title, url) -> '' or the kind ('directory' | 'list' | 'profile'): a place where companies are listed */
  function isDirectorySite(domain, title, url) {
    const d = domOf(domain); if (!d) return '';
    const r = (typeof CMP === 'object' && CMP && CMP.role) ? CMP.role(d, {}) : null;
    if (r && r.role === 'listing') return 'directory';
    const lab = (LK.regDomain(d) || d).split('.')[0].replace(/[^a-z0-9]/g, '');
    if (DIR_LABEL.test(lab)) return 'directory';
    if (DIR_TITLE.test(String(title || ''))) return /\b(top|best|leading)\b/i.test(String(title || '')) ? 'list' : 'directory';
    if (typeof CMP === 'object' && CMP && CMP.partnerDirectory && CMP.partnerDirectory(url || '')) return 'directory';
    return '';
  }
  /** the competitors a link-gap prospect links to, read from its stored detail ("Links to a.com, b.com (16 links), not to you") */
  const gapCompetitors = (detail) => { const m = String(detail || '').match(/links to ([^()]+?)\s*(?:\(\d[\d,]* links?\))?,?\s*not to you/i); if (!m) return [];
    return [...new Set(m[1].split(/\s*,\s*|\s+and\s+/).map(x => domOf(x)).filter(x => /\./.test(x)))]; };
  // a paid placement next to the listing: a price, a "sponsored" / "featured" / "premium" listing or a pay-to-be-listed offer
  const PAID_LISTING_RE = /\b(sponsored|featured|premium|paid|promoted|boost(?:ed)?)\s+(listing|placement|profile|spot|position|slot)s?\b[^.]{0,100}(\$|usd|eur|€|£|aed|pkr|\bprice\b|per month|\/mo\b|a month|per year)|(\$|usd|aed|€|£)\s?\d[\d,.]*[^.]{0,60}\b(listing|placement|to be listed|to get listed|featured)\b|\bpay(?:ment)? (?:to|for) (?:be|get) listed\b|\blisting fee\b/i;
  const paidPlacement = (html) => { const t = String(html || ''); if (!t) return ''; const x = LK.text(t).slice(0, 60000); return PAID_LISTING_RE.test(x) ? 'a paid placement: the page offers listings for money, and we never pay for a link' : ''; };
  const SELLS_WHY_RE = /sells posts or links|paid guest posts|paid placement|offers links|link-farm|spam score|gambling|essay-mill|press-release wire|different sites linked from one page/i;
  /** the plain steps of a to-do (claim / submit a free profile, or ask a list to include you through its own form) */
  function todoSteps(kind, o) {
    const x = o || {}; const url = String(x.url || '').trim() || ('https://' + domOf(x.domain) + '/'); const brand = String(x.brand || '').trim() || 'your business';
    const where = domOf(x.domain) || url;
    const steps = kind === 'list'
      ? ['Open ' + url + ' and look for how companies are added (a "submit", "get listed" or contact form on the site).',
        'Ask to be included with the facts a reader needs: what ' + brand + ' does, for whom and where.',
        'Use the free route only. If they ask for money to list you, leave it.']
      : ['Open ' + url + ' and search for ' + brand + '.',
        'If a profile is there, claim it and add your website, services and location. If not, create a free profile.',
        'Use the free listing only. If a paid or "featured" slot is the only way in, leave it.'];
    return { url, where, steps, text: (kind === 'list' ? 'Ask ' + where + ' to include you: ' : 'Claim or submit your free profile on ' + where + ': ') + steps.join(' ') };
  }
  // L22: one contact per address (the same address read on the article, /contact and /about was three contacts)
  const uniqContacts = (list) => { const seen = new Set(); return (list || []).filter(c => { const e = String(c && c.email || '').toLowerCase().trim(); if (!e || seen.has(e)) return false; seen.add(e); return true; }); };
  return { OFF_TOPIC, TOPIC_FLOOR, TOPIC_FLOOR_TYPES, MIN_RANK, lowAuthority, reasonCode, DOMAIN_CODES, requalify, domainVerdicts, PLATFORM_WHY, NO_PAGE, anchorText, stripBrand, isGov, words, stem, fit, contactsIn, placementVet, PLATFORM, rankContacts, authorUrl, contactForm, sellSignals, countryOf, pickTarget, kindOf,
    badHost, isHomeUrl, homepageOnly, accreditedList, accredited, sellsSame, competitorCheck, siteOffer, rivalOf, isRoundup, LIST_TYPES, namesUs, nameRe, MIN_NAME_RUN, noPitch, gapTopic, SELLWORD, cleanHref, webUrl, topicPhrase, brandIn, proseQuote, uniqContacts, RESOURCE_RE, isResourcePage, isDirectorySite, gapCompetitors, paidPlacement, PAID_LISTING_RE, SELLS_WHY_RE, todoSteps, isNewsItem, isProductPage, RESOURCE_MIN_OUT, aiCitations, aiBoost, paysToList };
})();

// ---- R3-P6 (backlinks round 3, 2026-12-11, items 6 and 8): link assets kit (LA), inlined by build_monitors.py into the Link Assets
// workflow only (never into the main workflow, never into _link_kit.js / _outreach_kit.js). Two things a site can earn links with, once a
// month, from its OWN stored data, always as drafts a person approves:
//   * the DATA REPORT (item 6): about five datasets computed here, deterministically, from the site's stored AI answers (who the answers
//     name, by engine and by question theme) and Search Console readings, each with its sample size and its method. The writer (one Claude
//     call) never types a number: it writes [[F3]] where figure F3 goes and LA.fill puts the real value in; any other digit in its text,
//     or a token that is not a figure, holds the draft for a person (needs_edit). Competitors are never named: "Provider A" .. "Provider E".
//     Too little data = the month is skipped, with a plain reason.
//   * the FREE TOOL PLAN (item 8): one search with tool intent (cost / price / calculator / how much / checker) from keyword research, by
//     monthly searches x fit; the pages that rank for it and the sites that link to those pages (a capped paid read at run time), plus the
//     resource pages Link building already knows. The writer drafts an outline and ONE single-file calculator whose every rate is a
//     [bracketed] assumption the owner fills; a number that looks like a rate holds the plan. One open plan per site, never a series.
const LA = (() => {
  const N = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const low = (s) => String(s == null ? '' : s).toLowerCase();
  const jp = (t, d) => { if (t && typeof t === 'object') return t; try { const v = JSON.parse(t || ''); return v == null ? d : v; } catch (e) { return d; } };
  const host = (u) => low(u).trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
  // R3-14 / R3-15 (review of round 3): sites are compared by their registrable domain (app.rival.com and www.rival.com are rival.com), the
  // link kit's rule when it is inlined (LK.regDomain), else the same rule here
  const reg = (u) => { const h = host(u); if (!h) return ''; if (typeof LK !== 'undefined' && LK.regDomain) return LK.regDomain(h);
    const p = h.split('.').filter(Boolean); if (p.length <= 2) return p.join('.');
    return (/^(co|com|net|org|gov|edu|ac|ltd|plc|sch|nic|or|ne|go|mil|biz|info)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2) ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
  const OFF_TOPIC = 0.25;   // R3-17: the off-topic floor every other kind of pitch has (OK.OFF_TOPIC)
  const truthy = (v) => v === true || v === 1 || /^(true|1|yes)$/i.test(String(v == null ? '' : v).trim());
  const r1 = (x) => Math.round(x * 10) / 10;
  const pct = (x) => (x >= 10 || x === 0 ? Math.round(x) : r1(x)) + '%';
  const month = (d) => { const x = d instanceof Date ? d : new Date(d || Date.now()); return x.toISOString().slice(0, 7); };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthLabel = (m) => { const [y, mm] = String(m).split('-'); return (MONTHS[N(mm) - 1] || '') + ' ' + y; };
  // Wilson 95% interval of a rate (k of n), in percent
  const wilson = (k, n) => { if (!n) return [0, 0]; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [r1(Math.max(0, (c - m) / d) * 100), r1(Math.min(1, (c + m) / d) * 100)]; };
  const ENGINE_LABEL = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude', ai_overview: 'Google AI Overviews', ai_mode: 'Google AI Mode', copilot: 'Microsoft Copilot', chatgpt_api: 'ChatGPT API', gemini_api: 'Gemini API' };
  // the one "names you" rule (app/shared/src/ai-visibility.ts aiAnswerNamesYou): the engine's `named`, else `mentioned`
  const namesYou = (a) => { const n = a.named; if (typeof n === 'boolean') return n; if (typeof n === 'number') return n > 0; if (typeof n === 'string' && n.trim()) return !/^(false|0|no)$/i.test(n.trim()); return truthy(a.mentioned); };
  const isBrandQ = (a) => low(a.kind).trim() === 'brand';
  const answered = (a) => !String(a.error || '').trim() && a.answered !== false && !/^false$/i.test(String(a.answered));
  const entitiesOf = (a) => { const v = jp(a.entities_json, []); return Array.isArray(v) ? v : []; };
  // the minimum samples (below them a dataset is "too thin" and left out; under 3 usable datasets, or with no AI dataset, the month is skipped)
  const MIN = { answers: 30, engine: 8, namings: 20, theme: 5, themes: 3, periods: 4, impressions: 100, latest_impressions: 200, queries: 10 };
  const CAPS = { tool_pages: 3, tool_rows: 20, linkers: 15, resource: 10, prospects: 10, themes: 6, providers: 5 };
  // DataForSEO Backlinks API: $0.02 a request + $0.00003 a row returned (20 rows max) -> about $0.0206 a page, 3 pages max a site a month
  const DFS_PER_REQ = 0.0206;

  // ---------- the data report's datasets ----------
  // answers: the site's stored AI answers (already windowed by the load); prompts: its question panel (theme = cluster, else topic);
  // queries: its Search Console rows (seo_query_history). Returns { datasets, figures, usable, skip: { code, text } | null, period }.
  function datasets({ answers = [], prompts = [], queries = [], now = new Date(), days = 30 } = {}) {
    const since = new Date(now.getTime() - days * 864e5).toISOString();
    const A = answers.filter(a => a && answered(a) && !isBrandQ(a) && String(a.checked_at || '') >= since);
    const pById = new Map(prompts.map(p => [String(p.prompt_id || ''), p]));
    const period = { from: since.slice(0, 10), to: now.toISOString().slice(0, 10) };
    const out = [];
    // D1: named by engine
    { const by = new Map(); for (const a of A) { const e = low(a.engine) || 'other'; const o = by.get(e) || { k: 0, n: 0 }; o.n++; if (namesYou(a)) o.k++; by.set(e, o); }
      const rows = [...by.entries()].filter(([, o]) => o.n >= MIN.engine).map(([e, o]) => { const [lo, hi] = wilson(o.k, o.n); return { label: ENGINE_LABEL[e] || e, key: e, value: r1(o.k / o.n * 100), k: o.k, n: o.n, lo, hi }; })
        .sort((x, y) => y.value - x.value || y.n - x.n);
      const n = A.length, k = A.filter(namesYou).length;
      out.push({ id: 'named_by_engine', title: 'How often each AI assistant names you', chart: 'bar', unit: '%', n, n_label: n + ' answers to buyer questions',
        method: 'Answers the AI assistants gave to your buyer questions between ' + period.from + ' and ' + period.to + '. The question that asks about your business by name is left out. An answer counts when its text names your business, a link alone does not. Assistants with fewer than ' + MIN.engine + ' answers are left out. The range is a 95% interval.',
        enough: n >= MIN.answers && rows.length >= 2, rows, total: { k, n, value: n ? r1(k / n * 100) : 0 } }); }
    // D2: who gets named (anonymised): the client's share of all provider namings vs the five most-named other providers
    { const cnt = new Map(); let self = 0, total = 0, withAny = 0;
      for (const a of A) { const ents = entitiesOf(a).filter(x => x && x.named && (x.role === 'self' || x.role === 'competitor'));
        if (ents.length) withAny++;
        for (const x of ents) { total++; if (x.role === 'self') self++; else { const id = low(x.id || x.name); cnt.set(id, (cnt.get(id) || 0) + 1); } }
        if (!ents.length && namesYou(a)) { self++; total++; withAny++; } }
      const top = [...cnt.values()].sort((x, y) => y - x);
      const rows = [{ label: 'You', key: 'self', value: total ? r1(self / total * 100) : 0, k: self, n: total }];
      top.slice(0, CAPS.providers).forEach((v, i) => rows.push({ label: 'Provider ' + 'ABCDE'[i], key: 'p' + i, value: total ? r1(v / total * 100) : 0, k: v, n: total }));
      const rest = top.slice(CAPS.providers).reduce((s, v) => s + v, 0);
      if (rest) rows.push({ label: 'All other providers', key: 'rest', value: total ? r1(rest / total * 100) : 0, k: rest, n: total });
      out.push({ id: 'share_of_names', title: 'Who the answers name', chart: 'share', unit: '%', n: total, n_label: total + ' times a provider was named, in ' + A.length + ' answers',
        method: 'Every time an answer named a provider of your kind of service, counted once per answer. Other providers are shown without their names, ordered by how often they were named. Shares add up to 100%.',
        enough: total >= MIN.namings, rows, total: { k: withAny, n: A.length, value: A.length ? r1(withAny / A.length * 100) : 0 } }); }
    // D3: question themes: how often an answer names any provider, per theme
    { const by = new Map();
      for (const a of A) { const p = pById.get(String(a.prompt_id || '')) || {}; const th = String(p.cluster || p.topic || a.topic || '').trim(); if (!th) continue;
        const o = by.get(low(th)) || { label: th, n: 0, k: 0, self: 0 }; o.n++;
        if (entitiesOf(a).some(x => x && x.named && (x.role === 'self' || x.role === 'competitor')) || namesYou(a)) o.k++;
        if (namesYou(a)) o.self++; by.set(low(th), o); }
      const rows = [...by.values()].filter(o => o.n >= MIN.theme).sort((x, y) => y.n - x.n).slice(0, CAPS.themes)
        .map(o => { const [lo, hi] = wilson(o.k, o.n); return { label: o.label.slice(0, 48), key: low(o.label), value: r1(o.k / o.n * 100), k: o.k, n: o.n, lo, hi, self: r1(o.self / o.n * 100) }; })
        .sort((x, y) => y.value - x.value);
      out.push({ id: 'themes', title: 'Which buyer questions get a named provider', chart: 'bar', unit: '%', n: rows.reduce((s, r) => s + r.n, 0), n_label: rows.length + ' question themes',
        method: 'The same answers, grouped by the theme of the question. The bar is the share of answers that named at least one provider. Themes with fewer than ' + MIN.theme + ' answers are left out.',
        enough: rows.length >= MIN.themes, rows }); }
    // D4: search demand trend (Search Console): the 28-day impressions at each weekly reading, last 12 readings
    { const by = new Map(); for (const q of queries) { const pe = String(q.period_end || '').slice(0, 10); if (!pe) continue; const o = by.get(pe) || { imp: 0, clicks: 0, q: 0 }; o.imp += N(q.impressions); o.clicks += N(q.clicks); o.q++; by.set(pe, o); }
      const rows = [...by.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-12).map(([pe, o]) => ({ label: pe, key: pe, value: Math.round(o.imp), clicks: Math.round(o.clicks), n: o.q }));
      const sum = rows.reduce((s, r) => s + r.value, 0);
      const first = rows[0] ? rows[0].value : 0, last = rows.length ? rows[rows.length - 1].value : 0;
      out.push({ id: 'search_trend', title: 'How often Google showed your site', chart: 'line', unit: 'count', n: rows.length, n_label: rows.length + ' weekly readings',
        method: 'Search Console impressions of the searches it reported for your site, over the 28 days before each weekly reading. Each point is one reading.',
        enough: rows.length >= MIN.periods && sum >= MIN.impressions, rows, change: first > 0 ? r1((last - first) / first * 100) : null }); }
    // D5: how buyers phrase it (Search Console, latest reading): share of impressions by search shape
    { const latest = [...new Set(queries.map(q => String(q.period_end || '').slice(0, 10)).filter(Boolean))].sort().pop() || '';
      const Q = queries.filter(q => String(q.period_end || '').slice(0, 10) === latest);
      const SHAPES = [['cost', 'Cost and price', /\b(cost|costs|price|prices|pricing|fee|fees|how much|budget|quote|rates?)\b/], ['question', 'Questions (how, what, why)', /^(how|what|why|which|when|where|who|is|are|can|does|do|should)\b|\?/],
        ['best', 'Best and top lists', /\b(best|top|leading|vs|versus|compare|comparison|alternatives?)\b/], ['near', 'Places (in, near a city or country)', /\b(near me|in dubai|in uae|in pakistan|in [a-z]+$)\b/]];
      const sums = new Map(SHAPES.map(([k, l]) => [k, { label: l, imp: 0, q: 0 }])); const other = { label: 'Other searches', imp: 0, q: 0 }; let tot = 0;
      for (const q of Q) { const t = low(q.query); const imp = N(q.impressions); tot += imp; const sh = SHAPES.find(([, , re]) => re.test(t)); const o = sh ? sums.get(sh[0]) : other; o.imp += imp; o.q++; }
      const rows = [...[...sums.entries()].map(([k, o]) => ({ key: k, ...o })), { key: 'other', ...other }].filter(o => o.q > 0)
        .map(o => ({ label: o.label, key: o.key, value: tot ? r1(o.imp / tot * 100) : 0, k: Math.round(o.imp), n: o.q }));
      out.push({ id: 'search_shapes', title: 'How buyers search for what you do', chart: 'share', unit: '%', n: Q.length, n_label: Q.length + ' searches, ' + Math.round(tot) + ' impressions',
        method: 'The searches Search Console reported for your site in the 28 days to ' + (latest || 'the last reading') + ', grouped by how they are written. A search is counted in the first group it fits. Shares of impressions add up to 100%.',
        enough: Q.length >= MIN.queries && tot >= MIN.latest_impressions, rows }); }
    const usable = out.filter(d => d.enough);
    const aiOk = usable.some(d => d.id === 'named_by_engine');
    let skip = null;
    if (!A.length) skip = { code: 'no_ai_answers', text: 'No AI answers were stored for your buyer questions in the last ' + days + ' days, so there is nothing to report this month.' };
    else if (!aiOk) skip = { code: 'too_thin', text: 'Only ' + A.length + ' AI answers in the last ' + days + ' days. A report needs at least ' + MIN.answers + ' so its numbers mean something. We try again next month.' };
    else if (usable.length < 3) skip = { code: 'too_thin', text: 'Only ' + usable.length + ' of 5 datasets had enough data this month (' + out.filter(d => !d.enough).map(d => d.title.toLowerCase()).join('; ') + ' did not). We try again next month.' };
    return { datasets: out, usable: usable.map(d => d.id), figures: skip ? [] : figures(usable), skip, period };
  }

  // ---------- figures: the only numbers the writer may use ----------
  function figures(ds) {
    const F = []; const add = (dataset, value, says, n) => F.push({ id: 'F' + (F.length + 1), value, says, n, dataset });
    for (const d of ds) {
      if (d.id === 'named_by_engine') { add(d.id, pct(d.total.value), 'share of all ' + d.total.n + ' answers that named you', d.total.n); add(d.id, String(d.total.n), 'answers to buyer questions read', d.total.n);
        for (const r of d.rows) add(d.id, pct(r.value), 'share of ' + r.label + ' answers that named you (' + r.n + ' answers, range ' + r.lo + '% to ' + r.hi + '%)', r.n); }
      if (d.id === 'share_of_names') { add(d.id, pct(d.total.value), 'share of answers that named at least one provider', d.total.n);
        for (const r of d.rows) add(d.id, pct(r.value), (r.key === 'self' ? 'your share' : 'the share of ' + r.label) + ' of all ' + r.n + ' provider namings', r.n); }
      if (d.id === 'themes') for (const r of d.rows) add(d.id, pct(r.value), 'share of answers about "' + r.label + '" that named a provider (' + r.n + ' answers)', r.n);
      if (d.id === 'search_trend') { const l = d.rows[d.rows.length - 1]; add(d.id, String(l.value), 'impressions in the 28 days to ' + l.label, l.n);
        if (d.change != null) add(d.id, (d.change > 0 ? '+' : '') + pct(d.change), 'change in impressions from ' + d.rows[0].label + ' to ' + l.label, d.rows.length); }
      if (d.id === 'search_shapes') for (const r of d.rows) add(d.id, pct(r.value), 'share of impressions from ' + r.label.toLowerCase() + ' searches (' + r.n + ' searches)', r.n);
    }
    return F;
  }

  // ---------- the writer's text: tokens in, real numbers out; any other number holds the draft ----------
  const TOKEN = /\[\[\s*(F\d+)\s*\]\]/g;
  // LAG-1 (first live run, techand 2026-12-17): numbers that are not the writer's own: what the writer job itself hands it (the period's
  // dates, our figures' wording "(264 answers)", the datasets' sample labels and methods "110 searches, 6988 impressions in the 28 days to
  // 2026-12-14") and any number in the site's own name / facts ("Dynamics 365"). All of it is the site's data; an invented number is not.
  const DIGITS = /\d+(?:[.,]\d+)*/g, ISO_DAY = /\b\d{4}-\d\d-\d\d\b/g;
  function allowedOf(figs, ctx = {}) {
    const p = ctx.period || {};
    const given = [p.from, p.to, ...(figs || []).map(f => f && f.says), ...(ctx.datasets || []).flatMap(d => [d && d.n_label, d && d.method])].map(x => String(x || ''));
    const strings = [...new Set(given.flatMap(t => t.match(ISO_DAY) || []))];
    const nums = new Set(); const take = (t) => { for (const d of String(t || '').replace(ISO_DAY, ' ').match(DIGITS) || []) nums.add(d); };
    [ctx.facts, ctx.brand, ctx.own_domain, ...given].forEach(take);
    return { strings, nums }; }
  function fill(text, figs, ok) {
    const byId = new Map((figs || []).map(f => [f.id, f])); const unknown = [], used = [];
    const out = String(text == null ? '' : text).replace(TOKEN, (m, id) => { const f = byId.get(id); if (!f) { unknown.push(id); return m; } used.push(id); return f.value; });
    // a digit the writer typed itself: years (2020-2099) are allowed, and what `ok` allows (LAG-1), nothing else
    let bare = String(text == null ? '' : text).replace(TOKEN, ' ');
    for (const d of (ok && ok.strings) || []) bare = bare.split(d).join(' ');
    bare = bare.replace(/^\s*\d{1,2}\.\s/gm, ' ').replace(/\b20\d\d\b/g, ' ').replace(/^#{1,6}\s/gm, ' ');
    const nums = (ok && ok.nums) || new Set();
    const stray = [...new Set((bare.match(/[^\s]*\d[^\s]*/g) || []).filter(t => !(t.match(DIGITS) || []).every(d => nums.has(d))).map(s => s.slice(0, 30)))];
    return { text: out, unknown: [...new Set(unknown)], used: [...new Set(used)], stray };
  }
  // R3-7: the words that name a rival: the label of its registrable domain (rival-one.ae -> "rival one", also "rivalone") and the brand
  // names the AI answers gave it; a word of 3 letters or fewer, or one the site's own name carries, is never a rival's name
  const norm = (t) => ' ' + low(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  function rivalTerms(ctx = {}) {
    const own = norm([ctx.brand || '', reg(ctx.own_domain || '').split('.')[0] || ''].join(' '));
    // LAG-1: a rival word the site's own facts carry ("dynamics" for dynamics.ae beside "Microsoft Dynamics 365 partner") names the rival
    // only as its whole domain ("dynamics.ae"), never as the word the site uses for itself
    const ownText = norm(ctx.facts || '');
    const out = new Map(); const add = (t, who) => { let k = norm(t).trim(); if (k.replace(/ /g, '').length < 4 || own.includes(' ' + k + ' ')) return;
      if (ownText.includes(' ' + k + ' ')) { const d = norm(who || '').trim(); if (!d || d === k || ownText.includes(' ' + d + ' ')) return; k = d; }
      if (!out.has(k)) out.set(k, who); };
    for (const c of ctx.competitors || []) { const d = reg(c); if (d) add(d.split('.')[0], d); }
    for (const r of ctx.rivals || []) { const d = reg(r && r.domain); if (d) add(d.split('.')[0], d); for (const n of (r && r.names) || []) add(n, d || String(n).trim()); }
    return out; }
  const namesRival = (text, terms) => { const t = norm(text); if (t.trim() === '') return '';
    for (const [k, who] of terms) if (t.includes(' ' + k + ' ') || (k.includes(' ') && t.includes(' ' + k.replace(/ /g, '') + ' '))) return who; return ''; };
  // the whole draft: page, press summary, pitches; facts = what the business says about itself (profile, facts) for the claims gate
  function reportGate(o, figs, ctx = {}) {
    const reasons = []; const ok = allowedOf(figs, ctx); const page = fill(o.page_markdown, figs, ok), press = fill(o.press_summary, figs, ok), title = fill(o.title, figs, ok);
    for (const [nm, r] of [['title', title], ['page', page], ['press summary', press]]) {
      if (r.unknown.length) reasons.push({ code: 'unknown_figure', text: 'The ' + nm + ' uses a number we do not have (' + r.unknown.join(', ') + ').' });
      if (r.stray.length) reasons.push({ code: 'stray_number', text: 'The ' + nm + ' has a number that is not from your data: ' + r.stray.slice(0, 3).join(', ') + '.' });
    }
    if (!String(o.page_markdown || '').trim() || String(o.page_markdown || '').length < 400) reasons.push({ code: 'too_short', text: 'The page draft is too short.' });
    if (!String(o.press_summary || '').trim()) reasons.push({ code: 'no_press', text: 'The press summary is missing.' });
    // competitors are never named (aggregated or anonymised). R3-7 (review of round 3): every text the report ships (title, page, press
    // summary, pitch lines, the figures' wording, the datasets' titles and labels: question themes come from the panel and can carry a
    // brand), against the declared competitors, the Competitors page's, and the rivals the AI answers named (by registrable domain label and
    // by brand name, as whole words)
    const terms = rivalTerms(ctx);
    const shipped = [['title', title.text], ['page', page.text], ['press summary', press.text],
      ...(Array.isArray(o.pitch_angles) ? o.pitch_angles : []).map((x, i) => ['pitch line ' + (i + 1), fill(x && x.hook, figs, ok).text]),
      ...(figs || []).map(f => ['figure ' + f.id, f.says]),
      ...(ctx.datasets || []).flatMap(d => [['dataset "' + d.title + '"', d.title], ...(d.rows || []).map(r => ['dataset "' + d.title + '"', r.label])])];
    const named = new Map();
    for (const [field, text] of shipped) { const who = namesRival(text, terms); if (who && !named.has(who)) named.set(who, field); }
    for (const [who, field] of [...named.entries()].slice(0, 3)) reasons.push({ code: 'competitor_named', text: 'A competitor is named (' + who + ') in the ' + field + '. The report compares with other providers without naming them.' });
    // the claims gate (CL, _claims.js): a sentence about the business that only the owner can vouch for needs a fact on file
    let claims = [];
    if (ctx.CL && typeof ctx.CL.check === 'function') { const facts = [ctx.facts || '', ...(figs || []).map(f => f.value)].join(' ');
      for (const t of [page.text, press.text]) claims = claims.concat(ctx.CL.check(t, facts, { ours: true, brand: ctx.brand || '' }).flags || []); }
    if (claims.length) reasons.push({ code: 'claim', text: 'A sentence about your business needs a fact on file: "' + String(claims[0].sentence || '').slice(0, 120) + '".' });
    // pitch angles: each quotes exactly one figure that exists
    const pitches = (Array.isArray(o.pitch_angles) ? o.pitch_angles : []).map(p => { const f = (figs || []).find(x => x.id === String(p.figure || '').trim()); if (!f) return null;
      const h = fill(p.hook, figs, ok); if (h.unknown.length || h.stray.length || h.used.length > 1) return null; return { figure: f.id, value: f.value, says: f.says, hook: h.text.slice(0, 300) }; }).filter(Boolean).slice(0, 5);
    if (!pitches.length) reasons.push({ code: 'no_pitch', text: 'No pitch line quotes one of your numbers.' });
    return { status: reasons.length ? 'needs_edit' : 'draft', reasons, title: title.text.slice(0, 160), page_md: page.text, press_summary: press.text, pitches, used: [...new Set([...page.used, ...press.used])] };
  }
  // the method box printed under the report (ours, never the writer's)
  const methodText = (ds, period) => 'Method. Data from ' + period.from + ' to ' + period.to + ', from this website\'s own records: the answers AI assistants gave to its buyer questions, and Google Search Console. '
    + ds.filter(d => d.enough).map(d => d.title + ': ' + d.n_label + '. ' + d.method).join(' ') + ' Other providers are not named.';
  // the writer's job (the prompt reads these fields)
  function writerJob(site, ds, figs, period) {
    return { site_id: site.site_id, domain: site.domain, brand: site.brand || site.domain, business_type: site.business_type || '', country: site.country || '', month_label: monthLabel(site.month), period,
      datasets: ds.filter(d => d.enough).map(d => ({ id: d.id, title: d.title, n: d.n_label, method: d.method })),
      figures: figs.map(f => ({ id: f.id, says: f.says, dataset: f.dataset })) };
  }

  // ---------- prospects for the report's pitches (the sites Link building already knows; type data_report through contract 9) ----------
  const PITCH_TYPES = new Set(['press', 'resource', 'ai_source', 'list', 'mention', 'digest', 'podcast']);
  const REFUSED = /^(not_fit|rejected|won|lost|contacted|replied)$/;
  function pitchProspects(outreach = [], prospects = [], site = {}) {
    const own = reg(site.domain); const comps = new Set((site.competitors || []).map(reg)); const seen = new Set(); const out = [];
    const all = [...outreach.map(r => ({ r, src: 'o' })), ...prospects.map(r => ({ r, src: 'p' }))];
    all.sort((a, b) => N(b.r.score) - N(a.r.score));
    for (const { r } of all) { const d = host(r.prospect_domain); const k = reg(d); if (!d || k === own || comps.has(k) || seen.has(k)) continue;   // R3-15: registrable domains
      if (!PITCH_TYPES.has(String(r.type || ''))) continue; if (REFUSED.test(String(r.status || ''))) continue; if (String(r.reason_code || '') && String(r.status || '') === 'not_fit') continue;
      if (r.fit !== '' && r.fit != null && Number.isFinite(Number(r.fit)) && Number(r.fit) < OFF_TOPIC) continue;   // R3-17: a site read off topic (fit under 25%) is not pitched the report
      seen.add(k); out.push({ domain: d, page_url: String(r.page_url || r.source_url || ''), page_title: String(r.page_title || '').slice(0, 120), from_type: String(r.type || ''), score: N(r.score) });
      if (out.length >= CAPS.prospects) break; }
    return out;
  }

  // ---------- the free tool plan ----------
  const TOOL_RE = /\b(cost|costs|price|prices|pricing|calculator|calculate|calculation|estimator|estimate|how much|checker|roi|budget|fees?|quote)\b/;
  const TOOL_PAGE_RE = /(calculator|estimat|tool|cost|pricing|price|quote|budget|roi|checker)/i;
  const TOOL_STRONG_RE = /(calculator|estimat|tool|checker)/i;
  function toolKeyword(kw = [], site = {}, stored = 0) {
    const fitOf = (r) => { const f = N(r.fit); return f > 1 ? f / 100 : f; };
    const base = (r) => r && String(r.gate || '') === 'pass' && String(r.verdict || '') !== 'gated' && N(r.volume) > 0 && TOOL_RE.test(low(r.keyword));
    const cands = kw.filter(r => base(r) && (!truthy(r.low_confidence) || fitOf(r) >= 0.6))
      .map(r => ({ keyword: String(r.keyword).trim(), volume: N(r.volume), fit: Math.max(0.05, fitOf(r) || 0.5), service: String(r.service || ''), market: String(r.market || ''), top10: jp(r.top10_json, []), intent: (low(r.keyword).match(TOOL_RE) || [''])[0] }))
      .map(r => ({ ...r, score: Math.round(r.volume * r.fit * 10) / 10 }))
      .sort((a, b) => b.score - a.score || b.volume - a.volume || (a.keyword < b.keyword ? -1 : 1));
    if (!kw.length && stored > 0) return { pick: null, skip: { code: 'research_off', text: 'Keyword research is not switched on for this website, so its searches are not used for a tool yet.' } };
    if (!kw.length) return { pick: null, skip: { code: 'no_research', text: 'Keyword research has not run for this website yet, so there is no search to build a tool for.' } };
    if (!cands.length) return { pick: null, skip: { code: 'no_tool_keyword', text: 'Keyword research found no search for a cost, price or calculator that fits what you sell yet.' } };
    return { pick: cands[0], others: cands.slice(1, 4).map(c => ({ keyword: c.keyword, volume: c.volume })), skip: null };
  }
  // the ranking pages whose links we read (tool-looking pages first, then the top results), never the site's own or a competitor's
  function toolPages(pick, site = {}) {
    if (!pick) return []; const own = reg(site.domain);
    const t = (Array.isArray(pick.top10) ? pick.top10 : []).filter(x => x && x.url && x.exact !== false && !x.url_partial && reg(x.url) !== own && reg(x.host || x.url) !== own)
      .sort((a, b) => N(a.pos || 99) - N(b.pos || 99));
    // a calculator / estimator / checker page first, then a cost or price page, then the other top results (a rival's tool page is read too:
    // the sites that link to it are the ones likely to link to a better one)
    const strong = t.filter(x => TOOL_STRONG_RE.test(String(x.url))), tools = t.filter(x => !TOOL_STRONG_RE.test(String(x.url)) && TOOL_PAGE_RE.test(String(x.url))), rest = t.filter(x => !TOOL_PAGE_RE.test(String(x.url)));
    return [...strong, ...tools, ...rest].slice(0, CAPS.tool_pages).map(x => ({ url: String(x.url), pos: N(x.pos), tool_like: TOOL_PAGE_RE.test(String(x.url)) }));
  }
  const toolRequest = (site_id, page) => ({ site_id, kind: 'tool_links', page: page.url, endpoint: 'https://api.dataforseo.com/v3/backlinks/backlinks/live',
    body: [{ target: page.url, mode: 'one_per_domain', backlinks_status_type: 'live', filters: ['dofollow', '=', true], order_by: ['domain_from_rank,desc'], limit: CAPS.tool_rows }] });
  // the answers -> the sites likely to link to a better tool (spam / farms out through the caller's isSpam), plus known resource pages
  function toolLinkers(answers = [], known = [], site = {}, isSpam = () => false) {
    const own = reg(site.domain); const comps = new Set((site.competitors || []).map(reg)); const seen = new Set(); const out = [];
    const itemsOf = (ans) => { const res = ((((ans || {}).tasks || [])[0] || {}).result || [])[0] || {}; return Array.isArray(res.items) ? res.items : []; };
    // R3-14: the link kit's footprint gate (LK.footprints: the same page path or keyword anchor on 3+ sites, sold-link and gambling anchors /
    // titles) over every linking page read, when the kit is inlined, on top of the index's spam score and the caller's isSpam
    const fp = (typeof LK !== 'undefined' && LK.footprints) ? LK.footprints(answers.flatMap(({ ans }) => itemsOf(ans)).map(it => ({ ref_domain: reg(it.domain_from || it.url_from), from_url: String(it.url_from || ''), anchor: String(it.anchor || ''), page_title: String(it.page_from_title || '') })), { domain: site.domain }) : new Map();
    for (const { page, ans } of answers) { const items = itemsOf(ans);
      for (const it of items) { const d = host(it.domain_from || it.url_from); const k = reg(d); if (!d || k === own || comps.has(k) || seen.has(k)) continue;   // R3-14: registrable domains
        if (N(it.backlink_spam_score) > 30 || isSpam(it) || fp.has(k)) continue;
        seen.add(k); out.push({ domain: d, url: String(it.url_from || ''), title: String(it.page_from_title || '').slice(0, 120), links_to: page, rank: N(it.domain_from_rank), via: 'links to a ranking page' }); } }
    out.sort((a, b) => b.rank - a.rank);
    const res = [];
    for (const r of known) { const d = host(r.prospect_domain); const k = reg(d); if (!d || seen.has(k) || k === own || comps.has(k)) continue; if (String(r.type || '') !== 'resource' || REFUSED.test(String(r.status || ''))) continue;
      seen.add(k); res.push({ domain: d, url: String(r.page_url || r.source_url || ''), title: String(r.page_title || '').slice(0, 120), links_to: '', rank: N(r.score), via: 'resource page we already know' });
      if (res.length >= CAPS.resource) break; }
    return [...out.slice(0, CAPS.linkers), ...res];
  }
  // the tool's code: one file, nothing fetched from elsewhere, every rate a [bracketed] assumption (no invented rates)
  const OK_NUMS = new Set(['0', '1', '2', '10', '12', '100', '1000']);
  function toolGate(t = {}) {
    const reasons = []; const code = String(t.code_html || '');
    if (!/<html[\s>]/i.test(code) || !/<\/html>/i.test(code)) reasons.push({ code: 'not_one_file', text: 'The code draft is not one complete HTML file.' });
    if (/<script[^>]+src=|<link[^>]+href=["']?https?:|fetch\(|XMLHttpRequest|import\s*\(/i.test(code)) reasons.push({ code: 'external', text: 'The code draft loads something from another site.' });
    const assumptions = Array.isArray(t.assumptions) ? t.assumptions : [];
    if (!assumptions.length || !assumptions.every(a => /\[[^\]]{3,}\]/.test(String(a.bracket || '')) && code.includes(String(a.bracket || '\u0000')))) reasons.push({ code: 'assumptions', text: 'Every rate the tool uses must be a [bracketed] value you fill in, shown in the code.' });
    const scripts = (code.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || []).join('\n').replace(/\/\/[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, ' ');
    const nums = [...new Set((scripts.match(/(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g) || []).filter(x => !OK_NUMS.has(x)))];
    if (nums.length) reasons.push({ code: 'rate_in_code', text: 'The code has numbers that look like rates (' + nums.slice(0, 4).join(', ') + '). Put each one in a [bracketed] value instead.' });
    const words = [t.outline ? JSON.stringify(t.outline) : '', String(t.intro || '')].join(' ');
    if (/(?:aed|usd|eur|gbp|pkr|sar|\$|€|£)\s?\d|\d[\d,.]*\s?(?:aed|usd|dirhams?|dollars?|rupees?)\b/i.test(words + ' ' + code.replace(/<script[\s\S]*?<\/script>/gi, ' '))) reasons.push({ code: 'price_named', text: 'A price is written in the plan. Prices come from you, as [bracketed] values.' });
    if (!Array.isArray(t.outline) || t.outline.length < 3) reasons.push({ code: 'outline', text: 'The page outline needs at least three sections.' });
    return { status: reasons.length ? 'needs_edit' : 'draft', reasons };
  }
  // one open tool plan per site: a new one only after the last is built or dismissed (never a series of pages)
  const openTool = (rows = []) => rows.filter(r => String(r.kind || '') === 'tool_plan' && /^(draft|needs_edit|approved)$/.test(String(r.status || ''))).sort((a, b) => (String(b.month) > String(a.month) ? 1 : -1))[0] || null;
  const rowKey = (site_id, kind, m) => site_id + ':' + kind + ':' + m;

  // ---------- the asset a Link building pitch of type data_report / tool quotes (read by the Link Builder's writer input) ----------
  function assetFor(job = {}, rows = []) {
    const t = String(job.type || ''); if (t !== 'data_report' && t !== 'tool') return null;
    const kind = t === 'data_report' ? 'data_report' : 'tool_plan'; const tgt = host(job.target_url) + String(job.target_url || '').replace(/^https?:\/\/[^\/]+/, '').replace(/\/+$/, '');
    const mine = rows.filter(r => String(r.site_id || '') === String(job.site_id || r.site_id) && String(r.kind || '') === kind && String(r.published_url || '').trim() && /^(approved|published)$/.test(String(r.status || '')))
      .sort((a, b) => (String(b.month) > String(a.month) ? 1 : -1));
    const r = mine.find(x => (host(x.published_url) + String(x.published_url).replace(/^https?:\/\/[^\/]+/, '').replace(/\/+$/, '')) === tgt) || mine[0]; if (!r) return null;
    if (kind === 'tool_plan') { const tl = jp(r.tool_json, {}); return { kind: 'tool', url: String(r.published_url), name: String(tl.tool_name || r.title || '').slice(0, 120), keyword: String(tl.keyword || '') }; }
    const ps = jp(r.pitches_json, []); const pd = host(job.prospect_domain);
    const pick = (Array.isArray(ps) ? ps : []).find(p => p && Array.isArray(p.for) && p.for.includes(pd)) || (Array.isArray(ps) ? ps[0] : null);
    return pick ? { kind: 'data_report', url: String(r.published_url), title: String(r.title || '').slice(0, 160), figure: String(pick.value || ''), says: String(pick.says || ''), hook: String(pick.hook || '') } : null;
  }

  return { MIN, CAPS, DFS_PER_REQ, month, monthLabel, wilson, namesYou, datasets, figures, fill, allowedOf, reportGate, methodText, writerJob, pitchProspects,
    TOOL_RE, toolKeyword, toolPages, toolRequest, toolLinkers, toolGate, openTool, rowKey, assetFor, host, reg, rivalTerms, namesRival, OFF_TOPIC };
})();
// R3-P6 (backlinks round 3, items 6 and 8): the month's link assets per website - the data report (from its own stored data) and the free
// tool plan (one search with tool intent). Started by the Link Builder after its run (one item per website it ran for) or by hand
// ({ domain | site_id, force? }). Nothing here spends: it decides what is due, computes the report's datasets and figures, picks the tool's
// search and the ranking pages whose links are read (capped), and says plainly why a month is skipped. Due = no row for this month yet
// (a row written today is final for the month: approved and published rows are never replaced; `force` redoes only a draft or a skip).
const CONFIG = { max_sites_per_run: 15, days: 30 };
const { list } = monitorSites('links');
const rows = (n) => { try { return $(n).all().map(i => i.json).filter(r => r && typeof r === 'object' && Object.keys(r).length && !r.error); } catch (e) { return []; } };
const answers = rows('Load AI Answers (LA)'), prompts = rows('Load AI Prompts (LA)'), queries = rows('Load Query History (LA)'), kw = rows('Load KI Keywords (LA)');
const outreachAll = rows('Load Link Outreach (LA)'), prospectsAll = rows('Load Link Prospects (LA)'), stored = rows('Load Data Reports');
// INVARIANTS rule 2 (gate pairs): stored rows are read through the gates that refused them on the way in. Keyword research only through KI's
// own read gate (KI.readable: the kill switch, the website's mode exactly 'on', a row that passed the gate; fails closed), and a known site is
// offered for a pitch only when the competitor gate (OK.sellsSame) does not call it a competing site.
const kiKill = (() => { try { return $('Load KI Kill (LA)').all().map(i => i.json || {}); } catch (e) { return null; } })();
const kiKilled = kiKill === null ? true : kiKill.some(r => String(r.key || '') === 'ki:kill' && /^(1|true|on|yes)$/i.test(String(r.value || '').trim()));
const monRows = rows('Load Monitors');
// R3-7 (review of round 3): the rivals the data report must not name: the Competitors page's (chosen / watched, or a direct / adjacent
// competitor nobody dismissed) and the businesses the stored AI answers named as competitors (their domain and the name the answer used).
// Both are already read by this run (free); the declared list comes with each site (settings.competitors).
const kiCompRows = rows('Load KI Competitors (Mon)');
const rivalsOf = (s, mineAnswers) => { const by = new Map(); const put = (d, n) => { const k = String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/?#:].*$/, '');
    const key = k || ('name:' + String(n || '').toLowerCase().trim()); if (key === 'name:') return; const o = by.get(key) || { domain: k, names: [] }; if (n && !o.names.includes(String(n).trim())) o.names.push(String(n).trim()); by.set(key, o); };
  for (const r of kiCompRows) { if (String(r.site_id || '') !== s.site_id || !r.comp_domain) continue; const st = String(r.status || '').toLowerCase();
    if (['dismissed', 'not_competitor'].includes(st)) continue; if (['chosen', 'watch'].includes(st) || ['direct', 'adjacent'].includes(String(r.class || '').toLowerCase())) put(r.comp_domain, ''); }
  for (const a of mineAnswers) { let ents = []; try { ents = typeof a.entities_json === 'string' ? JSON.parse(a.entities_json || '[]') : (a.entities_json || []); } catch (e) { ents = []; }
    for (const x of Array.isArray(ents) ? ents : []) if (x && x.role === 'competitor') put(/\./.test(String(x.id || '')) ? x.id : (/\./.test(String(x.domain || '')) ? x.domain : ''), x.name); }
  return [...by.values()].slice(0, 80); };
const sitesOf = (sid) => list.find(x => x.site_id === sid) || {};
const notRival = (r) => { const s0 = sitesOf(String(r.site_id || '')); return !OK.sellsSame({ type: String(r.type || ''), domain: String(r.prospect_domain || '').toLowerCase().replace(/^www\./, ''), competitors: (s0.settings || {}).competitors || [],
  serp_rivals: [], ai_rivals: [], topics: [], title: String(r.page_title || ''), url: String(r.page_url || r.source_url || ''), terms: [] }); };
const outreach = outreachAll.filter(notRival), prospects = prospectsAll.filter(notRival);
const kiReadable = (r) => { const mon = monRows.find(x => String(x.site_id || '') === String(r.site_id || '')) || {}; return KI.readable(r, { killed: kiKilled, mode: String(mon.ki_mode || '').trim().toLowerCase(), own_domain: String(r.domain || '') }); };
const now = new Date(); const m = LA.month(now);
const force = /^(true|1|yes)$/i.test(String(trigger.force ?? ''));
const freeOnly = /^(true|1|yes)$/i.test(String(trigger.free_only ?? ''));
const out = [];
for (const s of list.slice(0, CONFIG.max_sites_per_run)) {
  const mine = (r) => String(r.site_id || '') === s.site_id;
  const have = stored.filter(mine);
  const row = (kind) => have.find(r => String(r.kind) === kind && String(r.month) === m) || null;
  const redo = (r) => !r || (force && /^(draft|needs_edit|skipped|failed)$/.test(String(r.status || '')));
  const site = { site_id: s.site_id, domain: s.domain, brand: s.business_name || s.domain, business_type: (s.profile || {}).business_type || '', country: s.country || '', month: m,
    competitors: (s.settings || {}).competitors || [] };
  const job = { site_id: s.site_id, domain: s.domain, month: m, brand: site.brand, request_id: s.request_id || '', report: null, tool: null, notes: [] };
  if (freeOnly) { job.notes.push('a free-only run writes no link assets'); out.push(job); continue; }
  // ---- item 6: the data report ----
  const rr = row('data_report');
  if (redo(rr)) {
    const D = LA.datasets({ answers: answers.filter(mine), prompts: prompts.filter(mine), queries: queries.filter(mine), now, days: CONFIG.days });
    job.report = { key: LA.rowKey(s.site_id, 'data_report', m), datasets: D.datasets, usable: D.usable, figures: D.figures, period: D.period, skip: D.skip,
      method: LA.methodText(D.datasets, D.period), prospects: D.skip ? [] : LA.pitchProspects(outreach.filter(mine), prospects.filter(mine), site),
      writer: D.skip ? null : LA.writerJob(site, D.datasets, D.figures, D.period), competitors: site.competitors, rivals: D.skip ? [] : rivalsOf(s, answers.filter(mine)), facts: [s.business_name, (s.profile || {}).business_type, (s.profile || {}).city, s.country].filter(Boolean).join(' ') };
  } else job.notes.push('the data report for ' + m + ' is already ' + rr.status);
  // ---- item 8: the free tool plan (one open plan per site, never a series of pages) ----
  const tr = row('tool_plan'); const open = LA.openTool(have);
  if (redo(tr) && !(open && open.month !== m)) {
    const K = LA.toolKeyword(kw.filter(r => mine(r) && kiReadable(r)), site, kw.filter(mine).length);
    const pages = K.pick ? LA.toolPages(K.pick, site) : [];
    job.tool = { key: LA.rowKey(s.site_id, 'tool_plan', m), pick: K.pick ? { keyword: K.pick.keyword, volume: K.pick.volume, fit: K.pick.fit, score: K.pick.score, service: K.pick.service, intent: K.pick.intent } : null,
      others: K.others || [], skip: K.skip, pages, requests: pages.map(p => LA.toolRequest(s.site_id, p)), cost_cap_usd: Math.round(pages.length * LA.DFS_PER_REQ * 10000) / 10000,
      known: outreach.filter(mine).concat(prospects.filter(mine)).filter(r => String(r.type || '') === 'resource'), competitors: site.competitors, country: site.country, brand: site.brand, business_type: site.business_type };
  } else job.notes.push(open && open.month !== m ? 'the free tool plan of ' + open.month + ' is still open, so no new one this month' : 'the free tool plan for ' + m + ' is already ' + (tr || {}).status);
  if (job.report || job.tool) out.push(job); else out.push({ ...job, idle: true });
}
const live = out.filter(j => !j.idle && (j.report || j.tool));
return live.length ? live.map(j => ({ json: j })) : [{ json: { nothing_to_do: true, why: out.map(j => j.domain + ': ' + j.notes.join('; ')).join(' | ') || 'no website with Link building on' } }];
