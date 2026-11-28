# Session notes: UX review (branch `fix/ux-review-2026-11-28`)

Third parallel session of 2026-11-28 (the others: launch readiness `fix/launch-readiness-2026-11-28`, tester report
`fix/tester-report-2026-11-28`). Presentation only: no API, billing, engine, metric calculation or schema change. Triage and
results: `UX_REVIEW_TRIAGE.md`.

## Ownership check (re-run before every commit)

| When (UTC) | launch-readiness vs main | tester-report vs main | Notes |
|---|---|---|---|
| 2026-11-28 start | 0 commits ahead, no uncommitted edits | 0 commits ahead, no uncommitted edits | both branches sit at main 2758eb0c |

## Files changed by this branch

| File | Item | Why |
|---|---|---|
| `app/web/src/lib/flags.ts` (new) | UX-FLAGS | build-time + per-browser switches for the structural changes (simplify, advancedNav) |
| `app/web/src/lib/user-prefs.ts` (new) | UX-FLAGS | per-person UI preferences in localStorage keyed by user id |
| `SESSION_NOTES_UX_REVIEW.md`, `UX_REVIEW_TRIAGE.md` (new) | - | this record |
