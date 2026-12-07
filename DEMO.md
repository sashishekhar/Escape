# Public demo

Visitors open `/demo`, press **Try the live demo** and get their own temporary copy of Escape with sample data: today's quests, flashcards, journal, library, jobs pipeline and stats all work. No registration. It ends after 60 minutes, or 20 without activity, and its data is deleted.

## How it's isolated

| Layer | What it does |
|---|---|
| **Separate database** | Demos live in `DEMO_DATABASE_URL`, a different Postgres database from the live one. No demo code path holds a connection to the owner's data. The demo stays off unless that variable is set to a database other than `DATABASE_URL`; pooled and direct URLs of the same database count as the same. |
| **Workspaces** | Every user-owned row (`Item`, `Attempt`, `Review`, `Setting`) has a `workspaceId`. The live database has one workspace, `owner`; the demo database has one per visitor. |
| **Scoped client** | Pages, actions and routes get their database handle from `lib/identity.ts`. It's a Prisma client whose queries are all limited to the caller's workspace (`lib/workspace.ts`): the trusted id goes into every `where` and every created row, and unknown models or operations throw. The id comes from the server-side session, never from the request. |
| **Composite foreign keys** | An attempt or review can't point at an item in another workspace (`Attempt(itemId, workspaceId) → Item(id, workspaceId)`). |
| **Guards** | `lib/scope-guard.test.ts` fails if code imports the raw Prisma client outside a short allowlist, or if an action or data page skips the identity check. Demo operations also refuse to run on a database that contains the `owner` workspace. |

**Identity.** A valid owner session wins over a demo cookie; a demo cookie never authenticates as the owner. Starting a demo is refused while you're logged in (use a private window to preview it). Logging in clears any demo cookie in that browser.

**Session.** The cookie `escape_demo` holds a 256-bit random token (HttpOnly, Secure in production, SameSite=Lax, Max-Age = lifetime). The database stores only its SHA-256. A second cookie, `escape_demo_ns`, holds a random, non-secret id that keeps this demo's localStorage (offline outbox, timers, mock in progress) apart from the owner's. Demo pages are never stored in the offline page cache.

**Late writes.** Every demo write runs in a transaction that first takes `FOR SHARE` on the session row and re-checks that the session is live. Reset, End and cleanup take `FOR UPDATE` on the same row. So a write either finishes before them (and is then wiped) or waits and then aborts. Once a workspace is deleted, its foreign keys reject any straggling insert. The reset starter uses fresh ids, so a log queued before a reset finds nothing.

## What a demo contains

The public syllabus from `seed/*.json`, without the owner's material: no career-plan tasks and no walkthroughs of the owner's projects. Walkthrough pages also redirect for demo visitors. On top of that, fictional progress: the program started 20 days ago, a few items per track are done with made-up notes, spaced reviews are due, and there are three job applications at fictional companies. Nothing is copied from the live database. Building it is pure (`lib/demo/starter.ts`).

## Limits

| Setting | Default | Env |
|---|---|---|
| Lifetime | 60 min, never extended by activity or reset | `DEMO_LIFETIME_MINUTES` |
| Inactivity timeout | 20 min | `DEMO_IDLE_MINUTES` |
| Activity write | at most every 90 s per session | |
| New demos per client IP | 5 per 15 min | `DEMO_CREATE_LIMIT` |
| Live demos at once | 50 | `DEMO_MAX_ACTIVE` |
| Items a visitor can add | 40 (quests + applications) | |
| Logs per workspace | 400 | |

The IP is stored only as a keyed hash (`DEMO_SECRET`, or `CRON_SECRET` if unset). It's kept for the rate limit and removed with the session tombstone after 24 hours. Escape has no AI, upload, embedding or search back end, so there are no metered APIs to cap. The morning email and backups only ever read the owner's workspace.

## Expiry and deletion

- **Access ends at expiry**, enforced on every request by time, whether or not cleanup has run. The visitor lands on `/demo/ended`.
- **End demo** (in the demo bar) revokes the session and deletes its workspace immediately.
- **Cleanup** (`/api/cron/demo-cleanup`, bearer `CRON_SECRET`) deletes the workspaces of expired, idle and ended sessions in small transactional batches, skipping rows another run holds. It's idempotent and retry-safe. Each session leaves a tombstone without its token for 24 hours, used only by the rate limit.
- **Schedule.** The sweep runs (a) right after every new demo starts, for up to 5 batches, and (b) daily from Vercel Cron (`vercel.json`, 20:15 UTC). Vercel's Hobby plan only allows daily crons. So **an expired workspace that sees no later demo can wait up to ~24 hours before it's physically deleted**, unreachable all that time. On Vercel Pro, change the schedule to `*/5 * * * *` for 5-minute cleanup. Before choosing a frequent external scheduler on Neon's free plan, keep in mind that each call wakes the demo database's compute.

**Deleted:** the workspace and everything in it (items, attempts, notes, reviews, settings), the token hash, and after 24 hours the session tombstone and IP hash. In the browser: the demo cookies and the demo's localStorage keys.
**Not deleted by the server:** whatever a visitor's own browser cached of the page HTML. The service worker doesn't store demo pages, but the browser's history and back/forward cache are outside the app's control. Vercel's request logs keep the events below for its usual retention.

## Logs

JSON lines: `demo.created`, `demo.rejected` (reason), `demo.reset`, `demo.ended`, `demo.cleanup` (counts), `demo.create.refused`, `*.failed`, `scope.violation`. They hold internal session ids and never tokens, cookies, IPs or study content.

## Deploying

The live database needs a one-time schema change; the demo database is new. Same rules as any live change: **Sunday evening, backup first.**

1. **Backup:** Stats → Download backup.
2. **Live database migration**, with `DATABASE_URL` set to the live database:
   ```sh
   npx prisma db execute --file prisma/sql/2026-12-workspaces.sql
   npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code   # expect exit 0 (no difference)
   ```
   The script runs in one transaction and refuses to run twice. It only adds things for the code that's live now: new columns default to `owner`, and the old app never reads them. The one thing it drops is the unique index on `Item.key`, which only the seed script used. So **don't run the old seed** after it. Checked against a copy of the current schema holding sample rows (on PGlite): the result is identical to a fresh `db push`, every existing row lands in `owner`, an insert from the old app still works, and a second run is refused.
3. **Demo database:** create an empty database (a second database in the Neon project, or better, a separate free Neon project so demo traffic can't use the live project's quota), then:
   ```sh
   DATABASE_URL="<demo url>" npx prisma db push
   ```
   Don't run the seed against it: demos build their own data, and the seed refuses anyway.
4. **Vercel env:** `DEMO_DATABASE_URL`, and optionally `DEMO_SECRET` and the tuning values (`.env.example`).
5. **Deploy** the code. Two crons are now in `vercel.json`.
6. **Check:** log in as the owner and confirm Today, Stats and the backup download look exactly as before.

**Rollback:** Vercel Instant Rollback to the previous deployment works with the migrated database: the old app reads it fine (step 2). To switch the demo off without a deploy, remove `DEMO_DATABASE_URL`.

## Manual QA (two visitors)

1. Browser A (normal window) and browser B (another browser or profile), both logged out → `/demo` → **Try the live demo**. Both land on Quests with the demo bar and a countdown.
2. In A: log a quest with a note, add a job application, skip an item. In B: none of it shows (Journal, Jobs, Library, Stats).
3. Stats in A and B show different totals. (Forged ids and workspace ids are covered by `lib/demo/db.test.ts`.)
4. A → **Reset**: A's changes are gone, the sample data is back, and the countdown didn't restart. B is unchanged.
5. B → **End demo** → `/demo/ended`. B's back button and reload stay on the ended screen.
6. Set `DEMO_IDLE_MINUTES=2` on a preview deployment and leave A idle 2 minutes: the next click goes to `/demo/ended`.
7. `curl -H "Authorization: Bearer $CRON_SECRET" <site>/api/cron/demo-cleanup` returns the cleaned count, and returns 401 without the header.
8. In a third window, log in as the owner: everything is exactly as before; `/demo` says to use a private window.

## Tests

`lib/demo/db.test.ts` runs against PGlite (real Postgres, in process, nothing touches Neon): two visitors' isolation (by id, filter, aggregate, nested include, forged workspaceId, cross-workspace references); reset; expiry and idle; activity not extending the lifetime; cleanup and its idempotency; late writes after cleanup; the rate limit and global cap; demo operations refusing the live database; backups holding only the owner's rows. Unit tests cover the scoping rules, the session policy, tokens, the identity precedence, the starter content and the storage keys.

## Known limits

- PGlite has one connection, so the tests check the lock statements' outcomes, not two transactions actually waiting on each other in parallel. The `FOR SHARE` / `FOR UPDATE` / `SKIP LOCKED` behaviour relied on is standard Postgres.
- The proxy's check is optimistic (cookie shape only); the real check runs in `lib/identity.ts` on every page and action. Static reading pages (`/learn`, `/problems`) show the public curriculum to any demo visitor, as they always did to the owner.
- The creation rate limit trusts Vercel's `x-real-ip` / `x-forwarded-for`. Many visitors behind one corporate NAT share a limit of 5 per 15 minutes.
