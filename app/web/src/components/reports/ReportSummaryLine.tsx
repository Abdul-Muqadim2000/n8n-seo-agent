import type { ReactNode } from 'react';
import { compactNumber, healthLabelFor, isInternalKey, keyLabel, plural, technicalGrade, valueLabel, type Report } from '@seo/shared';
import { cn } from '@/lib/utils';
import { COPY } from '@/lib/copy';
import { StatusBadge } from '@/components/ui/badge';
import { VerdictBadge } from './kit';

type S = Report['summary'];
const v = (s: S, k: string) => s[k];
const nm = (s: S, k: string): number | null => (typeof s[k] === 'number' && Number.isFinite(s[k] as number) ? (s[k] as number) : null);
const tx = (s: S, k: string): string => (typeof s[k] === 'string' ? (s[k] as string) : '');
const signed = (x: number, digits = 0) => `${x > 0 ? '+' : ''}${x.toFixed(digits)}`;
const pctText = (x: number | null) => (x == null ? null : `${x.toFixed(1).replace(/\.0$/, '')}%`);

/** One line of headline values for a report in lists (verdict, health score, clicks, mention rate, ...). */
export function ReportSummaryLine({ report, className }: { report: Report; className?: string }) {
  const s = report.summary ?? {};
  let badge: ReactNode = null;
  const parts: (string | null | false)[] = [];

  switch (report.stage) {
    case 'content': {
      if (tx(s, 'verdict')) badge = <VerdictBadge verdict={tx(s, 'verdict')} />;
      parts.push(
        nm(s, 'score') != null && `score ${nm(s, 'score')}`,
        nm(s, 'volume') != null && `${compactNumber(nm(s, 'volume'))} searches/mo`,
        nm(s, 'difficulty') != null && `KD ${nm(s, 'difficulty')}`,
        nm(s, 'ladderRung') != null && `ladder rung ${nm(s, 'ladderRung')}`,
        v(s, 'hasPage') === true ? 'page written' : 'verdict and keyword report',
        tx(s, 'qa') && tx(s, 'qa').replace(/^Quality check:\s*/i, 'QA: '),
      );
      break;
    }
    case 'keyword_strategy':
      parts.push(
        tx(s, 'startWith') && `start with "${tx(s, 'startWith')}"`,
        nm(s, 'priority') != null && `${nm(s, 'priority')} priority keywords`,
        nm(s, 'quickWins') != null && `${nm(s, 'quickWins')} quick wins`,
        nm(s, 'researched') != null && `${compactNumber(nm(s, 'researched'))} researched`,
      );
      break;
    case 'site_audit':
    case 'full_report': {
      const score = nm(s, 'healthScore');
      // CR17-C (client report 2026-11-17 C3): the audit score is Technical health (a full report's is SEO health), the grade "(technical)"
      if (score != null) badge = <StatusBadge tone={score >= 80 ? 'good' : score >= 60 ? 'warning' : 'critical'}>{`${healthLabelFor(report.stage)} ${score}${tx(s, 'grade') ? ` · ${technicalGrade(score)?.label ?? tx(s, 'grade')}` : ''}`}</StatusBadge>;
      parts.push(
        nm(s, 'critical') != null && `${nm(s, 'critical')} critical`,
        nm(s, 'high') != null && `${nm(s, 'high')} high`,
        nm(s, 'medium') != null && `${nm(s, 'medium')} medium`,
        nm(s, 'scoreDelta') != null && `${signed(nm(s, 'scoreDelta')!)} pts since last audit`,
      );
      break;
    }
    case 'ladder_plan':
      if (tx(s, 'refused')) badge = <StatusBadge tone={tx(s, 'refused') === 'duplicate' ? 'warning' : 'critical'}>{tx(s, 'refused') === 'duplicate' ? 'Not planned: ladder exists' : 'Not planned: not realistic'}</StatusBadge>;
      else if (tx(s, 'feasibility')) badge = /^(GO|AVOID)/i.test(tx(s, 'feasibility')) ? <VerdictBadge verdict={tx(s, 'feasibility')} /> : <StatusBadge tone="neutral">{tx(s, 'feasibility')}</StatusBadge>;
      parts.push(
        tx(s, 'head') && `"${tx(s, 'head')}"`,
        !tx(s, 'refused') && tx(s, 'plan'),
        !tx(s, 'refused') && nm(s, 'pages') != null && `${nm(s, 'pages')} pages`,
        nm(s, 'writeNow') ? `${nm(s, 'writeNow')} written now` : null,
      );
      break;
    case 'rank_tracker':
      parts.push(
        tx(s, 'head') && `"${tx(s, 'head')}"`,
        nm(s, 'positions') != null && `${nm(s, 'positions')} pages checked`,
        nm(s, 'gains') ? `${nm(s, 'gains')} up` : null,
        nm(s, 'drops') ? `${nm(s, 'drops')} down` : null,
        nm(s, 'shareOfVoice') != null ? `${nm(s, 'shareOfVoice')}% share of voice` : null,
        nm(s, 'aiOverviews') ? `AI Overview on ${nm(s, 'aiOverviews')}` : null,
      );
      break;
    case 'site_tracker':
      parts.push(
        // R113: the list line follows the significance test too, a change the test calls not real is "within normal variation"
        nm(s, 'clicks') != null && `${compactNumber(nm(s, 'clicks'))} clicks${nm(s, 'clicksPct') != null ? ` (${signed(nm(s, 'clicksPct')!, 1)}%)` : tx(s, 'clicksChange') ? ` (${tx(s, 'clicksChange')})` : ''}`,
        nm(s, 'impressions') != null && `${compactNumber(nm(s, 'impressions'))} impressions`,
        nm(s, 'sessions') != null && `${compactNumber(nm(s, 'sessions'))} organic sessions`,
        nm(s, 'actions') ? `${nm(s, 'actions')} actions` : null,
        nm(s, 'foundLive') ? `${nm(s, 'foundLive')} page${nm(s, 'foundLive') === 1 ? '' : 's'} found live` : null,
      );
      break;
    case 'site_tracker_setup':
      // CR17-I (F8): this callback carries the website's OWN list only; "tracked keywords" also counts the keyword ladders (Settings and the
      // Overview, shared/src/tracked-keywords.ts), so the line names what it counts instead of reading "0 keywords tracked"
      parts.push(
        nm(s, 'keywords') != null && (nm(s, 'keywords') ? `${nm(s, 'keywords')} of your own keyword${nm(s, 'keywords') === 1 ? '' : 's'} added` : 'no keyword of your own: your keyword ladders are checked'),
        'first report in a few minutes',
      );
      break;
    case 'ai_visibility':
      parts.push(
        nm(s, 'mentionRate') != null && `named in ${pctText(nm(s, 'mentionRate'))} of answers`,
        nm(s, 'citationRate') != null && `cited ${pctText(nm(s, 'citationRate'))}`,
        nm(s, 'shareOfVoice') != null && `share of voice ${pctText(nm(s, 'shareOfVoice'))}`,
        nm(s, 'questions') != null && `${nm(s, 'questions')} questions`,
        nm(s, 'aiSessions') != null && `${compactNumber(nm(s, 'aiSessions'))} AI visits`,
        nm(s, 'wrongClaims') ? plural(nm(s, 'wrongClaims')!, 'wrong claim') : null,
      );
      break;
    case 'ai_pulse':
      parts.push(nm(s, 'alerts') ? `${plural(nm(s, 'alerts')!, 'change')} in today's AI answers` : 'no change', nm(s, 'mentionRate') != null && `named in ${pctText(nm(s, 'mentionRate'))} of ${nm(s, 'samples') ?? 0} answers`);
      break;
    case 'index_coverage':
      parts.push(
        // N-app-6: a run that could not check the website says so first; its figures are the last check's
        s.failed === true ? 'could not check the website this time' : null,
        // TR28-F H5: the Indexing page's figure (in Google of the pages that should be); a report stored before it says "pages we know"
        nm(s, 'shouldBe') != null
          ? `${compactNumber(nm(s, 'inGoogle') ?? 0)} of ${compactNumber(nm(s, 'shouldBe'))} pages that should be in Google are in search${s.failed === true ? ' (last check)' : ''}`
          : nm(s, 'known') != null && `${compactNumber(nm(s, 'indexed') ?? 0)} of ${compactNumber(nm(s, 'known'))} addresses we know are in Google search${s.failed === true ? ' (last check)' : ''}`,
        nm(s, 'siteFixes') ? `${nm(s, 'siteFixes')} to fix on your website` : null,
        // wave 3: pages Google has not visited after 3 weeks need the client
        nm(s, 'escalated') ? `${nm(s, 'escalated')} not visited by Google after 3 weeks` : null,
        nm(s, 'dropped') ? `${nm(s, 'dropped')} dropped out` : null,
        nm(s, 'backlogLeft') ? `${compactNumber(nm(s, 'backlogLeft'))} not checked yet` : null,
        typeof s.updateRollingOut === 'string' && s.updateRollingOut ? `${s.updateRollingOut} rolling out` : null,
      );
      break;
    case 'ai_growth':
      parts.push(s.dryRun === true ? 'dry run: nothing submitted' : nm(s, 'submitted') ? `${plural(nm(s, 'submitted')!, 'page')} sent to Bing / IndexNow` : null, nm(s, 'avgScore') != null && `key pages ${nm(s, 'avgScore')}/100 AI-ready`, nm(s, 'earned') ? `${plural(nm(s, 'earned')!, 'page')} AI cites without you` : null, nm(s, 'targets') ? `${plural(nm(s, 'targets')!, 'question')} queued` : null);
      break;
    case 'backlinks':
      parts.push(
        nm(s, 'referringDomains') != null && `${compactNumber(nm(s, 'referringDomains'))} referring sites`,
        nm(s, 'lost') != null && `${nm(s, 'lost')} lost${nm(s, 'importantLost') ? ` (${nm(s, 'importantLost')} important)` : ''}`,
        nm(s, 'spammy') ? `${nm(s, 'spammy')} spammy` : null,
        nm(s, 'prospects') ? `${nm(s, 'prospects')} prospects` : null,
      );
      break;
    case 'link_builder':
      parts.push(
        // LT-G4 (TR28 M33): the run's own new pitches; pitches from earlier weeks still waiting are on the Link building page
        nm(s, 'drafted') != null && `${nm(s, 'drafted')} new pitch${nm(s, 'drafted') === 1 ? '' : 'es'} this run`,
        nm(s, 'press') ? plural(nm(s, 'press')!, 'journalist request') : null,
        nm(s, 'listingsMissing') ? `${plural(nm(s, 'listingsMissing')!, 'listing')} to add` : null,
        nm(s, 'redirects') ? plural(nm(s, 'redirects')!, 'redirect') : null,
        nm(s, 'impactReads') ? plural(nm(s, 'impactReads')!, 'impact read') : null,
      );
      break;
    case 'published':
      if (typeof v(s, 'live') === 'boolean') badge = <StatusBadge tone={v(s, 'live') ? 'good' : 'critical'}>{v(s, 'live') ? 'Live' : 'Not reachable'}</StatusBadge>;
      // 2026-10-27: the page answered but was not the page that was written, so nothing was marked published
      if (v(s, 'live') === true && v(s, 'recorded') === false) badge = <StatusBadge tone="warning">Not marked: check the address</StatusBadge>;
      parts.push(nm(s, 'passed') != null && `${nm(s, 'passed')} checks passed`, nm(s, 'failed') ? `${nm(s, 'failed')} to fix` : null);
      break;
    case 'profile':
      parts.push(nm(s, 'eeatScore') != null && `E-E-A-T ${nm(s, 'eeatScore')}%`, nm(s, 'localScore') != null && `local details ${nm(s, 'localScore')}%`);
      break;
    case 'console_checkin':
      if (v(s, 'manualAction') === true || v(s, 'securityIssue') === true) badge = <StatusBadge tone="critical">Issue reported</StatusBadge>;
      parts.push(tx(s, 'month'), v(s, 'manualAction') === false && 'no manual action', v(s, 'securityIssue') === false && 'no security issue');
      break;
    case 'content_cadence':
      parts.push(tx(s, 'week') && `week of ${tx(s, 'week')}`, nm(s, 'pages') != null && `${nm(s, 'pages')} page${nm(s, 'pages') === 1 ? '' : 's'} being written`, nm(s, 'upcoming') ? `${nm(s, 'upcoming')} queued` : null);
      break;
    case 'site_description':
      parts.push(tx(s, 'name'), tx(s, 'summary'));
      break;
    // KI (2026-11-08, A1_ROUTES summary keys): the counts in words, a partial run said calmly, a Trial run marked
    case 'ki_competitors':
    case 'ki_research':
      if (s.trial === true) badge = <StatusBadge tone="accent">Trial</StatusBadge>;
      else if (s.partial === true || tx(s, 'status') === 'partial') badge = <StatusBadge tone="warning">Part could not be read</StatusBadge>;
      parts.push(
        nm(s, 'competitors') != null && `${nm(s, 'competitors')} competitor${nm(s, 'competitors') === 1 ? '' : 's'} found`,
        nm(s, 'listings') ? `${nm(s, 'listings')} list${nm(s, 'listings') === 1 ? '' : 's'} to join` : null,
        nm(s, 'clusters') != null && `${nm(s, 'clusters')} topic${nm(s, 'clusters') === 1 ? '' : 's'}`,
        nm(s, 'striking') ? COPY.reports.strikingCount(nm(s, 'striking') as number) : null,
        nm(s, 'gaps') ? `${nm(s, 'gaps')} gap${nm(s, 'gaps') === 1 ? '' : 's'}` : null,
        nm(s, 'plan') ? `${nm(s, 'plan')} step${nm(s, 'plan') === 1 ? '' : 's'} in the plan` : null,
      );
      break;
    case 'ki_competitors_started':
    case 'ki_research_started':
    case 'case_study_started':
    case 'ai_visibility_started':
    case 'backlinks_started':
      parts.push(nm(s, 'eta') != null && `ready in about ${nm(s, 'eta')} min`, tx(s, 'summary'));
      break;
    case 'rejected':
      badge = <StatusBadge tone="critical">Rejected</StatusBadge>;
      parts.push(tx(s, 'error'));
      break;
    case 'console_alert':
      if (tx(s, 'severity')) badge = <StatusBadge tone={/crit|high/i.test(tx(s, 'severity')) ? 'critical' : 'warning'}>{tx(s, 'severity')}</StatusBadge>;
      parts.push(tx(s, 'subject') || tx(s, 'kind'));
      break;
    case 'cycle_preview':
      // TR28-H (M1): the "Coming up" plan's figures in words (it fell to the default below: "needsOk: 3", "cycle: 2026-11-26")
      parts.push(
        tx(s, 'cycle') && `for the weekly run of ${valueLabel(tx(s, 'cycle'))}`,
        nm(s, 'automatic') ? `${plural(nm(s, 'automatic')!, 'page')} written automatically` : null,
        nm(s, 'needsOk') ? `${plural(nm(s, 'needsOk')!, 'item')} waiting for your OK` : null,
        s.waitingForKeyword === true ? 'waiting for you to choose a keyword' : null,
      );
      break;
    default:
      // TR28-H (M1): any other stage's first figures, each named in words (keyLabel), never the stored key, an id or an ISO time
      parts.push(
        ...Object.entries(s)
          .filter(([k, x]) => (typeof x === 'string' || typeof x === 'number') && !isInternalKey(k))
          .slice(0, 3)
          .map(([k, x]) => `${keyLabel(k)}: ${valueLabel(x)}`),
      );
  }
  const items = parts.filter((x): x is string => typeof x === 'string' && !!x);
  if (!badge && !items.length) return null;
  // short headline values become chips; a long sentence (a description, an error) stays a clamped line of text
  const chips = items.filter((x) => x.length <= 44);
  const text = items.filter((x) => x.length > 44).join(' · ');
  return (
    <span className={cn('flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-ink-2', className)}>
      {badge}
      {chips.map((c, i) => (
        <span key={i} title={c} className="inline-flex h-6 max-w-full items-center rounded-full bg-surface-2 px-2 text-xs font-medium text-ink-2">
          <span className="truncate">{c}</span>
        </span>
      ))}
      {text && <span className="min-w-0 basis-full line-clamp-2">{text}</span>}
    </span>
  );
}
