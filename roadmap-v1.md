# Roadmap: V1

v0 is live: Today, reviews, logging, backlogs, progress, morning email, PWA. V1 has one goal: **nothing can break the 8 weeks.** That means:

1. **No lost work**: a log tapped on a train with no signal still counts.
2. **No lost data**: one bad deploy, seed run or schema change can't wipe 8 weeks of history.
3. **No silent failure**: if something stops working, you find out the same day.
4. **No missed interview step**: once applications start, every OA and round deadline shows up on Today.
5. **No decisions, even on bad days**: sick days, interview days and week 8 all have a plan built in.

**Building rule (unchanged from `roadmap.md`):** V1 is built only on the two remaining build days (Tue 13 and Wed 14 Oct) and then in Sunday WebDev blocks (15:30–17:00, which count as portfolio work). Each feature lands **just before the week that needs it**. Nothing on this list is worth a weekday study block.

---

## At a glance

| When | Item | Needed because | Size |
|---|---|---|---|
| Tue 13 Oct | 0.1 Separate database for preview/dev (your step: Neon + Vercel settings) | Testing currently writes to your real study log | 15 min |
| Tue 13 Oct | 0.2 Backups + export ✅ | Neon restore windows are short; history is the product | 1 h |
| Tue 13 Oct | 0.3 Seed can't overwrite your decisions ✅ | Re-seeding resets backlog order and bonus cuts | 30 min |
| Wed 14 Oct | 0.4 Offline-safe logging ✅ | Commute connectivity; first commute is Thu 15 Oct | 3 h |
| Wed 14 Oct | 0.5 Undo for reviews and flashcards ✅ | One mis-swipe resets a review plan with no way back | 45 min |
| Wed 14 Oct | 0.6 Morning-brief heartbeat ✅ | A failed cron is currently silent | 30 min |
| Sun 18 Oct | 1.1 Adaptive DSA ordering (pattern strength) | Week 2 is "weakest patterns first"; diagnostic ends 21 Oct | 1.5 h |
| Sun 25 Oct | 1.2 Interview pipeline tracker | Applications start Sun 1 Nov | 1.5 h |
| Sun 1 Nov | 1.3 Off-day and interview-day modes + estimate recalibration | Interviews and sick days start to appear; projections need real times | 1.5 h |
| Sun 8 Nov | 1.4 Mock interview mode | Week 7 (from 26 Nov) is timed sets and mocks | 1.5 h |
| Sun 15, 22 Nov | (no build) | Walkthrough #2 and take-home practice need the block | 0 |
| Sun 29 Nov | 1.5 Week-8 sweep + revision sheet | Week 8 (from 3 Dec) re-solves every FAILED/HINTED problem | 1.5 h |
| Sun 6 Dec | 1.6 Keep-warm mode after 9 Dec | Interviews will continue after the program ends | 1 h |

If a Sunday item doesn't fit in its block, it slips to the next free Sunday. **It never takes study time.**

---

## Tier 0: Make it unbreakable (Tue 13 – Wed 14 Oct)

> **Status (12 Oct):** 0.2–0.6 are built and tested (unit tests, plus an end-to-end run against a local Postgres: offline clear → sync, duplicate replay, flashcard undo, backup download → restore into an empty database with identical data). 0.1 is a settings change only you can make.
>
> **Deploy order:** this adds two nullable columns (`Attempt.clientId`, `Setting.lastBriefOn` / `lastBriefError`). Snapshot production (Neon branch), run `npx prisma db push` against production, **then** deploy. The old code keeps working on the new schema; the new code fails on the old one.

### 0.1 Separate database for preview and local dev
**Why:** Vercel Preview deployments and `npm run dev` use whatever `DATABASE_URL` they're given. If that's the production database, every test click becomes a real attempt, review or skip.
- Create a Neon branch (`dev`) from production and set it as `DATABASE_URL` for the **Preview** and **Development** environments in Vercel and in `.env`.
- Production keeps the main branch.

**Done when:** a log made on a preview URL doesn't show up on the production Today page.

### 0.2 Backups and export
**Why:** your attempt history *is* the product (reviews, notes, revision sheet, pattern stats). Your Neon plan's point-in-time restore window may be shorter than the time it takes to notice a problem.
- `GET /api/export` (session-protected) returns every table as one JSON file. Add a "Download backup" link on the Stats page.
- On Sundays the morning cron also emails that JSON as an attachment, so there's an off-site weekly copy with no manual step.
- Habit: **before any schema change, create a Neon branch snapshot** (one click, instant rollback).

**Done when:** the export restores into an empty Neon branch with a small `scripts/restore.ts`, and Today looks identical there.

### 0.3 Seeding can't overwrite your decisions
**Why:** `prisma/seed.ts` upserts `order` and `priority` for existing items. If you fix a typo in `seed/*.json` mid-program and re-seed, every backlog reorder and every "Cut N bonus" decision is silently reverted.
- On update, only touch content fields (`title`, `url`, `hint`, `pattern`, `difficulty`, `estMinutes`). Never touch `order`, `priority`, `status` or `completedOn`. New keys are still created and appended at the end of their track.
- Add a test in `prisma/seed-items.test.ts` (or a pure helper next to it) for the update payload.

**Done when:** moving an item to the top, re-seeding and reloading keeps it at the top.

### 0.4 Offline-safe logging (commute)
**Why:** the service worker already serves cached pages offline, but `logAttempt` and `logFlashcard` are Server Actions. On a train with no signal, a "Got it" swipe or a Clear! fails and the work is lost or has to be re-entered from memory.
- Add a client-side outbox in `localStorage`: when an action fails because the network is down, store the payload and show it as cleared optimistically.
- Replay the outbox on `online`, on app focus, and on the next page load.
- Make replays idempotent: add `Attempt.clientId String? @unique`, generate it on the client when the card is cleared, and treat a duplicate `clientId` as success.
- The HUD shows a small amber "2 waiting to sync" tag while the outbox isn't empty. That's information, not an error.

**Done when:** in Chrome DevTools with the network offline, clearing 3 flashcards and 1 quest and then going back online leaves exactly 4 attempts in the database, not 0 and not 8.

### 0.5 Undo for reviews and flashcards
**Why:** `undoItem` covers quests but not reviews. A mis-swipe on "Shaky" restarts that card's whole schedule, and a mis-logged rematch can't be fixed.
- `undoReview(reviewId)`: allowed only for reviews completed today. It deletes today's attempt, deletes the follow-up review it created, and sets the review back to `PENDING`.
- On `/review`, add an "Undo" on the toast after each swipe. On Today, cleared rematch cards get the same Undo as quests.

**Done when:** swiping a card the wrong way and tapping Undo leaves the database exactly as before the swipe (with a test on the pure part).

### 0.6 Morning-brief heartbeat
**Why:** if the cron fails (Resend key revoked, domain issue, a deploy error), nothing tells you. You just stop getting emails, and that's easy not to notice in a busy week.
- Store `lastBriefOn` and `lastBriefError` on `Setting` from `/api/cron/morning`.
- The HUD shows an amber "Morning brief didn't send today: <reason>" line when `lastBriefOn` isn't today and it's after 08:00 IST.
- Note: on Vercel's Hobby plan, a cron may fire anywhere within its scheduled hour, so the brief can arrive between about 07:00 and 08:00 IST. The heartbeat check waits until 08:00 for this reason.

**Done when:** setting a wrong `RESEND_API_KEY` on the dev branch and calling the route shows the amber line with the Resend error.

---

## Tier 1: Just-in-time features (Sunday WebDev blocks)

### 1.1 Adaptive DSA ordering by pattern strength (Sun 18 Oct)
**Why:** this is the core of the DSA plan (Features §3 [later]). The week-1 diagnostic is only useful if week 2 actually serves the weakest patterns first. Right now the DSA backlog is a fixed order.
- Add a pure `patternStrength(attempts)` in `lib/` that weights clean rate, time against target (E 15 / M 25 / H 40 min) and confidence. Give it tests.
- `buildToday` orders *unstarted* DSA items by weakest pattern first, keeping backlog order within a pattern. Anything you moved to the top by hand still wins.
- The Stats page "DSA skills" table uses the same function, so what you see is what the queue uses.

**Done when:** after logging two FAILED attempts on Graphs, the next DSA problem on Today is a Graphs problem.

### 1.2 Interview pipeline tracker (Sun 25 Oct)
**Why:** applications start 1 Nov (5+/week, ≥ 30 total). Once OAs and rounds start, a missed deadline costs more than any unsolved problem.
- `Application` model: company, role, link, stage (`APPLIED → OA → ROUND_n → OFFER | REJECTED | GHOSTED`), `nextStepOn`, notes.
- A small `/pipeline` page (or a Career tab on Backlog): add in under 10 seconds from a phone, then move to the next stage with one tap.
- Any application with `nextStepOn` today or tomorrow appears **at the top of Today** as a Career card, and in the morning email.
- Stats page: applications this week against the 5/week target.

**Done when:** an OA due tomorrow appears on today's Today page and in the morning email.

### 1.3 Off-day and interview-day modes + estimate recalibration (Sun 1 Nov)
**Why:** sick days, travel and real interviews will happen. Today has to stay zero-decision on those days, and the projections have to stay honest.
- **Off day:** budget 0, except due flashcards (optional). Days marked off are excluded from the 7-day pace average, so one sick day doesn't push every projection back.
- **Interview day:** Today shows only a 30-min warm-up (2 easy CLEAN re-solves from your strongest patterns, plus that company's pipeline notes), and everything else waits.
- Stored like `lowEnergyDates` on `Setting` (for example `dayModes: Json`), and set from the same HUD switch, which becomes a four-way choice: Normal / Easy / Off / Interview.
- **Recalibration:** compare actual against estimated minutes per track and kind over the last 14 days, and scale `estMinutes` of unstarted items with a clamped factor (0.6×–1.6×). Projections and daily fill then match your real pace.
- Fix: `lib/data.ts` computes the program end from `PROGRAM_START`. It should read `Setting.startDate`, like `lib/today.ts` does.

**Done when:** marking yesterday "Off" doesn't change the projected finish dates, and Today on an interview day has a single warm-up section.

### 1.4 Mock interview mode (Sun 8 Nov)
**Why:** week 7 is about performing under interview conditions: an unknown problem, a clock, and no hint of the pattern. Re-solving from your own backlog shows you the title and pattern, which gives the answer away.
- "Mock" button on Today (desk): picks a random DONE medium/hard DSA problem not seen in 14 days, **hides title and pattern** (shows just the LeetCode link behind "Reveal problem"), and starts a 45-min timer.
- "2 mediums in 60 min" variant for timed sets.
- The result is logged as a normal attempt with a `mock` flag. Stats shows a mock clean rate and median time, the numbers that matter in week 8.

**Done when:** a mock can be started, timed, logged, and seen in Stats, and the title stays hidden until revealed.

### 1.5 Week-8 sweep + revision sheet (Sun 29 Nov)
**Why:** the week-8 plan is "re-solve all FAILED/HINTED problems, revise from Notes". Today's queue only shows reviews when they're *due*, so many failed problems wouldn't come up in week 8 at all.
- In the PERFORM phase's last week, `buildToday` pulls every item whose latest attempt is FAILED or HINTED into rematches, weakest pattern first, regardless of due date.
- `/notes/sheet`: a print-friendly revision sheet (one page per track, grouped by pattern, FAILED/HINTED first) for the commute and for the hour before each interview.

**Done when:** on a simulated 3 Dec date, Today's DSA section is all rematches for FAILED/HINTED problems, and the sheet prints cleanly on A4.

### 1.6 Keep-warm mode after 9 Dec (Sun 6 Dec)
**Why:** `programWeek` clamps to week 8 forever, so from 10 Dec Today keeps building week-8 lists. Interviews will very likely still be running.
- After the last program day, switch to a lighter steady state: due reviews, 1–2 DSA problems (weakest pattern first), 30 min of system design, and the pipeline.
- Optionally allow "Start new cycle" from Stats, which sets a new `startDate` for a second round.

**Done when:** Today on 10 Dec shows the keep-warm list, not week 8 again.

---

## Rules for changing a live app

- **Build against the `dev` Neon branch, never production** (0.1).
- **Before any schema change, snapshot production** (create a Neon branch), then `npx prisma db push` against production. If it warns about data loss, stop.
- Before each deploy: `npm run build`, `npx vitest run`, `npm run lint`, as in `claude.md`.
- **Deploy on Sunday evening, never on a weekday morning.** If a deploy breaks Today, use Vercel's "Instant Rollback" to the previous deployment first, and debug next Sunday.
- Every new piece of logic goes in a pure function in `lib/` with tests, like `buildToday`.

## Not in V1 (on purpose)

- AI follow-up questions on notes: nice, but it adds an API dependency and cost to a study tool that has to stay reliable.
- Keyboard shortcuts, pattern-strength heatmap, actual-vs-estimate charts: polish for after 9 Dec.
- Web push notifications: still unreliable on iOS; email + the heartbeat (0.6) cover it.
- Multi-user anything.
