import { createInFlight } from './lib/inFlight';
import { buildApp } from './app';
import { purgeExpiredFlows } from './auth/flows';
import { purgeExpiredSessions } from './auth/session';
import { purgeAudit } from './services/audit';
import { config } from './config';
import { runMigrations, sqlClient } from './db';
import { startProposalJobs } from './services/autoStart';
import { startKiRefreshJobs } from './services/kiRefresh';
import { checkEngineFailures } from './services/engineFailures';
import { checkStuckRungs } from './services/ladderWatch';
import { startLiveGradeJobs } from './services/liveGrade';
import { autoApproveTick, pollTick, senderTick } from './services/outreachJobs';
import { startCrawlerJobs } from './services/crawlers/jobs';
import { deliveryTick, retryTick } from './services/reportDelivery';
import { expireStaleRuns } from './services/runs';
import { startPortalJobs } from './services/portalHosts';
import { webhookTick } from './services/webhooks';
import { siteTaskTick } from './services/siteTasks';
import { monthlySummaryTick } from './services/monthlySummary';
import { clickReadingTick, READING_EVERY_MS } from './services/clickReading';
import { SNIPPET_EVERY_MS, snippetTick } from './services/snippetChanges';
import { exportTick } from './services/exports';
import { startCostSync } from './services/admin/costSync';
import { alignExistingCompanies, startCreditGuard } from './services/billing';
import { startFirstCycleJobs } from './services/firstCycle';

async function main() {
  await runMigrations();
  const app = await buildApp();
  await app.listen({ port: config.port, host: config.host });
  app.log.info(
    { appUrl: config.appUrl, n8n: config.n8n.baseUrl, callbacks: config.callbackBaseUrl, google: config.google.enabled, smtp: config.mail.enabled, serviceAccount: config.serviceAccount.enabled },
    'SEO platform server ready',
  );
  const timer = setInterval(() => purgeExpiredSessions().catch((err) => app.log.warn({ err }, 'session purge failed')), 6 * 60 * 60 * 1000);
  // G1: expired sign-in challenges every 10 minutes; audit events past each company's retention once a day (and once at start)
  const flowTimer = setInterval(() => void purgeExpiredFlows().catch((err) => app.log.warn({ err: String(err) }, 'auth flow purge failed')), 10 * 60 * 1000);
  const auditPurge = () =>
    purgeAudit()
      .then((n) => n && app.log.info({ events: n }, 'audit events past their retention removed'))
      .catch((err) => app.log.warn({ err: String(err) }, 'audit retention purge failed'))
      // RANK PROTECTION A2 (C11): page snapshots older than 12 months, in the same daily job
      .then(() => import('./services/rankProtect').then((m) => m.purgeOldPageVersions()))
      .then((n) => n && app.log.info({ snapshots: n }, 'page snapshots past 12 months removed'))
      .catch((err) => app.log.warn({ err: String(err) }, 'page snapshot purge failed'));
  const auditFirst = setTimeout(() => void auditPurge(), 60 * 1000);
  const auditTimer = setInterval(() => void auditPurge(), 24 * 60 * 60 * 1000);
  const staleTimer = setInterval(
    () =>
      expireStaleRuns()
        .then((n) => n && app.log.warn({ runs: n }, 'runs without a result marked failed'))
        .catch((err) => app.log.warn({ err }, 'stale run check failed')),
    10 * 60 * 1000,
  );
  const failureTimer = setInterval(
    () =>
      checkEngineFailures()
        .then((n) => n && app.log.warn({ runs: n }, 'runs failed in n8n marked failed'))
        .catch((err) => app.log.warn({ err: String(err) }, 'n8n failure check failed')),
    90 * 1000,
  );
  // LADDER PACKAGE (2026-11-09, rule 5): a rung "writing" far past its time with nothing alive is closed as failed with its reason (services/ladderWatch.ts)
  const stuckRungTimer = setInterval(
    () =>
      checkStuckRungs()
        .then((c) => c.length && app.log.warn({ rungs: c.map((x) => `${x.domain} ${x.ladderId} ${x.keyword}`) }, 'stuck ladder rungs closed as failed'))
        .catch((err) => app.log.warn({ err: String(err) }, 'stuck ladder rung check failed')),
    15 * 60 * 1000,
  );
  // RANK PROTECTION fix round (review M8, C7.3): a refresh Look after planned starts when due (if the fall still stands and nobody skipped it)
  const lookAfterTimer = setInterval(
    () =>
      void import('./services/rankProtect')
        .then((m) => m.lookAfterDue(app.log))
        .then((r) => (r.started.length || r.dropped.length) && app.log.info({ started: r.started.length, dropped: r.dropped.length }, 'look after: planned refreshes handled'))
        .catch((err) => app.log.warn({ err: String(err) }, 'look after due check failed')),
    15 * 60 * 1000,
  );
  // client reports 2026-11-11: the engine grades each live page after its publish check (free; services/liveGrade.ts); LIVE_GRADE_JOBS=false stops it
  const stopLiveGrade = startLiveGradeJobs(app.log);
  // keyword-first (SCHEDULING_KEYWORDS_PLAN.md §5.6 / §5.7): keyword proposals and the start of announced keywords (level 3), every
  // 10 minutes; AUTO_START_LADDERS is the platform's switch (default: on in production, off elsewhere; app/server/src/config.ts)
  const stopProposals = startProposalJobs(app.log);
  app.log.info({ autoStartLadders: config.autoStartLadders }, config.autoStartLadders ? 'keyword proposals on (every 10 minutes)' : 'keyword proposals off (AUTO_START_LADDERS)');
  // A3 (launch gaps 2026-12-16): keyword intelligence's monthly refresh for websites switched On, every hour; KI_AUTO_REFRESH (default off)
  const stopKiRefresh = startKiRefreshJobs(app.log);
  app.log.info({ kiAutoRefresh: config.kiAutoRefresh }, config.kiAutoRefresh ? 'keyword intelligence monthly refresh on (checked every hour)' : 'keyword intelligence monthly refresh off (KI_AUTO_REFRESH)');
  // B-R1: the scheduled report delivery. Every five minutes it asks which companies are due a daily / weekly / monthly summary and
  // retries the deliveries that failed; companies on "as each report arrives" are served by the callback itself, not by this timer.
  // AUDIT D-2: the ticks that send to the outside world are tracked, so shutdown can wait for them (lib/inFlight.ts)
  const jobs = createInFlight();
  const delivery = () =>
    deliveryTick(app.log)
      .then((n) => n && app.log.info({ companies: n }, 'scheduled report summaries delivered'))
      .catch((err) => app.log.warn({ err: String(err) }, 'scheduled report delivery failed'))
      .then(() => retryTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'report delivery retry failed')));
  const deliveryTimer = setInterval(() => void jobs.track(delivery()), 5 * 60 * 1000);
  // G4: event webhooks, every minute the deliveries whose next attempt is due (1 / 5 / 30 / 120 / 720 minutes, then given up)
  const webhookTimer = setInterval(() => void jobs.track(webhookTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'webhook retry failed'))), 60 * 1000);
  // G4: scheduled warehouse exports (S3-compatible storage, BigQuery), checked every five minutes
  const exportTimer = setInterval(() => void jobs.track(exportTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'export tick failed'))), 5 * 60 * 1000);

  // v4.13 Link Builder: the sender (every minute), the inbox (every 3 minutes) and automatic approval (every 10 minutes); LINK_BUILDER_JOBS=false stops them
  const lbTimers = config.linkBuilderJobs
    ? [setInterval(() => void jobs.track(senderTick(app.log)), 60 * 1000), setInterval(() => void jobs.track(pollTick(app.log)), 3 * 60 * 1000), setInterval(() => void jobs.track(autoApproveTick(app.log)), 10 * 60 * 1000)]
    : [];
  app.log.info({ linkBuilderJobs: config.linkBuilderJobs }, config.linkBuilderJobs ? 'link-building sender and inbox jobs on' : 'link-building jobs off (LINK_BUILDER_JOBS)');
  // gap #6: the crawler-log worker, retention and the daily IP-list refresh; CRAWLER_JOBS=false stops them
  const crawlerTimers = startCrawlerJobs(app.log);
  // G5: verified portal hosts re-checked (lapse after repeated failures); PORTAL_JOBS=false stops it
  const stopPortalJobs = startPortalJobs(app.log);
  // site tasks (app/docs/SITE_TASKS.md): every 30 minutes the steps on clients' websites whose last check is a day old; SITE_TASK_JOBS=false stops it
  const siteTaskTimer = config.siteTaskJobs ? setInterval(() => void jobs.track(siteTaskTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'site task check failed'))), 30 * 60 * 1000) : null;
  // R1 (launch gaps 2026-12-16): last month's client summary for every verified website, from the 1st (hourly, catch-up in the first week);
  // MONTHLY_SUMMARY_JOBS=false stops it
  const monthlySummaryTimer = config.monthlySummaryJobs
    ? setInterval(() => void jobs.track(monthlySummaryTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'monthly summaries failed'))), 60 * 60 * 1000)
    : null;
  // CLICKS TO WIN (app/docs/CLICK_RATE.md): the weekly Search Console reading, for the websites a platform admin switched on; CLICK_RATE_JOBS=false
  // stops it
  const clickTimers = config.clickRateJobs
    ? [
        setInterval(() => void jobs.track(clickReadingTick(app.log).then((n) => n && app.log.info({ websites: n }, 'click readings made')).catch((err) => app.log.warn({ err: String(err) }, 'click readings failed'))), READING_EVERY_MS),
        // the pages with an approved title: once a day, does the page carry it, and did it help
        setInterval(() => void jobs.track(snippetTick(app.log).catch((err) => app.log.warn({ err: String(err) }, 'title changes not checked'))), SNIPPET_EVERY_MS),
      ]
    : [];
  // admin panel: what every run cost (engine ledger -> cost_events) and the credits it used, every 10 minutes; ADMIN_COST_SYNC=false stops it
  const stopCostSync = config.admin.costSync ? startCostSync(app.log) : () => undefined;
  // credits (app/docs/CREDITS.md): plan credits, expiry, pausing / resuming schedules, low-balance notices
  // credits (app/docs/CREDITS.md): the companies from before credits get what a new company gets, once, before the guard's first pass
  await alignExistingCompanies(app.log, { auto: true }).catch((err) => app.log.error({ err: String(err) }, 'bringing existing companies onto credits failed'));
  const stopCreditGuard = config.admin.creditGuard ? startCreditGuard(app.log) : () => undefined;
  // launch gaps 2026-12-16 (A1): a day after a new website's first cycle, its expected reports vs received (admin page + ops alert)
  const stopFirstCycle = startFirstCycleJobs(app.log);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    stopCostSync();
    stopCreditGuard();
    stopFirstCycle();
    for (const t of crawlerTimers) clearInterval(t);
    stopPortalJobs();
    if (siteTaskTimer) clearInterval(siteTaskTimer);
    if (monthlySummaryTimer) clearInterval(monthlySummaryTimer);
    for (const t of clickTimers) clearInterval(t);
    for (const t of lbTimers) clearInterval(t);
    stopProposals();
    stopKiRefresh();
    clearInterval(deliveryTimer);
    clearInterval(webhookTimer);
    clearInterval(exportTimer);
    clearInterval(failureTimer);
    clearInterval(stuckRungTimer);
    clearInterval(lookAfterTimer);
    stopLiveGrade();
    clearInterval(timer);
    clearInterval(flowTimer);
    clearInterval(auditTimer);
    clearTimeout(auditFirst);
    clearInterval(staleTimer);
    await app.close();
    // AUDIT D-2: a tick that already sent an e-mail / webhook records it before the pool closes (8 s, inside Docker's 10 s stop grace)
    const left = await jobs.drain(8_000);
    if (left) app.log.warn({ jobs: left }, 'shutting down with background jobs still running');
    await sqlClient.end({ timeout: 5 });
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
