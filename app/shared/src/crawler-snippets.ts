// C1 (launch gaps 2026-12-16): server-side snippets that send search and AI crawler requests to the push endpoint
// (POST /api/ingest/logs/:siteId with the site's push key), for sites with no log to upload and no Logpush.
//
// Server-side only, on purpose: AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Bytespider,
// Meta-ExternalAgent) do not run JavaScript, so a tag in the page never sees them (Vercel / MERJ study,
// https://vercel.com/blog/the-rise-of-the-ai-crawler). Each snippet:
//  - sends only requests whose user agent matches a crawler we know (KNOWN_BOT_UA_SOURCE), never a person's;
//  - sends after the answer (Workers `ctx.waitUntil`, Next.js `event.waitUntil`, PHP `shutdown` + a non-blocking request), so the
//    page is never slowed down and a failure of ours never breaks it;
//  - sends one JSON line in the generic format parse.ts reads (timestamp, client_ip, host, method, path, status, user_agent, ...).
// The values in {{double braces}} are guide placeholders: the guide panel fills in the site's endpoint, header and (right after it
// was created) the key. Nothing here may contain two opening braces in a row other than a placeholder.

import { KNOWN_BOT_UA_SOURCE } from './crawlers';

/**
 * Cloudflare Worker on the zone's route (works on the Workers Free plan: 100,000 requests a day, then the route's fail mode applies,
 * https://developers.cloudflare.com/workers/platform/limits/#daily-requests). `ctx.waitUntil` keeps the send alive after the
 * response (https://developers.cloudflare.com/workers/runtime-apis/context/). `CF-Connecting-IP` is set by Cloudflare itself, so the
 * address can be checked against the crawler's published list. `request.cf.verifiedBotCategory` is filled when the zone has it.
 */
export const WORKER_SNIPPET = `// Alaventra crawler log: sends search and AI crawler requests, never people's, after the page has been answered.
const ENDPOINT = '{{logEndpoint}}';
const KEY = '{{logKey}}';
const BOTS = /${KNOWN_BOT_UA_SOURCE}/i;
const ASSET = /\\.(?:css|js|mjs|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3)$/i;

export default {
  async fetch(request, env, ctx) {
    const started = Date.now();
    const response = await fetch(request);
    try {
      const ua = request.headers.get('user-agent') || '';
      const url = new URL(request.url);
      if (BOTS.test(ua) && ASSET.test(url.pathname) === false) {
        const line = {
          timestamp: new Date(started).toISOString(),
          client_ip: request.headers.get('cf-connecting-ip') || '',
          host: url.hostname,
          method: request.method,
          path: url.pathname + url.search,
          status: response.status,
          user_agent: ua,
          duration_ms: Date.now() - started,
          request_id: request.headers.get('cf-ray') || '',
          VerifiedBotCategory: (request.cf && request.cf.verifiedBotCategory) || '',
        };
        ctx.waitUntil(
          fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/x-ndjson', '{{logHeader}}': KEY },
            body: JSON.stringify(line) + '\\n',
          }).catch(() => undefined),
        );
      }
    } catch (e) {
      // never let the log break the page
    }
    return response;
  },
};
`;

/**
 * Next.js middleware (`middleware.ts`; Next.js 16 calls the file `proxy.ts` and the function `proxy`). Middleware runs before the page
 * is rendered, so it cannot see the answer's status code: it sends `status_unknown` and those requests are left out of the
 * redirect / error figures. `event.waitUntil` sends after the answer.
 * C1-2: the visitor's address is sent only on Vercel, where the platform itself sets `x-vercel-forwarded-for` / `x-real-ip` and
 * overwrites whatever the visitor sent (https://vercel.com/docs/headers/request-headers). Anywhere else (next start, Docker, another
 * host) those headers can come straight from the visitor, so no address is sent and the request shows as unchecked: honest, never a
 * forged "verified".
 */
export const NEXTJS_SNIPPET = `// middleware.ts at the root of your project (on Next.js 16: proxy.ts, and rename the function to proxy)
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';

const ENDPOINT = '{{logEndpoint}}';
const KEY = process.env.ALAVENTRA_LOG_KEY || '{{logKey}}';
const BOTS = /${KNOWN_BOT_UA_SOURCE}/i;
const ASSET = /\\.(?:css|js|mjs|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3)$/i;
// Only Vercel sets the visitor's address itself. On any other host a visitor can send these headers, so no address is sent there
// and the request is shown as unchecked instead of wrongly proved.
const ON_VERCEL = Boolean(process.env.VERCEL);

function visitorAddress(request: NextRequest): string {
  if (ON_VERCEL === false) return '';
  const v = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-real-ip') || '';
  return v.split(',')[0].trim();
}

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const ua = request.headers.get('user-agent') || '';
  const path = request.nextUrl.pathname;
  if (BOTS.test(ua) && path.startsWith('/_next/') === false && ASSET.test(path) === false) {
    const line = {
      timestamp: new Date().toISOString(),
      client_ip: visitorAddress(request),
      host: request.nextUrl.hostname,
      method: request.method,
      path: request.nextUrl.pathname + request.nextUrl.search,
      status_unknown: true,
      user_agent: ua,
      request_id: request.headers.get('x-vercel-id') || '',
    };
    event.waitUntil(
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/x-ndjson', '{{logHeader}}': KEY },
        body: JSON.stringify(line) + '\\n',
      }).catch(() => undefined),
    );
  }
  return NextResponse.next();
}
`;

/**
 * WordPress must-use plugin (wp-content/mu-plugins/, no activation needed). Runs on `shutdown`, after the page was sent
 * (`fastcgi_finish_request` where PHP-FPM offers it), then posts with `'blocking' => false`.
 * C1-2: `REMOTE_ADDR` (the address that really connected to PHP) is always the address sent. `CF-Connecting-IP` goes in its own field
 * and our side believes it only when `REMOTE_ADDR` is in Cloudflare's published ranges, so a visitor who sends that header to a
 * site that is not behind Cloudflare gains nothing. `X-Forwarded-For` goes beside it, and only its rightmost entry that is not a
 * proxy is believed, and only when `REMOTE_ADDR` is a Cloudflare or private address (parse.ts `clientAddress`).
 */
export const WORDPRESS_SNIPPET = `<?php
/*
 * Plugin Name: Alaventra crawler log
 * Description: Sends search and AI crawler requests to Alaventra after each page is sent. People are never sent.
 */
if (defined('ABSPATH') === false) {
    exit;
}
define('ALAVENTRA_LOG_ENDPOINT', '{{logEndpoint}}');
define('ALAVENTRA_LOG_KEY', '{{logKey}}');

add_action('shutdown', function () {
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? (string) $_SERVER['HTTP_USER_AGENT'] : '';
    if ($ua === '' || (int) preg_match('~${KNOWN_BOT_UA_SOURCE}~i', $ua) < 1) {
        return;
    }
    $path = isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '/';
    if ((int) preg_match('~\\.(css|js|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf)(\\?|$)~i', $path) > 0) {
        return;
    }
    // REMOTE_ADDR is the address that connected; the two headers below are only believed by Alaventra when it is Cloudflare's or your own proxy's
    $line = array(
        'timestamp' => gmdate('c', isset($_SERVER['REQUEST_TIME']) ? (int) $_SERVER['REQUEST_TIME'] : time()),
        'client_ip' => isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '',
        'cf_connecting_ip' => isset($_SERVER['HTTP_CF_CONNECTING_IP']) ? $_SERVER['HTTP_CF_CONNECTING_IP'] : '',
        'http_x_forwarded_for' => isset($_SERVER['HTTP_X_FORWARDED_FOR']) ? $_SERVER['HTTP_X_FORWARDED_FOR'] : '',
        'host' => isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '',
        'method' => isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET',
        'path' => $path,
        'status' => http_response_code() ? http_response_code() : 200,
        'user_agent' => $ua,
        'duration_ms' => isset($_SERVER['REQUEST_TIME_FLOAT']) ? (int) round((microtime(true) - $_SERVER['REQUEST_TIME_FLOAT']) * 1000) : null,
    );
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    }
    wp_remote_post(ALAVENTRA_LOG_ENDPOINT, array(
        'blocking' => false,
        'timeout' => 1,
        'headers' => array('Content-Type' => 'application/x-ndjson', '{{logHeader}}' => ALAVENTRA_LOG_KEY),
        'body' => wp_json_encode($line) . "\\n",
    ));
});
`;
