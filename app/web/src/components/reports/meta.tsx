import type { ReactNode } from 'react';
import {
  Activity,
  AlertOctagon,
  Award,
  BadgeCheck,
  BellRing,
  Bot,
  CalendarClock,
  FileSearch,
  ChartNoAxesColumnIncreasing,
  ClipboardCheck,
  FileText,
  Gauge,
  Link2,
  PenLine,
  Rocket,
  Scale,
  ScanText,
  Search,
  Swords,
  Telescope,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { aiFormPageType, aiTargetInput, COUNTRY_NAMES, MODE_IDS, MODES, PAGE_TYPE_VALUES, STAGE_LABELS, type CountryName, type ModeCategory, type ModeId, type PageType } from '@seo/shared';
import { IconTile } from '@/components/ui/icon-tile';

const MODE_ICON: Record<ModeId, (cls?: string) => ReactNode> = {
  verdict: (c) => <Scale className={c} aria-hidden />,
  keyword: (c) => <PenLine className={c} aria-hidden />,
  discover: (c) => <Telescope className={c} aria-hidden />,
  describe: (c) => <ScanText className={c} aria-hidden />,
  audit: (c) => <Gauge className={c} aria-hidden />,
  ladder: (c) => <ChartNoAxesColumnIncreasing className={c} aria-hidden />,
  track: (c) => <Activity className={c} aria-hidden />,
  published: (c) => <Rocket className={c} aria-hidden />,
  checkin: (c) => <ClipboardCheck className={c} aria-hidden />,
  case_study: (c) => <Award className={c} aria-hidden />,
  profile: (c) => <UserCheck className={c} aria-hidden />,
  ai_visibility: (c) => <Bot className={c} aria-hidden />,
  backlinks: (c) => <Link2 className={c} aria-hidden />,
  // KI (2026-11-08; review CONSISTENCY L1): one icon per capability, the sidebar's (Swords for Competitors, Telescope for Keyword research)
  competitors: (c) => <Swords className={c} aria-hidden />,
  keyword_research: (c) => <Telescope className={c} aria-hidden />,
};

export const isModeId = (v: unknown): v is ModeId => typeof v === 'string' && (MODE_IDS as readonly string[]).includes(v);

export function ModeIcon({ mode, className }: { mode: ModeId | string; className?: string }) {
  return <>{isModeId(mode) ? MODE_ICON[mode](className) : <FileText className={className} aria-hidden />}</>;
}

/** The icon in a soft blue tile, for list rows and cards. */
export function ModeGlyph({ mode, className, size = 'md' }: { mode: ModeId | string; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <IconTile tone="blue" size={size} className={className}>
      <ModeIcon mode={mode} />
    </IconTile>
  );
}

export const CATEGORY_ICON: Record<ModeCategory, ReactNode> = {
  keywords: <Search className="size-4" aria-hidden />,
  content: <PenLine className="size-4" aria-hidden />,
  technical: <Gauge className="size-4" aria-hidden />,
  growth: <TrendingUp className="size-4" aria-hidden />,
  tracking: <Activity className="size-4" aria-hidden />,
  brand: <BadgeCheck className="size-4" aria-hidden />,
};

/** The mode a callback stage belongs to (for icons on report rows). */
const STAGE_MODE: Record<string, ModeId> = {
  site_description: 'describe',
  keyword_strategy: 'discover',
  content: 'keyword',
  site_audit: 'audit',
  full_report: 'audit',
  ladder_plan: 'ladder',
  rank_tracker: 'ladder',
  site_tracker_setup: 'track',
  site_tracker: 'track',
  content_cadence: 'keyword',
  published: 'published',
  console_checkin: 'checkin',
  profile: 'profile',
  case_study_started: 'case_study',
  ai_visibility_started: 'ai_visibility',
  ai_visibility: 'ai_visibility',
  ai_pulse: 'ai_visibility',
  ai_growth: 'ai_visibility',
  backlinks_started: 'backlinks',
  backlinks: 'backlinks',
  link_builder: 'backlinks',
  index_coverage: 'audit',
  ki_competitors_started: 'competitors',
  ki_competitors: 'competitors',
  ki_research_started: 'keyword_research',
  ki_research: 'keyword_research',
};

export function StageGlyph({ stage, size = 'md', report }: { stage: string; size?: 'sm' | 'md'; /** tells a verdict-only content report apart */ report?: ReportLike }) {
  // status stages keep their status tile (rejected = critical, Search Console alert = warning); everything else is a blue category tile
  const tone = stage === 'rejected' ? 'critical' : stage === 'console_alert' ? 'warning' : 'blue';
  return (
    <IconTile tone={tone} size={size}>
      <StageIcon stage={stage} report={report} />
    </IconTile>
  );
}

/** The bare icon of a report stage (for eyebrows and chips). */
export function StageIcon({ stage, report, className }: { stage: string; report?: ReportLike; className?: string }) {
  if (stage === 'rejected') return <AlertOctagon className={className} aria-hidden />;
  if (stage === 'console_alert') return <BellRing className={className} aria-hidden />;
  if (stage === 'content_cadence') return <CalendarClock className={className} aria-hidden />;
  if (stage === 'index_coverage') return <FileSearch className={className} aria-hidden />;
  return <ModeIcon mode={report && isVerdictOnly(report) ? 'verdict' : (STAGE_MODE[stage] ?? 'describe')} className={className} />;
}

type ReportLike = { stage: string; title?: string | null; summary?: Record<string, unknown> | null; files?: { fileName: string }[] };

/** A content report from a verdict run: no page, its title and files say "verdict". */
export function isVerdictOnly(r: ReportLike): boolean {
  return r.stage === 'content' && r.summary?.hasPage === false && (/^verdict\b/i.test(r.title ?? '') || !!r.files?.some((f) => /keyword-verdict/i.test(f.fileName)));
}

/**
 * What a report is ("Weekly site report", "Keyword verdict" ...). Pass the report to tell content reports apart: "Page / keyword report"
 * is only right when a page was written.
 */
export const stageLabel = (stage: string, report?: ReportLike) => {
  if (report && stage === 'content' && report.summary?.hasPage === false) return isVerdictOnly(report) ? 'Keyword verdict' : 'Keyword report';
  return STAGE_LABELS[stage] ?? stage.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
};
/** H3 (2026-10-28): a `finalize` run (the final version of a written page) is not a tool form, so it has no MODES entry */
export const modeTitle = (mode: string) => (isModeId(mode) ? MODES[mode].title : mode === 'finalize' ? 'Final version of a page' : mode === 'snippet_options' ? 'Titles and descriptions for a page' : mode);

/** Page types the engine writes in reports ("Location Page", "Comparison Page", "Guide-style Service Page (...)") mapped to the form's options. */
export function normalizePageType(v: unknown): PageType {
  const s = String(v ?? '').toLowerCase();
  const exact = PAGE_TYPE_VALUES.find((p) => p.toLowerCase() === s);
  if (exact) return exact;
  if (/pillar|hub/.test(s)) return 'Pillar Page';
  if (/local|location|city/.test(s)) return 'Local Page';
  if (/^blog|article|news|comparison|listicle|faq/.test(s)) return 'Blog Post';
  if (/^guide|how.?to|tutorial/.test(s)) return 'Guide';
  if (/landing/.test(s)) return 'Landing Page';
  if (/product/.test(s)) return 'Product Page';
  return 'Service Page';
}

export const isCountry = (v: unknown): v is CountryName => typeof v === 'string' && (COUNTRY_NAMES as readonly string[]).includes(v);

/** Form values for the "Write a page" tool from a keyword the engine suggested. */
export function keywordPrefill(k: { keyword: string; pageType?: unknown; country?: unknown; existingPageUrl?: unknown }): Record<string, unknown> {
  const out: Record<string, unknown> = { keyword: k.keyword };
  if (k.pageType) out.pageType = normalizePageType(k.pageType);
  if (isCountry(k.country)) out.country = k.country;
  if (typeof k.existingPageUrl === 'string' && /^https?:\/\//.test(k.existingPageUrl)) out.existingPageUrl = k.existingPageUrl;
  return out;
}

/** An engine `api_body` (snake_case, as n8n takes it) -> the app's form values for that mode. */
export function prefillFromApiBody(body: Record<string, unknown>): { mode: ModeId; prefill: Record<string, unknown> } | null {
  const mode = String(body.mode ?? '');
  if (mode === 'keyword') {
    const prefill = keywordPrefill({ keyword: String(body.keyword ?? ''), pageType: body.page_type, country: body.country, existingPageUrl: body.existing_page_url });
    // client report 2026-11-16 (review M1): a page for an AI question keeps its AI target and a page type the form accepts for it ("Comparison
    // Page" is a guide, never a blog post). The question's own search and its state come from the shared resolver (reports/actions.tsx)
    const aiTarget = aiTargetInput(body.ai_target ?? body.aiTarget);
    if (aiTarget) {
      const refresh = typeof prefill.existingPageUrl === 'string' && !!prefill.existingPageUrl;
      prefill.pageType = aiFormPageType(body.page_type, { kind: refresh ? 'refresh' : 'answer', pageUrl: refresh ? String(prefill.existingPageUrl) : '' });
      prefill.aiTarget = { ...aiTarget, kind: refresh ? 'refresh' : 'answer' };
    }
    const receive = Array.isArray(body.receive) ? body.receive.map((x) => String(x).toLowerCase()) : null;
    if (receive?.length) {
      prefill.receiveReport = receive.some((r) => r.includes('report'));
      prefill.receiveContent = receive.some((r) => r.includes('content'));
    }
    return prefill.keyword ? { mode: 'keyword', prefill } : null;
  }
  if (mode === 'ladder' && body.keyword) return { mode: 'ladder', prefill: { keyword: String(body.keyword), ...(isCountry(body.country) ? { country: body.country } : {}) } };
  if (mode === 'audit') return { mode: 'audit', prefill: { reportType: /full/i.test(String(body.report_type ?? '')) ? 'full' : 'site_audit' } };
  if (mode === 'published' && body.keyword) return { mode: 'published', prefill: { keyword: String(body.keyword), publishedUrl: String(body.published_url ?? '') } };
  if (isModeId(mode)) return { mode, prefill: {} };
  return null;
}
