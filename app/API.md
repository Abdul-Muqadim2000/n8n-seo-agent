# App REST API

All endpoints live under `/api` on the app server (`app/server`). Request and response types are in `app/shared/src` (`api.ts`,
`data.ts`, `schemas.ts`). Sessions are an httpOnly cookie (`sid`); every request that changes something must send the header
`X-Requested-With: fetch` (CSRF guard — the web client's `api()` helper does this). Errors are `{ error, fields?, code? }` with the
HTTP status (400 validation with `fields`, 401 signed out, 402 not enough credits / over a limit, 403 role / unverified, 404, 409 conflict, 502 n8n down).

Roles: `viewer` (read) < `member` (start runs) < `admin` (sites, team, site settings) < `owner` (credit limits, delete company).

## Auth and account
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/auth/providers | | `AuthProviders` |
| POST | /api/auth/signup | `signupSchema` (CR17-B: `acceptTerms: true` required, else 400 with the field `acceptTerms`) | `Me` (signed in); stores `users.terms_version` = `LEGAL_VERSION` and `terms_accepted_at` |
| POST | /api/auth/login | `loginSchema` | `Me`, or `MfaChallenge` (`{ mfaRequired: true, methods, emailHint }`, no session yet) when two-step verification is on |
| POST | /api/auth/logout | | `{ ok }` |
| POST | /api/auth/forgot | `forgotSchema` | `{ ok }` (always, no account enumeration) |
| POST | /api/auth/reset | `resetSchema` | `{ ok }` (signs out every session) |
| POST | /api/auth/verify-email | `{ token }` | `{ ok }` |
| POST | /api/auth/resend-verification | | `{ ok, sent }` |
| GET | /api/auth/google?next=/path&terms=<LEGAL_VERSION> | | 302 to Google, back to `/api/auth/google/callback`, then to `next` (or `/login?error=`; `/login/mfa?next=` when a second step is due). CR17-B: a NEW account is created only when `terms` was the current `LEGAL_VERSION` (the sign-up page's tick, cookie `g_terms`); without it the callback answers 302 `/signup?error=terms_required&next=`. Existing accounts sign in without it |
| GET | /api/me | | `Me`, or `null` when signed out. CR17-B: `user.termsAccepted` (agreed to the current `LEGAL_VERSION`), `user.termsVersion`, `user.termsAcceptedAt` (null for accounts from before 2026-11-17 and SSO / SCIM / admin-created people; nothing is forced yet) |
| PATCH | /api/me | `updateMeSchema` | `Me` |
| POST | /api/me/password | `changePasswordSchema` | `{ ok }` |
| GET | /api/me/deletion | | `AccountDeletionPlan` (CR17-B): `canDelete`, `soleOwnerOf` (the only owner of a company with other members), `agencyWithClients`, `deletes` (companies only this person owns and belongs to, with `websites`), `leaves`, `platformAdmin` |
| DELETE | /api/me | `deleteAccountSchema` `{ confirm: <own e-mail> }` (step-up; 5 / min) | `{ ok, deletedCompanies, leftCompanies }`; clears the session cookie. 400 `confirm`; 409 `sole_owner` / `agency_has_clients` / `platform_admin` (with `companies`); 403 `reauth_required`. A company only this person owns and belongs to is deleted with the account (`deleteCompany`: its verified websites stop in the engine and their engine history is purged); other memberships end with `team.left` `{ accountDeleted: true }` in that company's log; the platform's `admin_audit` gets `user.self_deleted`; a goodbye e-mail is sent. The platform admin's `DELETE /api/admin/users/:id` uses the same deletion (`services/accountDelete.ts`) |

### Two-step verification and step-up (G1, `app/docs/IDENTITY.md`, `shared/src/identity.ts`)
A sign-in with a second factor is two requests: the password (or Google) answers `MfaChallenge` and sets the http-only cookie
`mfa_flow` (path `/api/auth`, 5 minutes); `POST /api/auth/mfa/verify` completes it. 5 wrong codes void the challenge
(`mfa_flow_locked`). A TOTP code is accepted once. Security-relevant changes answer **`403 reauth_required`** with
`methods: StepUpMethod[]` when the session has no proof of presence in the last 10 minutes; `POST /api/auth/step-up` gives one
(5 failures in 15 minutes sign the session out, `stepup_locked`). A company that requires two-step verification answers every
company route with **`403 mfa_enrolment_required`** (no factor yet) or **`403 mfa_verification_required`** (has one, this session
has not used it — `POST /api/auth/step-up` with a factor clears it).

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/auth/mfa | (cookie `mfa_flow`) | `{ methods, emailHint, next }`; 404 `mfa_flow_missing` |
| POST | /api/auth/mfa/webauthn/options | (cookie) | WebAuthn request options for the person's passkeys |
| POST | /api/auth/mfa/verify | `mfaVerifySchema` (`{ method: 'totp' \| 'recovery', code }` or `{ method: 'webauthn', response }`) | `Me & { next, recoveryCodesLeft }` (session created); 401 `mfa_invalid` / `mfa_flow_locked` |
| POST | /api/auth/mfa/cancel | | `{ ok }` |
| GET | /api/auth/step-up | | `{ methods, validUntil }` |
| POST | /api/auth/step-up/webauthn/options | | WebAuthn request options |
| POST | /api/auth/step-up | `stepUpSchema` (a factor, or `{ method: 'password', password }` for people without one) | `{ ok, validUntil }`; 401 `stepup_invalid` / `stepup_locked` |
| GET | /api/me/mfa | | `MfaStatus` |
| POST | /api/me/mfa/totp/start | (step-up) | `TotpEnrolment` (`secret`, `uri`, `qrSvg`) — the secret is kept sealed as pending |
| POST | /api/me/mfa/totp/confirm | `{ code }` | `MfaStatus & { newRecoveryCodes }` (codes only with the first factor; shown once) |
| DELETE | /api/me/mfa/totp | (step-up) | `MfaStatus`; 400 when it is the last factor and a company requires one |
| POST | /api/me/mfa/recovery-codes | (step-up) | `{ newRecoveryCodes }` (the old ones stop working) |
| POST | /api/me/mfa/passkeys/options | (step-up) | WebAuthn creation options |
| POST | /api/me/mfa/passkeys | `{ name, response }` | `MfaStatus & { newRecoveryCodes }` |
| PATCH | /api/me/mfa/passkeys/:id | `{ name }` | `PasskeyView` |
| DELETE | /api/me/mfa/passkeys/:id | (step-up) | `MfaStatus` |
| GET | /api/orgs/:orgId/security | | `SecurityPolicy` |
| PUT | /api/orgs/:orgId/security | `securityPolicySchema` (admin, step-up; switching `requireMfa` on needs your own factor) | `SecurityPolicy` |

`GET /api/orgs/:orgId/members` adds `mfaEnabled` to each member for owners and admins.

### Sessions (G1)
A session records how it signed in (`password` / `google` / `sso`), whether a second factor was used, its device and IP, and the
strictest idle timeout of the person's companies (`SecurityPolicy.idleTimeoutMinutes`, refreshed whenever a policy or a membership
changes). A session idle past it is deleted on its next request (`401 session_idle`, plus a short-lived `signed_out=idle` cookie
for the sign-in page). Activity is written once a minute; requests with `X-Alaventra-Passive: 1` (the web app's polls from a hidden
tab) do not count.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/me/sessions | | `{ items: SessionView[] }` (this device first; `id` is a public id, never the session key) |
| DELETE | /api/me/sessions/:id | | `{ ok, signedOutHere }`; another person's session is a 404 |
| POST | /api/me/sessions/revoke-others | | `{ ok, revoked }` |

### Single sign-on (G1, `server/src/services/sso.ts`, `app/docs/IDENTITY.md` §4)
One connection per company, OIDC (`openid-client`: discovery, code + PKCE + nonce) or SAML 2.0 (`@node-saml/node-saml`: signed
assertions, audience, `InResponseTo` from requests we issued, 2 minutes of clock skew; plus our own issuer, recipient and one-use
assertion checks; IdP-initiated answers are refused). It serves addresses on the company's **DNS-verified** domains only. Owners and
admins configure it; changes need a step-up; making it required is the owner's, needs their own two-step verification, and signs out
every non-owner session on those domains opened without it. Changing the identity provider switches the connection off until a
test passes again.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/sso | (admin) | `SsoOverview` (`domains`, `connection` — never the client secret, `sp` — the values to give the IdP, `secretsReady`) |
| POST | /api/orgs/:orgId/sso/domains | `{ domain }` (admin, step-up; no public mail providers) | `SsoDomainView` with the TXT value; 409 when another company verified it |
| POST | /api/orgs/:orgId/sso/domains/:id/verify | (admin) | `{ domain, verified, message }` (looks for `TXT alaventra-sso=<token>` at the domain) |
| DELETE | /api/orgs/:orgId/sso/domains/:id | (admin, step-up) | `{ ok }` |
| PUT | /api/orgs/:orgId/sso/connection | `ssoConnectionSchema` (admin, step-up; client secret / certificates omitted = keep) | `SsoConnectionView` |
| PATCH | /api/orgs/:orgId/sso/connection | `{ enabled?, enforced? }` (admin, step-up; `enforced` owner only) | `SsoConnectionView`; 400 until a test passed / a domain is verified |
| DELETE | /api/orgs/:orgId/sso/connection | (admin, step-up; owner when enforced) | `{ ok }` |
| POST | /api/orgs/:orgId/sso/connection/test | (admin) | `{ url }` — open it: a real sign-in in test mode, back to `/o/:orgId/settings/sso?test=ok\|failed` |
| POST | /api/sso/discover | `{ email }` | `{ sso, orgName?, url? }` |
| GET | /api/sso/start?email=&next= | | 302 to the identity provider (cookie `sso_flow`, 10 minutes) |
| GET | /api/sso/oidc/callback | (from the IdP) | 302 to `next`, `/login/mfa` or `/login?error=sso_*` |
| POST | /api/sso/saml/:connId/acs | form `SAMLResponse`, `RelayState` (no CSRF header: the IdP posts it) | the same redirects |
| GET | /api/sso/saml/:connId/metadata | | SP metadata XML |

When a company **requires** SSO, `POST /api/auth/login` and `/api/auth/signup` for an address on its domains answer
`403 { code: 'sso_required', ssoUrl }` before any password is checked (owners excepted), and Google sign-in returns
`/login?error=sso_required`. First sign-ins create the account and membership with the default role when JIT is on; the IdP's
`sub` / NameID is remembered so a renamed address finds the same person. If the company does not count its IdP as a second step
(`mfaTrustSso: false`), people with their own factor get the second step (`/login/mfa`).

### SCIM 2.0 provisioning (G1, `server/src/services/scim.ts`, `app/docs/IDENTITY.md` §5)
Base URL `/api/scim/v2`, `Authorization: Bearer scim_…` (one company per token; hashed at rest; 600 requests a minute per token;
never a cookie, no CSRF header). Answers are `application/scim+json`; errors are SCIM errors (`status`, `scimType`, `detail`).
Only addresses on the company's verified SSO domains are provisioned; an existing account with that address is linked, not
duplicated. `active: false` deactivates the membership (every company route answers `403 membership_deactivated`, the company
disappears from `/api/me`, the sessions its IdP opened end); `DELETE` removes the membership (the account stays). The owner is never
deactivated, removed or re-roled. A person's role is the highest role mapped from their groups; with no mapped group, people SCIM
created take the SSO connection's default role and invited people keep theirs.

| Method | Path | Notes |
|---|---|---|
| GET | /ServiceProviderConfig, /ResourceTypes, /Schemas | discovery |
| GET | /Users?filter=&startIndex=&count= | `eq` on `userName`, `externalId`, `emails.value`, `id`; count ≤ 200 |
| POST | /Users | 201; 409 `uniqueness` when already a member; 400 off-domain |
| GET / PUT / PATCH / DELETE | /Users/:id | PATCH: Okta `{ op: replace, value: { active } }`, Entra paths (`active` as "False", `name.givenName`, `emails[type eq "work"].value`, `externalId`); unknown attributes ignored |
| GET | /Groups?filter=&excludedAttributes=members | `eq` on `displayName`, `externalId`, `id` |
| POST | /Groups | members must be members of the company |
| GET / PUT / PATCH / DELETE | /Groups/:id | PATCH members add / remove (`members[value eq "…"]` or a value list) / replace, displayName |

Admin side (session, owners and admins): `GET /api/orgs/:orgId/scim` → `ScimOverview` (base URL, tokens by prefix, groups with
member counts and mapped role, verified domains); `POST …/scim/tokens { name }` (step-up, at most 2 live) → the token once;
`DELETE …/scim/tokens/:id` (step-up); `PATCH …/scim/groups/:id { role: 'admin' | 'member' | 'viewer' | null }` (step-up) re-roles
the group's members at once. `GET /api/orgs/:orgId/members` adds `provisionedBy` and `deactivated`.

### Audit log (G1, `server/src/services/audit.ts`, catalogue `AUDIT_ACTIONS` in `shared/src/identity.ts`)
Append-only per company (a database trigger refuses UPDATE / TRUNCATE and any DELETE but the daily retention purge and the
company's own deletion). Owners and admins only; another company's log is a 404. Each event: `id, at, action, label, category,
outcome, actorType (user / scim / system / platform_admin), actorId, actorLabel, targetType, targetId, targetLabel, ip, userAgent,
details` — details never carry a password, code, token, secret or key (`safeAuditDetails`), and the company never reads a provider
cost or a dollar budget in them (`customerAuditDetails`: keys ending in `Usd` or naming a budget are left out, a
`company.budget_changed` row shows no details; `run.started_via_api` records `quotedCredits`).

| Method | Path | Query | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/audit | `category`, `action`, `actor` (user id), `outcome`, `from` / `to` (YYYY-MM-DD, UTC), `before` (cursor), `limit` ≤ 200 | `{ items: AuditEventView[], nextCursor, actors (first page), retentionDays }` |
| GET | /api/orgs/:orgId/audit.csv | the same filters | CSV (UTF-8 with BOM, ≤ 50,000 rows, formula-safe cells); the export is itself an event (`audit.exported`); 10 an hour |

## Companies and team
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /api/orgs | `createOrgSchema` | `Org` (caller becomes owner) |
| GET | /api/orgs/:orgId | | `Org` |
| PATCH | /api/orgs/:orgId | `updateOrgSchema` (admin) | `Org` |
| DELETE | /api/orgs/:orgId | `{ confirm: <company name> }` (owner) | `{ ok }` (stops tracking of its sites in n8n and deletes their engine history, as a website delete does; deletes the company's data in the app) |
| PATCH | /api/orgs/:orgId/onboarding | `{ step, done? }` (admin); `step` is one of `ONBOARDING_STEPS` (shared/src/constants.ts: the wizard's steps in order, `keyword` included, then `done`) | `Org` |
| PATCH | /api/orgs/:orgId/budget | `{ monthlyBudgetUsd }` (**platform admin only**; anyone else 403 "Limits are in Settings → Credits.") | `Org` |
| POST | /api/orgs/:orgId/hook-token/rotate | (owner / admin; 5 an hour) a new address for the SEO engine's reports: every verified website's engine rows are pointed at it, the old one still delivers for 48 h (a report still arriving on it re-routes its website); the token is never returned. 409 `hook_rotation_settling` inside the previous renewal's 48 h, 409 `hook_rotation_in_progress` when another renewal won the race | `{ rotatedAt, sitesUpdated, sitesFailed: string[], oldAddressWorksUntil }` |
| GET | /api/orgs/:orgId/delivery | | `{ settings: DeliverySettings, nextAt, mailReady, signingReady, recent: DeliveryRecord[] }` |
| PUT | /api/orgs/:orgId/delivery | `DeliverySettings` (+ `webhook.secret`; owner) | the same shape |
| POST | /api/orgs/:orgId/delivery/test | (owner) | `{ delivered, outcomes: [{ channel, ok, target, error }] }` |
| GET | /api/orgs/:orgId/deliveries?limit= | | `{ deliveries: DeliveryRecord[] }` |
| GET | /api/orgs/:orgId/members | | `{ members: Member[], invitations: Invitation[] }` |
| POST | /api/orgs/:orgId/invitations | `inviteSchema` (admin) | `Invitation` with `inviteUrl` |
| DELETE | /api/orgs/:orgId/invitations/:id | (admin) | `{ ok }` |
| PATCH | /api/orgs/:orgId/members/:userId | `updateMemberSchema` (admin) | `{ ok }` |
| DELETE | /api/orgs/:orgId/members/:userId | (admin, or yourself to leave) | `{ ok }` |
| GET | /api/invitations/:token | | `InvitationPreview` |
| POST | /api/invitations/:token/accept | | `{ orgId }` |

## Websites (sites)
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/sites | | `Site[]` |
| POST | /api/orgs/:orgId/sites | `createSiteSchema` (admin) | `Site` (409 `domain_claimed` when another company verified the domain; 409 `engine_id_taken` when another verified or tracked website's domain differs only in dots and dashes, see "One engine site id" below) |
| GET | /api/orgs/:orgId/sites/:siteId | | `Site` |
| PATCH | /api/orgs/:orgId/sites/:siteId | `updateSiteSchema` (admin) | `Site` |

Keyword-first (2026-10-19): `Site` also carries `timezone` (IANA, `''` = the engine's America/New_York), `services` ("What do you sell?",
up to 30 × 2-80 characters), `cycleWeekday` (0 Sunday - 6, `null` = the weekday tracking started on) and `autopilotLevel` (1 | 2 | 3).
`createSiteSchema` / `updateSiteSchema` accept `timezone` (an unknown zone is a 400) and `services`; both reach the engine with the next
"Track my site" (`mode: 'track'`), which sends them with `tracking_started_at`.
| DELETE | /api/orgs/:orgId/sites/:siteId | (admin) | `{ ok }` (also stops tracking in n8n). CR17-B: a verified website's engine history is deleted: Site Admin `delete` with the domain, then the app's own pass (`services/enginePurge.ts`) over the one list `ladder_common.SITE_PURGE` (app copy `shared/src/engine-purge.generated.ts`: 50 tables, exact matches on the domain, its www. form or the engine site id; the site-id-only tables are skipped while another domain holds the id). Kept with a reason (`ENGINE_SITE_KEEP`): `seo_run_ledger` (cost records), `seo_ops_alerts`, `seo_google_events`, `seo_ai_rank_priors`. The app's own runs and reports of the website stay in the company (`site_id` set null) |
| GET | /api/orgs/:orgId/sites/:siteId/verification | | `SiteVerificationInfo` |
| POST | /api/orgs/:orgId/sites/:siteId/verify | `verifySiteSchema` (admin) | `VerifyResult`; 409 `engine_id_taken` (as above; a unique index on verified websites settles two verifications at the same moment) |
| GET | /api/orgs/:orgId/sites/:siteId/google | | `GoogleConnection` |
| POST | /api/orgs/:orgId/sites/:siteId/admin | `adminActionSchema` (admin, verified site) | `AdminResult` |
| GET | /api/orgs/:orgId/sites/:siteId/consistency | (viewer) | `{ warnings: Warning[], acknowledged: Warning[] }`: the website's standing warnings (see "Warnings" below) |
| POST | /api/orgs/:orgId/sites/:siteId/consistency/acknowledge | `{ acknowledge: string[] }` (admin) | `{ acknowledged }`: "Continue anyway" on standing warnings, stored on the website (`sites.acknowledged_warnings`), audit `warning.overridden`; 400 when no id is an open warning |
| POST | /api/orgs/:orgId/sites/:siteId/market/sync | (admin, verified; 10 / 10 min) | `{ ok, country }`: the engine measures the website in its main country (Site Admin `market`: `seo_sites` country / location_code / language_code; rank history and past rows stay). 409 `not_tracked` before the first tracking. Audit `site.market_synced` |
| POST | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId/market | (admin, verified; 20 / 10 min) | `{ ok, country }`: the ladder's rows move to the website's main country (history stays). Audit `site.ladder_market_moved` |

**Warnings: Accept or Continue anyway (MKT 2026-10-27, `n8n/seo-agent/docs/mismatch-audit-2026-10-27/AUDIT.md` §2, `shared/src/consistency.ts`).**
One registry of checks (`CONSISTENCY_CHECKS`) produces `Warning { id, code, severity: money|market|data|cosmetic, tone, title, body,
message, short, confirm?, accept?: { label, change } }`; `change` is `{ kind: 'fields', set }` (resend the request with these fields),
`{ kind: 'call', method, path, body? }` (make this call, then resend) or `{ kind: 'link', tool?, sitePage? }` (the page where the person
corrects it). A write that raises a warning with a `confirm` answers **409 `confirm_needed`** `{ notices, warnings (the same list),
needsAcknowledge }` until each id is either corrected or sent back in `acknowledge` (any body; never a form field). Acknowledged ids are
stored on the run (`input.acknowledged`) or the website, with an audit row `warning.overridden` (codes, ids, values). CR26 (PLAN O4): `mode: published` for a new
version of a live page: an address that is a copy of that page (ending in -2, -copy, -old ...) answers **400 `publish_copy_address`** with no
override (also with `confirmMismatch` or any acknowledge); another address answers 409 `confirm_needed` with `page.new_instead`, whose
accept sets `publishedUrl` to the page ("Put it on <page>") and whose acknowledge keeps it as a separate page (sent to the engine as confirmed). CR26 fix round: a Re-check (`mode: published` at
the address the draft is already recorded published at) runs without a warning; at a copy address it runs as a read-only check (never
confirmed: the engine does not record a copy and reports the merge step). An address the improved page moved to with a permanent redirect
(our ladder move, the merge step done, Page Watch, Index coverage) is the page itself: no `page.new_instead`. A keyword run that improves a page
still settling in Google answers 409 `confirm_needed` with `pipeline.settle` (`settle:<page>`, "Improve it anyway") on every path, also when the
Pipeline could not be read. Where it runs:
every run start (`createRunWithMeta`: the app's `POST /api/orgs/:orgId/runs`, `/api/v1/runs`, MCP `start_run`, proposal approve / swap,
onboarding), `POST .../keywords/assess` (before the paid check), `POST /api/orgs/:orgId/sites` and the site `PATCH` (the description's
markets), `POST .../admin` `ai_prompts` `add` (questions about another market). An automatic start (a level-3 announcement, a research
refresh) never continues past one: the proposal waits for the client with the warning's title as its note. Codes today:
`market.run_country` (M1), `market.ladder_named` (a new ladder whose keyword names a market is measured there, LADDER PACKAGE 2026-11-09; the server sends that market), `market.engine_drift` / `market.country_change` (M2), `market.ladder_country` (M3), `market.keyword_place` /
`market.keyword_unsupported` (M4), `market.business_text` / `market.domain_ending` / `market.timezone` (M5), `market.research_country`
(M6), `ai.question_place` (M7), `lang.script` (M8) and `pipeline.*` (the forms' duplicate warnings, ids unchanged). A site `PATCH` that
changes the main country of a tracked website moves the engine at once (Site Admin `market`).

The remaining cases (2026-10-27, `shared/src/consistency-more.ts`, same registry, same 409). Runs: `money.new_ladder` (D1: proposal approve
and swap always ask first, with the quote, the ladders it joins and the one it overlaps; Accept sends `ladderMode: "manual"`, which the
approve / swap routes take, members included; never asked of a level-3 automatic start), `money.same_family` (D2: both ladders about ERP,
e-invoicing, CRM or VAT; Accept is a `call` with `instead: true` to `POST .../ladders/:ladderId/keywords`: the call replaces the request,
which is not sent again, and closes the waiting suggestion), `money.page_exists` (D3: a live page of the website already answers the keyword),
`data.page_owned` (D5), `money.watch_dup` (D7, `track`), `pipeline.manual_pages_now` (S6), `content.not_ready` (S8), `data.run_business`
(B1, information), `market.profile_address` (M5, information, `profile`). `POST .../ladders/:ladderId/keywords` (D4): `money.ladder_add_overlap`,
`money.ladder_add_fit`, `money.page_exists`, M4, M8. Settings (`acknowledge` in the body): `POST .../admin` `cadence`
(`pipeline.ladders_stop` S7, `pipeline.writes_nothing` S1, `pipeline.over_pileup` S2, `money.credits_runway` C1) and `monitors`
(`ai.extra_market_same` M7, C1), `PATCH .../automation` (`pipeline.limit_below_active` S3, `pipeline.level3_manual` /
`pipeline.level_drop_system` S4, C1 on a level change), `PATCH .../ladders/:ladderId` (`pipeline.ladder_queued` S5). C1 fires when credits
are enforced and the change leaves under 14 days of credits. Integrations: CMS connection create / `publicUrlTemplate` update
(`data.cms_domain` I1), link-building settings with a new `mailboxId` (`data.mailbox_domain` I2), `POST .../backlinks/import`
(`data.import_other_site` I3), `POST /api/orgs/:orgId/sites` (`data.domain_redirects` I7: one request to `https://<domain>/`, redirects
followed, 5 s; an unreachable address is not judged).

**The AI question panel (G6, 2026-10-18; `n8n/seo-agent/AI_VISIBILITY_SPEC.md` §10).** `action: "ai_prompts"` manages up to 500 questions:
`add` (≤ 500: a question as text, or `{ prompt, persona, cluster, stage: awareness|consideration|decision, market: "SA-en", pinned }` —
what the panel manager's CSV import sends, parsed and checked in the browser by `parseAiPanelCsv`), `edit` (`[{ promptId, prompt?,
persona?, cluster?, stage?, market?, pinned? }]` — new wording is a NEW question and the engine switches the old one off), `remove`
(switch off), `enable` (switch back on; a question the keyword rule refused becomes the owner's own), `pin` / `unpin` (ids or exact
texts, ≤ 500 each). `action: "monitors"` takes `aiPromptsMax` 3–500, `aiPersonas` (≤ 6 buyer roles), `aiMarkets` (≤ 5, `CC-lang`),
`aiPulseMode` (`auto` | `sample` | `full`) and `aiPulsePerWeek` (0 = automatic, 1–6); an empty role or market list is sent to the
engine as a single space so it clears. `GET …/data/ai` adds `segments` (rates per engine / cluster / persona / market / stage and the
cross tables, with `ci`, `enough`, `sov`, `delta` / `significant` from the Benjamini–Hochberg screen) and `panel` (size, setting,
composition, overlap with the previous run, measured and achievable half-widths, executions), and each prompt carries `persona`,
`market`, `pinned` and `fitNote`.
W2-A (2026-10-23, `n8n/seo-agent/docs/ai-visibility-2026-10-23/WAVE2_CONTRACTS.md` §4): `action: "monitors"` also takes, only when set
(an absent key keeps the engine's default, so no website's cost changes until its owner changes one): `aiClaudeWeekly` (bool),
`aiPulseEngines` (engine keys; empty = today's pulse engines), `aiPersonaContext` (bool, "API answers"), `aiFanoutCheck` (0 \| 25 \| 50
\| 100), `aiSovSet` (≤ 12 entity ids or domains) and `aiAlertRules` (≤ 20 rules `{ id, metric: named_rate \| cited_rate \| share_of_voice
\| visibility_score \| avg_position \| competitor_share, scope: { engine?, cluster?, persona?, market?, competitor? }, direction: drop \| rise
\| any, threshold_points, enabled }`, `aiAlertRulesSchema` in `shared/src/ai-trends.ts`), sent as `ai_claude_weekly`, `ai_pulse_engines`,
`ai_persona_context`, `ai_fanout_check`, `ai_sov_set`, `ai_alert_rules_json`. `action: "ai_prompts"` questions (add and edit) take an
optional `keyword` (the CSV import's keyword column).
| POST | /api/orgs/:orgId/sites/:siteId/ai/indexnow/check | (member, verified site; 20 / 10 min) | `IndexNowCheck` — fetches the site's IndexNow key file (from the latest AI growth run; own host, https) and says whether it is in place. Since 2026-10-28 a member's check is the `indexnow` site task's check (stored, audited); a viewer's answer is not stored |
| POST | /api/orgs/:orgId/sites/:siteId/ai/import | `aiImportSchema` `{ csv, fileName?, source?: '' \| 'bing_ai' \| 'gsc_ai', periodEnd?: 'YYYY-MM-DD', dateOrder?: '' \| 'dmy' \| 'mdy' }` (member, verified site; 16 MB, 20 an hour) — W2-A (2026-10-23): a Bing Webmaster Tools AI Performance export or a Search Console Performance export (Queries / Pages / Dates) filtered to AI features, parsed by `shared/src/ai-import.ts` (columns matched by name; the exact headers are documented there as assumptions), stored in the n8n Data Table `seo_ai_imports` (created with the contract's columns when missing). R-A4: an upsert by site + source + day + url + query in two phases: the new rows go in under a new `import_id` (a failed insert takes only those out again, earlier uploads untouched), then earlier uploads' rows with the same key are removed (`replaced` counts them), so a pages file and a queries file of the same days both stay. R-A5: numeric dates are read day-first or month-first by the whole column, an ambiguous file is refused unless `dateOrder` says which, every day is checked against the calendar, and a file without dates needs `periodEnd` (never today). A file whose page URLs are for another website is a 400 naming it; a file without pages answers its `topQueries` for the owner to check; audit `site.ai_import` (with `replaced`) | `AiImportSummary` |
| POST | /api/orgs/:orgId/sites/:siteId/ai/prompts/delete | `{ ids: string[] }` (admin, verified site; 1–500 ids; 30 / 10 min) — W2-A: deletes questions from the AI panel; only rows of this domain, by domain AND id; stored answers keep their history. R-A7: the row is kept as a tombstone (`status: 'off'`, `origin: 'deleted'`) so the engine's panel writer never writes or asks it again; the app hides tombstones everywhere, and adding the same question as the owner's own brings it back. Audit `site.ai_prompts_deleted` with the count and ids, written even when some writes failed (R-A16: then a 502 says how many were done) | `{ ok, deleted }` |
| GET | /api/orgs/:orgId/sites/:siteId/ai/coverage | (viewer) CR1201-COV (2026-12-01): the AI visibility page's "Topics your AI questions cover" section (`services/aiCoverage.ts`, built with the engine's own rule `aiQuestionCoverage` over AIF): `covered` topics with their questions (verbatim) and the new questions the next weekly check writes, `gaps` (topics with fewer than 2 questions after the plan) each with `instead` (the topics whose automatic questions could make room: the questions replaced, how many are written, AI-ranking holds), `own` (how many of your own questions cover it, and the automatic questions then no longer asked), `leftOut`, `other`, `addQuestions` (the panel size whose plan covers every gap, with its price a month), the stored `pick`, `nextCheck` (the weekly AI check's next run). null when the website has no AI questions or is not tracked | `AiCoverageView \| null` |
| POST | /api/orgs/:orgId/sites/:siteId/ai/coverage | `aiCoverageActionSchema` `{ action: 'instead', topic, donor } \| { action: 'skip' \| 'unskip' \| 'unpick', topic }` (admin, verified site; 30 / 10 min). The choice must be one the section offers now (else 409 `stale_choice`; 409 `focus_off` while the questions are set not to change). Stores the owner's choice in `seo_monitors.ai_focus_pick` (Site Admin `monitors`, JSON `{ pick, skip }`) and, for `instead`, then retires the donor's questions the section listed (Site Admin `ai_prompts` retire: history kept); a failed retire after a saved pick is a 502 `retire_failed` saying so. Audit `site.ai_coverage` (action, topic ids, count retired) | `{ ok, retired }` |
| POST | /api/orgs/:orgId/sites/:siteId/backlinks/import | `linkImportSchema` `{ csv, fileName? }` (member, verified site; 16 MB, 20 an hour) — v4.10: a Search Console Links export (Latest links / More sample links / Top linking sites) or another tool's backlink CSV, parsed by `shared/src/link-import.ts` into `seo_link_imports` (the same kind replaces the previous upload); 400 with a plain message when the file holds no links to the site | `LinkImportSummary` |

## Crawlers from server logs (gap #6, `docs/LOG_ANALYTICS.md`, `shared/src/crawlers.ts`)
Verified sites only (403 `forbidden` otherwise); another company's website is a 404. Times are UTC days.
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/sites/:siteId/crawlers?days=7\|30\|90 | (viewer) | `CrawlerData` — totals, per-crawler rows (verified / claimed / unchecked / spoofed, statuses, paths, answer time, how it is proved), daily series by kind with impostors apart, coverage against `seo_pages`, crawl budget, new pages, AI fetches for a person, answer times, impostors with their networks, AI crawlers refused, recommendations (`link`: technical / ai / crawler-setup), `setup` (retention, push key prefix and last push, endpoint, header, limits, IP lists with dates and errors, C1 `cloudflare`: connected, zone, plan, last pull, complete up to, error, what the plan does not give) and `ingests`; C1 `aiCitations`: per page the last fetch by each AI crawler next to the AI answers of the last 30 days that cited it |
| GET | …/crawlers/ingests | (viewer) | `{ items: LogIngestView[] }` (last 50; pushes of the last day only) |
| GET | …/crawlers/export?kind=daily\|pages\|hits&days= | (viewer; 30 / 10 min) | CSV attachment (cells starting with `= + - @` are prefixed with `'`) |
| POST | …/crawlers/upload?name= | raw file body, `application/octet-stream`, plain or gzip (member; 1 GB; 20 an hour) | 202 `LogUploadAccepted` `{ ingest, duplicate: false }` (queued; the worker reads it), 200 with `duplicate: true` for a file already read, 413 too large |
| PUT | …/crawlers/settings | `crawlerSettingsSchema` `{ retentionDays: 7 \| 30 \| 90 }` (admin) | `{ retentionDays }` |
| POST | …/crawlers/push-key | (admin; 10 an hour) | `LogPushKeyCreated` `{ token, prefix, endpoint, header, createdAt }` — the key is returned **once**; a new key replaces the old one |
| DELETE | …/crawlers/push-key | (admin) | `{ ok }` (pushes refused from the next one) |
| DELETE | …/crawlers/data | `{ confirm: <domain> }` (admin) | `{ ok, deleted: { requests, dailyRows, files } }`; 409 while a file is being read |
| POST | …/crawlers/cloudflare | `cloudflareConnectSchema` `{ token, zoneId? }` (admin; 10 / 10 min) | C1 (`docs/LOG_ANALYTICS.md` §6b): `CloudflareConnectResult`: `{ connected: true, setup: CloudflareSetup }` (token checked against Cloudflare, sealed with `MAILBOX_KEY`, first pull of 7 days queued), or `{ connected: false, zones }` when the token sees several zones of this website (send again with `zoneId`); 400 with a plain message (`cloudflare_auth`, `cloudflare_zone`, `cloudflare_scope`, `cloudflare_plan`, `secrets_unavailable`) |
| POST | …/crawlers/cloudflare/pull | (member; 12 an hour) | 202 `{ result: { started: true }, setup }` (C1-6: the pull runs in the background, `setup.pulling` until it is done; the page polls the crawler data); 409 `cloudflare_running` while a pull runs; 429 `cloudflare_too_soon` within 5 minutes of the last attempt |
| DELETE | …/crawlers/cloudflare | (admin) | `{ ok }` (token and zone forgotten; data already read stays) |
| POST | /api/ingest/logs/:siteId | header `X-Alaventra-Log-Key: asl_…` (or `Authorization: Bearer asl_…`); NDJSON / JSON array, plain or gzip; no session, no CSRF header; 100 MB; 120 a minute per site | 200 `{ ok, ingestId, duplicate }` (also for a batch already received), 200 `{ ok, empty }` for an empty body, 401 `push_key_invalid` for every refusal (unknown or unverified site, wrong or revoked key), 413 too large |

## Dashboards (verified sites only; 403 otherwise)
| Method | Path | Returns |
|---|---|---|
| GET | /api/orgs/:orgId/sites/:siteId/data/overview | `OverviewData` |
| GET | …/data/search | `SearchData` |
| GET | …/data/rankings | `RankingsData` |
| GET | …/data/content | `ContentData` |
| GET | …/data/technical?auditId= | `TechnicalData` |
| GET | …/data/ai?engine=&cluster=&persona=&market=&stage=&from=&to=&answers=summary | `AiData` (R-A9: `answers=summary` sends `answers: []` (the web pages them through `/data/ai/answers`); without it every answer of the latest run is sent as before, so a web from before the paged answers keeps working; remove after one release. v4.9: `daily` pulse days, `latest.traffic / access / perception / index / stages / clusters`, ranges and score per run; v4.12: `growth` — the AI growth loop's latest run: submissions, key pages, targets, earned media with drafts, entity, actions — and `answers[].citedUrls`). W2-A (2026-10-23): this route no longer sends the answers (`answers: []`); it sends `answerResults` (each question's best result per engine in the latest run) and `answersStored`, and the answers page in from `…/data/ai/answers`. Each run carries `engineRates`, `sov` (`basis` 'set' from `sov_json` or 'all' from `competitors_json`), `ciNamed` / `ciCited` / `ciMethod` (from `ci_json` when stored, else the stored Wilson range); `latest.extras` holds the wave-2 blocks (`urls`, `sources`, `shopping`, `adsLocal`, `ci`, `sov`, `sentiment` withheld under 12, `impact`, `rules`, `fanoutGap`, `demand`, `imports`, `notes`, `execIds`), each null on a row written before it; prompts carry `lastAskedAt` / `lastAskedRun` / `askedN28d` / `refusedAtRun` when the engine stored them. With any filter in the query, `scope` = `{ filter, segment (one dimension set), summary (the latest run's answers in the filter: rates, 95% ranges, enough, top rivals and sources), trend (that segment's rate in every run, from each row's `segments_json`, with `comparable` / `reason`), note }`. Client report 2026-11-16 (docs/AI_ANSWER_PAGES_2026-11-16.md): `growth.targets[]` add `promptId`, `state` / `badge` / `tone` (derived with the content log: a page that went live shows `live`), `statePageUrl`, `viaLadder`, `hidden`; their `reason` is a plain sentence (the engine's own text is `adminReason`, platform admins only); `pagesWritten` lists the website's written pages with the AI question the app's run carried; `latest.gaps[]` carry `promptId` / `keyword` / `topic` / `kind` / `targetStatus` / `pageUrl` and `report.questions[]` `keyword` when the engine sends them |
| GET | …/data/ai/answers?run=&engine=&cluster=&persona=&market=&stage=&to=&result=&q=&promptId=&page=&pageSize= | `AiAnswersPage` — W2-A (finishes F3's A10): one page (5–100, default 25) of a run's answers (the latest, the run named, or the newest on or before `to`), each with `detail` (`answerText` when stored, `answerCut`, `citations` in order with `own`, `retrieved` not cited, `fanoutQueries`, `products`, `ads`, `local`, `model`; null fields on older rows) and the question's facets; `summary` = the filtered answers' rates with ranges; `runs` for the run picker; `result` = all \| named \| cited \| absent \| error; 240 a minute. Client portal people read it without cost fields |
| GET | …/data/ai/questions/:promptId | `AiQuestionHistory` — one question's answers on every engine per stored run (newest first; the engine keeps answers about 120 days) and its named rate with a 95% range per run |
| GET | …/data/ai/imports | `{ sources: [{ source, rows, from, to, citations, impressions, clicks, importedAt, fileName }] }` — the AI report uploads so far (not in the client portal) |
| GET | …/data/ai/export?kind=answers\|questions\|sources\|competitors\|pages&<filter> | CSV (`text/csv`, attachment `ai-<kind>-<domain>-<day>.csv`), streamed, built from the same capped reads as the page, columns `AI_EXPORT_COLUMNS` in `shared/src/ai-export.ts`; every cell through `csvCell` (formula injection neutralised); viewer and up, not the client portal; 30 / 10 min |
| GET | …/data/backlinks | `BacklinksData` (v4.10: `refs` = the link ledger with sources, check status and SEO / referral / brand values; `latest.coverage` per source + Google-sample share; `latest.anchors`, `pages`, `wins`, `relChanged`, `compNew`, `lists`; `imports`; `linkGraph`; prospects with score, contact and follow-up drafts; `report.mentions`, `atRisk`, `reclaim`, `drEnabled`). B3 (2026-12-16): `competitorLinks` (absent when `seo_competitor_links` could not be read) = `{ links, competitors, readAt, latest }`: one row per competitor x linking site still current (read in the last 40 days, a competitor the latest check read and not marked "not a competitor"), with DataForSEO rank / page rank / spam score (never Ahrefs DR), rel, first seen, method group (`guest_post` / `resource` / `directory` / `editorial` / `forum` / `other`) and why, `competitors` / `sharedN` (2+ = gap), `linksToUs` (stored flag or the live link ledger), `isNew`, `pitchType` (`gap` for 2+, else `comp_new`) and `pitch` (the same state as the gap rows; "Make a pitch" posts to `…/link-building/pitch`); `latest` = the newest check that read competitors (its new-link alerts, new count, each competitor's read ok / error). Rules: `shared/src/competitor-links.ts` |
| GET | …/data/alerts | `AlertsData`. CR17-D (2026-11-17, engine build section 194): each alert carries `id` (the engine's message id, never shown), `lastSeenAt` / `count` (the same condition seen again by the daily page watch: one alert, not one a day), `resolvedAt` / `resolution` (the condition is gone, with the sentence why; `status: 'resolved'`), `ackAt` / `ackBy` ("Mark as seen"). Open / seen / resolved and the open count come from one rule, `shared/src/alerts.ts` (`alertState`, `alertCounts`, `openAlertCount`: open = not resolved, not marked seen, not an Info notice). `checkins[].notIndexedTotal` is `null` when the check-in has no Pages export (the engine stores -1 as "not recorded"); it is Google's count of every address it knows, never compared with the Indexing page's figure. B3 (2026-12-16): `competitorLinks` = the week's "<competitor> got a new link from <site> (<method>)" lines from the newest backlink check that read competitors, when it is at most 8 days old (`null` otherwise) |
| POST | …/data/alerts/seen | CR17-D: "Mark as seen" `{ id }` (member and up, 60 / 10 min). Reads the alert row of this website (`seo_console_alerts`, filter `domain` + `message_id`, fresh), then writes only `ack_by` (the person's e-mail) and `ack_at` through the n8n public API `rows/update`; audit `alerts.seen`. → `{ id, ackAt, ackBy, message? }` (`message`: when the daily page watch reads the page again, on an alert it closes by itself). 400 no id, 404 not an alert of this website, 409 `already_resolved`, an alert already seen is answered as it is (no write), 503 `engine_unreachable` / `engine_not_saved` (n8n not answering, or the table has no `ack_*` columns before the deploy's `sync_tables.py`). The daily watch keeps the mark and resolves the alert when its condition is gone |
| POST | …/data/alerts/fixed | Launch gaps 2026-12-16 (A2): "Mark as fixed" `{ id }` (member and up, 60 / 10 min) for an alert nothing re-checks (Search Console e-mails, check-ins, page watch events such as a changed title). Writes `status: resolved`, `resolved_at`, `resolution` (and `ack_by` / `ack_at` when unset) on that one row; audit `alerts.fixed`. → `{ id, resolvedAt, resolution }`. 400 no id, 404 not an alert of this website, 409 `already_resolved` or `closes_itself` (the daily page watch closes that alert when the problem is gone), 503 `engine_unreachable` / `engine_not_saved`. What to do about each alert is derived in the app (`shared/src/alert-fix.ts`), never stored |
| GET | …/data/settings | `SiteSettingsData` |
| GET | …/data/pipeline | `PipelineData` (automations with next/last run, the page queue, growth loop, 4-week calendar, recent automatic runs; for the tool-form notices: `running` schedule executions and cycle jobs, this site's `activeRuns`, `written` pages, `ladders` with their planned pages; keyword-first: `cycle`, `autopilot`) |
| GET | …/data/ladders/:ladderId | `LadderDetail` (one keyword ladder: its card plus every page with its state, position history, run / report, volume / difficulty; the timeline with the coming Mondays; clicks and impressions of its published pages by Search Console period; its plan, rank and page reports; cost so far; 404 when the ladder is not one of this domain's). LADDER PACKAGE (2026-11-09): each page also carries `action` (`new` / `improve`), `why` (its address and why), `stage` (problem / solution / compare / hire / info) and, for the states `stopped` / `failed` / `merged`, `reason`; the detail carries `market` (`{ country, iso, siteCountry, note }`, note only when measured outside the website's market) |
| GET | …/recommendations | `Recommendation[]`: the To do tab (CR17-H: what is not waiting for Google, resolved, expired or dismissed), each with `state`, `stateAt`, `stateEvidence`, `firstSeenAt`, `issueKey`, `alsoFrom`, `subjects`, `rule` (`why`, `how`, `guide`, `check`, `checkWhen`, `canCheckNow`); launch gaps A2: a `content:publish:*` card carries `cmsSend` (`reportId`, `connectionId`, `connectionLabel`, `label`, `draftHeld`) for staff when the website has a CMS connection and the page's report exists (its button calls `POST /api/orgs/:orgId/reports/:reportId/cms/publish` with `mode: draft`) |
| GET | …/recommendations/board | `RecommendationBoard` `{ todo, waiting, resolved, expired, dismissed, dismissReasons }` (CR17-H): the Recommendations page's tabs. Reading it brings `recommendation_states` up to date (inserts new items, settles gone ones through their check); resolved and expired items are listed 90 days |
| POST | …/recommendations/dismiss | `{ key, reason, note? }` (member+; `reason` one of `not_relevant`, `done_elsewhere`, `not_possible`, `disagree`, `other`; `other` needs a note, 300 chars max) → `{ recommendation }`. A step on the website (`taskKey`) is skipped with it. Audit `recommendation.dismissed`. 120 / 10 min |
| POST | …/recommendations/restore | `{ key }` (member+) → `{ recommendation }` open again (its step unskipped). Audit `recommendation.restored` |
| POST | …/recommendations/check | `{ key }` (member+) → `{ recommendation }` as it stands after its own check: a step on the website runs its check (as `…/tasks/check`, same errors), an audit finding asks the daily page watch to read it again, any other family re-reads our newest data. Audit `recommendation.checked`. 30 / 10 min |

`PipelineData` fields for the Pipeline home (v4.8, `PIPELINE_FEATURE_SPEC.md` §4.1; rules in `server/src/services/ladders.ts` and `shared/src/ladders.ts`):

| Field | What |
|---|---|
| `ladderCards` | `LadderCard[]` in priority order (settings priority, then oldest first): status (Planning, Writing, Climbing, Won, Paused, Queued beyond 2 active Auto ladders, Stuck, Needs you) with a plain line, page counts by state, main keyword position / change / series, pages in the top 10 / 3, next step with its date, expected months, monthly cost, overlaps with other ladders |
| `needsYou` | `NeedsYouItem[]`, most urgent first: connection (tracking, Search Console, reports delivered elsewhere), pile-up of unpublished pages, pages to publish per ladder (oldest first, opens "I published a page"), failed runs of the last 7 days, ladder plans of the last 7 days that planned nothing (`planned: false`, "See why" opens the run), duplicate / overlapping ladders, the next page of each Manual ladder |
| `thisWeek` | `ThisWeekItem[]`: the schedule runs of the next 7 days in time order (and any running now) with what each touches, e.g. the blog posts with their ladder |
| `summary` | pages published this month, ladder keywords in the top 10, clicks of ladder pages (latest 28-day period), `creditsUsedThisMonth` (credits, autopilot + on-demand); `spendThisMonthUsd` / `budgetUsd` are deprecated (provider cost; `budgetUsd` is 0) and go once no page reads them |
| `automation` | `SiteAutomation`: the website's defaults (`_site` row of `seo_ladder_settings`; without it Auto, opportunities Auto, no auto-start, 2 active ladders, pile-up at 3); changed with `PATCH …/automation` |
| `autoStartEnabled` | keyword proposals are on for the platform (`AUTO_START_LADDERS`, on by default in production, off elsewhere) |
| `cycle` | `SiteCycleView` (below): the website's own weekly cycle, weekday, next due time, the cycle being worked on and the coming cycles |
| `autopilot` | `PipelineAutopilot`: `level` (1-3), `waitingForKeyword` (levels 1-2 with no chosen keyword: nothing is written), `reason` (why the coming cycle writes nothing), `suggestions` (what waits for an OK, each with `itemKey` and `credits`), `refused` (the topic check's refusals with the reason), `dropped` (`{ at, from }` when the auto-pause lowered the level), `notChosen` (ids of Auto ladders whose keyword the client did not choose) |
| `detected` | `DetectedPage[]` (Phase 4, newest first, one per address): written pages the weekly site report found live by itself (`site_tracker` callback `detected_published`) — shown as "We found your page live at …" in the recent activity; such a page counts as published in its ladder (timeline event `published` with `detected: true`) even before n8n's rows say so. Empty until the n8n part is deployed |
| `activeRuns` (ladder) | a ladder run whose plan has not arrived: the Pipeline shows a "Planning your ladder …" card and polls every 30 s until the plan (and the ladder's card) is there |
| `ladders[].keywords` | every page keyword of a ladder (the overlap warning on the ladder form) |
| `queue.next` / `queue.later` | what the website's next cycle writes, then the rest of its queue — computed by the app's mirror of the Content Cadence (`server/src/services/cadence.ts`, same rules as `Cadence_Plan.js`, held to the shared fixture `n8n/seo-agent/harness/fixtures/cadence_levels.json`): ladder pages of the active Auto ladders the client chose, in priority order (at most `maxActiveLadders`, main page after its support, Direct plans main page first, won / paused / Manual ladders skipped), then what the autopilot level writes on its own; nothing before the first chosen keyword at levels 1-2; empty while the pile-up guard holds. Each item has `itemKey`, `auto` and `credits` |
| `queue.suggestions` | what waits for the client's OK, with its price in credits (`aiTarget` carries the question, searches, sources and the companies AI names, for "Write it") |
| `queue.paused` | `{ reason: 'pileup', waiting, max }` when the coming run writes nothing because `max` or more pages wait to be published, else `null` |
| `needsYou[].writeNow` | on `approve` items (a Manual ladder's next page): the page with its ladder fields, for the Write now dialog |

The ladder cards' next step and the ladder timeline use the same mirror run Monday by Monday (each run's pages count as written for
the next one, nothing is assumed published), so no page is shown as "written on Monday" unless n8n would write it.

## Keyword ladders and pipeline settings (admin, verified sites; PIPELINE_FEATURE_SPEC.md §6-7)
Written to n8n's `seo_ladder_settings` (one row per ladder, the `_site` row for the website's defaults; created with its columns if
missing); the Content Cadence reads them every Monday. A ladder that is not one of the site's domain is a 404 (nothing written).
| Method | Path | Body | Returns |
|---|---|---|---|
| PATCH | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId | `ladderSettingsSchema`: `{ mode?: 'auto' \| 'manual', status?: 'active' \| 'paused' }` | `LadderCard` (as it is now) |
| PUT | /api/orgs/:orgId/sites/:siteId/ladders/order | `ladderOrderSchema`: `{ ladderIds }`, every ladder of the website once (400 otherwise) | `LadderCard[]` in the new order (priorities 1..n) |
| DELETE | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId | | 204 (its `seo_ladders`, `seo_ladder_settings` and `seo_rank_history` rows; written pages stay in the content log and the reports) |
| PATCH | /api/orgs/:orgId/sites/:siteId/automation | `siteAutomationSchema`: `{ autopilotLevel?: 1 \| 2 \| 3, defaultMode?, opportunities?, autoStartLadders?: boolean, maxActiveLadders? (1-5), maxWaiting? (1-10) }` | `SiteAutomation` (with `autopilotLevel`); **503 `engine_not_ready`** when the engine's `seo_ladder_settings` has no `autopilot_level` column yet (nothing is changed, the app's mirror included; the server logs `engine refused autopilot_level: column missing` with the engine's status and message). Deploy order: the engine's `sync_tables.py` (run by `apply_env.py` / the engine release step) must have added the column before this app version serves |
| POST | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId/keywords | `{ keyword, from? }` (2-120 characters; `from: 'ways_forward'` from the ladder page's Ways forward panel, the row's note says so) — "Add to my ladder": one more planned supporting page of the ladder (rung 1, after its last page), written by the ladder in turn with its links | `LadderCard`; 404 not one of the website's ladders; 409 `duplicate_keyword` when a page of any ladder of the website is already that search; audited `site.ladder_keyword_added` |
| POST | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId/archive | — "Stop here" (CR23-L): the ladder is archived (no new pages; its live pages keep their weekly rank check) | `LadderCard`; audited `site.ladder_status_changed` |
| POST | /api/orgs/:orgId/sites/:siteId/ladders/:ladderId/replan | `{ acknowledge? }` — "Plan it again from your keyword research" (CR23-L, CR23-R2): a ladder run for the same main keyword in the ladder's market. The old ladder is left exactly as it is until the new plan is saved (the run carries `replacesLadder`, sent to the engine as `replaces_ladder`; the engine archives it in the run that stores the new plan, the app's `ladder_plan` callback makes sure of it); a refused start, a refused plan or a run that dies changes nothing. One re-plan at a time per ladder: a second request while one is going answers with that run (`replayed: true`); two at the same moment share one Idempotency-Key (`app-replan:<ladder>:<finished re-plans>`), so one run is started and charged | `{ runId, replayed? }`; 409 `ladder_won`, 409 `ladder_archived`, 409 `confirm_needed` (the run's own warnings); audited `site.ladder_replanned` |

- A ladder row the app creates keeps `mode: ''` unless the person chose one (the website's default mode applies) and `status: 'active'`.
- Priorities: a ladder without a priority that gets a row takes the next number after the existing ones, and so does every ladder
  without a priority ahead of it in the visible order — the order the person sees never jumps.
- `status` is only `active` / `paused` here: `won` comes from the rank tracker (below), `queued` is computed, and `stuck` is never
  written (n8n would stop writing the ladder; it is display-only).

- `autopilotLevel` (keyword-first, plan §5.5): 1 only my keywords, 2 my keywords and keep my pages healthy (default), 3 full autopilot.
  Written to the `_site` row's `autopilot_level` (the engine decides with it) and mirrored on the website; a change is audited
  (`site.autopilot_level_changed`), updates the forecast and moves an open keyword proposal (announced at level 3, a suggestion below).
- `opportunities` and `autoStartLadders` are stored for older screens and decide nothing any more: what runs on its own is the level, and
  keyword proposals (below) replace "Choose keywords for me".

## Link building (v4.13, `n8n/seo-agent/LINK_BUILDER_SPEC.md`)
Pitches go out from the company's own mailbox, after a person approves them (or automatically, within a daily limit the owner sets). A mailbox is connected either with an **app password** (SMTP + IMAP; the password is encrypted with `MAILBOX_KEY` and never returned) or, since L4, with **OAuth**: **Microsoft 365** through Graph (sends *and* reads replies) or **Gmail / Google Workspace** (sends only — reading a Gmail inbox needs Google's `gmail.readonly`, a *restricted* scope that requires a CASA security assessment and app verification, so those replies are read in Gmail itself; the Mailboxes tab says so). The refresh token is encrypted like a password, the access token is renewed before it expires, and both are revoked when the mailbox is disconnected. The OAuth apps belong to this installation (`MS_OAUTH_*`, `GMAIL_OAUTH_*` in `app/.env`); with a pair unset that provider is not offered. The server's jobs (`LINK_BUILDER_JOBS`) send inside each mailbox's window (Monday-Friday, its hours and time zone; warm-up 5 / 10 / then its limit; 4-9 minutes apart), read the inbox every 3 minutes (replies, out-of-office, bounces, opt-outs) and stop a sequence at the first reply. The same inbox pass reads **journalist digests** (HARO / Source of Sources) and writes every open request as a `digest` prospect for each verified website (L5); the SEO engine then qualifies and drafts it like any other prospect. A mailbox connected with OAuth sends through its provider's API, and only Microsoft 365 is read. Errors: `{ error, code }`; 409 codes `no_mailbox`, `no_address`, `suppressed`, `consent_needed`; 503 `no_key`.

| Method | Path | Body / notes | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/mailboxes | member | `MailboxView[]` (today's counts, warm-up cap, DNS check) |
| POST | /api/orgs/:orgId/mailboxes | `mailboxSchema` (admin; 10 an hour): both logins are tested before anything is stored; 400 `mailbox_test_failed` with the server's message | `MailboxView` |
| PATCH | /api/orgs/:orgId/mailboxes/:id | `mailboxPatchSchema` (admin): a changed connection value or password re-tests the logins | `MailboxView` |
| POST | /api/orgs/:orgId/mailboxes/:id/test · /pause · /resume | admin; resume refuses a mailbox in error | `MailboxTestResult` / `{ ok }` |
| DELETE | /api/orgs/:orgId/mailboxes/:id | admin; its open sequences pause; an OAuth mailbox's tokens are revoked (Microsoft has no revocation endpoint for this flow: `note` says where to withdraw the app) | `{ ok, revoked, note }` |
| GET | /api/orgs/:orgId/mailbox-oauth/providers | member: the OAuth providers this installation has an app for, what each can do (`reads`) and, when it has none, why | `MailProviderInfo[]` |
| POST | /api/orgs/:orgId/mailbox-oauth/start | `mailboxOauthStartSchema` `{ provider: ms_graph \| gmail_oauth, label? }` (admin; 20 an hour): sets the round-trip cookies and answers with the provider's consent URL; 503 `no_key` without `MAILBOX_KEY`, 503 `oauth_not_configured` when the provider has no app | `{ url }` |
| GET | /api/mailbox-oauth/callback | the provider's redirect (signed-in admin + the state cookie): stores the mailbox and its encrypted tokens, then redirects to `…/settings/mailboxes?mailbox=connected\|error` | redirect |
| GET · POST · DELETE | /api/orgs/:orgId/suppressions(/:id) | the opt-out list (hash + masked hint); add: member `{ value, kind: email \| domain }`, remove: admin | `SuppressionView[]` / `{ ok }` |
| GET | /api/orgs/:orgId/sites/:siteId/link-building | verified site: drafts (from `seo_link_outreach`), sequences with their messages, numbers, listings, redirects, impact, `subjectAb` (L7: first e-mails and replies per subject style; **no verdict under 30 sends per style** — the counts with "not enough sends yet"), `canSend`. CR17-E (2026-11-17): `counts` (every number from the one status model, shared `link-status.ts`: a website-level verdict leaves every pitch of that website out; **won only when we wrote to the site and our own check found the link on a clean page**), each draft's `state`, `reasonCode` and `anchorText` (the link text itself), `brand`, `manualWeek` `{ sent, limit }` | `LinkBuildingData` |
| PATCH | …/link-building/settings | `linkSettingsSchema` (admin; `mode: auto` owner only) | `LinkSettings` |
| POST | …/link-building/approve | `approveSchema` `{ prospectDomain, type, toEmail, steps, consent, mailboxId? }` (member): checks the mailbox, postal address, opt-out list, consent rule (recipient country + address), one conversation per site, 90 days' rest. BL-A: the sender slot `{{sender}}` and the legacy `[Your name]` are filled from the mailbox (`signatureName \|\| fromName`, plus a real job title) before the send-time gate; 409 `sender_name_missing` with no name on the mailbox, 409 `draft_held` with `held[]`. Every 4xx on approve / manual-sent / drafts is logged (route, code, held reasons) and written as an `outreach.refused` audit event. A step may carry `variant` (`A` \| `B`) and `subjectAlt`: L7 keeps which subject style went out | `{ ok, id }` |
| PATCH | …/link-building/drafts | `draftSaveSchema` `{ prospectDomain, type, steps }` (member; BL-A 2026-12-10): saves an edited pitch back to the engine's `seo_link_outreach` row after the draft gate runs again: every check passes -> `drafted`, else `needs_edit` with the new reasons (a hold about the recipient, such as a competitor, survives any edit). A typed `[Your name]` is stored as the sender slot `{{sender}}`. 409 `not_written` | `{ ok, status, held[] }` |
| POST | …/link-building/dismiss | `{ prospectDomain, type }` (member): "not a fit" → the prospect is rejected in n8n | `{ ok }` |
| POST | …/link-building/manual-sent | `manualSentSchema` `{ prospectDomain, type, toEmail?, steps?, senderName? }` (member; CR17-E; BL-A: `steps` = the text as sent, a held row is recorded once the gate passes on it; the sender slot is filled from the company's mailbox, else `senderName`, else 409 `sender_name_missing`): "I sent it myself" - a written pitch (`drafted` / `needs_edit`) sent from the person's own mail: a `manual` sequence (no mailbox; the sender never sends in it), the first e-mail recorded, follow-ups as reminders, the prospect marked contacted (the engine's won check then reads their page weekly). 409 `not_written`, `suppressed`, `weekly_limit` (25 first e-mails a company a week, app and by hand together), a conversation already going on; the client-approval rule applies as for approve | `{ ok, id }` |
| POST | …/link-building/sequences/:id/followup-sent | member (CR17-E): the next follow-up of a `manual` sequence went out from the person's own mail; 409 for an app-sent one | `{ ok }` |
| PATCH | …/link-building/sequences/:id | `{ steps?, toEmail? }` (member): only unsent steps change; the address only before the first e-mail | `{ ok }` |
| POST | …/link-building/sequences/:id/pause · /resume · /cancel | member | `{ ok }` |
| POST | …/link-building/sequences/:id/reply | `{ body }` (member): sent now, in the same thread, from the sequence's mailbox | `{ ok }` |
| POST | …/link-building/sequences/:id/outcome | `{ status: won \| rejected }` (member). CR17-E: `won` is a claim ("they say it is live"): the conversation becomes replied / `says_linked` and the prospect `replied`; the engine counts it won when its own check finds the link | `{ ok }` |
| POST | …/link-building/listings/:listingId | `{ status: submitted \| listed \| ignored \| missing, note? }` (member) → `seo_listings` | `{ ok }` |
| POST | …/link-building/run | `{ freeOnly }` (admin; 6 an hour): "Find opportunities now" → n8n `POST /webhook/seo-link-builder`; the report arrives through the callback (stage `link_builder`) | `{ ok, requestId }` |
| POST | …/link-building/pitch | `{ prospectDomain, type, pageUrl?, targetUrl? }` (member; 20 an hour per person; R3-P2 contract 9): "Make a pitch" for one site → n8n Link Builder with `only` = `{ prospect_domain, type, page_url, target_url }` and `request_id` `app-pitch-<id>`: reads and drafts that one prospect into the review queue, never sends, no callback. `type` is one of `PITCH_TYPES` (shared/src/pitch-types.ts; never press / digest / reclaim / redirect: 400). Each request is recorded (`link_pitch_requests`, migration 0029): at most 10 a website a day (409 `pitch_daily_cap`), one at a time until the engine writes its row, 30 minutes at most (409 `pitch_running`); the automatic mode never sends its draft. 400 own site / their page off their domain / our page off ours; 409 `suppressed`, `in_talks`, `draft_waiting`; 502 plain error (the request is forgotten). Audit `outreach.pitch_requested` | `{ ok, requestId }` |
| GET | …/link-building/assets | (everyone; verified) R3-P6: the monthly link assets from `seo_data_reports` (written by n8n's Link Assets workflow `SEOagentLinkAst1`, started by the Link Builder): the newest data report (datasets with sample size and method, figures, page draft, press summary, pitch lines with the sites each goes to) and free tool plan (search, monthly searches, outline, one-file code draft, bracketed values, sites likely to link) | `LinkAssetsData` `{ report, tool, history }` |
| POST | …/link-building/assets/action | `linkAssetActionSchema` `{ key, action: approve \| dismiss \| reopen, confirmReviewed? }` (member; 60 an hour; audited `link_asset.<action>`). A draft held with reasons (`needs_edit`) is approved only with `confirmReviewed: true` (409 `needs_review` otherwise); a key of another website is 404 | `{ ok, asset }` |
| POST | …/link-building/assets/published | `{ key, url }` (member; 30 an hour): the address it went live at, on the website itself (400 otherwise), after an approval (409 `not_approved`); status becomes `published` and Link building pitches of type `data_report` / `tool` quote it | `{ ok, asset }` |
| POST | …/link-building/assets/cms-draft | `{ key, connectionId }` (member; 20 an hour; audited `link_asset.cms_draft`): the approved data report to the website's CMS as a DRAFT only (never live); only the item this report created (its id in `cms_json`) is ever updated, and only while it is not live; any other item at the same slug, live, scheduled, private or a draft, is never touched (`ok: false` with the reason) | `{ ok, message, notes, asset }` |

## Choosing the keyword of a new ladder (verified sites; PIPELINE_FEATURE_SPEC.md §5)
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/sites/:siteId/keywords/recommended | (everyone) | `RecommendedKeywords`: the keywords of the website's latest `keyword_strategy` report (`start_with`, `priority`, `quick_wins`, Now / Next topics of `content_plan`), one per search, best first (easy, reachable, not rated, hard, very hard, not realistic; then the research's order; those a ladder covers last), each with `difficultyForYou`, `planType`, `months`, `label`, `why`, `overlaps` (ladders that cover the search); `stale` after 90 days; `reportId: null` when there is none. Free |
| POST | /api/orgs/:orgId/sites/:siteId/keywords/assess | `keywordAssessSchema`: `{ keyword (2-100), country? }` + `acknowledge?` (member; 409 `confirm_needed` for a keyword of another market, another country or another script, before the paid check) | `KeywordCheck` (`result`: `KeywordAssessment` — volume, kd, position, reach, `difficultyForYou`, `planType` incl. `none`, `months`, `fit` 0/1/2/null, `navigational`, `alternatives`, `label`; `cached`, `costUsd`) |

The keyword check calls n8n's Keyword Check (`POST {N8N_BASE_URL}/webhook/seo-keyword-assess`, `X-API-Key`, `X-Forwarded-For: app:<company>`,
45 s timeout; body `{ keyword, country (default: the website's), domain, business (the website's, when set), services (its case
studies' services), existing_keywords (its ladders' main and page keywords) }`). It is paid (DataForSEO, about $0.02-0.05), so in order:
1. the same website, keyword and country answered within 6 hours (`KEYWORD_CHECK.cacheHours`) by the same engine rules (`rules_version`: a hash of the generated fit gate) for the same website context (`context_hash`: business, services, brand names, competitors, ladder keywords) → that stored check, `cached: true`, no call, free;
2. under the company's advisory lock: the same keyword being checked → 409; 30 checks a day per company (UTC, failed ones included) →
   429 `check_limit`; the monthly budget with the $0.05 estimate → 402 `budget`; the platform's daily ceiling → 429; then a `pending`
   row in `keyword_checks` holds the estimate in the budget;
3. n8n's answer: 200 → the row is `done` with the reported `cost_usd`; 400 → 400 with `fields.keyword` / `fields.country`; 429 → 429
   `engine_limit`; 404 (workflow off) / 401 / 403 / not reachable → 502 "… Nothing was charged" (row removed); 502 / timeout / an answer
   without a keyword → 502 "… Try again in a few minutes" (row kept as `failed`, cost 0: counted in the daily limit only, DataForSEO may
   have charged part of it).

Keyword checks count everywhere runs do: the credit check and the company's credits (`services/billing.ts`, settled into the credit
ledger by the cost sync), the platform's dollar guard (`services/spend.ts`), the platform admin list and the platform's daily ceiling.


## The website's cycle, Coming up, keyword proposals, research, feedback (keyword-first, 2026-10-19)

`n8n/seo-agent/docs/SCHEDULING_KEYWORDS_PLAN.md` §4, §5, §14.6; types in `shared/src/cycles.ts` (+ the clock in `shared/src/cycle-clock.ts`);
server `services/cycles.ts`, `comingUp.ts`, `autoStart.ts`, `research.ts`, `autopilot.ts`, routes `routes/autopilot.ts`. Prices are in
credits only (whole credits, rounded up, as runs are quoted); reasons are customer words. Reading: everyone in the company (`viewer` +);
deciding: `member` +; the weekday: `admin` +. Verified websites for every write.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/sites/:siteId/cycle | | `SiteCycleView` |
| PATCH | /api/orgs/:orgId/sites/:siteId/cycle | `cycleWeekdaySchema` `{ weekday: 0-6 }` (admin) | `CycleWeekdayResult` `{ weekday, weekdayName, nextDueAt, timezone }`; 409 `cycle_not_started` before the engine has the website's cycle |
| GET | /api/orgs/:orgId/sites/:siteId/coming-up | | `ComingUpView` |
| POST | /api/orgs/:orgId/sites/:siteId/coming-up/decisions | `comingUpDecisionSchema` `{ itemKey, decision: 'skip' \| 'approve', scope?: 'cycle' \| 'always' }` (member) | `ComingUpDecisionResult` `{ item: ComingUpItem, key }`; 409 `engine_site_conflict` when the engine holds the website's site id for another domain |
| GET | /api/orgs/:orgId/sites/:siteId/keyword-proposals | | `KeywordProposalList` `{ pending, recent, level, enabled }` |
| POST | /api/orgs/:orgId/sites/:siteId/keyword-proposals/:id/approve | (member) | `{ proposal: KeywordProposalView, runId }` |
| POST | /api/orgs/:orgId/sites/:siteId/keyword-proposals/:id/skip | (member) | `{ proposal, next: KeywordProposalView \| null }` |
| POST | /api/orgs/:orgId/sites/:siteId/keyword-proposals/:id/swap | `{ keyword }` (member) | `{ proposal, runId }`; 409 `keyword_not_suitable` with `check` (the `KeywordCheck`, its alternatives) when the typed keyword is not realistic or off topic |
| POST | /api/orgs/:orgId/sites/:siteId/research/start | (member) | `ResearchStartResult` `{ status, runId, startedAt, free, started }`; 409 `research_not_free` with `credits` |
| GET | /api/orgs/:orgId/sites/:siteId/keywords/recommended | | `RecommendedKeywords` plus `status: 'none' \| 'running' \| 'ready'`, `startedAt`, `runId` (the running research) and `freeResearch` (the free research is still available) |
| POST | /api/orgs/:orgId/reports/:reportId/feedback | `contentFeedbackSchema` `{ verdict: 'reject', reason? }` (member) | `ContentFeedbackResult` `{ id, verdict, levelDropped, level }`; 400 when the report is not a written page |

**The cycle** (`GET …/cycle`). Read from the engine's `seo_cycles` row (one per website) and `seo_cycle_jobs` (one per website × cycle ×
job). `known: false` until the engine has the row: the app's own anchor (`sites.trackingStartedAt`) and zone then say when the cycles run
(cycle 0 opened at setup). `status` active | paused | off | not_started; `weekday` / `weekdayName` / `localTime` (06:00) / `monthlyDay`
in the website's `timezone`; `nextDueAt`, `nextPreviewAt` (48 h before; none before cycle 1); `current` and `recent` (`CycleSummary`:
`cycleKey`, local `date`, `monthly`, `cycle0`, `status` running | done | skipped, `jobs`: `CycleJobView[]` in the cycle's order with
`label`, `status` (starting | running | done | skipped | refused | failed | gave_up), `attempts`, `reason` in customer words, `dueAt`,
`startedAt`, `finishedAt`); `upcoming` (`CycleOccurrence[]`: `date`, `at`, `cycle0`, `monthly`, `previewAt`; the first may be due now,
never more than one overdue); `overdue` (more than 24 h late); `canChangeWeekday` (admin +, and only once the engine has the row: `known: true`; before it PATCH answers 409 `cycle_not_started`). A rank-tracking-only website (ladders, no
tracked site) shows its other jobs as skipped with the engine's reason.

**The weekday** (`PATCH …/cycle`) writes ONLY `seo_cycles.cycle_weekday` (the engine recomputes `next_due_at` within 5 minutes with the
same rule) and mirrors it on the website: the next cycle is the chosen weekday at least 3 days after the last one started, at 06:00
local, so two cycles never run days apart. Audited `site.cycle_weekday_changed` (before / after).

**Coming up** (`GET …/coming-up`). The engine's `cycle_preview` callback (48 h before each cycle, nothing written) is kept per cycle
(`cycle_previews`, a re-made plan replaces it). `ComingUpView`: `available` (false before the first plan), `cycleKey`, `cycleDate`,
`scheduledFor`, `receivedAt`, `level`, `pagesPerWeek`, `waitingForKeyword`, `pausedReason` ('' | pileup | site_paused), `reason`,
`items` (written on their own, `auto: true`, and the pages of Manual / not-chosen ladders that wait, `auto: false`), `suggestions`,
`refused`, `autoCredits`, `canDecide`, `closed` (the cycle started: decisions are refused with 409). `ComingUpItem`: `itemKey`,
`keyword`, `source`, `pageType`, `existingPageUrl`, `ladderId`, `rung`, `why`, `auto`, `credits`, `aiTarget` (question, kind, target id,
searches, sources, competitors), `decision` (the newest: a skip beats an approval, as in the engine), `canSkip`, `canApprove`.
I3 (2026-11-10): `phase` ('upcoming' before the due time; 'running' while the cycle's `content_cadence` job has not finished; 'done'
once it finished, its `content_cadence` report of the same `cycle_key` arrived, a later cycle began, or 24 h passed with no word),
`outcome` (done only: `known`, `at`, `pages[]` the run started with `state` written / started / failed and the page's `reportId`,
`pausedReason`, `waitingPublish`, `note`), `nextPreviewAt` / `nextDueAt` (the website's cycle; only future times). Once done, each
approved item carries `result` (`state`, `at`, `reportId`, `message`): its page from `outcome.pages`, else the reason the run's report
gives in `approved_not_written` (reason `no_longer_offered` with the engine's plain `detail`), else the plan's, else the run's pile-up,
else "Not written in that run." (no reason invented). `approvedNotWritten` then lists only approvals no row of the plan shows. The
pile-up banner of a coming run follows the Pipeline's live `queue.paused` / `queue.waiting`, not the plan's frozen `pausedReason`.

**Decisions** write the engine's `seo_skips` (`SkipRow`, key `skipKey(site_id, scope, cycle_key, itemKey)`; the table is created with
its columns if missing): `skip` for this cycle or `always`; `approve` for this cycle only (a needs-OK item is then written in the cycle,
within the pages a week, even before the first keyword; an automatic item cannot be approved: 400). An approval clears an "always skip"
of the same item. The item must be in the plan (400), the plan must exist (404). Audited `site.coming_up_decided`.

**Keyword proposals** (`services/autoStart.ts`; timer every 10 minutes, `AUTO_START_LADDERS`). When a website has room (fewer active Auto
ladders with pages to write than `maxActiveLadders` and none queued: a ladder was won, has no pages left, or there is none yet), the best
recommended keyword (easy or reachable, a plan, no overlap with the ladders, not off topic in a keyword check, never proposed before)
becomes a proposal: at levels 1-2 a suggestion (`startAt: null`) that waits; at level 3 an announcement that starts `PROPOSAL_WAIT_HOURS`
(48) later as `chosen_by: system_announced`, on the owner's behalf, as autopilot spend (an e-mail goes to owners and admins). Research
older than 90 days: level 3 starts a research refresh first (autopilot spend, at most once a week); levels 1-2 get the "Start keyword
research" recommendation. Approve starts it now as `client_picked`; swap checks the typed keyword first (a keyword check, 5 s) and starts
it as `client_typed`; skip means never again for this website and proposes the next one. Never for a paused or credit-paused website,
above `max_active`, or while a ladder run is going (the start waits and says why in `note`). Idempotent by database rules: one open
proposal per website, one proposal per keyword per website, a claim (pending → starting) before any start; a claim with no run after
15 minutes is released (or linked to the run it made). `KeywordProposalView`: `id`, `keyword`, `status` (pending | approved | swapped |
skipped | started | expired | failed), `startAt`, `level`, `why`, `occasion` (room | won | done), `searches`, `difficulty`, `chance`
("Good chance" / "Takes a few months" / "Hard for your website now"), `planType`, `months`, `creditsPerPage`, `runId`, `swappedFor`,
`note`, `createdAt`, `decidedAt`, `decidedBy`. Audited `site.keyword_proposal_decided`.

**Research at setup** (D3). `POST …/research/start` starts the website's keyword research (`mode: discover`, never a page) and it is
free once per website, at setup only: the grant is keyed by the domain (`free_research_grants`), so deleting the website and adding it
again, or adding it in another company, earns no second one; at setup = tracking not started, or started less than 24 h ago. The free
run is quoted at 0 credits (the cost sync never charges a run beyond its quote) and skips the company's own credit and budget checks;
the platform's daily ceiling still applies. The grant is keyed by the **registrable domain** (`registrableDomain`, the engine's rule:
`blog.example.com` and `example.com` share one; a subdomain of a hosting platform such as `a.wixsite.com` is its own; grants stored by
the full domain before 2026-10-20 still count). Only an explicit refusal by the engine (it answered 4xx) gives the grant back; a start
with no answer (the 30 s timeout) or a 5xx keeps it used, because the engine may be running it. Research running → its run
(`started: false`); fresh research on file → `ready`; otherwise 409 `research_not_free` with its price (start it from the keyword
research form, `POST …/runs`). Audited `site.research_started`.

**One engine site id** (`services/engineSite.ts`). The engine stores a website under `site_` + its domain with every non-alphanumeric run
as `-`, so `foo.co.uk` and `foo-co.uk` share `site_foo-co-uk`. The app refuses the second one at create and at verify while the first is
verified or tracked (409 `engine_id_taken`, the other domain never named), and reads or writes an engine row keyed by site id only when it
names this website's domain: `seo_cycles` (a row of another domain is ignored, its weekday never written: the PATCH filter carries the
domain), and the tables with no domain column (`seo_cycle_jobs`, `seo_skips`) only when no `seo_sites` / `seo_cycles` row under the id
names another domain. A `cycle_preview` is kept only with a valid `scheduled_for`, a cycle key of this website and (when it names one) its
domain; the latest plan sorts `scheduled_for DESC NULLS LAST`.

**Proposals that did not start.** An approve, a swap, a due level-3 start or a claim found after a crash whose ladder run the engine did not
take is `failed` with a `note` ("The ladder did not start: the SEO engine did not accept it. It can be proposed again."), never `approved` / `started`; the keyword can
be proposed again until it failed `MAX_FAILED_STARTS` (2) times (the per-keyword unique index skips failed rows, migration 0019). A
level-3 proposal that gets a new start time after a level change is announced again with a new e-mail; the start time is written in the
website's own time zone ("Thursday 22 October at 16:00 (Dubai time)"). Every proposal stores `volume`, `difficultyForYou`, `planType`,
`months`, `why` in `details` (null or '' when the research did not say).

**Deploy order for the F-KW columns (2026-10-20).** Before this app version goes live, the engine's `sync_tables.py` (run by `apply_env.py`
or the engine release step) must have added `seo_ladders.chosen_by`, `seo_ladder_settings.rechecked_at`, `seo_skips.source` and
`seo_skips.ladder_id` (ladder_common.py `LADDER_COLS`, `LADDER_SETTINGS_COLS`, `SKIPS_COLS`). The app writes `rechecked_at` after a passed
fresh check and `source` / `ladder_id` on every "Coming up" approval; n8n refuses a write to a column it does not have, so on an engine
without them a decision answers 502 and a re-check is recorded as failed (and tried again on the next plan) until the columns exist.

**The fresh keyword check of an old plan** (`services/autopilot.ts` `recheckActivated`, plan §5.6, F-KW). A ladder planned more than 60
days ago that never had a page written waits in the Content Cadence for one fresh keyword check. The app runs it for every ladder the
cadence lists in `recheck_ladders` (in a `cycle_preview` or `content_cadence` callback), and for a ladder that was queued in the previous
plan and is written now. A pass writes `rechecked_at` (ISO) on the ladder's `seo_ladder_settings` row, so the next cycle writes its first
page; a fall pauses the ladder and the client is asked (`recheck:<ladderId>` in Needs you). One check per ladder (`ladder_rechecks`); it
runs again only when it failed to run, or when its pass is more than 60 days old. "Coming up" marks those pages `recheck: true` ("Checking
again"; not approvable, the check decides first) and lists `recheckLadders`; its view also carries `approvedNotWritten` (each approval the
cycle does not write, with a customer sentence: `ambiguous` = an older approval that names only a keyword two different pages share) and
`budget` (`pagesPerWeek`, `spent`, `room`, `ladderStartWindow`: ladder starts count from the previous cadence run). A "Coming up" approval
writes the item's `source` and `ladder_id` on its `seo_skips` row, so it approves that page only; a skip names the keyword.
"Not what I wanted" finds the page's content-log row by its request id and keyword (pages of one ladder start share a request id).

**Keyword checks the system starts** (the queued-ladder re-check) act for the company's first active owner (not deactivated, not
suspended), are stored `keyword_checks.automatic = true` (migration 0019) and are filed as the website's autopilot spend (`origin:
schedule`), never the owner's on-demand spend.

**"Not what I wanted"** (`POST /reports/:reportId/feedback`). One rejection per written page (`content_feedback`, unique per report; a
second is answered with the first). A page the autopilot chose on its own (a cadence page, `cad_` run, not a ladder page and not
approved) counts toward the auto-pause: `REJECT_LIMIT` (2) rejections among the last `REJECT_WINDOW` (5) such pages drop the level to 1,
the website records when and from which level (`autopilot.dropped`, a Needs-you item until it is raised again) and owners and admins get
an e-mail. The drop is decided before the rejection is stored and the level is written to the engine first: when the engine refuses the
write the answer is 502 `engine_failed` (or 503 `engine_not_ready`) and nothing is kept, so a retry decides again. Audited
`site.content_rejected` and `site.autopilot_paused`. The nudge: at level 1, 5 published or approved pages offer
level 2 (a Needs-you item, never switched automatically).

**Needs you** (in `PipelineData.needsYou`, kinds added): `keyword` (`keyword:first` "Choose the keyword you want to be found for" while
waiting; `keyword:next` when every ladder is won or has no pages left), `proposal` (`proposal:<id>`), `recheck` (`recheck:<ladderId>`:
a queued ladder planned more than `QUEUED_RECHECK_DAYS` (60) ago got one fresh keyword check when it became active and was paused
because its verdict fell: not realistic now, or off topic), `level` (`level:dropped`, `level:nudge`).

**E-mails** (the account mailer, branded, plain text and HTML, a white-label agency's sender for its clients): the weekly "Coming up"
(once per cycle, to owners and admins: what is written on its own and what waits, in credits), each level-3 announcement, the auto-pause.

## Runs, reports, files
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /api/orgs/:orgId/runs | `RunInput` (member; one schema per `mode`, see `RUN_SCHEMAS`) | `Run` (status `accepted`, or `failed` with `error`) |

Keyword-first fields (§14.5): `track` takes `timezone` (IANA; 400 when unknown) and `services` (replace the stored list); the server adds
`tracking_started_at` (the website's first tracking, kept on every re-save: the anchor of its weekly cycle, which the engine creates
itself; the app never calls the Site Kickoff). `ladder` takes `chosenBy` (`client_typed` default, `client_picked`; `system_announced` only
from the server's announcement) and `ladderMode` (`auto` | `manual`; a Manual ladder writes nothing at start; admins only, defaults to
the flow's `ladderPrefs.mode`). `discover` never asks for a page (`receiveContent` is accepted and stored false).
`track` lists (FX-SERVER, CR17 review R3 M2): `keywords`, `competitors` and `monitors.brandNames` are stored as sent, in the app row and in
the engine (an empty list clears it; the engine body names the emptied lists in `clear_lists`, engine build section 201). Through
`POST /api/v1/runs` and MCP `start_run`, a list the caller LEAVES OUT keeps the website's stored list (`keepTrackLists`); only an explicit
`[]` clears it.
`profile` (F-29, 2026-11-12): an author or reviewer job title that is not a title ("User", "Admin", "Member", "N/A", "-", "Job title",
`shared/src/profile.ts` `isPlaceholderJobTitle`) is refused with 400; "Owner", "Administrator" and "Tester" are titles. An empty job
title keeps the stored one (the engine's rule: an empty field keeps what is stored), except with `clearEmptyTitles: true` (sent by the
app's profile form, which shows the stored profile): then an empty title next to a name clears the stored title. API v1 and MCP callers
that leave the flag out never clear a title by omitting it.
| GET | /api/orgs/:orgId/runs?siteId=&mode=&status=&cursor=&limit=&requestId= | | `Page<Run>` (`requestId`: the run with that reference, e.g. the refresh a rank decision started) |
| GET | /api/orgs/:orgId/runs/:runId | | `{ run: Run, reports: Report[] }` |
| GET | /api/orgs/:orgId/reports?siteId=&stage=&limit=&before= | | `Report[]` |
| GET | /api/orgs/:orgId/reports/:reportId | | `ReportDetail` |
| GET | /api/orgs/:orgId/files/:fileId?download=1 | | the file (inline unless `download=1`) |
| POST | /api/orgs/:orgId/reports/:reportId/deliver | (admin) | `{ delivered, reason, outcomes }` — sends this one report now; a report the run marked not ready is refused with the reason |
| POST | /api/orgs/:orgId/reports/:reportId/shares | `{ days?: 1-90 }` (admin; default 14) | `ShareLink` **plus `url`** — the only time the token is returned |
| GET | /api/orgs/:orgId/reports/:reportId/shares | (admin) | `{ items: ShareLink[], defaultDays, minDays, maxDays }` (no tokens) |
| DELETE | /api/orgs/:orgId/reports/:reportId/shares/:shareId | (admin) | `ShareLink` with `state: 'revoked'` |
| GET | /api/share/:token | no session | `{ report: SharedReport }` |
| GET | /api/share/:token/files/:fileId?download=1 | no session | that report's file (same headers and sandbox as the route above) |

### Report delivery (B-R1, `shared/src/report-delivery.ts`, benchmark area 12 §4 G-1)

Finished reports leave the app on the company's own schedule: `each` (as a report arrives), or a `daily` / `weekly` / `monthly`
summary at a chosen weekday, day of month and UTC hour. Two channels, both at once if asked: **e-mail** (the report's headline
figures in the message, its PDF / Word / zip attached up to 12 MB, and links that open it) and a **webhook** (`POST` of JSON with a
`text` line so Slack, Teams and Discord render it unmapped; with a stored secret every body carries
`X-Alaventra-Signature: sha256=<hmac over "<timestamp>.<body>">` and `X-Alaventra-Timestamp`). The signing secret is sealed with
`MAILBOX_KEY` and **never returned** — the API answers `webhook.hasSecret`; sending `webhook.secret: ''` removes it, leaving the
field out keeps what is stored. Reading the settings needs membership; changing them, and sending a test, need **owner**.

**What is never delivered**, whoever asks and whatever the settings say (`deliveryDecision`, 38 unit tests): a rejected run; a run
whose status is not a completed report; a `*_started` acknowledgement or `site_tracker_setup`; a page the quality gate failed
(`qa_not_ready` / `qa_publishable: false`, R11); a ladder the engine refused to plan (`planned: false`, R22 / R23); and evidence the
engine could not read — `verdict: 'NOT_CHECKED'` (R18), `feasibility.status: 'not_checked'`, `serp_features.unavailable`,
`site_read_failed`. Each of those keeps a `held` row in `report_deliveries` with the reason, is named in the summary message that
went out beside it, and stays readable in the app. `POST …/deliver` runs the same decision: there is no override.

Each report in a delivery can carry a **G15 share link** (30 days) when `shareLinks` is on — the same table, token hash, expiry and
revocation as a link a person creates, created with no `createdBy`, and not created once that report has its ten live links.

The webhook address must be **https on a public host**: private, loopback, link-local and `.internal` / `.local` names are
refused (`webhookUrlOk`), because the server fetches whatever is stored there and must not be usable to reach its own neighbours.
Plain `http` is accepted only for `localhost` / `127.0.0.1`, for a developer testing against their own machine.

`report_deliveries` keeps one row per report per channel (a retry updates it; `attempts`, `nextAttemptAt`), plus a row per summary.
A failed attempt is retried every 10 minutes up to 3 times by the same timer that sends the summaries (every 5 minutes); a summary
is not replayed, because by then its window has moved.

### Credits (2026-10-19, `app/docs/CREDITS.md`, `shared/src/billing.ts`)

Customers see **credits**, never what work costs at the providers: no dollar figure of provider cost, no Claude / DataForSEO split and
no engine cost-basis text in any answer of this API, the read / write API v1, MCP, webhooks, exports or audit log. Dollars appear only
in pack prices (`BillingOverview.packs`, purchase requests) and under `/api/admin/*`. Google Ads CPC in keyword data (`cpc`) is
keyword data and stays.

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/billing | viewer + | `BillingOverview` — balance, held, kept for autopilot, available, status and runway, this month autopilot vs on-demand, per-website forecast, usage by feature / day, lots with expiry, packs, requests, limits |
| GET | /api/orgs/:orgId/billing/activity?origin=all\|autopilot\|on_demand\|account&cursor=&limit= | viewer + | `CreditActivityPage` (`rows: CreditActivityRow[]`, `nextCursor`) |
| GET | /api/orgs/:orgId/billing/activity.csv | admin + | the same rows as CSV |
| PUT | /api/orgs/:orgId/billing/limits | owner | `CreditLimits` `{ onDemandMonthly, autopilotMonthly, reserveForAutopilot }` |
| POST | /api/orgs/:orgId/billing/requests | admin + | `{ packId, note }` → a pack request (at most 3 waiting) |
| DELETE | /api/orgs/:orgId/billing/requests/:id | admin + | cancels a waiting request |
| GET | /api/orgs/:orgId/billing/invoices/:invoiceId/pdf | viewer + | the invoice as a PDF (the company's own only; the list is `BillingOverview.invoices`) |
| GET | /api/orgs/:orgId/costs | viewer + | the cost table plus `creditRate` (credits per unit of its figures) — what the forms turn into quotes |

**A run** (`Run.credits`, `RunV1.credits`, `RunCredits` in `shared/src/api.ts`): `{ quoted, charged, state, capped }` —
`quoted` the whole credits it was quoted at start (`runs.quoted_credits`; an older run is quoted from its estimate, same rounding);
`charged` = −Σ the company's ledger `usage` entries with `ref.runId` = the run (a failed run's `failed:<run id>` return included),
null before any; `capped` when an entry recorded `ref.absorbed` (it used more than its quote and was charged the quote); `state`:
`free` (costs nothing), `held` (submitting / accepted / running — its quote is held), `charged` (completed and charged),
`not_charged` (failed — nothing is charged), `quoted` (finished, the charge not settled yet; the cost sync runs every 10 minutes).
A page of runs reads the ledger once. **Removed from `Run`:** `estimatedCostUsd`, `actualCostUsd`, `engineCostEstimateUsd`,
`engineCostBasis`, `actualCostEstimated`, `actualCostPartial` (the database keeps them; the admin panel's `AdminRunRow` shows them).

**A run's error** as every customer reads it (`Run.error`, `RunV1.error`, webhooks, the runs export, "Needs you"): a text naming a
dollar amount, USD, DataForSEO, Claude, Anthropic or the search-data account (e.g. the engine's `account_low` refusal) reads "This
analysis could not start right now because of a temporary capacity limit. It was not charged. Please try again later."
(`server/src/lib/customerError.ts`); the raw text stays in `runs.error` for the admin panel.

**A report payload** served to a customer (`GET /api/orgs/:orgId/reports/:reportId`, `GET /api/v1/reports/:reportId`) goes through
`customerSafePayload` (`shared/src/agency.ts`): every cost / ledger / budget / price / balance key at any depth (`run_ledger`,
`cost_usd`, `*_usd`, `run_cost_estimate_*`, `cost_basis`, `by_node`, `ai_nodes`, `ai_cost*`, `dataforseo_*`, `dfs_*`) is removed —
`cpc`, `cpc_usd` and `primary_cpc` are kept — and `credits_used` (the run's charged credits; for a schedule's report, the usage entries
of the engine execution that wrote it; null when unknown) and `credits_state` (as above, null when unknown) are added. A client person
gets the same strip without the credits. The stored payload is untouched.

**Dashboards:** `AiRun.credits` and `BacklinkSnapshot.credits` (the run's cost at the platform's credit settings); their `costUsd`
is deprecated and goes once no page reads it. `KeywordCheck.costUsd` is still sent (the web shows it in credits).

**Org:** `monthlyBudgetUsd` is 0 for everyone but a platform admin (it is the platform's own guard in provider cost). `GET
/api/orgs/:orgId/usage` and its `Usage` type were removed (the Credits page replaces them).

### Cost figures (B-R3, `shared/src/cost.ts`)

One table of per-mode prices, mirroring the engine's calibrated defaults (`n8n/seo-agent/v5/code/_cost_cal.js`). `MODES[].costUsd`
and `estimateRunCost()` both read it, so the mode list, the forms and the budget cannot disagree. **The engine's figure wins**:
`runCostEstimate()` prefers `actualCostUsd` (what the run reported spending), then `engineCostEstimateUsd`
(`run_cost_estimate_usd` on a callback, with `run_cost_estimate_basis`), then the app's table — and every figure is shown with which
of the three it is. `ledgerCost` now counts the model calls (`run_ledger.ai_usd` / `ai_cost.usd`) as well as the search data, and
carries `estimated` when any part of it is the engine's own estimate. The platform's dollar guard counts a run at the same
`coalesce(actual, engine, app)`, so a finished run stops being held against it at what was reserved for it. These are provider-cost
figures: the app turns them into credits before a customer sees them (above), and only `/api/admin/*` answers them in dollars.

### Share links (G15, `shared/src/share.ts`, criterion REP 3.7)
An expiring, revocable, **read-only** link to **one report**, for somebody with no account (the page is `/share/:token`).
A 256-bit token goes in the URL and **only its SHA-256 is stored** (`report_shares`), so a database copy hands out no working links;
the row keeps who created it, its expiry, its revocation and when it was last opened (with a counter the owner sees).
**What a holder of the link can reach:** that one report — its title, stage, website domain, date, whether it was scheduled, its
headline `summary` values, the company's name, and the files of *that* report (a PDF inline, everything else as a sandboxed download,
with exactly the headers the signed-in file route uses). Since B-R2 it also carries `brand` and `caveat`, and nothing else was added:
* `brand: { name, logoUrl, initials }` — **white-label-lite**. The company's own mark at the head of the page and in the browser tab,
  our own reduced to one footer line. It is read from the business profile the company already filled in for the engine
  (`seo_profiles`), and **two fields of that row are used**: `business_name` and `logo_url`. The address, phone, public e-mail,
  opening hours and author biography in the same row are never returned. The name falls back to the company's name in the app; the
  logo must be **https**, on a dotted public host, with no credentials (`shared/src/brand.ts`), or it is `null` and the page draws a
  monogram instead. If the engine cannot be reached the brand falls back to the company name and the page renders as before.
* `caveat: { code, title, detail } | null` — the run's own words when it marked the work unfinished (`not_ready`, `rejected`,
  `refused`, `unavailable`, `interim`), from the same `deliveryDecision` the delivery refuses on (B-R1). A share link is not blocked
  for a draft — an owner may want a colleague to read one — but the reader is told before the first figure. The callback `payload`
  itself is still never exposed.
**What a holder can never reach:** any other report (the token resolves to one report id, and a file whose `report_id` differs is a
404), any list of reports, runs or websites, the callback `payload` or the run's input, the company's id, members, settings, mailboxes
or dashboards, and **no write of any kind** — the only shared routes are these two GETs. Editing the URL does not widen it: a token
must be base64url and 32-128 characters before anything is looked up, a file id must be a uuid, and both routes are rate-limited per
IP (30 and 60 a minute). A wrong, revoked or expired token answers **404** with the same shape of message and no report, so a guess
learns nothing; `code` is `share_invalid` / `share_revoked` / `share_expired` for the page's wording. Creating and revoking need the
**admin** role (a viewer may read a report but not hand it outside the company); at most 10 live links per report.

A `ladder` run may carry app-only `ladderPrefs: { mode?: 'auto' | 'manual', first?: boolean }` (the "New keyword ladder" flow; admins
only — a member's are dropped; never sent to n8n). When the run's `ladder_plan` callback arrives with pages planned (`planned` not
false, a valid `ladder_id` whose rows exist), they are applied through the ladder settings: `mode` as `PATCH …/ladders/:id`,
`first: true` moves the new ladder to priority 1 and the others keep their order behind it (one upsert per ladder). Refused plans
(`planned: false`: duplicate or not realistic) change nothing.

A `keyword` run with a website and `receiveContent` is logged in n8n's `seo_content_log` (the Content Cadence skips the keyword for
90 days); when the keyword is a planned page of one of the website's ladders and no `ladder` is given, the server attaches that
ladder page (`ladder` fields, ladder links, row marked `writing`), as "Write now" on the Pipeline page does.

### Monthly summary (R1, launch gaps 2026-12-16; `shared/src/monthly-summary.ts`, `server/src/services/monthlySummary.ts`)
One client-ready page per website and month: **what we did** (pages written, new pages live, pages improved, technical checks and the
issues no longer found, links pursued, AI questions tracked, steps the client completed) and **what it won** (Search Console clicks and
impressions against the same days of the month before, searches into the top 10 / top 3 confirmed by two readings in a row, new linking
websites our own check found live, AI answers that name the business with the sample and its range, pages Google indexed), plus
**Worth knowing** (a confirmed fall, fewer clicks) and the notes on the data (Google's delay, a source that could not be read). Every
figure carries its source and its days; nothing is said to be caused by us; an empty section is left out. Free: it only reads what is
stored (the content log, audits and findings, rank history, the link ledger, prospects, listings, AI visibility rows, index pages, the
outreach sequences, the weekly site reports' daily Search Console series, and the audit log's confirmed "I've done it" checks).

It is stored as an ordinary report of the website (`stage: 'monthly_summary'`, `status: 'completed'`, `payload` = the summary), so the
report routes, share links (`SharedReport.monthly` carries the summary for `/share/:token`), report delivery and the agency portal
treat it like any other report and a shared link never changes under its reader.
- **The whole month**: made from the 1st of the next month by the hourly job (catch-up during the first 7 days; `MONTHLY_SUMMARY_JOBS=false`
  stops it), once per verified website (`request_id` `msum:<site id>:<YYYY-MM>`), `scheduled: true`, then pushed by the report delivery.
- **The month so far**: `POST /api/orgs/:orgId/sites/:siteId/monthly-summary` (member, verified website, 10 per user per 10 minutes)
  `{ month? }` -> `{ reportId, reused, final, month }`. No month (or this month) makes the month so far (one made in the last 10 minutes
  is handed back, `reused: true`); last month makes the whole month if it is not stored yet; any other month is 400. A summary of the
  month so far is never pushed by the delivery (hold code `month_so_far`); it can be shared by link.

## Read API v1 — the customer's own data, for scripts, BI tools and agents (B5-11 / area 12 G-5, B3-7)

**Why.** Until v4.18 a company's data could leave the product only as a dashboard, a PDF / Word / Markdown file or a delivered report.
Screaming Frog 24 and Sitebulb 10 (2026) let a customer ask their own crawl questions and push issues into their tracker; SE Ranking
ships an API + MCP. This is the same for every part of the product at once, built once in the app server — never per feature.

**Design rules.**
1. **Read-only unless a write permission was chosen.** Every read endpoint is a `GET`; `POST /api/v1/publish-check` writes nothing and
   costs nothing. Since G4 (2026-10-17) a key created with the **`run`** permission can start analyses (`POST /api/v1/runs`) and push
   findings to the company's issue tracker, and one with **`admin`** can manage event webhooks and start exports — "Write API" below.
   A key never changes a setting, lists members or reads another company.
2. **One company per credential, never another.** A key belongs to exactly one company. Every query carries `org_id = <the key's
   company>`; a website, run, report, audit or file of another company answers **404 — the same answer as one that does not exist**.
   Audits and findings live in n8n's Data Tables keyed by *domain*, so they are read only for a website **this company verified**
   (a verified domain belongs to one company, `sites_verified_domain_idx`); an unverified website answers 403 `website_unverified`.
3. **Same data the app shows.** The handlers read where the dashboards read (the app's Postgres for websites / runs / reports /
   files, n8n's `seo_audits` / `seo_audit_findings` filtered by the verified domain), with the dashboards' own rules: the comparison
   audit is the previous one **of the same report type** (R66), a count measured on a sample that moved by more than 20% is "not
   compared" (R19), and a finding that rested on one outside reading is "no longer seen", never "fixed" (R74).
4. **Honest gaps.** A field the engine did not store for that row is `null`, never `0` or `""`: `checked` (stored since R19),
   `evidence` / `sampleUrls` (stored since v4.18 — older audits answer `null`). Every report carries `ready` — the same
   `deliveryDecision` the delivery and the share links use — so a script can tell a QA-failed draft or an unread verdict from
   finished work. Costs carry their basis (`measured` / `engine_estimate` / `app_estimate`) and `partial` (search data only).
5. **Versioned.** Everything is under `/api/v1`; a breaking change gets `/api/v2`, never an edit in place. New fields may appear.

**Authentication.** `Authorization: Bearer asc_<43 characters>` — a **company API key**, created and revoked by an owner or admin in
Company settings → API access. The key is shown **once**; only its SHA-256 is stored (`api_keys.token_hash`), with a display prefix
(`asc_` + 8 characters), its name, scopes (`read`, `publish_check`, `run`, `admin` — G4), creator, optional expiry (30 / 90 / 365 days or none), last use
(written at most once a minute) and revocation. At most 10 live keys per company. An unknown, revoked or expired key answers 401
`api_key_invalid` (one message for all three). A request with a Bearer key is never cookie-authenticated, so it needs no
`X-Requested-With` (a cross-site form cannot set `Authorization`). A signed-in **session** works for the same routes, with
`X-Org-Id: <company id>` (membership checked; any role reads, `publish-check` needs member).

**Limits.** 120 requests a minute per key (or per session), `POST /api/v1/publish-check` 30 per 10 minutes; over it: 429
`rate_limited` with `retry-after`. Lists take `?limit=` (1–100, default 25) and `?cursor=`; they answer `{ items, nextCursor }`, with
`nextCursor: null` on the last page. Cursors are opaque.

| Method | Path | Returns |
|---|---|---|
| GET | /api/v1 | `{ company: { id, name }, auth: 'api_key' \| 'session', key: { id, name, prefix, scopes } \| null, limits, endpoints }` |
| GET | /api/v1/websites | `Page<WebsiteV1>` — `{ id, domain, country, verified, verifiedAt, trackingStatus, createdAt }` |
| GET | /api/v1/websites/:websiteId | `WebsiteV1` |
| GET | /api/v1/websites/:websiteId/audits | `Page<AuditV1>` newest first — `{ id, auditedAt, reportType, healthScore, grade, pagesCrawled, findings, bySeverity, scheduled }` (verified websites) |
| GET | /api/v1/websites/:websiteId/audits/:auditId?severity=high,critical&status=new | `{ audit, comparedWith, findings: FindingV1[] }` — `FindingV1`: `{ key, category, severity, title, affected, checked, evidence, sampleUrls, impact, impactBasis, status: new \| open \| fixed \| no_longer_seen, previousAffected, notCompared, recheck }`, in the audit's own fix-list order |
| GET | /api/v1/websites/:websiteId/ai-visibility?engine=&cluster=&persona=&market=&stage=&from=&to= | W2-A (2026-10-23): the latest AI visibility run (named / cited rates with their 95% ranges and the method, share of voice, score, the comparison with the previous run, credits charged) and each engine, share of voice per brand, and when the run has them: `pages` (cited, retrieved, retrieved but not cited with the page cited instead), `sources` (types, domains, half-life), `shopping`, `adsAndLocal`, `sentiment` (R-A2: `validated`, `status` withheld / early_reading / validated, `label` "Early reading, not yet validated", the engine's `note`, `kappa` (the model's, null until measured); objections only once validated; withheld under 12), `impact` ("likely helped" / "can't tell" / "likely hurt" with control and interval), `rules` (owner alert rules evaluated), `fanoutGaps`, `demand` (each proxy named), `imports` (R-A10: `{period, sources[{source, rows, from, to, citations, impressions, clicks, urlsN, queriesN, topUrls, topQueries, files, importedAt}], copilot: {citations, impressions, urlsN, asOf, label, note} | null, note}`, `from` / `to` = the days present in the uploads); `runs` = every stored run's headline with its range and `comparable` / `reason`; with a filter, `scope` as on the AI page. Never a cost. MCP tool `get_ai_visibility` |
| GET | /api/v1/websites/:websiteId/ai-answers?run=&engine=&cluster=&persona=&market=&stage=&result=&q=&promptId=&page=&pageSize= | W2-A: one page of a run's answers (`AiAnswersPage`, as `…/data/ai/answers`): the whole answer when stored, brands in order, our place, citations in order with ours marked, retrieved-not-cited pages, fan-out searches, product / ad / local cards, the model; the filtered answers' rates with ranges. MCP tool `list_ai_answers` |
| GET | /api/v1/websites/:websiteId/ai-segments?dimension= | G6: the latest weekly AI visibility run per segment — `segments` (dim, key, questions, answers `n`, named `k`, `rate`, 95% `ci`, `enough` at 12+ answers, `sov`, `leader`, `delta`, `significant`), the Benjamini–Hochberg `family`, `moves`, the `panel` it was measured on and the question counts (tracked / refused / off); `dimension` = engine \| cluster \| persona \| market \| stage \| `cluster x persona` \| `engine x cluster` \| `market x cluster`; verified websites only |
| GET | /api/v1/websites/:websiteId/crawlers?days=7\|30\|90 | `CrawlerData` — what search and AI crawlers requested, from the site's own logs (gap #6, `docs/LOG_ANALYTICS.md`): the same answer as the app's Crawlers page; verified websites only (403 `website_unverified`) |
| GET | /api/v1/runs?websiteId=&status=&mode= | `Page<RunV1>` — `{ id, websiteId, mode, title, status, error, createdAt, completedAt, reportCount, credits: RunCredits }` (see "Credits" below; `cost` was removed 2026-10-19) |
| GET | /api/v1/runs/:runId | `{ run: RunV1 & { input }, reports: ReportV1[] }` |
| GET | /api/v1/reports?websiteId=&stage= | `Page<ReportV1>` — `{ id, runId, websiteId, stage, status, title, summary, receivedAt, scheduled, ready: { ok, code, reason }, files }` |
| GET | /api/v1/reports/:reportId | `ReportV1 & { payload }` (the callback as the app's report page renders it: every provider-cost key removed, plus `credits_used` / `credits_state` — see "Credits") |
| GET | /api/v1/files/:fileId | the file, with the same headers and sandbox as the app's file route |
| POST | /api/v1/publish-check | B3-7, below (scope `publish_check`) |
| GET | /api/v1/modes | G4: every mode with `{ mode, title, description, websiteRequired, delivers, estimate: { credits, minutes }, inputSchema }` (the form's schema as JSON Schema; `credits` = a default run's quote) |
| POST | /api/v1/runs | G4: start an analysis (scope `run`) — "Write API" below |
| POST | /api/v1/mcp | MCP over Streamable HTTP (JSON answers, no streams; API key only): `initialize`, `tools/list`, `tools/call`, `ping` — tools `list_websites`, `list_audits`, `get_audit`, `get_crawler_activity`, `get_ai_visibility_segments` (G6), `list_runs`, `get_run`, `list_reports`, `get_report`, `publish_check`, `list_modes`, `get_table` (KI tables `ki_competitors` / `ki_keywords` / `ki_gaps` / `ki_runs` for an On website), and with scope `run` `preview_run` / `start_run` (G4), each calling the handler of the REST route above. `tools/list` shows only the tools the key may call |

Key management (session only, Company settings → API access):

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/api-keys | (admin) | `{ items: ApiKeyView[], max }` — never a token or its hash |
| POST | /api/orgs/:orgId/api-keys | `apiKeyCreateSchema` `{ name, scopes?, expiresInDays? }` (admin; 20 an hour) | `ApiKeyView` **plus `token`** — the only time it is returned |
| DELETE | /api/orgs/:orgId/api-keys/:keyId | (admin) | `ApiKeyView` with `revokedAt` set (refused from the next request) |

### "Is this page publishable?" (B3-7)
`POST /api/v1/publish-check` (key with scope `publish_check`, or the session) and, for the app's own form (Content → "Check a page
before you publish"), `POST /api/orgs/:orgId/sites/:siteId/publish-check` (member, verified site; the website's domain, country and
business facts are filled in when the body leaves them out). The body (`publishCheckSchema`, `shared/src/api-v1.ts`) is n8n's
Publish Check contract: `markdown` (required, ≥ 50 words, ≤ 200,000 characters; optional `Title:` / `Meta Description:` / `Slug:`
lines above the H1), `keyword` (required, ≤ 120), and optional `domain`, `page_type`, `target_words` (200–10,000), `terms[]` (≤ 60,
a string or `{ term, min_count }`), `competitors[]` (≤ 10 `{ url, content ≤ 30,000, rank?, title? }`), `sources[]` (≤ 20
`{ url, text }`), `internal_links[]`, `business_facts`, `currency`, `country`, `ai_question`, `ai_fanout[]`. `domain` must be one of
the **company's own verified websites** or left out — a check is never run in another company's name.
The app forwards it to `POST {N8N_BASE_URL}/webhook/seo-publish-check` (`X-API-Key`, synchronous, 30 s) — the deterministic half of
the content run's own gate (*Content QA* + *Originality Check*: no model call, no fetch, **no row written, $0**) — and answers n8n's
200 unchanged: `{ ok, publishable, verdict, exit_code 0|1, label, summary, reasons[], content_score, score_bar, score_breakdown,
warnings[], advice[], checks, fixed_markdown, auto_fixes[], schema_types[], not_checked[{ check, reason }], basis, writes: 'none' }`
(the engine's `cost_usd` is not passed on; the check uses no credits). n8n's 400 is passed on as 400 `{ ok: false, verdict: 'error', exit_code: 2, error, errors[] }`; n8n down or the
workflow off is 502 `engine_unavailable` ("nothing was checked"). `exit_code` is meant for a CI step: 0 publish, 1 do not, 2 the
request was wrong.

### Write API — start any analysis a form can start (G4, `app/docs/INTEGRATIONS.md` §4)

`POST /api/v1/runs` — a key with the **`run`** permission (or a member's session with `X-Org-Id`). The body is **the body the app's
form posts** (`shared/src/schemas.ts` `RUN_SCHEMAS`, chosen by `mode`; `GET /api/v1/modes` lists every mode's fields as JSON Schema),
with `websiteId` accepted for `siteId` and the website's country filled in when `country` is left out, plus two fields of its own:

- `acknowledge: string[]` — ids of the duplicate warnings the caller accepts;
- `dryRun: true` — answer the quote in credits, the warnings and the credit check, start nothing.

Every start runs the **app's own run path** (`createRunWithMeta`): the company's advisory lock, the credit check (402 `credits` with
`reason` balance / reserve / on_demand_limit, and for automatic starts balance / autopilot_limit only; a company without credit enforcement: the platform's own guard, 402 `budget`), the
platform's daily ceiling (429 `platform_capacity`), the engine's front door, the ladder-page and tracking bookkeeping. The forms'
duplicate warnings (`pipelineNotices`: the same run already going, a page already written for the keyword, a ladder for the same
search, the schedule doing it anyway…) are computed on the server from the same pipeline data; one the form asks a person to tick is
**409 `confirm_needed`** until its id is in `acknowledge`. 30 starts a minute per key (the form route's limit), 120 requests a minute.

A key acts as **the person who created it**: the run is theirs (with "via API key <name>" on the run page, `runs.api_key_id`), and it
is refused with 403 `key_owner_gone` once that person is no longer a member (`run`) or an admin (`admin`).

**`Idempotency-Key`** header (1-200 of `A-Za-z0-9_.:-`, e.g. a UUID): a repeat within 24 hours answers the **same run** (200,
`idempotent-replayed: true`) and starts nothing; the same key with a different request is 422 `idempotency_mismatch`. Checked under
the company lock, before the budget, so two concurrent repeats cannot both start.

| Answer | When | Body |
|---|---|---|
| 201 | started | `{ run: RunV1 & { input }, notices }` |
| 200 | `dryRun`, or a replay | `{ dryRun: true, mode, estimate: { credits, minutes }, notices, needsAcknowledge, credits: { enforced, needed, available, held, reserved, enough, reason } }` / the run |
| 400 | `validation` (with `fields`, the forms' messages) | |
| 402 / 429 | `credits` / `budget` / `platform_capacity` / `rate_limited` | |
| 403 | `scope_missing`, `key_owner_gone`, `website_unverified` (`forbidden`) | |
| 404 | the website is not this company's | |
| 409 | `confirm_needed` | `{ notices: Warning[], warnings: Warning[], needsAcknowledge: string[] }` (the duplicate warnings and the market checks, "Warnings" above) |
| 422 | `idempotency_mismatch` | |

The run row exists even when the engine refuses at the door (status `failed` with the engine's sentence), exactly as in the app; poll
`GET /api/v1/runs/:runId` or subscribe to `run.completed` / `run.failed` (event webhooks, below).
R-A3 (2026-10-23): an AI visibility check started while the website's own AI run is open is closed as status **`joined`** (not a
failure: no `run.failed` event, nothing charged, `error: null`, the engine's sentence in `note`); `GET /api/v1/runs/:runId` (and the
app's `GET /api/orgs/:orgId/runs/:runId`) add `joined: {openRunId, expectedFinish, reportId, reportTitle, receivedAt}`, with `reportId`
set once the open run's AI visibility report has arrived. A check the engine answers with the week it already stored (callback reason
`already_measured`: a re-check within 20 hours of a finished week, or a retry of the same cycle job) is closed the same way, with
`lastStage: 'already_measured'`, the note "Already measured today: showing the stored week. ..." and `joined.openRunId` = the stored run.
`?status=joined` filters them. A share of voice or named rate the engine could not measure is `null` everywhere (never 0). Clients that switch on status should treat
`joined` as a closed state.

```bash
KEY=asc_...   # Company settings -> API access, with "Start analyses"
# what would it be quoted in credits, and does it duplicate anything?
curl -s https://app.example.com/api/v1/runs -H "Authorization: Bearer $KEY" -H 'content-type: application/json' \
  -d '{"mode":"audit","websiteId":"<website id>","reportType":"site_audit","dryRun":true}'
# start it (safe to retry with the same key)
curl -s https://app.example.com/api/v1/runs -H "Authorization: Bearer $KEY" -H 'content-type: application/json' \
  -H "Idempotency-Key: $(uuidgen)" -d '{"mode":"audit","websiteId":"<website id>","reportType":"site_audit"}'
# a page for one keyword, accepting the "a page for this keyword is already written" warning by its id
curl -s https://app.example.com/api/v1/runs -H "Authorization: Bearer $KEY" -H 'content-type: application/json' \
  -d '{"mode":"keyword","websiteId":"<id>","keyword":"e invoicing uae","receiveContent":true,"acknowledge":["written:e invoicing uae"]}'
curl -s https://app.example.com/api/v1/runs/<run id> -H "Authorization: Bearer $KEY"
```

### Connecting an AI assistant (MCP)

The endpoint is `POST <APP_URL>/api/v1/mcp` with `Authorization: Bearer asc_…`. A read-only key gives the read tools; a key with
`run` adds `preview_run` and `start_run` (whose instructions tell the assistant to preview first and never to acknowledge a warning
the user has not seen).

- **Claude Code**: `claude mcp add --transport http alaventra https://app.example.com/api/v1/mcp --header "Authorization: Bearer asc_..."`
- **Claude Desktop** (`claude_desktop_config.json`, through the `mcp-remote` bridge, which forwards the header):
  ```json
  { "mcpServers": { "alaventra": { "command": "npx",
      "args": ["-y", "mcp-remote", "https://app.example.com/api/v1/mcp", "--header", "Authorization:${ALAVENTRA_AUTH}"],
      "env": { "ALAVENTRA_AUTH": "Bearer asc_..." } } } }
  ```
- **OpenAI (Responses API / Agents SDK)**: `tools: [{ "type": "mcp", "server_label": "alaventra", "server_url": "https://app.example.com/api/v1/mcp",
  "headers": { "Authorization": "Bearer asc_..." }, "require_approval": "always" }]`. ChatGPT's own in-app custom connectors accept
  only OAuth or no authentication, so a company key cannot be pasted there today; use the API, or a read-only key behind your own proxy.

## Integrations (G4, `app/docs/INTEGRATIONS.md`) — Company settings → Integrations

Every route below is **admin** (session, `X-Requested-With: fetch`) unless marked. Secrets (webhook URLs, signing secrets, tracker
tokens, storage keys, service-account JSON) are sealed with AES-256-GCM under `MAILBOX_KEY`; without it every connect answers 400
`secrets_unavailable`. No answer ever carries a secret: `urlHost` + `urlHint` (last 4), `secretHint` ("token …a1b2"), `hasSecret`.
Every outbound request goes through the connect-time SSRF guard (`lib/netGuard.ts`).

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/integrations | | `IntegrationsOverview` `{ secretsReady, appUrl, endpoints, deliveries, integrations, exportRuns, issues }` |

### Event webhooks (signed JSON, Slack, Microsoft Teams)

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/orgs/:orgId/webhooks | | `{ items: WebhookEndpointView[], deliveries: WebhookDeliveryView[] }` (the last 50) |
| POST | /api/orgs/:orgId/webhooks | `webhookEndpointSchema` `{ name, format: json \| slack \| teams, url, events[], websiteIds?, enabled? }` (20 an hour) | `{ endpoint, secret }` — `secret` (`whsec_…`, json only) is returned **once** |
| PATCH | /api/orgs/:orgId/webhooks/:id | `{ name?, events?, websiteIds?, enabled? }` | `WebhookEndpointView` (re-enabling clears `disabledReason` and the failure count) |
| DELETE | /api/orgs/:orgId/webhooks/:id | | `{ deleted: true }` (its log goes with it) |
| POST | /api/orgs/:orgId/webhooks/:id/test | | `{ ok, status, error }` — a test event, sent now, not queued |
| POST | /api/orgs/:orgId/webhooks/:id/rotate-secret | | `{ endpoint, secret }` (json only) |
| POST | /api/orgs/:orgId/webhook-deliveries/:id/redeliver | | the delivery after one more attempt (same delivery id) |
| GET / POST | /api/v1/webhooks | key with **`admin`** | the same list / create |
| DELETE | /api/v1/webhooks/:id · POST /api/v1/webhooks/:id/test | key with `admin` | |

Address rules: https on a public host (`webhookUrlOk`); `slack` must be `https://hooks.slack.com/services|workflows|triggers/…`;
`teams` a Workflows address (`*.logic.azure.com`, `*.powerplatform.com`) or an older connector (`*.webhook.office.com`). At most 10
endpoints a company; `websiteIds` must be the company's own (empty = every website).

**Events** (`WEBHOOK_EVENTS`): `run.completed`, `run.failed`, `report.ready`, `report.held`, `alert.raised`, `audit.finding.new`,
`rank.changed` — derived in the app from the callback it just stored (`eventsFor`, `shared/src/integrations.ts`), plus `run.failed`
when the engine refuses at the door, its execution fails, or the run expires. `run.completed` / `run.failed` carry `data.run` =
`{ id, websiteId, mode, title, status, error, createdAt, completedAt, credits: { quoted, charged, state }, url }` — credits, never a
cost (`costUsd` was removed 2026-10-19; `charged` is usually still null on `run.completed`, the charge settles within ~10 minutes), and
the customer's error sentence (see "Credits"). Signed-JSON body (Slack and Teams get their own format, `slackMessage` / `teamsMessage`):

```json
{ "id": "6c0e…", "type": "rank.changed", "createdAt": "2026-10-17T08:00:00.000Z",
  "company": { "id": "…", "name": "Northwind" }, "website": { "id": "…", "domain": "northwind.example" },
  "data": { "ladder": { "id": "lad_…", "head": "e invoicing uae" },
            "gains": [{ "keyword": "peppol uae", "position": 4, "previous": 12, "delta": 8, "url": null }], "drops": [],
            "report": { "id": "…", "title": "…", "stage": "rank_tracker", "url": "https://app…/o/…/reports/…" } } }
```

`rank.changed` fires on **confirmed** moves (rank protection C1.3, 2026-12-15; this changes what every customer's endpoint receives): `gains`
are every move up of five places or more, as before; `drops` are only the keywords the engine lists in the callback's `confirmed_drops`
(two readings in a row, on different days, both past the fall line of the reading before them; a reading that could not be read, one
whose results page held Google redirect links, and a fall while the whole results page changed are not drops). Until the engine sends
`confirmed_drops`, the callback's `own_drops` (falls larger than the results page's own churn) are used, and only a callback with neither
list falls back to every fall of five places or more. A confirmed drop is sent even when this week's step is under five places (its
`delta` is this week's). The app's screens use the same rule on the stored readings (`shared/src/rank-move.ts` `confirmedDropOf`), with
Search Console's own figure for the search exactly as the engine's tracker passes it (RP fix-app2, 2026-12-16): `GET …/data/rankings` gives
each own keyword and each ladder rung (and the ladder detail each page) a `google` field `{ position, impressions, prevPosition,
prevImpressions, periodEnd }` built by `googleFigureOf` from `seo_query_history` (the engine's `RPT.gscOf`: the newest period of that
search, the row with most impressions; absent when Search Console has no row for it). A usable, fresh figure that holds inside the fall
line and is not itself moving down makes a fall `google_disagrees`, never a drop, on the Rankings board, the ladder card and timeline, the
climb and the "dropped" recommendation alike (the drop reasons `few_before` and `google_disagrees` are new; the label says which).

Headers: `X-Alaventra-Event`, `X-Alaventra-Delivery` (stable across retries — de-duplicate on it), `X-Alaventra-Timestamp` (ms) and, for
signed JSON, `X-Alaventra-Signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<raw body>" with the endpoint's secret>` — the scheme
report delivery uses. Verify it, and refuse a timestamp older than 5 minutes:

```js
const ok = 'sha256=' + crypto.createHmac('sha256', secret).update(`${req.headers['x-alaventra-timestamp']}.${rawBody}`).digest('hex');
if (!crypto.timingSafeEqual(Buffer.from(ok), Buffer.from(req.headers['x-alaventra-signature'] || ''))) return res.status(401).end();
```

**Delivery.** 10-second timeout; a 2xx is delivered. Otherwise retried after 1, 5, 30, 120 and 720 minutes, then `gave_up`; a 410 is
given up at once and switches the endpoint off ("the address was removed on their side"); 25 failures in a row switch it off with the
reason. The log (`webhook_deliveries`, also the queue) keeps 30 days. **Channel routing** for Slack / Teams = one endpoint per
channel, each with its own events and websites (e.g. `#seo-alerts` ← `alert.raised` + `run.failed`, `#seo-wins` ← `rank.changed`).

## Publishing to the customer's CMS (G2, `app/docs/CMS_PUBLISHING.md`, `shared/src/cms.ts`)
Connections belong to one verified website; secrets are sealed under `MAILBOX_KEY` and never returned (`hasSecret` only).
- `GET /api/orgs/:orgId/sites/:siteId/cms/connections` (viewer) → `{ items: CmsConnectionView[] }`.
- `POST …/cms/connections` (admin, 10/min) — `{ kind: 'wordpress', baseUrl, username, secret, postType?, categories?, tags?, publicUrlTemplate?, label? }`
  | `{ kind: 'webflow', secret, collectionId, fieldMap?, … }` | `{ kind: 'contentful', secret, spaceId, environment?, contentTypeId, fieldMap?, … }`
  | `{ kind: 'webhook', baseUrl, … }` → `{ connection, signingSecret? }` (the webhook's secret, **once**). `baseUrl` must be `https://` on a
  public host (`cmsUrlOk`); every request is pinned to public IPs, redirects are not followed. 400 `secrets_unavailable` without `MAILBOX_KEY`.
  At most 5 per website.
- `PATCH …/cms/connections/:id` (admin) — any field of its own kind; `secret` left out keeps it; `fieldMap` is checked against the fields the
  last test read (`fieldMapProblems`, 400 with `fields.fieldMap`). Changing an address, id or secret sets `status: 'untested'`.
- `DELETE …/cms/connections/:id` (admin) — the items go, the publishing history stays.
- `POST …/cms/connections/:id/test` (admin, 10/min) → `{ ok, message, connection }`; stores the status and what the CMS offers (WordPress user,
  capabilities, Yoast / Rank Math fields; Webflow collection fields; Contentful content type fields and default locale).
- `GET /api/orgs/:orgId/sites/:siteId/cms/state` (viewer) → `{ connections, items, recent }` (Content page).
- `GET /api/orgs/:orgId/reports/:reportId/cms` (viewer) → `CmsReportState`: `readiness` (`draftAllowed`, `liveAllowed`, `blockers[]` with codes
  `not_a_page | not_ready | not_publishable | placeholders | no_title | no_slug | other_domain | no_website`, `warnings`, `liveRefusal`),
  `canDraft` / `canLive` for this person, the connections, this page's items, its history, `publicUrls` per connection.
- `POST /api/orgs/:orgId/reports/:reportId/cms/publish` (member for `mode: 'draft'`; **admin and `confirmLive: true`** for `mode: 'live'` —
  403 / 400 `confirm_live` otherwise; 10/min) `{ connectionId, mode, confirmLive }` → `CmsPublishResult { ok, record, item, engine }`. A blocked page
  answers `ok: false` with `record.status: 'blocked'` and the blockers (nothing reaches the CMS; there is no override). An item already **live**
  in the CMS is refused as a draft (it would change the live page). Re-sending updates the same CMS item (stored per connection × slug; an item
  the CMS already has under the slug is adopted). 409 `cms_busy` while another send of the same item runs. When the page is live the app starts
  the engine's `published` run with the live address (on the website's domain) — `engine.runId`.
- CR26 (client report 2026-11-26, U2): a page run that writes a new version of an existing page (the engine's `update` block) never creates
  a CMS item: the item is looked up by that page's own slug and updated, its address kept; not found answers `blocked` with code
  `update_not_found` (nothing sent), and a new version of the home page `update_home`. The webhook body carries `page.update`
  `{ url, path, previous_title, previous_h1, owner_search }` (null for a new page).
- `POST /api/orgs/:orgId/reports/:reportId/cms/refresh` (member) `{ connectionId }` — asks the CMS whether the item is live now; the first time it is,
  the engine's `published` run starts.
- Pipeline: a `publish` Needs-you item says when a draft is already in the CMS and, with a connection, its action is `{ label, reportId }`.

- CR26 (2026-11-27): `GET /api/orgs/:orgId/sites/:siteId/data/switches` (viewer) -> `{ monitors: { aiVisibility, backlinks, linkBuilder,
  indexWatch? } | null }`: only the switches the sidebar needs for its Off marks (the monitors row, through the Website settings rule).

## Site tasks: steps on the client's own website (2026-10-28; `shared/src/site-tasks.ts`, `server/src/services/siteTasks.ts`, `docs/SITE_TASKS.md`)
The changes only the client can make on their website, each with a check the app runs itself (own host and `www.`, https, SSRF guard):
`indexnow` (the key file answers 200 with only the key), `ai_crawlers` (robots.txt, read with the engine's own matcher, lets every AI answer
crawler the engine found blocked read `/` and the key pages; 404 = allowed, 5xx = not done), `redirect:<host/path>` (the broken page another
site links to answers a permanent 301 / 308 to a page of the site that answers 200, or answers 200 itself; a 302 / 307 is not done; read
from the latest FULL backlink report only, and our own fetch beats the index unless the index is more than a week newer). A step's
state (`todo` / `done` / `skipped`, `reopened`) is decided by the **newest reading**: the engine's weekly / monthly run or the app's own check
(`by`: `you`, `daily`, `weekly`, `monthly`). Rows in `site_tasks` (migration 0024) keep the values a check needs, the app's last check, when it
was last done and a skip; a website with no row still shows its steps (derived from the engine's data). Verified websites only (403 otherwise).
- `GET /api/orgs/:orgId/sites/:siteId/tasks` (viewer) → `{ tasks: SiteTask[] }` (to do first, important ones first; then done; then skipped).
  Also in `GET …/data/pipeline` as `siteTasks`, and every step to do is a Needs-you item (`kind: 'site_task'`, id `task:<key>`).
- `POST …/tasks/check` (member, 30 / 10 min per person) `{ key }` → `{ task }`: runs the step's check now, stores it (`by: 'you'`, `who`),
  audit `site_task.checked` (outcome failure when not done). 404 for a key the website does not have, 400 for a skipped step, 503
  `site_unreachable` when the website did not answer at all (nothing is recorded).
- `POST …/tasks/skip` / `POST …/tasks/restore` (member) `{ key }` → `{ task }`; audit `site_task.skipped` / `site_task.restored`.
- Recommendations: `ai:indexnow` and `bl:reclaim:*` are left out once their step is done or skipped and carry `taskKey` while open;
  `ai:crawlers` is new (a blocked AI answer crawler).
- R3-P3 (2026-12-11, backlinks spec item 1; `shared/src/bl-internal.ts`): `bl_internal:<path>` = add links from a page other websites link
  to (live, checked links, distinct referring sites; home page, link farms and pages that do not open left out), to the pages that sell. The
  Backlink Monitor (`v5/code/_bl_internal.js`) stores the top 3 pages with 3-5 links each (target, link text, template sentence) in the
  snapshot's `values_json.internal` (`GET …/data/backlinks` → `latest.internal`, the newest snapshot that carries it). Checked by the links
  step's check on the page; done once **one** suggested link is there; the links stay as first listed; a stored step the newest reading no
  longer lists closes as not needed. Card `bl:internal:<path>` (taskKey, while to do, at most 3), rule `bl:internal` (check: site task).
- Background (`SITE_TASK_JOBS`, default on, every 30 minutes): stores the steps of up to 5 tracked websites a tick that nobody opened in a
  day (and on every `ai_growth` / `ai_visibility` / `backlinks` callback), then checks up to 60 stored steps whose last check is a day old.
  A website that does not answer changes nothing; a done step found missing is looked at again an hour later and reopened only on the
  second miss.

## Index coverage: which pages Google left out, why, and what to do (2026-10-29; `shared/src/indexing.ts`, `server/src/services/indexing.ts`, `n8n/seo-agent/docs/indexing-2026-10-29/DESIGN.md`)
Read only: the engine's daily index check (`SEOagentIndexCv1`, free, Google data only) writes the n8n Data Tables `seo_index_pages`,
`seo_index_history`, `seo_index_runs`, `seo_google_events` and `seo_update_impact`; the app reads them by the engine's site id (rows of
another domain that shares the id are dropped). Viewer and up, verified websites only (403 otherwise), not in the client portal. A read
that fails answers `status: 'unreadable'` with a sentence, never an error, and never touches another page.
- `GET /api/orgs/:orgId/sites/:siteId/data/indexing` (120 / 10 min per person) → `IndexingData`: `status` (`ok` / `empty` / `failed` = every
  run so far could not read Search Console and no page is known / `unreadable`), `settings` (`on`, `dailyCap`), `checkedAt` (the newest run
  that read the website), `notice` (what the newest run could not read, the engine's own sentence: `{ tone, title, text, failed, accessLost,
  at }` or null), `sitemapPartial` (the newest run read the sitemap tree only in part), `askGoogle` (at most 5 pages the engine marked
  `ask_google`: a manual "Request indexing" in Search Console is the next step; never one left out on purpose), `totals` and `lanes.new` /
  `lanes.existing` (`known`, `indexed`, `shouldBe` = pages Google gave a reading of minus those left out on purpose, `needYou`, `checked`
  (a failed check is not one), `unknown`, `errors`; totals add `backlogLeft` = existing pages not checked yet, `daysToFinish` at the
  configured daily checks), groups' `action` adds `review` (left out for a reason Google does not document) and `retry` (the check failed;
  never "In search"), and a group `cause` `fixed_on_site` (pages with `fix_seen_at`), `groups` (one per lane x action x
  cause: `label`, `meaning`, `weDo`, `youDo`, `guide`, `taskKey` for a site fix, the first 25 `pages`), `dropped`, `runs` (last 12), `events`
  (last 12 of Google's), `rollingOut`, `freeze` (the engine's newest run flag: no rewrite is suggested while it is on), `impacts` (last 3), `capped`
  (more than 5,000 page rows), `pagesRead`.
- `GET …/data/indexing/pages?lane=new|existing&action=…&cause=…&dropped=1&page=1&pageSize=25` (240 / 10 min) → `{ status, items, total, page,
  pageSize }` (same order as the group: most impressions first).
- `GET …/data/indexing/history?url=<an address of this website>` (240 / 10 min) → `{ status, history: [{ at, state, cause, label, evidence,
  coverage }] }` (newest first, 20 at most); 404 for an address of another website.
- Steps on the website: kind `indexing`, key `indexing:<cause>` for each cause only the client can fix (`noindex`, `robots_blocked`,
  `server_error`, `access_denied`, `not_found`, `soft_404`, `canonical_elsewhere`, `redirect`, `not_in_sitemap`, `indexed_not_in_sitemap`); payload
  `{ cause, urls (25 at most, most impressions first), total, pending? }`, plus `indexing:sitemap` (`{ cause: 'sitemap', submitted, errors }`)
  when Search Console lists no sitemap or reports errors (from `seo_index_runs.sitemaps_json`; ticked off by the daily index check only, its
  "check now" answers 409 `engine_reads_it`). Fix wave 1 rules: the engine's reading (`by: 'index'`) is the newest time GOOGLE inspected a
  listed page with that cause (never our weekly re-fetch); pages with `fix_seen_at` newer than Google's reading are waiting for Google, and
  a step whose pages all are is done and never reopened by the older reading; each cause is read on its own, sorted by impressions, capped at
  200, and a capped read never concludes "done"; the reading has an 8 s deadline. The app's own check (at most 10 pages on the website's own
  host) counts a page fixed only on the exact positive signal for its cause (FIX_CONTRACT decision 3), trusts a sitemap's silence only when
  the whole tree was read (a failed, HTML, cut, compressed or off-host sitemap makes it partial), and treats a firewall, a challenge page, an
  off-site redirect, a robots.txt that is not a file, or a partial sitemap as "could not tell": nothing recorded, and a click answers 409
  `site_unsure`. A page that is already a `redirect:` step is left out of the list, and a cause whose pages all are has no step at all. One
  sitemap download per website per check round (30 min cache; a person's click reads it again). The daily tick reserves a third of its 60
  checks for indexing steps; the other kinds take the rest. Fix wave 2: a page with `fix_seen_at` set waits for Google whatever the order of
  `inspect_at` and `fix_seen_at`; each cause is read as its `site_fix` and `wait` rows only; the engine's reading that decided a step is kept
  on the row, so a late or failed index read never sends a step back to "to do"; a step with more pages than the 10 our check opens is
  never done by it ("the first 10 of N are fixed", 409 `site_partial` on a click); robots.txt we could not read makes the sitemap read
  partial; robots.txt or sitemaps that redirect to another host are not trusted. Fix wave 3: a step whose pages Google read again after a fix
  we saw and still sees with the problem (engine `fix_failed_at`) carries `googleStillSees` in its payload, stays to do (warning), and is
  never closed by the own check (a click that finds it fixed answers 409 `google_still_sees`, the daily check records nothing).
- Recommendations `ix:<action>:<cause>`: a site fix while its step is to do (not when an audit finding already asks for the same fix, matched on
  the finding's key: `findingAsksSameFix`), `ix:site_fix:sitemap`, `ix:ask_google` (the pages to ask Google about, with the guide
  `index-request-indexing`; never automated), links
  and duplicates with their counts, and pages Google read and left out with **Improve this page** (the Write-a-page form, `mode: 'keyword'`,
  prefilled with the page's address as `existingPageUrl`: the click is the approval, normal credits); none while `freeze`, none when the
  check is off.
- Settings: `indexWatch` (boolean) and `indexDailyCap` (20 to 1,200) in the website's monitor settings, sent to Site Admin `monitors` as
  `index_watch` / `index_daily_cap` (last in the body, only when set; empty in the engine = on, 300 a day).
- Callback stage `index_coverage` (DESIGN.md §5; `status: 'complete'` is read as a finished report): stored as a scheduled report, free
  (0 credits), deliverable (company delivery can choose it), `report.ready`, plus `alert.raised` (`source: 'index_coverage'`) when pages dropped
  out; it also refreshes the website's steps. Delivery follows the same rule as the weekly site report (FIX_CONTRACT decision 10). A run
  that could not check the website sends `summary.failed: true` and / or `summary.checked: false` with `summary.note`: the report then says
  "We could not check <domain> this time", shows the note (internal error text replaced) and labels any counts "(last check)"; the summary
  line says "could not check the website this time".
- Missed fires: the daily schedule is in `SCHEDULES` (`INDEX_COVERAGE_SCHEDULE`, 05:15) for the platform delivery report, counted from the
  first `seo_index_runs` row of any website (before that it is not measured). Only the schedule's own fires count (mode `trigger`), and the
  execution history is paged by n8n's cursor back to the oldest week shown (fix wave 2), so one execution per website a day no longer hides
  older fires. Deleting a website deletes its rows in `seo_index_pages`,
  `seo_index_runs`, `seo_update_impact` and (by the engine site id) `seo_index_history`; `seo_google_events` is global and stays (CR17-B: part of
  the one engine-history list every website delete runs).
- Rollback (X11): before reverting the API to a build without this feature, delete or skip the `site_tasks` rows with `kind = 'indexing'`
  (an older build reads an unknown kind as a redirect step).
- **Wave 2 (2026-10-30, `n8n/seo-agent/docs/indexing-2026-10-29/DESIGN_WAVE2.md` §3).** Engine columns read (all optional; an engine without
  them reads as before): `seo_index_pages.linked_by` (JSON list of up to 3 pages of the website that link to the page; '' none; 'unread' not
  read), `asked_google_at` (written by the APP, below), `google_read_after_ask_at`; `seo_monitors.index_sitemap_submit`;
  `seo_index_runs.sitemaps_json.permission` / `.submissions[{path, at, status, reason}]` / `.list|listed|sitemaps[{path, lastSubmitted,
  lastDownloaded}]`.
  - `IndexPage` adds `linkedBy`, `linkedRead`, `askedGoogleAt`, `googleReadAfterAskAt`, `utility` (a policy / utility page, `isUtilityPage`,
    the list of DESIGN_WAVE2 §2.4 in `INDEX_UTILITY_SEGMENTS`: never "Improve this page", never asked about, never a page to link from).
    Group causes add `linked_waiting` (the engine's `wait` on `unknown_to_google` / `discovered_not_crawled`: already linked, no step),
    `canonical_parent` (`canonical_elsewhere` with a title of its own, `canonicalOwnTitle`: part of the step `indexing:canonical_elsewhere`) and `utility` (left out
    on purpose). `IndexingData` adds `askedGoogle` (pages asked about in the last 45 days that left the engine's list, with what happened)
    and `sitemap` (`{ submitOn, access: 'full' | 'restricted' | 'unknown', permission, accessAt, submissions[{ path, at, status: 'ok' |
    'refused' | 'error', reason, listedAt, readAt }] }`). The canonical step's payload adds `ownTitle` (its pages with a title of their own: not in the sitemap, or
    the engine's note "This page tells Google it is a copy of"; the own check closes them only when the page names itself).
  - `POST …/data/indexing/asked-google` (member, 30 / 10 min per person) `{ url }` → `{ page }`: "I asked Google" (the client asked in
    Search Console themselves; nothing is sent to Google). Writes `asked_google_at` on that page's `seo_index_pages` row (n8n Data Table
    `rows/update`, filter `site_id` + `url`), audit `indexing.asked_google`. 404 for an address of another website or a page the check does
    not know, 409 `already_in_search`, 503 when the write fails (nothing saved). A second click within a day keeps the first time. The page
    then reads "Waiting for Google to read it again", "Google read it again on <day>" once the engine writes `google_read_after_ask_at`,
    or after 14 days "You asked Google on <day>; Google has not read it again yet. There is nothing more to do on your side for now."
  - Step kind `index_links`, key `indexing:links` (one per website): payload `{ pairs: [{ target, source, since }] (10 at most), total }`
    from the engine's `links` rows with a suggested page (never a utility page, never a page already linked). Its own check opens each
    page to add the link on (own host, the safe fetcher, 4 at a time) and looks for an `<a href>` to the target (`pageLinksTo`: resolved,
    host without www., no fragment, a query only when the target has one); done when every pair has its link, otherwise "N of M links
    found" (recorded). A page that does not answer records nothing (503); a firewall or an off-site redirect is 409 `site_unsure`. The
    engine's reading only closes it (no page left that needs a link, from a complete read made after the step was stored) or marks pairs
    listed after the last own check as not checked yet (to do, never "needed again"). It shares the indexing third of the daily tick.
    Recommendation `ix:links` (with `taskKey`); the count-based `ix:links:<cause>` items are no longer made.
  - Settings: `indexSitemapSubmit` (boolean, optional, no default) → Site Admin `monitors` `index_sitemap_submit`, sent last; empty in the
    engine = off. With it on and Google reporting Full access (`siteOwner` / `siteFullUser`) there is no `indexing:sitemap` step for a
    missing sitemap (errors in a submitted one stay the client's). The report counts the pages that need a link from `by_action.links`.
  - Rollback: an API from before wave 2 ignores `site_tasks` rows with `kind = 'index_links'` (an unknown kind reads and records nothing).
- **Wave 3** (2026-11-12, `n8n/seo-agent/docs/indexing-2026-10-29/DESIGN_WAVE3.md` §3). Engine columns read (all optional: a row without
  them reads as before): `seo_index_pages.priority`, `escalated_at`, `escalate_why` (comma list of `not_asked`, `asked_no_visit`,
  `weak_links`, `short_page`, `not_in_sitemap`, `sitemap_no_dates`), `type_override` (written by the APP, below), `robots_ok`, `link_depth`,
  `linked_n`, `indexnow_at`; `seo_index_runs.sitemaps_json.dates` = `{ urls, with_lastmod, distinct }`; the callback summary's `waiting`,
  `escalated`, `asked_waiting`, `read_after_ask_7d`, `indexnow_sent`, `do_first[{ url, why }]`, `sitemap_dates`.
  - `IndexPage` adds `priority`, `doFirst` (1 to 5), `escalatedAt`, `escalateWhy`, `typeOverride`, `typePending`, `robotsOk`, `linkDepth`,
    `linkedN`, `indexnowAt`, `inSitemapRead`. Pages are ordered by `priority` (rows without one by impressions, as before). An escalated page
    is in `IndexingData.escalated` (by priority, 50 at most) and in no group, and counts in `needYou`. The `linked_waiting` group carries
    `todo` (`{ total, matterMost, askToday, notFromHome, sitemapDates, text }`); group causes add `marked_utility` and `type_pending`.
    `IndexingData.sitemapDates` = the newest run's date counts with `missing` (the engine's rule). Job postings may now carry the engine's
    ask-Google mark (its last tier).
  - `POST …/data/indexing/page-type` (member, 30 / 10 min per person) `{ url, type: 'important' | 'utility' | '' }` → `{ page }`: the
    client's own mark ("This is an important page", "Fine to leave out", "Undo"). Writes ONLY `type_override` on that page's row (n8n Data
    Table `rows/update`, filter `site_id` + `url`, the same write as `asked-google`), audit `indexing.page_type` (`{ url, type, was }`). 400
    `bad_type`, 404 for an address of another website or a page the check does not know, 409 `already_in_search` for `utility` on a page in
    search, 503 when the write fails (nothing saved). The same mark twice writes nothing. The page shows the new state at once from the row
    itself: `utility` on a page not in search is left out on purpose (`marked_utility`, never asked about, ranked or escalated);
    `important` on a policy page the engine still leaves out, and an undone mark on a page the engine left out because of it, wait for the
    next daily check (`type_pending`); the engine files the page again on its next run.
  - Step `indexing:sitemap_dates` (kind `indexing`, one per website): raised when the newest run's `sitemaps_json.dates` has no usable dates
    (at least 5 addresses and under half dated, or 10 or more sharing one day); payload `{ cause: 'sitemap_dates', urls, withLastmod,
    distinct }`. Its own check reads the sitemap tree (`sitemapOf`, which now counts each address's `<lastmod>` once): done when at least 90%
    carry a date and (under 10 addresses, or more than one distinct day); no sitemap read is 503 / nothing daily; a tree read in part that
    looks done is 409 `site_unsure`. The engine's newer reading with usable dates closes it. Guide `index-sitemap-dates`, recommendation
    `ix:site_fix:sitemap_dates`.
  - Rollback: an API from before wave 3 reads `indexing:sitemap_dates` rows as unknown (`siteTaskKindOfKey` null: nothing read or recorded);
    the engine keeps `type_override` as written.

## Keyword intelligence: Competitors and Keyword research (KI, 2026-11-08; `shared/src/ki.ts`, `shared/src/ki-api.ts`, `server/src/services/kiData.ts`, `server/src/routes/ki.ts`, `n8n/seo-agent/docs/keyword-intel-2026-11-08/CONTRACTS.md`)

Per website, switched by `seo_monitors.ki_mode` (Off / Trial / On; only platform admins switch it). **Visible** = On, or Trial for a platform
admin, and the kill switch (`seo_cache ki:kill`, a read error = on) off. Every route needs a member of the company (viewer or above; client
portal roles get 403) and a verified website. Every data route answers **404** when the website is not visible, the same answer as an unknown
website. Reads: the engine's `seo_ki_competitors` / `seo_ki_keywords` / `seo_ki_gaps` / `seo_ki_runs`, filtered by the website's domain in the
request and again on the rows returned, mapped once and kept 60 seconds per website (emptied by a KI callback, a status change and the mode
switch); filters, sort and paging run on the server. Shapes: `shared/src/ki-api.ts` (camelCase views); full list in
`n8n/seo-agent/docs/keyword-intel-2026-11-08/fixes/A1_ROUTES.md`.

| Method | Path (under `/api/orgs/:orgId/sites/:siteId/ki`) | Who | Answer |
|---|---|---|---|
| GET | `` | viewer | `KiOverview` `{ mode, visible, killed? (platform admins, and everyone on an On website: the pages then say "paused"), canSwitch, canAct, maxCompetitors, credits: {competitors, research} (0 and 0 in Trial: our team's run is free for the company), lastRuns, summary, refresh?, changes? }`: one request per page view, `summary` (null when not visible) holds the hero's counts (`keywords.headsByVerdict` = topics by verdict). A non-admin reads Trial as `off`. A3 (2026-12-16), when visible: `refresh` `{ auto, nextAt }` (the monthly refresh below; `auto: false` = "Refresh is manual") and `changes` `{ research: KiResearchChanges \| null, competitors: KiCompetitorChanges \| null }` (`shared/src/ki-refresh.ts`): the latest two finished reports of each kind in the same market compared (new / gone topics, verdict changes, search volume moves of at least 30% and 20 searches a month, new / gone direct and close competitors; lists cut at 8, `counts` complete); null with only one reading. 240/min |
| GET | `/competitors?market&status&class` | viewer | `{ market, maxCompetitors, chosen, items: KiCompetitorView[] }` chosen first, then score; listings and platforms are rows with their `class`. 240/min |
| GET | `/competitors.csv` | viewer | CSV (streamed), every cell through `csvCell` (a leading `= + - @` is neutralised), basis + `fetched_at` columns. Header row in plain words (`KI_COMPETITOR_CSV_HEADERS`) in the stable machine order of `KI_COMPETITOR_CSV_COLUMNS` (new columns are only ever added at the end); values in the page's words. 30 / 10 min |
| PATCH | `/competitors/:compDomain` `{status: chosen\|watch\|dismissed\|not_competitor}` | member | `{ ok, compDomain, status, chosen, maxCompetitors }` through Site Admin `ki_competitor` (status_by user, never changed by a run; CR17-F: `not_competitor` is stored as `dismissed` in the KI set, and seo_monitors `competitors` / `not_competitors` follow); **409 `ki_max_competitors`** when THE one competitor list (below) would pass `ki_max_competitors` (default 5); 404 a domain not in the KI set. `chosen` = the one list's size after the change. Audited `site.ki_competitor`. 60 / 10 min |
| GET | `/keywords?stage&verdict&source&cluster&min_volume&brand&gap_type&q&striking&heads&questions&market&sort&page&page_size&include=serp` | viewer | `{ market, total, page, pageSize, pages, sort, items: KiKeywordView[], facets }`; `gap_type` = `missing\|untapped\|weak\|striking\|strong`, matched on the website's current gap rows (so `total` is exact); `striking=1` = the quick wins (the engine's striking flag on a search that fits); `gateReason` is always plain words (from the code in `gate_reason`; `gate_detail` never leaves the server); only current rows (`KI_ROW_CURRENT`: the newest keyword-research run with status ok / partial); sort `score\|volume\|keyword\|position\|demand\|kd\|fetched` (`-` = descending, default `-score`, empty values last); `page_size` default 50, at most 200; unknown filter values ignored; CR17-F: `service=<name>` (or `_none`: the searches of none of the client's services) and, per item, `service` (null = none), plus `byService: [{service, count}]` over the market's rows. 240/min |
| GET | `/keywords.csv` (same filters, every page) | viewer | CSV, streamed in chunks of 500 rows; plain-word headers (`KI_KEYWORD_CSV_HEADERS`) in the stable order of `KI_KEYWORD_CSV_COLUMNS`. 30 / 10 min |
| GET | `/gaps?type&status&market&page&page_size` | viewer | `{ market, total, page, pageSize, pages, items: KiGapView[], byType, byStatus }`. 240/min |
| GET | `/gaps.csv` | viewer | CSV; plain-word headers (`KI_GAP_CSV_HEADERS`) in the stable order of `KI_GAP_CSV_COLUMNS`; `How we know` per kind of gap. 30 / 10 min |
| PATCH | `/gaps/:gapId` `{status: open\|started\|dismissed\|done}` | member | `{ ok, gapId, status }` through Site Admin `ki_gap`; 404 unknown gap. Audited `site.ki_gap` |
| POST | `/questions/approve` `{keys: kw_key[] (1-30)}` | admin (as the AI panel) | `{ added: [{kwKey, question}], skipped: [{kwKey, reason}], panelSize, ownOnPanel }`: buyer questions join the AI question panel as the owner's own (Site Admin `ai_prompts` add), no paid run; only as many as the panel has room for (its size minus the owner's own questions), the rest `panel_full`; `not_found`, `gated`, `not_a_question`, `already_on_panel`, `duplicate`. Audited `site.ki_questions_approved`. 30 / 10 min |
| POST | `/plan/:actionId/start` | member | **501** `{ error, code: 'not_available_yet' }` until the plan feeds the Pipeline (W2). The pages do not call it: each step links to the existing tool or page with the search filled in (`web/src/lib/ki.ts` `kiActionLink`) |
| PATCH | `/mode` `{mode: off\|trial\|on}` | platform admin only (member of the company or not; 403 otherwise) | `{ ok, mode }`: Site Admin `monitors` `{ki_mode}` only, then read back from the engine (502 when it did not keep it). Audited `site.ki_mode`. 20 / 10 min |

- **The one competitor list (CR17-F, 2026-11-17)**: `PATCH /api/orgs/:orgId/sites/:siteId/competitors/:compDomain` `{status: chosen|not_competitor|watch}`
  (member, client portal roles 403, verified website; **not** gated by keyword intelligence: it works On, Trial or Off, and for a domain the KI
  set does not hold). Answers `{ ok, compDomain, status, chosen, maxCompetitors }`, through the same Site Admin `ki_competitor` call: the KI row
  takes the status when there is one (the market sent only then; `not_competitor` is stored as `dismissed`, status_by user); a domain outside
  the KI set gets its own seo_ki_competitors row with market '' (shown in every market). THE list every page and monitor
  reads = seo_monitors `competitors` + the KI rows `chosen` - the KI rows `dismissed` by the person (`competitorList` in
  `shared/src/competitor-roles.ts`); **409 `ki_max_competitors`** when it would pass `ki_max_competitors` (default 5); 400 a bad address or
  the website's own domain. Audited `site.ki_competitor`; 60 / 10 min. Used by "Not a competitor" on AI visibility and Rankings. Site settings
  (`GET .../data/settings`) shows that list as `monitors.competitors` (`monitors.declaredCompetitors` = its own list);
  saving it there (Site Admin `monitors`, up to 5) sets a KI-chosen domain the person removed to `watch` and chooses again a domain typed in
  that was marked not a competitor.
- **Runs**: `POST /api/orgs/:orgId/runs` with `mode: 'competitors'` or `'keyword_research'` (403 `ki_not_available` unless On, or Trial for a
  platform admin; 409 `ki_mode_unknown` when the engine cannot be read; 409 `ki_paused` while the kill switch is on, before anything is
  locked). A **Trial** run (the website's switch is Trial, so only a platform admin can start it) is quoted and charged **0 credits** to the
  company, like the free setup research (the platform's daily ceiling still applies), and is marked `input.kiTrial`. Quoted from the one cost table (`competitors` ~$0.35,
  `keyword_research` ~$0.90 of provider cost, in credits: `credits` above is the same quote), never charged above it; a repeat inside the
  engine's reuse window is quoted the same and charged what the run ledger settles (0 when everything was reused). A refused or failed
  answer ends the run failed and nothing is charged.
- **Monthly refresh (A3, 2026-12-16; `server/src/services/kiRefresh.ts`, `shared/src/ki-refresh.ts`; DESIGN.md §5 decision K2)**: platform
  switch **`KI_AUTO_REFRESH`** (default **off**: the owner prices it first; off = nothing starts and the pages say "Refresh is manual"). On:
  every hour, for each verified, tracked, unpaused website of an enabled company whose engine row is On with `ki_refresh` on (empty = yes),
  `competitors` then `keyword_research` start a month (30 days) after each one's last finished run, through `createRun` on the owner's behalf
  with `startedBy: 'auto'` (title "Monthly refresh: ..."; the KI switch and kill switch, credits, budgets, warnings and the run watcher
  apply; charged at the run's quote as automatic work). Never two KI runs at once for a website; a KI run that failed in the last 24 hours
  holds the next start; at most 2 automatic tries of each kind in 30 days; a start refused before a run existed (no credits, a limit, a
  warning, a missing country) holds that website for 24 hours (per server). While it runs the website's credit forecast has the row
  `ki_refresh` "Monthly research refresh" (one run of each kind a month; `shared/src/autopilot.ts`, measured like the other rows).
- **Callbacks** `ki_competitors_started` / `ki_research_started` (interim), then `ki_competitors` / `ki_research` (CONTRACTS.md §4): stored
  as reports; `summary` = `status`, `partial` + `missing` (the sections it could not read), `reason` (refused / failed), `trial`, `market` and
  the counts. `partial` counts as a finished report. **Trial (FX-A)**: every report of a Trial run (the KI answer, and any other callback
  of that run, such as a refusal at the door) is stored with `summary.trial = true`. One check (`server/src/services/ki.ts`: `kiRunVisible`,
  `kiReportVisible`, SQL `NOT_KI_TRIAL_RUN` / `NOT_KI_TRIAL_REPORT`, applied before any limit) keeps the run and its reports for platform
  admins only in: the runs list and run detail, the reports list and report, the Overview's latest reports, the Pipeline and Needs you, the
  report delivery (never sent, never held in a digest, no row in the delivery log, also when sent by hand), webhook / Slack / Teams events
  (also `run.failed`), share links, the company's month spend and the Credits page's usage rows, API v1 / MCP runs and reports (never, also
  for a platform admin's key) and the warehouse exports.
- **Recommendations / Needs you** (On websites only): `ki:competitors` "Choose your competitors" (no choice by a person yet) and
  `ki:quick-wins` "N searches just off page one" (the same count as the page's section: the engine's striking flag, `KI_STRIKING`); Needs-you kind `ki`. Guide ids `ki-choose-competitors`, `ki-read-keyword-research`, `ki-verdicts`.
- **API v1 / MCP**: `get_table` and `GET /api/v1/websites/:websiteId/tables/:table` also take `ki_competitors`, `ki_keywords`, `ki_gaps`,
  `ki_runs` (read-only) for a website where KI is **On**; any other website answers as an unknown table. Not part of the scheduled
  warehouse exports. FX-A: each table has a column allow-list (`KI_V1_COLUMNS` in `server/src/services/kiData.ts`, the engine's order):
  no `gate_detail` (the engine's sentence; `gate_words` carries the plain words beside the `gate_reason` code), no provider cost
  (`cost_dfs_usd`, `cost_claude_usd`) and no `config_json` on `ki_runs`; `volume_source` in customer words. `ki_keywords` and `ki_gaps`
  return current rows only (the pages' rule, `KI_ROW_CURRENT`: the newest keyword-research run with status ok / partial).
- **Website delete** removes the website's KI rows (the engine's Site Admin delete, and `clearKiInEngine` table by table).

## Rank protection: decisions, keyword states, Look after, page snapshots (A2, 2026-12-15; `shared/src/rank-decisions.ts`, `shared/src/rank-state.ts`, `server/src/services/rankProtect.ts`, `server/src/routes/rankProtect.ts`, `n8n/seo-agent/docs/rank-protect-2026-12-15/CONTRACTS.md` C7, C9, C10, C11)

Per website, switched by its `seo_rank_protect` `_site` row (`off` / `shadow` / `on`; only platform admins switch it, through Site Admin
`rank_protect`). The engine's Site Tracker writes `seo_keyword_state`; the app writes only `seo_rank_decisions` (key `<state key>|<episode>`)
and, through Site Admin, the switch rows. Off and shadow change nothing a client sees: no cards, no suppression, no `fell`, no webhook.

| Method | Path (under `/api/orgs/:orgId/sites/:siteId`) | Who | Answer |
|---|---|---|---|
| PATCH | `/rank/mode` `{ mode: 'off'\|'shadow'\|'on', readCap?: 0-100 }` | platform admin (any company) | `{ ok, mode, cancelled? }` read back from the engine (502 `admin_failed` when it did not keep it); any mode but `on` cancels every planned Look-after refresh of the website at once (`cancelled`: how many, absent when none; claim `cancelled`, reason `rank_protect_off`). Audited `site.rank_mode`. 20 / 10 min |
| PATCH | `/ladders/:ladderId/look-after` `{ on, cap?: 0-4 }` | admin / owner | `{ ladderId, on, cap, since, cancelled? }`; switching it off, or to cap 0, cancels the ladder's planned refresh at once (claim `cancelled`, reason `look_after_off` / `look_after_cap`) and opens the fall's card. 409 `rank_protect_off` (not on), 409 `not_earned` (switching on before the main keyword held a top-10 place: engine `earned` and baseline 10 or better), 404 unknown ladder, 503 `ladders_unread`. Audited `site.rank_look_after` |
| POST | `/rank/decision` `{ state_key, episode, choice: leave\|refresh\|replan\|stop\|snooze\|remind, until?, acknowledge? }` | member | `{ decision: { key, choice, until, at, requestId, credits } \| null, run?: { id, status, quotedCredits, replayed, snapshotStored, decisionSaved }, replan?: { ladderId, page, keyword } \| null }`. 409 `rank_protect_off`, 503 `states_unread`, 503 `decisions_unread` (the decisions could not be read: nothing is decided on a guess), 404 unknown search or a row that cannot be decided (not earned, not a confirmed fall, D0; a `watch` row only with a page problem D1 / D1b / D2), 409 `episode_changed` (the row's current episode is another), 409 `choice_not_offered` (not in the row's stored `choices_json`; a stored empty list or null means nothing is offered; only a row with no such column at all asks the kit's RST.choices; `fix` is a site task, never a decision here), 409 `already_refreshed` (a refresh of this fall is starting, started or already stored; a refresh whose run FAILED does not count: the choices are open again), 409 `refresh_planned` (Look after planned a refresh of this fall: skip it first), 409 `refresh_waits` (the engine's refresh choice carries `blocked: settle\|update` and `until`), 400 `bad_until` (remind beyond 60 days). `refresh`: credits checked first (402 `credits`, nothing stored), a claim row in `rank_refreshes` taken under a per-fall lock (one live refresh per fall: two people choosing at once get one run and one 409), the run's warnings answered (`acknowledge`, like any run) BEFORE the live page is snapshotted (`page_versions`), then the existing page run (`mode: keyword` with `existingPageUrl`, idempotency key per claim, so a retry after a failed run starts a new run); a refused start removes the snapshot and frees the claim. `snapshotStored` is false when the page could not be read (no copy kept; the screens then claim none). `decisionSaved` false: the run started but the decision row was not written yet; the claim repairs it on the next read. `snooze` = 14 days; `remind` = `until` (a bare `yyyy-mm-dd` is 09:00 UTC that day; a time is kept), else the end of the running update (the engine's remind choice `until` first), else 14 days. `snooze` / `remind` are no answer for the hold: the ladder keeps waiting until another choice. `replan` stores NOTHING: it answers the ladder to plan again (null for no ladder or a ladder that cannot be planned again, won or archived: start a new ladder for the search); the decision is stored by the re-plan route once its run started (below). Other choices set aside a planned Look-after refresh of the fall (reason `client_decided`). Audited `site.rank_decision` |
| POST | `/ladders/:ladderId/replan` `{ rankDecision?: { state_key, episode }, acknowledge? }` | admin / owner | The ladder re-plan (unchanged; 409 `ladder_won` / `ladder_archived`). With `rankDecision` the decision `replan` of that fall is stored (`request_id` = the re-plan run's) once the run was accepted, also when an open re-plan run is answered again; a stale episode stores nothing |
| POST | `/rank/planned/:id/skip` | member | Skips a refresh Look after planned before it starts: `{ ok: true }`; the fall's card can open again. 404 unknown, 409 `not_planned` (already started or no longer planned). Audited `site.rank_look_after_skip` |
| GET | `/rank/page-versions?url=` | member | `{ versions: [{ id, url, fetchedAt, title, stored, requestId }] }`: the website's stored page copies taken before each refresh, newest first (at most 100), optionally of one page |
| GET | `/rank/page-versions/:id` | member | The stored HTML of that copy as a download (`text/html`, `content-disposition: attachment; filename="<domain>-<path>-<date>.html"`, `nosniff`, `content-security-policy: sandbox; default-src 'none'`); 404 `no_copy` when the page could not be read then |
| GET | `/data/rank-states` | viewer (on); platform admin (shadow) | `{ mode, killed, unread, states: RankStateView[], refreshCredits, lookAfter: [{ ladderId, on, cap, since, paused, now, planned: { id, dueAt, keyword, url } \| null, last: { status: skipped\|dropped\|not_started\|cancelled, reason, at } \| null }] }`. A non-admin reads shadow as `{ mode: 'off', states: [] }` and `killed` as false. `RankStateView` (camelCase): key, keyword, ladderId, rung, state, stateSince, holdReason, episode, earned, baseline, sitePosition, targetUrl / holderUrl / siteUrl, google { position, impressions, days, prevPosition, prevImpressions }, diagnosis, diagnosisSure, cause { publishedAt, updateStart, updateEnd, firstBadAt, updateRolling, updateEnded } (the last two the engine's own word on a D5 update, `reason_args.rolling` / `ended`, null on older rows), baselineSrc (`tracker` / `gsc` / ''), choices, suggested, refreshWait, lookAfterWhy, incident, tier, outcome, events, basis, howWeKnow, decision { choice, until, by: client\|look_after, at, requestId, credits } \| null, needsDecision (a card the job opened, unanswered, no planned refresh), waitUntil (snooze / remind running), refreshFailed { at, requestId } \| null, planned { id, dueAt } \| null, snapshot { id, at } \| null (the stored copy of the fall's refresh), googleThin (fix-app3, REVIEW_SEO M8: Google shows the search too rarely in its market for Look after to act on it by itself: the engine's `google_thin`, else `basis_json.g_thin`, else under 4 impressions or 3 days; the ladder's Look-after panel and the card then say Look after does not act). On a slipping / lost row `howWeKnow` says the fall is confirmed by our checks when Google's figure is thin, never that it is not confirmed. For a reader who is not a platform admin: `tier` null, `basis` {}, `incident` only its date, `events` only at / kind / from / to / why / choice / outcome and `by` as client / look_after |

Elsewhere: the ladder detail (`GET .../data/ladders/:ladderId`) carries `rank_states` (on only, the same views and the same card gate); a
ladder whose main keyword is in a confirmed fall (slipping / lost) shows status `fell` before `won` (display only; its pages wait while the
fall is unanswered, also while a snooze / remind runs, and its status then says until when; a `fell` ladder can be re-planned; a won ladder
does not list rung writes or next steps while its head fell). One card gate for every screen (Needs you, Rankings, the ladder page): only cards
the job opened (`rank_fall_notices`), at most 3 opened in a rolling 6-day window per website (so the weekly job always has room), most
impressions lost first, one per search per episode, one per site-wide incident, none while the kill switch is on or the decisions cannot be
read, plus "Look after is paused" for a ladder that paused itself. A Needs-you card of a ladder with Look after on says what Look after may do
instead of "nothing is rewritten". Cards open in the job after the weekly site report callback (`site_tracker`), which first runs Look after,
then opens the cards and sends the webhook `rank.decision_needed` once per card. The weekly delivery adds a "Needs your decision" block.
Look after (C7.2 / C7.3): within the kit's RST.lookAfterMay (D7 sure, Google not thin, large lasting fall, `look_after_cap` a month (default
1), 2 a page in 6 months, pause after 2 refreshes that did not bring the page back) and the app's own checks (kill switch, decisions readable,
the engine's refresh `blocked: settle\|update` and its Look-after flag, no incident or other hold, our own publish of the page in the last 60
days = settle, a change by someone else seen by Page Watch since our last publish = `client_edit`, content log or Page Watch unreadable =
`unread`), it PLANS a refresh: a `rank_refreshes` row `planned` due 48 hours later, shown on the ladder, on Rankings and in the Pipeline's Coming up (with its start time in the website's time zone, read from
`/data/rank-states` `lookAfter[].planned`; rank protection on only) with "Skip it". A job
every 15 minutes starts each due plan if the verdict still says act (then autopilot billing, decision `by: look_after`), else marks it
`dropped` with the reason, or `not_started` with why the start failed (`credits`, `confirm_needed`, ...); nothing is ever started without the
48-hour notice. Switching Look after off (or to 0 a month), its pause, or rank protection off marks a planned claim `cancelled` at once
(fix-app3, REVIEW_VERIFY L-3), so it leaves every screen. The decision lock (an advisory transaction lock) runs its claim check and claim
update on its own connection (L-6). The Pipeline payload carries `rankProtectOn` (the switch it already read); Coming up reads
`/data/rank-states` only when it is true (L-4). A refresh run that fails marks its claim `failed`, removes its decision row and opens the choices again ("The refresh did not
finish"). Table `rank_refreshes` (migration 0031: one live claim per website, search and episode by a partial unique index; deleted with the
website). Recommendations hold `rank:drop`, `search:drop`, `search:striking` and the rank tracker's next steps (`rank:next:<ladder>`) for a held
search, page or undecided fallen ladder. Kill switch `seo_cache rp:kill` (unreadable = killed): no new card, no Look after. Snapshots
(`page_versions`: title, h1, meta description, main text, html up to 1 MB, the state row's Google figures) are deleted with the company or
website and after 12 months (daily job).
Update holds (fix-app4): each view carries `update` (Google's announcements read when the view is built: `{ title, start, end, status:
rolling|ended|announced, untilActions, untilVerdicts }`, null when no update holds, absent when it could not be read); a hold or a refresh that
waits for an update says "rolling out" only while it runs, and after its end date that rankings are settling, with the day we look again
(`rankUpdateHoldWords` / `rankUpdateWaitWords`; the 409 `refresh_waits` says the same). `cause.depth` is D7's reading depth (20 = `sure`, 10 =
`likely`, the card says which). The Site Tracker callback's `rank_protect: { changed, open_decisions, incident }` (on only) counts changes a
client can see; the app does not read it (its cards, notices, webhook and delivery read the keyword states themselves, on only), so a shadow
week, which changes nothing visible, changes nothing here either.

## Clicks to win: titles that earn too few clicks (2026-12-27; `shared/src/click-rate.ts`, `shared/src/click-rate-api.ts`, `server/src/routes/clickRate.ts`, `docs/CLICK_RATE.md`)

Verified sites. Per website `sites.click_rate_mode`: `off` (default: nothing is read, stored or shown), `shadow` (the weekly reading runs, only
our team sees it) or `on`. Base `/api/orgs/:orgId/sites/:siteId`. A page or change of another website, and every POST while the website is not
`on`, is 404.

| Route | Role | Body | Answer |
|---|---|---|---|
| `PATCH /clicks/mode` | platform admin (others 404) | `{mode}` | `{mode}`; audit `site.click_rate_mode` |
| `GET /data/clicks` | viewer | | `ClicksAnswer`: exactly `{mode: 'off'}` while off, or in shadow for anyone but a platform admin; else `ClicksData` |
| `POST /clicks/pages/:pageId/options` | admin | | `ClickPage` with `change.status: 'writing'`; costs `optionsCredits` |
| `POST /clicks/changes/:id/approve` | admin | `{title, description, h1}` | `SnippetChangeView`, `approved` |
| `POST /clicks/changes/:id/check` | member | | reads the live page now; `live` when the text is there |
| `POST /clicks/changes/:id/dismiss` | admin | | `dismissed` |
| `POST /clicks/changes/:id/restore` | admin | | a NEW change, `proposed`, whose one option is the earlier text; it needs an approval like any other |

- **`ClicksData`**: `empty` says why there is no reading (`not_connected`, `expired`, `first_reading`, `no_data`); `stale` = the last reading
  failed and an older one is shown. `null` always means "not known", never 0. `usualClicks` and `clicksToWin` are modelled. `notWinnable` counts
  times shown, never lost clicks. A page with an open change is always in `pages`. `together` appears from two clean finished changes.
- **`clickStage(page)`** (shared) is the one count: `options`, `approve`, `publish` or null. The tab, Recommendations (`click:<urlKey>`, one card
  per page; `search:ctr:*` and the site report's `ctr` action are left out while on), Needs you (`click_approve`, `click_publish`; the second
  carries `guideVars {pageUrl, newTitle, newDescription}`) and the weekly digest all use it. Links open `search?tab=clicks`.
- **`change.check`** (status `proposed`, owner and admin only): the stored page text, facts, brand names and other titles that the approval is
  checked against, so an editor can say the same as the server. Else null.
- **Live means seen.** An approval changes nothing on the website. Only a read of the page sets `live`; the page is read once a day and on
  `check`. `lastCheck.missing` names approved parts not there yet. The result compares 28 days after Google read the page with the same days
  before, once extended to 56 for a page with few clicks, against the website's unchanged pages; it is stored once.
- **Credits**: only the options run costs (quote under the company lock, never above the quote; a failure, a timeout, an interrupted run and
  "no safe option" are free).

Errors: options `409 options_running`, `change_open`, `not_a_title_problem`, `page_on_hold`, `402` with `creditsNeeded`; approve
`400 snippet_refused` (`fields`, `issues`), `409 page_changed` (`before`, `now`: the page no longer has the text the options were written for),
`page_unread`, `already_decided`, `page_on_hold`; check `nothing_to_check`; dismiss `already_live`, `options_running`, `already_decided`; restore
`nothing_to_restore`, `change_open`, `page_on_hold`, `page_unread`, `already_decided`. Check and dismiss are never refused because of a hold.

Settings: `CLICK_RATE_JOBS` (default on; the weekly reading, the daily page checks and the results, for websites that are not off),
`N8N_SNIPPET_PATH` (default `/webhook/seo-snippet`).

## Page review: questions, business details, the editor, the final version, approval (H3, 2026-10-28; `shared/src/page-review.ts`, `server/src/services/pageReview.ts`)
For a written page (a `content` report that carries the page; anything else is 404, as is another company's report). Every write answers the
whole `PageReviewView` (`delivery` with the plain-words headline and the grade of the delivered page, the ranked `questions` with `stored` = the
website already has that fact, `answers`, `delivered`, `clientVersion`, `finalize` with its `quote` and `needed` / `reason`, `approval`, `publish`,
`stage`, `isFinal`, `finalOf`, and `people`: every user id the view carries (`approval.approvedBy`, `clientVersion.savedBy`, each answer's and
stored fact's `by`) mapped to the person's name, else e-mail, else "a team member"; screens print names through `personLabel`, never an id). A final version is a new report with `finalized_from` = the delivered report; both share one review row
(table `page_reviews`, migration 0023). Answers on a final version are kept under `<final report id>/<question id>`.
- `GET /api/orgs/:orgId/reports/:reportId/review` (viewer) → `PageReviewView`. A finalize run with no answer after 15 minutes is failed here (not charged).
- `PUT …/review/answers` (member, 60/min) `{ answers: [{ questionId, decision: 'yes'|'edit'|'remove'|'general'|'answer'|'skip', text? }] }`. Each
  answer is checked with `answerProblem` (400 `validation`, per question, when none could be saved). Every answer but `skip` is also stored as a
  business fact of the website (`sites.fact_answers[fact_key]`, `factOf`), and a tracked verified website gets them at once through Site Admin
  `facts` (`{ action: 'facts', domain, site_id, business_facts, fact_answers: { key: { decision, text } } }`; a failure is logged, the save stands).
  Audited `page.answered`.
- `POST …/review/accept-prefilled` (member) — every open question with a suggestion answered with it (`prefilledAnswer`: a claim kept, a text
  question answered with the suggestion); 400 when none has one.
- `PUT …/review/version` (member, 2 MB) `{ markdown }` — the client's own version: sanitised (`sanitizeMarkdown`: no raw HTML, scripts or unsafe
  link targets), saved with who / when, then checked for free by the engine's Publish Check (`clientVersion.check`, `ran: false` with a note when
  it could not run). Audited `page.edited`. `DELETE …/review/version` goes back to the delivered version (`page.edit_reverted`).
- `POST …/review/finalize` (member, 6/min) `{}` — the final version. 409 `finalize_not_needed` when no answer that changes the page and no client
  version is newer than the last final version, 409 `finalize_running` while one is being made, 402 / 429 like any run (credits, budget, platform
  capacity). Creates a run `mode: 'finalize'` (quoted from the `finalize` row of the cost table), answers at once with `finalize.status: 'running'`,
  then calls the engine (`POST N8N_FINALIZE_PATH`, default `/webhook/seo-page-finalize`, body `FinalizeBody`, 5-minute timeout). On its 200 answer
  the final version is stored as a new `content` report (`finalReportPayload`: the page package with the final Markdown, its safe HTML, the
  engine's status, grade and remaining questions, its own cost in `run_ledger`), the run completes with the engine's cost (charged up to the
  quote by the cost sync) and the client version is cleared (it is part of the final version). Any other answer fails the run (not charged).
  W0-B (2026-10-29, page-quality PLAN Fix 2): `FinalizeBody.page_run` is the page-run context of the ORIGINAL report (`pageRunOf`, never the
  final version being improved): the gating fields `qa_blocking`, `duplicate_targets`, `verdict`, `score`, `score_withheld`, `page_type`,
  `verdict_acknowledged`, `copied_passages`, `length_points` and `missing` (gating fields the stored report lacks; reports from before the
  blocking list are read from their gate and originality check), plus the grading fields of the callback's `page_run` (`length_band`,
  `coverage_target`, `terms`, `facts`, `sources_cited`, `style_guide`, `site_urls`, `serp_shapes`, `regulatory_facts`). The engine keeps every
  page-run blocker it cannot measure again open (a duplicate page until the client decides, copied passages until they are gone), never calls a
  page ready without the blocking fields, and lists a missing grading field as advice "Not checked". The final version stores the context as
  `page_run_context` (a second finalize sends the same one) and the engine's `decision` as `finalize_decision`; an `update` decision sets
  `meta.target_url` / `suggested_url` / `slug` to the page it replaces. `FinalizeBody.duplicate_decision` `{ choice: 'differs', reason }` is
  the client's saved reason (below).
- `PUT …/review/decision` (member, 30/min) `{ choice: 'differs' | null, reason? }` (W0-B, owner decision D2) — "this website already has a page
  for the same search": the client's reason (20 to 600 characters, `duplicateReasonProblem`) for publishing this page beside that one, kept once
  for the whole review (in `page_reviews.answers` under `@duplicate_page`, never shown as an answer) and sent with the next final version, which
  then shows it and keeps the grade's limit for fit; `null` takes it back. 400 when the delivered page has no open duplicate-page blocker, 409
  `approved` once the page is approved. Audited `page.duplicate_decision`. `PageReviewView.duplicate` is `{ pages, decision, rewrite }` while that
  blocker is open (`rewrite`: the Write a page form's values for a page run that rewrites the existing page at its own address, quoted and
  charged as a page), else `null`.
- `POST …/review/approve` (member) `{ versionReportId? }` — records who approved which version (default: the final version when there is one,
  else the delivered page) and audits `page.approved`. 409 `not_ready` for a page that is not ready (its first blocking reason) or that the CMS
  rule refuses. Publishing then goes through the CMS routes above or "I published it" on the approved report, unchanged.
- `GET /api/orgs/:orgId/sites/:siteId/facts` (viewer) → `{ facts: FactAnswers }` (Website settings > Business details).
- `PUT /api/orgs/:orgId/sites/:siteId/facts/:factKey` (member) `{ decision: 'yes'|'edit'|'answer'|'remove'|'general', text? }` → `{ facts }`;
  `DELETE …/facts/:factKey` → `{ facts }` (404 when not stored). Synced to the engine as above; audited `facts.changed`.
- Every page run the app starts carries the stored facts after `business` and `business_facts`: `business_facts_kv` (key → text) and
  `stored_fact_keys` (every decided key: the engine never asks them again), and, for a page with an existing address, `existing_page_ours` (true when
  that address is a published page of the engine's content log).
- Pipeline: a `questions` Needs-you item per written page with open questions (not approved or published, the newest page of a keyword, at most 5,
  most impactful first), action `{ label: 'Answer them', reportId }`. Content board: each `ContentItem` of a page with a report carries `review:
  PageReviewSummary` (`stage`, `label`, `questions`, `answered`, `grade`).
- Live page grade (client reports 2026-11-11, `shared/src/live-grade.ts`, `server/src/services/liveGrade.ts`): `grade` above is of the version
  we delivered; for a live page the summary also carries `liveGrade: PageLiveGradeView | null` (`score`, `status`, `label`, `blocking` (code,
  text), `advisoryCount`, `url`, `publishedReportId` = the publish check it belongs to, `checkedAt`, `attemptedAt`, `readFailed` { at,
  publishedReportId, error } when the newest attempt could not read the live page; the previous grade is kept beside it) and `liveGradePending:
  true` while a publish check is newer than the last grade. A server job (every 10 minutes and shortly after a `published` callback, at most 3
  pages a run for the platform; `LIVE_GRADE_JOBS=false` stops it) grades each live page (content log `published`) whose newest publish check
  opened the page and recorded it: it posts the Page Finalize webhook the finalize body of the page's newest version (final version, else the
  delivered page) with no answers plus `grade_only: true` and `grade_live: { url, h1, title }` (the check's address and the main heading and
  title it read, decoded), and stores the answer on `page_reviews.live_grade` / `live_graded_at` only when it says `grade_only: true` and
  `live_read.ok: true`; a 400 whose error starts `grade_live:` is a failed read. Free: no credits, no run row, no report, no e-mail.

## Agencies and the client portal (G5, `app/docs/WHITE_LABEL.md`, `shared/src/agency.ts`)
A **client workspace** is an ordinary company with `kind: 'client'` and its agency as parent; every route of a company works on it.
Roles there come from the agency (owners / admins: every client; members / viewers: clients they were assigned to) and from the
client's own people (`client_approver`, `client_viewer`, ranked **below** viewer, so every route that asks for viewer or more answers
them 403). `GET /api/orgs/:orgId` answers `kind`, `agency` (`{ name }`, plus `id` for agency staff), `brand` (`PortalBrand` when
white-label is on, else null), `clientApproval`; `monthlyBudgetUsd` is 0 for everyone but a platform admin. `GET /api/me` lists client workspaces
only to their client people (staff reach them through the agency) and, on a portal host, only that agency and its clients.
- `POST /api/orgs/:orgId/agency` (owner) → `Org` with `kind: 'agency'`. Audited `agency.enabled`.
- `GET /api/orgs/:orgId/clients` (agency staff) → `{ clients: AgencyClient[] }` (assigned ones only for members / viewers).
- `POST /api/orgs/:orgId/clients` (agency admin, 30/h) `{ name, website? }` → the client workspace (`Org`); no dollar budget is asked
  (the workspace is limited by its credits; the row keeps the platform's default guard). `AgencyClient` carries `creditBalance` and
  `creditsUsedThisMonth` (no `monthlyBudgetUsd` / `spentUsd`). Audited `agency.client_created` with no budget. Deleting one is `DELETE /api/orgs/:clientId` by the **agency's owner**; an agency with clients answers 409
  `agency_has_clients`.
- `GET /api/orgs/:orgId/clients/:clientId/staff` (agency admin) → `{ staff: StaffAccess[] }`; `PUT …/staff/:userId` `{ role: 'admin' |
  'member' | 'viewer' | null }` assigns / removes an agency member (owners and admins reach every client already: 400). Leaving the agency
  removes the person's assignments; a SCIM-deactivated agency membership switches every client off (403 `membership_deactivated`).
- `GET /api/orgs/:orgId/agency/overview` (agency staff) → `{ rows: AgencyOverviewRow[], generatedAt }`: per client website the latest
  health score, rank gains / drops, clicks change, AI visibility, alerts of the last 14 days, approvals waiting, the client workspace's
  credits used this month (`creditsUsedMonth`) and its balance (`creditBalance`) — from the app's own database (no engine call).
  `GET …/agency/overview.csv` (agency admin, 20/min): the same rows, formula-safe (columns `credits_used_month`, `credit_balance`
  replace `spent_usd_month`, `budget_usd_month`), audited `agency.overview_exported`.
- Invitations into a client workspace accept only `client_viewer` / `client_approver`; client roles anywhere else answer 400
  (`inviteRoleProblem`). A white-label client's invitation link and e-mail use the agency's portal host and sender.
- `GET /api/orgs/:orgId/branding` (admin of an agency or client workspace) → `BrandingResponse` (`branding`, the computed `contrast`
  report, the agency's brand for a client). `PUT` — agency: `brandingSchema` (`whiteLabel`, `productName`, `logoUrl`, `logoDarkUrl` —
  https on a public dotted host —, `accent` `#rrggbb`, `supportEmail`, `footerText`, `poweredBy`); client: `clientBrandingSchema`
  (name, logos, accent overrides). Audited `branding.updated` in the agency.
- `PUT /api/orgs/:orgId/client-settings` (admin of a client workspace) `{ clientApproval }`.
- `GET /api/orgs/:orgId/portal/mail` (agency admin) → `PortalMailView`; `PUT` `{ senderName, replyTo, fromMailboxId, dkimSelector }` — a
  `fromMailboxId` (one of the agency's own mailboxes) is accepted only when its domain's SPF passes and a DKIM key is found (400
  `from_not_verified`); `POST …/portal/mail/check` re-runs the check.
- `GET /api/orgs/:orgId/portal/domains` (agency admin) → `{ domains: PortalDomainView[], cnameTarget }`. `POST` `{ host }` (agency admin,
  step-up, 10/h) claims a host with a **new** token (400 for the platform's own hosts and private names; 409 `host_in_use` when another
  company holds it; at most 3). `POST …/:id/verify` checks `TXT _portal-verification.<host>` = `portal-verification=<token>` and the CNAME
  to `PORTAL_CNAME_TARGET` → `{ domain, check }`. `DELETE …/:id` (agency owner, step-up) releases it.
- Approvals (client workspace): `GET /api/orgs/:orgId/approvals` (client viewer and up) → `{ items: ApprovalView[], canDecide }`;
  `GET …/approvals/candidates` (member) → written pages of the last 60 days and outreach drafts; `POST …/approvals` (agency staff, member)
  `{ kind: 'page' | 'outreach', itemId, siteId?, title, note? }` (asking again replaces the open request); `POST …/approvals/:id/decide`
  (**client approver** only) `{ decision: 'approved' | 'changes_requested', note }` (a note is required for changes; 409 once decided);
  `POST …/approvals/:id/withdraw` (member). With `clientApproval` on, `POST …/reports/:id/cms/publish` with `mode: 'live'` and
  `POST …/link-building/approve` answer **409 `client_approval_required`** until the item's latest request is approved.
- Client people reach exactly: the company, its websites, `GET …/sites/:siteId/data/{overview,search,rankings,technical,ai,backlinks}`,
  `GET …/recommendations`, reports and their files, and approvals. Payloads they get have every cost / ledger / budget key removed
  (`clientSafePayload`); in a white-label workspace their files are rebranded (Word, zip, HTML, Markdown, text, CSV, JSON — the engine's
  report brand and ours replaced by the agency's name) and the engine's PDF is not offered (404; the report page prints instead).
- Portal host (no company in the URL): `GET /api/portal/context` → `PortalContext | null`; `GET /api/portal/tls-allow?domain=` → 200 for the
  app's own hosts and verified portal hosts, else 404 (the reverse proxy's on-demand TLS "ask"); `POST /api/portal/handoff` `{ host }` (on the
  app host, signed in, belonging to that agency) → `{ url, expiresInSeconds: 60 }`; `GET /api/portal/handoff/:token` on that host opens the
  session (same method, two-step and SSO company) and redirects to `/`; once only. With `PORTAL_STRICT_HOSTS`, any other host answers 421
  with a plain text body; a lapsed portal host always does.

### Issue trackers — Jira Cloud, Linear, Asana

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /api/orgs/:orgId/integrations/trackers | `trackerConnectSchema`: `{ kind: 'jira', siteUrl: https://<name>.atlassian.net, email, apiToken, projectKey, issueType? }` · `{ kind: 'linear', apiKey: lin_api_…, teamKey }` · `{ kind: 'asana', token, projectGid }` (20 an hour) | `IntegrationView` — connects (or replaces) the company's tracker of that kind **after the vendor confirmed** the token and the project / team / issue type; 400 names what is wrong (e.g. the issue types the project has) |
| POST | /api/orgs/:orgId/integrations/:id/test | | `{ ok, error }` (status kept on the connection) |
| DELETE | /api/orgs/:orgId/integrations/:id | | `{ deleted: true }` (tickets keep their link, the connection goes) |
| GET | /api/orgs/:orgId/issues?siteId= | any role | `{ items: IssueLinkView[], trackers: [{ kind, name, target, status }] }` |
| POST | /api/orgs/:orgId/issues | **member**; `issueCreateSchema` `{ websiteId, kind?, source: { type: 'finding', auditId, findingKey } \| { type: 'recommendation', id } }` (30 a minute per company) | `{ existing, issue: IssueLinkView }` |
| POST | /api/orgs/:orgId/issues/refresh?siteId= | member | `{ refreshed, failed, items }` — reads each ticket's state (at most once per 5 minutes per ticket) |
| GET / POST | /api/v1/issues | key: `read` / **`run`** | the same list / push (201 new, 200 existing) |

The ticket: title `[SEO] <finding>`; the audit and its date, severity and category, pages affected of pages checked, why it matters,
the evidence line, up to 10 example pages, **the fix** (from the audit's own report), the "I fixed this" hint and a link back to the
finding; a recommendation carries its detail, evidence and action. Jira gets it as ADF with labels `alaventra`, `seo`; Linear as
Markdown; Asana as plain notes. **One finding = one ticket**: `issue_links` is unique per (company, `finding:<website>:<finding key>`
or `rec:<website>:<id>`), inserted as `creating` before the vendor call, so two simultaneous pushes reach the vendor once; a failed
vendor call removes the placeholder. States map to `todo` / `in_progress` / `done` (Jira status category, Linear state type, Asana
`completed`). Vendor errors: 502 `tracker_refused` (token; the connection is marked `error`), `tracker_not_found`, `tracker_error`,
`tracker_unreachable`.

### Warehouse / BI export — S3-compatible storage and BigQuery

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | /api/orgs/:orgId/integrations/exports | `exportDestinationSchema`: `{ kind: 's3', name, provider: aws \| gcs \| r2 \| other, region, accountId (R2), endpoint (other), bucket, prefix, format: ndjson \| csv, tables[], schedule: daily \| weekly \| off, hour (UTC), weekday, accessKeyId, secretAccessKey }` · `{ kind: 'bigquery', name, projectId, datasetId, location, tablePrefix, tables[], schedule, hour, weekday, serviceAccountJson }` | `IntegrationView` — saved only after a test: S3 writes `<prefix>/_alaventra/dt=…/_alaventra-connection-test.txt`; BigQuery reads the dataset. At most 3 destinations |
| PATCH | /api/orgs/:orgId/integrations/:id | `{ name?, tables?, schedule?, hour?, weekday?, format? }` | `IntegrationView` (the credentials and the target need a new connection) |
| POST | /api/orgs/:orgId/integrations/:id/run | (6 a minute; once per 10 minutes per destination) | `ExportRunView` `{ status: ok \| partial \| failed, tables: [{ table, rows, bytes, object, truncated, error }] }` |
| GET | /api/orgs/:orgId/integrations/:id/runs | | `{ items: ExportRunView[] }` (30) |
| POST | /api/v1/exports/:id/run | key with **`admin`** | the same |
| GET | /api/v1/tables | key `read` | the six tables with their columns (name, type, description) |
| GET | /api/v1/websites/:websiteId/tables/:table?since=&until=&limit=&cursor= | key `read`, verified website | `{ table, columns, items, nextCursor }`, oldest first, `limit` up to 100 (default 100) |

Tables (`EXPORT_TABLES`, `shared/src/integrations.ts` — the one schema; every row adds `company_id`, `website_id`, `website_domain`,
`exported_at`): `rank_history` (n8n `seo_rank_history`), `site_metrics` (`seo_site_metrics`), `audit_findings` (`seo_audit_findings`),
`ai_visibility` (`seo_ai_visibility`; `credits` replaces `cost_usd`), `backlinks` (`seo_backlinks`), `runs` (the app's runs with
their credits: `credits_quoted`, `credits_charged` replace `estimated_cost_usd`, `actual_cost_usd`, `cost_estimated`, `cost_partial`;
`error` as the customer reads it). Values are typed
(`STRING`, `INTEGER`, `FLOAT`, `BOOLEAN`, `TIMESTAMP`, `DATE`); a value the engine did not store is `null`, never 0. Objects:
`<prefix>/<table>/dt=YYYY-MM-DD/<table>-<export run id>.<ndjson|csv>` — a full snapshot per run, read the newest `dt`. CSV is RFC 4180
with a header row; a text cell starting with `= + - @` gets a leading `'` (CSV injection). BigQuery: table `<tablePrefix><table>`,
created with the documented schema, `WRITE_TRUNCATE` each run (a resumable-upload load job of NDJSON, polled until DONE). Requests to
storage are signed with AWS SigV4 (`lib/sigv4.ts`); AWS uses `<bucket>.s3.<region>.amazonaws.com`, the others path-style
(`storage.googleapis.com/<bucket>` with HMAC keys, `<account>.r2.cloudflarestorage.com/<bucket>`, or any public https endpoint).
Limits: 200,000 rows per table per run (`truncated: true` beyond), 100 MB per object. Scheduled exports run from a five-minute
timer (`exportTick`); a failed scheduled export waits for its next time.

**Looker Studio**: the community connector in `integrations/looker-studio/` (Apps Script) reads `GET /api/v1/tables` and the table
route above with a read-only key — deployment steps in its README.

## n8n → app
`POST /api/hooks/n8n/:hookToken` — every callback of every run and every scheduled report of the company (the token is the
company's `hook_token`; it is sent to n8n as `callback_url`). Body: the n8n callback (`stage`, `request_id`, …); embedded files are
moved to the files table. A `rank_tracker` callback with `won: true` for a ladder of a verified website of the company also sets that
ladder's `seo_ladder_settings` status to `won` (unless it is paused or archived), so the app keeps showing Won after the tracker stops
checking it and the cadence writes no more pages for it. A `ladder_plan` callback of a ladder run with `ladderPrefs` applies them (see
Runs); a `site_tracker` callback with `detected_published: [{ keyword, url, ladder_id, matched_by, source }]` (Phase 4) is stored as
usual and read by the Pipeline (`detected`), the ladder detail and the site-report view ("We found your page live at …").

W2-A (2026-10-23, WAVE2_CONTRACTS.md §6): a `rejected` callback with `reason: 'open_run'` (an on-demand AI visibility check that met the
website's open run, engine F2 E17) closes the app run with nothing charged and `lastStage: 'joined_open_run'`; its `error` reads "Part
of the open run (finishes about HH:MM UTC). <the engine's sentence>" (from `open_run.expected_finish`), and the screens show "Part of the
open run", not "Failed" (`aiOpenRunNote`, `AI_JOINED_OPEN_RUN` in `shared/src/ai-trends.ts`).

Keyword-first: every callback of a job of the website's cycle carries `trigger: 'cycle'`, `cycle_key`, `cycle_date` and a request id
`cyc_<site>_<YYYYMMDD>_<job>`; it never matches an app run (even one with the same id) and is stored as a scheduled report of the
website; its ledger row `cycle:<cycle_key>:<job>` is autopilot spend (as `schedule:` rows are). A `cycle_preview` callback (status
`progress`) is kept as the "Coming up" plan and e-mailed once; a `content_cadence` or `cycle_preview` callback whose queued ladder is now
written triggers the re-check above; a won ladder and a `keyword_strategy` callback look for the next keyword; `site_tracker_setup`'s
`cycle.cycle_weekday` is kept on the website.

## Platform admin (e-mails in `PLATFORM_ADMIN_EMAILS`)
| Method | Path | Body | Returns |
|---|---|---|---|
| GET | /api/admin/orgs | | `AdminOrg[]` |
| PATCH | /api/admin/orgs/:orgId | `orgBudgetSchema` | `AdminOrg` |
| GET | /api/admin/delivery | | `DeliveryReport` — runs delivered / runs started per week (app runs and the nine schedules), the schedule fires that left no execution behind (D25a) and how every ops alert went out (G21) |
| POST | /api/admin/users/reset-link | `{ email }` | `{ url, expiresInHours, name }` — a password reset link to hand over (no e-mails on the platform) |

### Admin panel (`/admin`, 2026-10-18; contract `shared/src/admin.ts`, server `server/src/services/admin/`)
Every route below: platform admins only (verified e-mail on `PLATFORM_ADMIN_EMAILS`; 401 signed out, 403 anybody else), the usual CSRF
header on mutations, and every mutation is written to the admin activity log (`admin_audit`). `period` is one of `month` (calendar
month to date, UTC — the default), `last_month`, `7d`, `30d`, `90d`, `all`; all windows are UTC (`services/admin/period.ts` `periodRange`).
Money words: **cost** = what a company's operations cost us at Claude + DataForSEO (from `cost_events`), **billed** = what the providers
charged the platform, **revenue** = payments recorded with credit grants, **margin** = revenue − cost.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | /api/admin/overview | `?period` | `AdminOverview` — people, companies, websites, runs, money (all cost incl. unattributed), unattributed cost, credits, daily series, `bills` (`ProviderBill` for anthropic + dataforseo), the engine-ledger sync state, top 5 companies. Invariant: `money.cost.totalUsd` = Σ companies' cost + `unattributed.totalUsd` |
| GET | /api/admin/companies | `adminListQuerySchema` (`?period&q`) | `AdminCompanyRow[]` (most cost first; `q` searches name / slug) |
| GET | /api/admin/companies/:id | `?period` | `AdminCompanyDetail` (members, websites with their cost, cost by mode, daily, the 20 newest runs, the 100 newest credit entries) |
| PATCH | /api/admin/companies/:id | `adminCompanyUpdateSchema` (`monthlyBudgetUsd`, `disabled`, `creditsEnforced`, `name`) | `AdminCompanyDetail`; also written to the company's own audit log (`company.admin_changed`) |
| GET | /api/admin/companies/:id/credits | | `CreditEntry[]` newest first, each with `balanceAfter` |
| POST | /api/admin/companies/:id/credits | `adminCreditSchema` (`kind` grant / adjust / refund, `credits`, `paidUsd` grants only, `note`, `notify` default true, optional `opId` uuid) | `CreditEntry`; a grant with `paidUsd > 0` issues an invoice (`ref.invoice`); `ref.notified` = who was e-mailed, or why nobody was; the same `opId` again answers the entry already written (nothing recorded, no second invoice), or 409 `already_recorded` while the first is still being written; the same `opId` with another `kind`, `credits` or `paidUsd` is 409 `op_changed` (nothing recorded) |
| GET | /api/admin/companies/:id/invoices | | `InvoiceView[]` newest first |
| GET | /api/admin/invoices/:id/pdf | | the invoice as a PDF |
| POST | /api/admin/invoices/:id/send | | e-mails it again (PDF attached) to the company's owners and admins of today → `InvoiceView`; 409 when nobody could be reached |
| DELETE | /api/admin/companies/:id | `{ confirm: <slug> }` (`adminDeleteCompanySchema`) | `{ ok }` — the same deletion as the owner's (verified websites stop in the engine first; an unreachable engine is logged, the deletion goes on); 409 `agency_has_clients`; its cost history stays as unattributed |
| GET | /api/admin/export/companies.csv | `?period` | `text/csv`: every company with the money and credit columns; text cells that start with `= + - @`, tab or CR are prefixed with `'` |
| GET | /api/admin/users | `?period&q` | `AdminUserRow[]` (cost = runs the person started; schedules belong to the company) |
| POST | /api/admin/users | `adminCreateUserSchema` (`email`, `name`, `orgId` + `role` or `newCompanyName`, `markVerified`) | `AdminCreatedUser` — no password is set: `setPasswordUrl` is a 72-hour reset link to hand over. With `newCompanyName` the person owns the new company (sign-up credits apply). 409 `email_taken` |
| PATCH | /api/admin/users/:id | `adminUpdateUserSchema` (`name`, `suspended`, `markVerified: true`) | `AdminUserRow`. Suspending deletes every session; 400 for your own account, 409 `last_platform_admin` |
| DELETE | /api/admin/users/:id | `{ soleCompanies?: 'delete' \| 'keep' }` (`adminDeleteUserSchema`) | `{ ok, deletedCompanies, keptCompanies }`. 409 `sole_owner` (+ `companies`) while the person is the only owner of a company with other members; 409 `sole_member_companies` (+ `companies`) until the admin chooses what happens to companies the person is the only member of; 400 for yourself |
| POST | /api/admin/users/:id/sessions/revoke | | `{ ok, revoked }` |
| PUT | /api/admin/users/:id/memberships | `adminMembershipSchema` (`orgId`, `role`) | `AdminUserRow` — adds the person or changes the role; 409 `last_owner` when it would leave the company without an owner; client workspaces are refused (their people are managed by the agency) |
| DELETE | /api/admin/users/:id/memberships/:orgId | | `AdminUserRow`; 409 `last_owner` |
| GET | /api/admin/runs | `adminRunsQuerySchema` (`period`, `q`, `orgId`, `status` all / failed / running / done, `origin` all / app / schedule, `cursor`, `limit` ≤ 200) | `AdminRunsPage` — app runs and the engine's own work that belongs to no run (schedules, keyword checks; their `id` is the cost event key, `orgId` `''` / `orgName` "Unattributed" when no company could be tied), newest first; `nextCursor` until the last page |
| POST | /api/admin/costs/sync | `?full=1` re-reads the whole ledger | `AdminCostSyncResult` — runs the cost sync now (it also runs every 10 minutes, reading what settled since the last read minus a day; a full re-read once a day) |
| GET | /api/admin/settings | | `PlatformSettings` |
| PUT | /api/admin/settings | `platformSettingsSchema` (`creditValueUsd`, `markup`, `signupCredits`, `enforceForNewCompanies`) | `PlatformSettings` |
| GET | /api/admin/activity | `?limit` (≤ 500, default 100) | `AdminActivityRow[]` newest first |

**Where the cost comes from** (`services/admin/costSync.ts`): every 10 minutes the server reads the engine's settled `seo_run_ledger`
rows into `cost_events` (one per execution id) and attributes each. A run's `request_id` is the engine front door's execution id, not the
execution that writes the ledger row, so rows are tied to runs through the run's callbacks (each names its `execution_id`; monitors also
`run_ledger.run_id`; scheduled reports that reuse an old run's request id are ignored), then through `request_id`. Order: that run →
its company / website / person; key `parent:<id>` → whatever the parent resolves to; key `app:<company>` → that company (if it existed
by then); else the row's `domain` (or the `site_…` id in an internal key) = a website verified **before** the row settled → its
company; else unattributed. Rows stored before their run's callback arrived are linked on later syncs. App runs the ledger does not
cover (it cannot be read, or nothing ties a row to the run an hour after it finished, not even an unlinked `app:<company>` row that
started in the run's window) count from their own settled `actual_cost_usd`, split by their callbacks' `run_ledger`; keyword checks
count from `keyword_checks` (their engine rows are left out). An engine row and an app figure never both count for one run: the engine
row replaces the app figure and its credits are given back. A row the engine settles again with a different figure (newer
`settled_at`) updates its event and debits the difference. A deleted company's costs stay unattributed for good (`detached_from`), its
credit entries stay with `org_id` null and `org_name`, and its revenue stays in the totals (`AdminOverview.deletedCompanies`).
**Credits:** each cost event of a company debits `creditsFor(cost)` once (unique `ref_key`), from the deploy of migration 0014 on
(`platform_settings.credits_since`) and never for money spent before the company existed; runs and modes show the credits actually
debited. A suspended person's API keys start nothing (403 `key_owner_suspended`), and the API's dry run answers `credits`
(`{ enforced, needed, available, held, enough }`). **Billed:**
Anthropic from the Admin API cost report when `ANTHROPIC_ADMIN_API_KEY` is set; DataForSEO from the fall of the balance between the
engine's readings in the period (+ the live balance when `SEO_DATAFORSEO_LOGIN` / `_PASSWORD` are set); `source: 'unavailable'` with a
sentence otherwise.

**Credit enforcement** (`organizations.credits_enforced`, off by default): a run (form, API, "Choose keywords for me") or a keyword check
whose estimated credits exceed the balance minus what in-flight work holds is refused with **402 `credits`**: "Your company has no credits
left for this run …". A **suspended** account gets **403 `account_suspended`** ("This account is suspended. Contact support.") on every
sign-in (password, Google → `/login?error=account_suspended`, SSO, the second step, portal hand-off) and **401 `account_suspended`** on a
leftover session.

## Recommendations you can finish (CR17-H, client report 2026-11-17 Q4)

The list is still computed from the website's data on every read (`server/src/services/recommendations.ts` `recommend()`); its last pass
(`finishQueue`) and a small table make each item answerable:

- **One card per issue** (`issueKey`: `page:<host/path>`, `aiq:<search>`, `link:<domain>`, `kw:<search>`, else the id; `shared/src/recommendation-rules.ts`
  `foldByIssue`). With Index coverage running, every "this page is not in Google" ask (the weekly site report's `engine:*:index:*`, the audit's
  "not indexed by Google" finding, `ix:ask_google`) is ONE card `ix:not_indexed` listing its pages in `subjects`, opening the Indexing page.
- **A rule per family** (`REC_RULES`, matched on the id prefix): why, how (its guide), how we check it (`check.kind`: `index`, `site_task`,
  `finding`, `ai_target`, `link`, `content`, `ladder`, `search`, `rank`, `pitches`, `connection`, `schedule`) and when. A family nothing checks
  is at most Low and never resolved. `ai:low` and `bl:spam` are measures, not tasks: they are left out (the AI visibility and Backlinks pages
  show them).
- **The badge comes from the queue score** (`shared/src/queue.ts` `priorityFromScore`: High from value 1.0, Medium from 0.35; rule-only at
  most Medium unless an urgent family's source said High; the source's own priority can only lower it).
- **States** (`recommendation_states`, migration 0028; one row per website and `rec_key`): `open`, `in_progress`, `waiting_for_google`,
  `resolved`, `failed`, `dismissed`, `expired` (`nextRecState`). An item is resolved only when a check confirms it (`stateEvidence` + the date
  of what the check saw: Google's `indexed_since`, a step's `done_at`, the audit date); one its source stops reporting that no check confirms
  is `expired`, never resolved; a resolved item reported again is open ("It came back on ..."); a dismissed one comes back after 90 days if
  still reported. The Overview's top six and the Pipeline's Improve stage read the To do tab (`todoRecommendations`); Needs you reads the
  website steps, which a dismissal skips.
- **Adapters** (`server/src/services/recommendationStates.ts`): `registerRecVerifier(kind, fn)` replaces the check of one kind
  (`fn({ rec, present }, ctx) => { outcome, evidence?, at? }`); `setNotIndexedCard(fn)` replaces the folded index card;
  `setIndexPageReader(fn)` the page reader the index check uses.
- **Client copy** (`shared/src/client-copy.ts`): every title, detail and evidence passes `clientText` (no AI-ranking scoring line, lever
  code, run id, table name, raw provider JSON, dollar figure, arrow, em dash, curly quote or ellipsis); titles never end mid-sentence
  (`splitTitle`, the rest opens the detail).
