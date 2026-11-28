import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, isValid, parseISO } from 'date-fns';
import { ArrowRight, BarChart3, FileSearch, FileText, Hand, Lightbulb, ListChecks, MessagesSquare, MousePointerClick, PenLine, Rocket, Search, ShieldAlert, Tags, TrendingUp, Workflow } from 'lucide-react';
import type { ReportDetail, Run } from '@seo/shared';
import { api } from '@/lib/api';
import { useOrgCtx } from '@/lib/context';
import { noRetryOn4xx, qk } from '@/lib/queries';
import { paths } from '@/lib/paths';
import { ButtonLink } from '@/components/ui/button';
import { Callout } from '@/components/ui/feedback';
import { Delta, ExternalLink, KeyValue } from '@/components/ui/misc';
import { ChartCard, TimeSeriesChart } from '@/components/charts';
import { CountUp, HeroStat, Stagger } from '@/components/insight';
import { absolutePageUrl, ArticleViewer, findPlaceholders } from './article';
import { CmsPublishPanel } from './CmsPublish';
import { aiTargetInput, cleanMetaDescription, deliveryOf, duplicateOwnPageOf, duplicatePagesOf, pathOfUrl, draftNextStep, gradeDisplay, holdButtons, holdLadderLine, holdOf, holdTitle, ladderInputOf, ownerEdits, PAGE_TYPE_VALUES, pageUpdateOf, payloadKeepsPageSearch, updateHeadline, type AiTargetInput, type HoldInfo } from '@seo/shared';
import { RungTip, UpdateBanner } from '@/components/site/PageUpdate';
import { DeliveryCallout, PageReview } from './review/ReviewPanels';
import { Block, Bullets, Chips, Facts, has, CreditsCard, n, num, obj, objs, plural, str, strs, usd, verdictLabel, type P } from './kit';
import { keywordPrefill } from './meta';
import { ChartTitle, ReportHero, ScoreMark, TickGrid, WordValue } from './visuals';
import { AUTOPILOT_SCREEN_GUIDES } from '@seo/shared/guide-links';
import { GuideButton } from '@/components/guide';

const monthLabel = (m: unknown) => {
  const d = parseISO(`${String(m)}-01`);
  return isValid(d) ? format(d, 'MMM yy') : String(m ?? '');
};

/** Verdict, keyword data and (for page runs) the finished article. Also used for verdict-only runs and case-study pages. */
export function ContentReport({ report }: { report: ReportDetail }) {
  const { org, can } = useOrgCtx();
  const p = report.payload;
  const kd = obj(p.keyword_data);
  const meta = obj(p.meta);
  const html = str(p.html);
  const markdown = str(p.markdown);
  const keyword = str(p.keyword) || str(meta.primary_keyword);
  const verdict = str(p.verdict);
  const score = num(p.score);
  const reasons = strs(p.reasons);
  const risks = strs(p.risks);
  const secondary = strs(p.secondary_keywords);
  const trend = useMemo(
    () =>
      objs(kd.monthly_trend)
        .map((m) => ({ month: str(m.month), searches: num(m.searches) }))
        .filter((m) => m.month)
        .sort((a, b) => a.month.localeCompare(b.month)),
    [kd.monthly_trend],
  );
  const cbs = obj(kd.competitor_backlink_strength);
  const ladderHead = str(p.ladder_head) || str(obj(meta.ladder).head_keyword);
  const rung = num(p.ladder_rung) ?? num(obj(meta.ladder).rung);
  // CR26 (client report 2026-11-26, PLAN O3 / C2): a run that improves a live page is a new version of it (the engine's `update`, else the
  // page the run improved): the hero says so, a callout says what to do, the meta panel shows the address to keep, the files carry its slug
  const update = useMemo(() => pageUpdateOf(p), [p]);
  const keepsSearch = useMemo(() => payloadKeepsPageSearch(p), [p]);   // CR26 fix round (M4): one rule with the Content card and the form
  const slug = update?.slug || str(meta.slug) || keyword.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'page';
  const existing = obj(p.existing_page);
  const pageRole = str(meta.page_role);
  const qa = str(p.qa_summary) || str(meta.qa_summary);
  // R11 (re-rating, 2026-10-13): a run that used up its editing rounds with the quality gate still failing is delivered as a DRAFT.
  // Exec 521 shipped a page with 12 placeholders and 40% topic coverage against a target of 68 while the app showed only
  // "Quality check: 6 item(s) to review". The engine now says so outright (`qa_not_ready`, `qa_label`, `qa_reasons`, meta.quality,
  // meta.publishable), with the LAST quality round's counts, and this page leads with it.
  const quality = obj(p.qa_quality ?? meta.quality);
  const notReady = p.qa_not_ready === true || quality.not_ready === true;
  const publishable = p.qa_publishable === true || meta.publishable === true || quality.publishable === true;
  const qaLabel = str(p.qa_label) || str(quality.label);
  const qaReasons = strs(p.qa_reasons ?? quality.reasons);
  const qaOk = !notReady && (publishable || /passed/i.test(qa));
  const country = str(p.country);
  const volume = num(kd.search_volume);
  const kdValue = num(kd.keyword_difficulty);
  const words = num(meta.word_count);
  const contentScore = num(meta.content_score);
  const avoid = verdict.toUpperCase() === 'AVOID';
  // W0-D (2026-10-29): a page the engine held for the client's OK before writing (nothing written, only the check used), or, for a page the
  // autopilot started, what the same check would have asked (trial mode: the page is written)
  const hold = useMemo(() => holdOf(p), [p]);
  const held = !!hold && hold.held && !html;
  // W07-A (2026-10-31): the pages this check stands on could not be read (the service that reads web pages refused, and the fallback read
  // failed too), so there is no verdict, no score, no hold and no page; the report says why and asks for a run later
  const unread = obj(p.pages_unread);
  const pagesUnread = !html && !!str(unread.reason);
  // H3 (2026-10-28): a page written since H1 says what the client receives (ready / ready with questions / not ready) and its grade is
  // measured on the DELIVERED page. Older reports keep the finish-by-hand path below.
  const hasDelivery = !!html && !!(str(p.qa_delivery_status) || str(meta.delivery_status) || str(quality.delivery_status));
  const delivery = useMemo(() => deliveryOf(p), [p]);

  // Pre-launch run 2026-10-21 (B1): a page the quality check refused is a draft to finish by hand, never a page to publish as it is. It
  // offers no "Send it now", its content score is not the headline, and its next step is the engine's own
  // (`qa_next_step`, with each bracket in `qa_owner_edits`): edit the draft, never a paid re-run (E-QA). Older reports get the same advice.
  const nextStep = notReady ? draftNextStep(p) : '';
  const edits = notReady ? ownerEdits(p) : [];
  // 2026-10-23 (techand.ai on production): a client finished a not-ready draft in the Word file, published it, and found no way here to
  // say so (B1 had removed the button while this page still told them to use it). The draft is finished OUTSIDE the app, so the button
  // is back on it too, second to the edits: the live check reads the published page and names any bracket still on it. It carries the
  // draft's keyword and the engine request id that wrote it, so the check marks this draft published, whatever is typed.
  const publishLinkEl = html && can('member') && (
    <ButtonLink
      to={paths.tool(org.id, 'published', {
        siteId: report.siteId,
        // the form asks for a full https:// address: prefill only one built from the website's domain, never a bare path
        prefill: {
          keyword,
          publishedUrl: absolutePageUrl(update?.url || str(meta.suggested_url), str(p.domain) || str(meta.domain) || report.siteDomain || ''),
          ...(/^[A-Za-z0-9:_.-]{1,120}$/.test(str(p.request_id)) ? { contentRequestId: str(p.request_id) } : {}),
        },
      })}
      variant={notReady ? 'secondary' : 'primary'}
      size="sm"
      icon={<Rocket className="size-4" />}
    >
      I published this page
    </ButtonLink>
  );
  // with the delivered status, publishing follows the approval (the review's last card); the hero leads to the questions instead
  const publishLink = hasDelivery ? null : publishLinkEl;
  // LR28 E (devaicon.com Issues-4 #4): a page held because the website already has a page for the same search leads with the way out: use
  // this text as the new version of the page it was written for (or the page the check found; the review's first choice, no new run),
  // never only "Answer N questions"
  const dupPages = useMemo(() => (hasDelivery ? duplicatePagesOf(p) : []), [hasDelivery, p]);
  const dupLink = dupPages.length > 0 && can('member') && (
    <ButtonLink to="#duplicate" variant="primary" size="sm" icon={<ArrowRight className="size-4" />}>
      Make it the new version of {pathOfUrl((duplicateOwnPageOf(p) ?? dupPages[0]!).url)}
    </ButtonLink>
  );
  const questionsLink = hasDelivery && delivery.questionCount > 0 && (
    <ButtonLink to="#questions" variant={dupLink ? 'secondary' : 'primary'} size="sm" icon={<ListChecks className="size-4" />}>
      Answer {delivery.questionCount} {delivery.questionCount === 1 ? 'question' : 'questions'}
    </ButtonLink>
  );
  const writeLink = !html && !held && can('member') && keyword && !avoid && (
    <ButtonLink
      to={paths.tool(org.id, 'keyword', { siteId: report.siteId, prefill: keywordPrefill({ keyword, pageType: p.recommended_page, country }) })}
      variant="primary"
      size="sm"
      icon={<PenLine className="size-4" />}
    >
      Write this page
    </ButtonLink>
  );

  const details = [
    str(p.recommended_page) && `Recommended page: ${str(p.recommended_page)}`,
    country && `Market: ${country}`,
    str(p.domain) && str(p.domain) !== report.siteDomain && `Website: ${str(p.domain)}`,
    str(p.emailed_to) && `E-mailed to ${str(p.emailed_to)}`,
  ].filter(Boolean);
  const eyebrowExtra = [update && html ? updateHeadline(update) : '', pageRole && pageRole !== 'standard' ? `${pageRole.replace(/_/g, ' ')} page` : '', ladderHead ? `${rung != null ? (rung >= 4 ? 'Main page · ' : `Rung ${rung} · `) : ''}ladder for "${ladderHead}"` : ''].filter(Boolean).join(' · ');
  const rungTip = !!ladderHead && rung != null && rung < 4;

  return (
    <Stagger className="space-y-5">
      <ReportHero
        report={report}
        eyebrow={
          eyebrowExtra ? (
            <span className="inline-flex items-center gap-1 normal-case">
              {eyebrowExtra}
              {rungTip && <RungTip className="-my-1" />}
            </span>
          ) : undefined
        }
        title={held && hold ? <>{holdTitle(keyword, hold)}</> : pagesUnread ? <>We could not read the pages this check needs for "{keyword || 'this keyword'}"</> : hasDelivery ? <>"{keyword || 'Your page'}": {delivery.headline}</> : html ? (notReady ? <>The draft for "{keyword || 'this keyword'}" needs your edits before you publish it</> : <>The page for "{keyword || 'this keyword'}" is written</>) : verdict ? <>{verdictLabel(verdict)}: "{keyword || 'Keyword'}"</> : keyword || 'Keyword'}
        description={details.length ? details.join(' · ') : undefined}
        aside={
          hasDelivery ? (
            <ScoreMark
              score={delivery.grade}
              display={delivery.gradeLabel === '95+' ? '95+' : undefined}
              label="Grade of the page you receive"
              status={delivery.status === 'not_ready' ? 'Not ready' : delivery.status === 'needs_work' ? 'Needs work' : delivery.status === 'unknown' ? 'Not checked' : 'Ready to publish'}
              statusTone={delivery.status === 'not_ready' ? 'critical' : delivery.status === 'needs_work' || delivery.status === 'unknown' ? 'warning' : 'good'}
              caption={delivery.firstDraftReview != null ? `Measured after every fix. The first draft, before any fix, was rated ${delivery.firstDraftReview}/100.` : 'Measured on the page you receive, after every fix.'}
            />
          ) : html && notReady ? (
            <ScoreMark
              score={null}
              label="Quality check"
              status="Not ready to publish"
              statusTone="critical"
              caption={edits.length ? `${edits.length} ${edits.length === 1 ? 'bracket' : 'brackets'} to fill in or delete by hand: see the list below` : qaReasons.length ? `${qaReasons.length} ${qaReasons.length === 1 ? 'point' : 'points'} to finish by hand: see the list below` : 'Finish it by hand before you publish: see the list below'}
            />
          ) : html ? (
            <ScoreMark
              score={contentScore}
              display={gradeDisplay(contentScore) === '95+' ? '95+' : undefined}
              label="Content score"
              status={notReady ? 'Not ready to publish' : qa ? (qaOk ? 'Quality check passed' : 'To review') : undefined}
              statusTone={notReady ? 'critical' : qa ? (qaOk ? 'good' : 'warning') : undefined}
              caption={qa ? qa.replace(/^Quality check:\s*/i, 'Quality check: ') : undefined}
            />
          ) : verdict || score != null ? (
            <ScoreMark score={score} label="Opportunity score" verdict={verdict || undefined} caption={avoid ? 'The research advises against a page for this keyword.' : 'From the competitor, keyword and live Google research.'} />
          ) : undefined
        }
        actions={
          dupLink || questionsLink ? (
            <>
              {dupLink}
              {questionsLink}
            </>
          ) : hasDelivery ? undefined : publishLink || writeLink ? (
            <>
              {publishLink}
              {writeLink}
              {html && can('member') && (
                <span className="text-xs leading-snug text-on-ink-2">
                  {notReady
                    ? 'Finish it in the downloaded Word or HTML file first: fill in or delete every bracket listed below. Once it is live on your website, press "I published this page": we check the live page and start tracking it.'
                    : 'After publishing, report the link: we check it live and start tracking its position.'}
                </span>
              )}
            </>
          ) : html && notReady ? (
            <span className="text-xs leading-snug text-on-ink-2">Finish it in the downloaded Word or HTML file: fill in or delete every bracket listed below, then publish it. A member of your team reports its address here once it is live.</span>
          ) : undefined
        }
        stats={
          <>
            <HeroStat
              label="Searches / month"
              value={volume != null ? <CountUp value={volume} format={(v) => n(Math.round(v))} /> : '-'}
              delta={num(kd.trend_yearly_pct) != null ? <Delta value={num(kd.trend_yearly_pct)} digits={0} label="year" /> : undefined}
              hint={country ? `Google, ${country}` : 'Google'}
            />
            {html ? (
              <>
                <HeroStat label="Words" value={words != null ? <CountUp value={words} /> : '-'} hint={str(meta.page_type) ? <span className="line-clamp-2">{str(meta.page_type)}</span> : undefined} />
                <HeroStat label="Opportunity score" value={score != null ? <CountUp value={score} /> : '-'} hint={verdict ? `Verdict: ${verdictLabel(verdict)}` : undefined} />
                <HeroStat label="Internal links" value={objs(meta.internal_links).length} hint={`${objs(meta.external_links).length} sources cited`} />
              </>
            ) : (
              <>
                <HeroStat label="Difficulty" value={kdValue != null ? `${kdValue}/100` : <WordValue>{str(kd.difficulty_label) || '-'}</WordValue>} hint={kdValue != null ? str(kd.difficulty_label) || undefined : 'Keyword difficulty'} />
                <HeroStat label="Cost per click" value={num(kd.cpc) != null ? usd(kd.cpc) : '-'} hint={str(kd.ads_competition) ? `Ads competition ${str(kd.ads_competition).toLowerCase()}` : undefined} />
                <HeroStat label="Search intent" value={<WordValue><span className="capitalize">{str(kd.google_intent) || '-'}</span></WordValue>} hint={str(p.recommended_page) ? <span className="line-clamp-2">{str(p.recommended_page)}</span> : undefined} />
              </>
            )}
          </>
        }
      />

      {held && hold && <HoldPanel hold={hold} keyword={keyword} pageType={str(p.recommended_page) || str(meta.page_type)} country={country} siteId={report.siteId} runId={report.runId} />}
      {pagesUnread && (
        <Callout tone="warning" title="Nothing was decided and nothing was written">
          {str(unread.reason)}
          {strs(unread.missing).length > 0 && <span className="mt-1 block">Not read: {strs(unread.missing).join('; ')}.</span>}
        </Callout>
      )}
      {hold && !hold.held && html && (
        <Callout tone="info" title="Our check before writing would have asked you first">
          {hold.reasons.join(' ')} This page was started automatically, so it was written as before; while this check is new, automatic pages are only checked.
        </Callout>
      )}
      {/* W05-B (2026-10-30): a page of the website was considered as this page's address and left alone, because its own title is about something else */}
      {html && !!str(obj(p.existing_page_unconfirmed).url) && (
        <Callout tone="info" title="Written as a new page at its own address">
          We looked at <ExternalLink href={str(obj(p.existing_page_unconfirmed).url)}>{str(obj(p.existing_page_unconfirmed).title) || str(obj(p.existing_page_unconfirmed).url)}</ExternalLink> as the page for this search, but it is about something else, so it stays as it is and this page has its own address.
        </Callout>
      )}

      {(reasons.length > 0 || risks.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {reasons.length > 0 && (
            <Block title="Why" description="What the research found" icon={<Lightbulb />}>
              <Bullets items={reasons} tone="good" />
            </Block>
          )}
          {risks.length > 0 && (
            <Block title="Risks" description="What could hold the page back" icon={<ShieldAlert />} iconTone="warning">
              <Bullets items={risks} tone="warning" />
            </Block>
          )}
        </div>
      )}

      {has(kd) && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Block title="Keyword data" description={country ? `Google, ${country}` : 'Google'} icon={<BarChart3 />}>
            <Facts
              cols="sm:grid-cols-3"
              items={[
                { icon: <Search />, label: 'Searches / month', value: n(kd.search_volume) },
                { icon: <BarChart3 />, label: 'Difficulty', value: kdValue != null ? `${kdValue}/100` : str(kd.difficulty_label) || '-', hint: kdValue != null ? str(kd.difficulty_label) : undefined },
                { icon: <MousePointerClick />, label: 'Cost per click', value: num(kd.cpc) != null ? usd(kd.cpc) : '-' },
                { label: 'Search intent', value: <span className="capitalize">{str(kd.google_intent) || '-'}</span> },
                { label: 'Ads competition', value: str(kd.ads_competition).toLowerCase() || '-' },
                {
                  icon: <TrendingUp />,
                  label: 'Trend',
                  value:
                    num(kd.trend_yearly_pct) != null || num(kd.trend_quarterly_pct) != null ? (
                      <span className="flex flex-col gap-0.5">
                        {num(kd.trend_yearly_pct) != null && <Delta value={num(kd.trend_yearly_pct)} digits={0} label="year" />}
                        {num(kd.trend_quarterly_pct) != null && <Delta value={num(kd.trend_quarterly_pct)} digits={0} label="quarter" />}
                      </span>
                    ) : (
                      '-'
                    ),
                },
              ]}
            />
            {(num(cbs.avg_referring_domains) != null || num(cbs.avg_backlinks) != null) && (
              <p className="mt-4 rounded-lg bg-accent-soft/60 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-2">
                Pages ranking now average <strong className="text-ink">{n(cbs.avg_referring_domains)}</strong> referring domains and{' '}
                <strong className="text-ink">{n(cbs.avg_backlinks)}</strong> backlinks ({n(cbs.avg_dofollow)} dofollow).
              </p>
            )}
          </Block>
          {trend.length > 1 ? (
            <ChartCard
              title={<ChartTitle icon={<TrendingUp />}>Searches per month</ChartTitle>}
              description="Last 12 months"
              table={{ columns: [{ key: 'month', label: 'Month', format: (v) => monthLabel(v) }, { key: 'searches', label: 'Searches', align: 'right', format: (v) => n(v) }], rows: trend }}
            >
              {/* volumes start at 0: an axis from the lowest month made a quiet month sit on (or under) the x-axis */}
              <TimeSeriesChart data={trend} xKey="month" xFormat={monthLabel} series={[{ key: 'searches', label: 'Searches' }]} area height={220} yDomain={[0, 'auto']} />
            </ChartCard>
          ) : (
            <Block title="Searches per month" icon={<TrendingUp />}>
              <p className="text-sm text-ink-3">No monthly history for this keyword.</p>
            </Block>
          )}
        </div>
      )}

      {secondary.length > 0 && (
        <Block title="Secondary keywords" description="Related searches the page should also answer" icon={<Tags />}>
          <Chips items={secondary} />
        </Block>
      )}

      {/* CR17 (Q2, client report 2026-11-17): the questions this page was written to answer, so a service or ladder page carrying an AI question is
          seen as meant to (meta.questions_answered: the AI question its run carried, its own question headings) */}
      <QuestionsAnswered value={meta.questions_answered} onLadder={!!meta.ladder && typeof meta.ladder === 'object'} />

      {/* CR26: the page this run is a new version of, in words (was a raw key / value block "Existing page: url / match / source") */}
      {update && html && <UpdateBanner update={update} keeps={keepsSearch} />}
      {has(existing) && !(update && html) && (
        <Block title="Existing page" description="The page this run improves" icon={<FileSearch />}>
          <ExistingPage page={existing} />
        </Block>
      )}

      {/* R11: the page is here to finish by hand, not to publish as it is, said before the SEO checks and the page itself */}
      {hasDelivery && <DeliveryCallout delivery={delivery} />}

      {html && notReady && !hasDelivery && (
        <Callout
          tone="critical"
          title={qaLabel || 'This page did not pass the quality check and is not ready to publish'}
          action={<GuideButton id={AUTOPILOT_SCREEN_GUIDES.pageNotReady} vars={{ domain: str(p.domain) || report.siteDomain || '' }} label="How to finish it" />}
        >
          It is delivered as a draft to finish by hand. What the quality check found:
          {qaReasons.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 [overflow-wrap:anywhere]">
              {qaReasons.slice(0, 5).map((r, i) => (
                <li key={`${i}-${r.slice(0, 32)}`}>{r}</li>
              ))}
            </ul>
          )}
          {edits.length > 0 && (
            <>
              <p className="mt-2 font-medium text-ink">Edit these by hand</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 [overflow-wrap:anywhere]">
                {edits.slice(0, 8).map((e, i) => (
                  <li key={`${i}-${e.token}`}>{e.text}</li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-2 [overflow-wrap:anywhere]">
            <span className="font-medium text-ink">Next step: </span>
            {nextStep}
          </p>
        </Callout>
      )}

      {html && <PageChecks html={html} meta={meta} qa={qa} qaOk={qaOk} notReady={notReady} qaLabel={qaLabel} ledger={obj(p.run_ledger)} />}

      {/* G2: send the page to the website's CMS, drafts by default, live only for owners and admins, never a page the checks refuse */}
      {/* G5: publishing is the agency's act, never a client person's (their portal has Approvals) */}
      {html && report.siteId && can('viewer') && !hasDelivery && <CmsPublishPanel report={report} />}
      {/* H3: questions, the client's own edits, the final version, then approve and publish */}
      {hasDelivery && report.siteId && (
        <PageReview
          report={report}
          publishLink={publishLinkEl || undefined}
          fallback={
            <>
              {can('viewer') && <CmsPublishPanel report={report} />}
              {publishLinkEl && <div className="flex flex-wrap gap-2">{publishLinkEl}</div>}
            </>
          }
        />
      )}

      {html ? (
        <Block
          title="The page"
          icon={<FileText />}
          description={[words != null ? `${words.toLocaleString()} words` : '', str(meta.page_type), hasDelivery ? (delivery.grade != null ? `grade ${delivery.gradeLabel}/100` : '') : contentScore != null ? `content score ${gradeDisplay(contentScore)}/100${notReady ? ', but the quality check did not pass' : ''}` : ''].filter(Boolean).join(' · ')}
        >
          <ArticleViewer html={html} markdown={markdown} meta={meta} files={report.files} slug={slug} update={update} keepsSearch={keepsSearch} />
        </Block>
      ) : (
        verdict && !held && !pagesUnread && (
          <Callout tone="info" title="No page in this report">
            This run checked the keyword without writing a page.
            {avoid ? ' The verdict advises against a page for this keyword: pick one of the secondary keywords or run keyword discovery.' : ' "Write this page" starts the full run with competitor research, the brief and a QA-checked page.'}
            {avoid && (
              <span className="mt-1 block">
                <ButtonLink variant="link" to={paths.tool(org.id, 'discover', { siteId: report.siteId })} icon={<ArrowRight className="size-3.5" />}>
                  Find better keywords
                </ButtonLink>
              </span>
            )}
          </Callout>
        )
      )}

      <CreditsCard p={p} />
    </Stagger>
  );
}

/** CR17 (Q2): "Questions this page answers": the AI question the run carried and the page's own question headings, from the package's meta. */
function QuestionsAnswered({ value, onLadder = false }: { value: unknown; onLadder?: boolean }) {
  const q = obj(value);
  const ai = objs(q.ai).map((x) => ({ question: str(x.question), refresh: str(x.kind) === 'refresh' })).filter((x) => x.question);
  const headings = strs(q.headings);
  if (!ai.length && !headings.length) return null;
  return (
    <Block title="Questions this page answers" description="The questions it was written to answer, so AI assistants and Google can quote it" icon={<MessagesSquare />}>
      {ai.length > 0 && (
        <div className="mb-3">
          <p className="text-xs font-medium text-ink-2">From your AI questions</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">
            {ai.map((x) => (
              <li key={x.question}>{x.question}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-ink-3">
            {/* review R5 (L6): the "no separate answer page" note fits a question folded into a service or ladder page, never the answer page itself */}
            {ai.some((x) => x.refresh)
              ? 'This page was improved to answer it. One page can answer several related questions, so no separate answer page is written for it.'
              : onLadder
                ? 'The page carries a direct answer to it near the top. One page can answer several related questions, so no separate answer page is written for it.'
                : 'This is the answer page for it: the page carries a direct answer near the top.'}
          </p>
        </div>
      )}
      {headings.length > 0 && (
        <div>
          <p className="text-xs font-medium text-ink-2">Questions people ask that the page answers under its own headings</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">
            {headings.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      )}
    </Block>
  );
}

/**
 * The written page's SEO checks as ticks (title and description lengths, H1, structured data, links, image plan, placeholders,
 * the quality check) and the chain of AI steps that wrote it. Every tick is a fact from meta.json, stated next to it.
 */
function PageChecks({ html, meta, qa, qaOk, notReady, qaLabel, ledger }: { html: string; meta: P; qa: string; qaOk: boolean; notReady?: boolean; qaLabel?: string; ledger: P }) {
  const placeholders = useMemo(() => findPlaceholders(`${html}\n${JSON.stringify(meta)}`), [html, meta]);
  const phCount = placeholders.reduce((s, x) => s + x.count, 0);
  const titleLen = num(meta.title_length) ?? (str(meta.title).length || null);
  const descLen = cleanMetaDescription(meta.meta_description) ? (num(meta.meta_description_length) ?? (str(meta.meta_description).length || null)) : null;   // W0-A: "Slug: ..." is no description
  const internal = objs(meta.internal_links).length;
  const external = objs(meta.external_links).length;
  const schema = objs(meta.schema_blocks).length;
  const images = objs(meta.images);
  const withAlt = images.filter((i) => str(i.alt_text)).length;
  // FIX_PLAN G30 / G5 / G33 (2026-10-13): the images the run produced, how much of the draft matches another page, and the coverage
  // target taken from the best competitor page. Each one is shown with the number the engine measured and what it measured it against.
  const produced = images.filter((i) => i.produced === true).length;
  const orig = obj(meta.originality);
  const origPct = num(orig.highest_pct);
  const origLimit = num(orig.threshold_pct);
  const cov = obj(meta.coverage);
  const covPct = num(cov.pct);
  const covTarget = num(cov.target_pct);
  const covBest = obj(cov.best_competitor);
  const covMissing = strs(cov.subtopics_missing);
  const items = [
    { ok: titleLen == null ? null : titleLen >= 30 && titleLen <= 60, label: 'Title tag length', detail: titleLen != null ? `${titleLen} characters (aim for 30-60)` : 'No title in meta.json' },
    { ok: descLen == null ? null : descLen >= 120 && descLen <= 160, label: 'Meta description length', detail: descLen != null ? `${descLen} characters (aim for 120-160)` : 'No description in meta.json' },
    { ok: str(meta.h1) ? true : null, label: 'Main heading (H1)', detail: str(meta.h1) || 'Not in meta.json' },
    { ok: schema > 0 ? true : null, label: 'Structured data', detail: schema ? `${schema} JSON-LD block${schema === 1 ? '' : 's'} (${objs(meta.schema_blocks).map((b) => str(b.type)).filter(Boolean).join(', ') || 'see Meta'})` : 'No JSON-LD blocks' },
    { ok: internal > 0 ? true : null, label: 'Internal links', detail: `${internal} in the article` },
    { ok: external > 0 ? true : null, label: 'Sources cited', detail: `${external} external source${external === 1 ? '' : 's'}` },
    ...(images.length
      ? [
          produced
            ? { ok: produced === images.length, label: 'Images produced', detail: `${produced} of ${images.length} attached as WebP under the planned file names, ${withAlt} with alt text` }
            : { ok: withAlt === images.length ? null : false, label: 'Image plan with alt text', detail: `${withAlt} of ${images.length} images planned; none could be produced in this run` },
        ]
      : []),
    ...(origLimit != null
      ? [
          {
            ok: orig.passed === true ? true : orig.passed === false ? false : null,
            label: 'Originality',
            detail:
              orig.passed == null
                ? 'Could not be checked: no competitor or own page text was available in this run'
                : `${origPct ?? 0}% of the page matches ${str(orig.highest_source) || 'another page'} word for word (limit ${origLimit}%, measured in ${num(orig.window_words) ?? 8}-word runs over ${plural(num(orig.pages_compared) ?? 0, 'page')} this run read)`,
          },
        ]
      : []),
    ...(covTarget != null && covPct != null
      ? [
          {
            ok: covPct >= covTarget,
            label: 'Topic coverage vs the best competitor',
            detail: `${covPct}% of the ${num(cov.terms_total) ?? 0} terms the top pages share, target ${covTarget}% from ${str(covBest.domain) || 'the best page'}${num(covBest.rank) != null ? ` (position ${num(covBest.rank)})` : ''}${covMissing.length ? ` · subtopics still missing: ${covMissing.slice(0, 2).join('; ')}` : ''}`,
          },
        ]
      : []),
    { ok: phCount === 0, label: 'Placeholders to fill', detail: phCount ? `${phCount} left (see the preview)` : 'None' },
    // R11: the gate's own verdict, from the last quality round, "to review" never stands in for "did not pass"
    ...(qa || notReady ? [{ ok: notReady ? false : qaOk, label: 'Quality check', detail: notReady ? qaLabel || 'Did not pass, not ready to publish' : qa.replace(/^Quality check:\s*/i, '') }] : []),
  ];
  const steps = strs(ledger.ai_nodes);
  return (
    <Block title="SEO checks" description="Read from the page's meta.json: what is ready and what to fix before publishing" icon={<ListChecks />}>
      <TickGrid items={items} />
      {steps.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-ink-3">
            <Workflow className="size-3.5" aria-hidden /> How it was written
          </p>
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
            {steps.map((s, i) => (
              <li key={`${s}-${i}`} className="flex items-center gap-1.5">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-accent-soft pr-2.5 pl-1 text-xs font-medium text-accent-text">
                  <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-ink tabular">{i + 1}</span>
                  {s}
                </span>
                {i < steps.length - 1 && <ArrowRight className="size-3.5 text-ink-3" aria-hidden />}
              </li>
            ))}
            {qa && (
              <li className="flex items-center gap-1.5">
                <ArrowRight className="size-3.5 text-ink-3" aria-hidden />
                <span
                  className={
                    qaOk
                      ? 'inline-flex h-7 items-center gap-1.5 rounded-full bg-good-soft px-2.5 text-xs font-medium text-good-text'
                      : notReady
                        ? 'inline-flex h-7 items-center gap-1.5 rounded-full bg-critical-soft px-2.5 text-xs font-medium text-critical-text'
                        : 'inline-flex h-7 items-center gap-1.5 rounded-full bg-warning-soft px-2.5 text-xs font-medium text-warning-text'
                  }
                >
                  <ListChecks className="size-3.5" aria-hidden />
                  {qa}
                </span>
              </li>
            )}
          </ol>
        </div>
      )}
    </Block>
  );
}

function ExistingPage({ page }: { page: P }) {
  const items = Object.entries(page)
    .filter(([, v]) => v != null && v !== '' && (typeof v !== 'object' || Array.isArray(v)))
    .slice(0, 12)
    .map(([k, v]) => ({
      label: k.replace(/_/g, ' '),
      value: Array.isArray(v) ? strs(v).join(', ') || `${v.length} items` : /^https?:\/\//.test(String(v)) ? <ExternalLink href={String(v)} /> : String(v),
    }));
  return <KeyValue items={items} />;
}

/**
 * W0-D (2026-10-29): a page held for the client's OK. Nothing was written and only the check was used; the three ways forward each open the
 * Write a page form ready to start: the page the website already has (improved at its own address), the search our verdict recommends, or
 * this page as asked ("Write it anyway", which the report of the written page then records).
 */
/**
 * Client reports 2026-11-11 (techand.ai, run 8f0a4bc3): "Write it anyway" on a held page of a keyword ladder went out as a loose page (no
 * ladder, the verdict's page type), so even a written page would not have landed on its rung. The button now re-sends the ladder page: the
 * ladder fields and the page type of the run that was held (its stored form input, read once the run is loaded), else the ladder the report
 * names with the verdict's page type. A page outside a ladder keeps the report's own values, as before.
 */
export function holdFormBase(
  hold: HoldInfo,
  report: { keyword: string; pageType: string; country: string },
  runInput: unknown,
): { keyword: string; pageType: string; country: string; ladder: ReturnType<typeof ladderInputOf>; aiTarget: AiTargetInput | null } {
  const input = runInput && typeof runInput === 'object' ? (runInput as Record<string, unknown>) : {};
  // client reports 2026-11-16 (issue 1): a page held while written for an AI question keeps its question on the buttons
  const aiTarget = input.mode === 'keyword' ? aiTargetInput(input.aiTarget) : null;
  if (!hold.ladder) return { ...report, ladder: null, aiTarget };
  const own = input.mode === 'keyword' ? ladderInputOf(input) : null;
  const ladder = own && own.id === hold.ladder.id ? own : null;
  const ownType = typeof input.pageType === 'string' && (PAGE_TYPE_VALUES as readonly string[]).includes(input.pageType) ? input.pageType : '';
  return { ...report, pageType: (ladder && ownType) || report.pageType, ladder, aiTarget };
}

function HoldPanel({ hold, keyword, pageType, country, siteId, runId }: { hold: HoldInfo; keyword: string; pageType: string; country: string; siteId: string | null; runId: string | null }) {
  const { org, can } = useOrgCtx();
  // the held run's own form input (the same query as the run page): a ladder page's buttons carry the run's ladder fields, and (client
  // reports 2026-11-16) an AI answer page's buttons its AI question
  const run = useQuery({
    queryKey: qk.run(org.id, runId ?? ''),
    queryFn: () => api<{ run: Run }>(`/api/orgs/${org.id}/runs/${runId}`),
    enabled: !!runId && can('member'),
    retry: noRetryOn4xx,
  });
  const buttons = holdButtons(hold, holdFormBase(hold, { keyword, pageType, country }, run.data?.run.input));
  return (
    <Block title="Needs your OK" description="Nothing was written and only the check was used" icon={<Hand />} iconTone="warning">
      {hold.ladder && (
        <p className="mb-3 text-[13px] leading-relaxed text-ink-2">
          This is {holdLadderLine(hold.ladder)}.
        </p>
      )}
      <Bullets items={hold.reasons} tone="warning" />
      {hold.duplicates.length > 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
          Your page for this search:{' '}
          {hold.duplicates.map((d, i) => (
            <span key={d.url}>
              {i > 0 && ', '}
              <ExternalLink href={d.url}>{d.title || d.url}</ExternalLink>
            </span>
          ))}
        </p>
      )}
      {can('member') ? (
        <ul role="list" className="mt-4 space-y-3">
          {buttons.map((b, i) => (
            <li key={`${b.id}:${i}`} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
              <ButtonLink to={paths.tool(org.id, 'keyword', { siteId, prefill: b.prefill })} size="sm" variant={i === 0 ? 'primary' : 'secondary'} icon={<ArrowRight className="size-4" />}>
                {b.label}
              </ButtonLink>
              {b.why && <span className="text-[13px] leading-snug text-ink-3">{b.why.charAt(0).toUpperCase() + b.why.slice(1)}.</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[13px] text-ink-3">A member of your team chooses what to do with this page.</p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink-3">{hold.rule}</p>
    </Block>
  );
}
