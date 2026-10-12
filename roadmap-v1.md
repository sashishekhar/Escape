# Roadmap: V1

v0 is live: Today, reviews, logging, backlogs, progress, morning email, PWA. V1 has one goal: **nothing can break the 8 weeks.** That means:

1. **No lost work**: a log tapped on a train with no signal still counts.
2. **No lost data**: one bad deploy or seed run can't wipe 8 weeks of history.
3. **No missed interview step**: once applications start, every OA and round deadline shows up on Today.
4. **No decisions, even on bad days**: sick days, interview days and week 8 all have a plan built in.

**Building rule (unchanged from `roadmap.md`):** V1 is built only on the two remaining build days (Tue 13 and Wed 14 Oct) and then in Sunday WebDev blocks (15:30–17:00, which count as portfolio work). Each feature lands **just before the week that needs it**. Nothing on this list is worth a weekday study block.

---

## At a glance

| When | Item | Needed because | Size |
|---|---|---|---|
| Tue 13 Oct | 0.2 Backups + export ✅ | Restore windows are short; history is the product | 1 h |
| Tue 13 Oct | 0.3 Seed can't overwrite your decisions ✅ | Re-seeding resets backlog order and bonus cuts | 30 min |
| Wed 14 Oct | 0.4 Offline-safe logging ✅ | Commute connectivity; first commute is Thu 15 Oct | 3 h |
| Wed 14 Oct | 0.5 Undo for reviews and flashcards ✅ | One mis-swipe resets a review plan with no way back | 45 min |
| Sun 18 Oct | 1.1 Adaptive DSA ordering (pattern strength) ✅ | Week 2 is "weakest patterns first"; diagnostic ends 21 Oct | 1.5 h |
| Sun 25 Oct | 1.2 Interview pipeline tracker ✅ | Applications start Sun 1 Nov | 1.5 h |
| Sun 1 Nov | 1.3 Off-day and interview-day modes + estimate recalibration ✅ | Interviews and sick days start to appear; projections need real times | 1.5 h |
| Sun 8 Nov | 1.4 Mock interview mode ✅ | Week 7 (from 26 Nov) is timed sets and mocks | 1.5 h |
| Sun 15, 22 Nov | (no build) | Walkthrough #2 and take-home practice need the block | 0 |
| Sun 29 Nov | 1.5 Week-8 sweep + revision sheet ✅ | Week 8 (from 3 Dec) re-solves every FAILED/HINTED problem | 1.5 h |
| Sun 6 Dec | 1.6 Keep-warm mode after 9 Dec ✅ | Interviews will continue after the program ends | 1 h |

If a Sunday item doesn't fit in its block, it slips to the next free Sunday. **It never takes study time.**

---

## Tier 0: Make it unbreakable (Tue 13 – Wed 14 Oct)

> **Status (12 Oct):** 0.2–0.5 are built and tested (unit tests, plus an end-to-end run against a local Postgres with the unchanged schema: offline clear → sync, duplicate replay, flashcard undo, backup download → restore into an empty database with identical data).
>
> **No database changes.** V1 keeps the production schema exactly as deployed: no new columns, no `db push`, no Neon branches. Merging is all a deploy needs. That's why two earlier ideas were dropped: a separate dev database (it needed a Neon branch) and a morning-brief heartbeat (it needed new columns on `Setting`).

### 0.2 Backups and export
**Why:** your attempt history *is* the product (reviews, notes, revision sheet, pattern stats). Your Neon plan's point-in-time restore window may be shorter than the time it takes to notice a problem.
- `GET /api/export` (session-protected) returns every table as one JSON file. Add a "Download backup" link on the Stats page.
- On Sundays the morning cron also emails that JSON as an attachment, so there's an off-site weekly copy with no manual step.

**Done when:** the export restores into an empty database with a small `scripts/restore.ts`, and Today looks identical there.

### 0.3 Seeding can't overwrite your decisions
**Why:** `prisma/seed.ts` upserts `order` and `priority` for existing items. If you fix a typo in `seed/*.json` mid-program and re-seed, every backlog reorder and every "Cut N bonus" decision is silently reverted.
- On update, only touch content fields (`title`, `url`, `hint`, `pattern`, `difficulty`, `estMinutes`). Never touch `order`, `priority`, `status` or `completedOn`. New keys are still created and appended at the end of their track.
- Add a test in `prisma/seed-items.test.ts` (or a pure helper next to it) for the update payload.

**Done when:** moving an item to the top, re-seeding and reloading keeps it at the top.

### 0.4 Offline-safe logging (commute)
**Why:** the service worker already serves cached pages offline, but `logAttempt` and `logFlashcard` are Server Actions. On a train with no signal, a "Got it" swipe or a Clear! fails and the work is lost or has to be re-entered from memory.
- Add a client-side outbox in `localStorage`: when an action fails because the network is down, store the payload and show it as cleared optimistically.
- Replay the outbox on `online`, on app focus, and on the next page load.
- Replays can't double-log without any schema change: the server already accepts only one log per TODO item or PENDING review, so a resend of a log that got through is refused and dropped from the queue.
- The HUD shows a small amber "2 waiting to sync" tag while the outbox isn't empty. That's information, not an error.

**Done when:** in Chrome DevTools with the network offline, clearing 3 flashcards and 1 quest and then going back online leaves exactly 4 attempts in the database, not 0 and not 8.

### 0.5 Undo for reviews and flashcards
**Why:** `undoItem` covers quests but not reviews. A mis-swipe on "Shaky" restarts that card's whole schedule, and a mis-logged rematch can't be fixed.
- `undoReview(reviewId)`: allowed only for reviews completed today. It deletes today's attempt, deletes the follow-up review it created, and sets the review back to `PENDING`.
- On `/review`, add an "Undo" on the toast after each swipe. On Today, cleared rematch cards get the same Undo as quests.

**Done when:** swiping a card the wrong way and tapping Undo leaves the database exactly as before the swipe (with a test on the pure part).

---

## Tier 1: Just-in-time features (Sunday WebDev blocks)

### 1.1 Adaptive DSA ordering by pattern strength (Sun 18 Oct)

> **Built (12 Oct).** Strength = mean of the last 5 solves per pattern: 50 % result (clean 1 / hinted 0.4 / failed 0), 25 % speed against target, 25 % confidence. Phone flashcards don't count (they're recall checks, not solves). Today uses solves logged *before* today, so the list doesn't reshuffle mid-day. Order: pinned problems (Move to top / Add as next now give a negative order), then diagnostics, then rounds over patterns weakest first, with weak patterns (< 50 %) taking two problems per round so one weak pattern can't fill a whole week. No schema change.
**Why:** this is the core of the DSA plan (Features §3 [later]). The week-1 diagnostic is only useful if week 2 actually serves the weakest patterns first. Right now the DSA backlog is a fixed order.
- Add a pure `patternStrength(attempts)` in `lib/` that weights clean rate, time against target (E 15 / M 25 / H 40 min) and confidence. Give it tests.
- `buildToday` orders *unstarted* DSA items by weakest pattern first, keeping backlog order within a pattern. Anything you moved to the top by hand still wins.
- The Stats page "DSA skills" table uses the same function, so what you see is what the queue uses.

**Done when:** after logging two FAILED attempts on Graphs, the next DSA problem on Today is a Graphs problem.

### 1.2 Interview pipeline tracker (Sun 25 Oct)

> **Built (12 Oct).** New **Jobs** tab (`/pipeline`): add in a few seconds (company, role, link, optional next-step date), move forward one tap at a time (▶ OA, ▶ Round 1 … ▶ Offer), or pick any stage including Rejected / No reply; notes save when the box loses focus. Steps due today or tomorrow (or already past, in amber) appear at the top of Today and first in the morning email. Tiles show this program week's count against 5 and the total against 30. Stored as CAREER items with kind `APPLICATION`, kept out of the study queue, backlogs, progress and projections. No schema change.
**Why:** applications start 1 Nov (5+/week, ≥ 30 total). Once OAs and rounds start, a missed deadline costs more than any unsolved problem.
- No new table: an application is a CAREER `Item` with `kind: "APPLICATION"`: `title` = company · role, `url` = posting, `pattern` = stage (`APPLIED → OA → ROUND_n → OFFER | REJECTED | GHOSTED`), `availableOn` = next step date, `hint` = notes.
- A small `/pipeline` page (or a Career tab on Backlog): add in under 10 seconds from a phone, then move to the next stage with one tap.
- Any application with `nextStepOn` today or tomorrow appears **at the top of Today** as a Career card, and in the morning email.
- Stats page: applications this week against the 5/week target.

**Done when:** an OA due tomorrow appears on today's Today page and in the morning email.

### 1.3 Off-day and interview-day modes + estimate recalibration (Sun 1 Nov)

> **Day modes built (12 Oct).** The Easy switch on Today is now a four-way picker: Normal / Easy / Off / Interview. **Off** plans nothing (due flashcards stay, marked optional). **Interview** shows the pipeline block plus a 30-min warm-up of two problems you solved cleanly, from your strongest patterns, easiest first. A day with an interview round in Jobs becomes an interview day automatically; picking Normal overrides it. Off and interview days are left out of the pace, and projections now read the start date from Setting. Stored in `Setting.lowEnergyDates` with suffixes (`:off`, `:interview`, `:normal`; a plain date stays Easy). No schema change. **Recalibration built too (12 Oct):** actual ÷ estimated minutes per track + kind over the last 14 days (3+ samples, clamped 0.6×–1.6×), applied in memory to Today's fill and the projections, never written back. Mocks don't count. Stats lists the factors in use.
**Why:** sick days, travel and real interviews will happen. Today has to stay zero-decision on those days, and the projections have to stay honest.
- **Off day:** budget 0, except due flashcards (optional). Days marked off are excluded from the 7-day pace average, so one sick day doesn't push every projection back.
- **Interview day:** Today shows only a 30-min warm-up (2 easy CLEAN re-solves from your strongest patterns, plus that company's pipeline notes), and everything else waits.
- Stored in the existing `Setting.lowEnergyDates` list with a suffix (`2026-11-03:off`, `2026-11-05:interview`; a plain date stays Easy), so no schema change. Set from the same HUD switch, which becomes a four-way choice: Normal / Easy / Off / Interview.
- **Recalibration:** compare actual against estimated minutes per track and kind over the last 14 days, and scale `estMinutes` of unstarted items with a clamped factor (0.6×–1.6×). Projections and daily fill then match your real pace.
- Fix: `lib/data.ts` computes the program end from `PROGRAM_START`. It should read `Setting.startDate`, like `lib/today.ts` does.

**Done when:** marking yesterday "Off" doesn't change the projected finish dates, and Today on an interview day has a single warm-up section.

### 1.4 Mock interview mode (Sun 8 Nov)

> **Built (12 Oct).** `/mock`: Single (1 medium/hard, 45 min) or Timed set (2 mediums, 60 min), random from problems solved and untouched for 14 days, title and pattern hidden until you finish, clock survives reloads. Logged as ordinary attempts tagged `[Mock]` (no schema change); a miss schedules a timed rematch if none is pending. **Change from the plan:** week 7 gets a timed-set block on Mon/Wed/Fri rather than daily, because daily sets left 2 DSA core problems unfinished in the 8-week simulation. Stats shows mock count, clean rate and median minutes.
**Why:** week 7 is about performing under interview conditions: an unknown problem, a clock, and no hint of the pattern. Re-solving from your own backlog shows you the title and pattern, which gives the answer away.
- "Mock" button on Today (desk): picks a random DONE medium/hard DSA problem not seen in 14 days, **hides title and pattern** (shows just the LeetCode link behind "Reveal problem"), and starts a 45-min timer.
- "2 mediums in 60 min" variant for timed sets.
- The result is logged as a normal attempt with a `mock` flag. Stats shows a mock clean rate and median time, the numbers that matter in week 8.

**Done when:** a mock can be started, timed, logged, and seen in Stats, and the title stays hidden until revealed.

### 1.5 Week-8 sweep + revision sheet (Sun 29 Nov)

> **Built (12 Oct).** In week 8, every pending DSA rematch whose latest result is FAILED/HINTED comes back now, due or not, and while any wait they may fill the whole DSA block. `/notes/sheet` (linked from Journal) prints black on white A4, one page per track, misses first, with your latest real note.
**Why:** the week-8 plan is "re-solve all FAILED/HINTED problems, revise from Notes". Today's queue only shows reviews when they're *due*, so many failed problems wouldn't come up in week 8 at all.
- In the PERFORM phase's last week, `buildToday` pulls every item whose latest attempt is FAILED or HINTED into rematches, weakest pattern first, regardless of due date.
- `/notes/sheet`: a print-friendly revision sheet (one page per track, grouped by pattern, FAILED/HINTED first) for the commute and for the hour before each interview.

**Done when:** on a simulated 3 Dec date, Today's DSA section is all rematches for FAILED/HINTED problems, and the sheet prints cleanly on A4.

### 1.6 Keep-warm mode after 9 Dec (Sun 6 Dec)

> **Built (12 Oct).** From day 57: due reviews, two DSA problems (weakest first), 30 min of system design, flashcards only on the commute, no 10-hour Sunday. Stats shows a New cycle button that restarts the 8 weeks tomorrow.
**Why:** `programWeek` clamps to week 8 forever, so from 10 Dec Today keeps building week-8 lists. Interviews will very likely still be running.
- After the last program day, switch to a lighter steady state: due reviews, 1–2 DSA problems (weakest pattern first), 30 min of system design, and the pipeline.
- Optionally allow "Start new cycle" from Stats, which sets a new `startDate` for a second round.

**Done when:** Today on 10 Dec shows the keep-warm list, not week 8 again.

---

## Rules for changing a live app

- **No schema changes.** New features fit the existing tables (see the notes on 1.2 and 1.3). If one ever truly needs a new column, that's a decision to make explicitly, not a side effect of a feature.
- **Download a backup (Stats) before each deploy.**
- Before each deploy: `npm run build`, `npx vitest run`, `npm run lint`, as in `claude.md`.
- **Deploy on Sunday evening, never on a weekday morning.** If a deploy breaks Today, use Vercel's "Instant Rollback" to the previous deployment first, and debug next Sunday.
- Every new piece of logic goes in a pure function in `lib/` with tests, like `buildToday`.

## Not in V1 (on purpose)

- AI follow-up questions on notes: nice, but it adds an API dependency and cost to a study tool that has to stay reliable.
- Keyboard shortcuts, pattern-strength heatmap, actual-vs-estimate charts: polish for after 9 Dec.
- Web push notifications: still unreliable on iOS; the morning email covers it.
- A separate dev database and a morning-brief heartbeat: both need database changes (a Neon branch, new columns).
- Multi-user anything.
