# Roadmap

Two parts: **build the app (3 days)**, then **use it (8 weeks)**. The V1 plan (reliability, then just-in-time features built in Sunday WebDev blocks) is in [`roadmap-v1.md`](roadmap-v1.md).

---

## Part A: Build (Mon 12 → Wed 14 Oct 2026)

> **Scaffolding note:** `create-next-app` refuses to run in a folder that already has these `.md` files. Scaffold into a temp folder (`npx create-next-app@latest escape-tmp --ts --tailwind --app --eslint`), then move its contents into this folder.

### Day 1: Data + Today (the core)
- [x] Scaffold Next.js + Tailwind + shadcn/ui, Prisma + Neon, Vitest.
- [x] `prisma/schema.prisma`:
  - `Item` (id, track, title, url, pattern, difficulty, mode, estMinutes, priority, order, unlocksTitle?, status)
  - `Attempt` (id, itemId, date, result, minutes, confidence, note)
  - `Review` (id, itemId, dueDate, step, mode, done)
  - `Setting` (startDate, lowEnergyDates[])
- [x] `prisma/seed.ts` loads `seed/*.json`, builds LeetCode URLs from slugs and YouTube search URLs from queries.
- [x] `lib/queue.ts`: pure `buildToday()` with Vitest tests (weekday vs. Sunday, phase budgets, reviews first, low-energy mode).
- [x] Today page (Commute/Desk tabs), item cards, the "Done" sheet, and a Server Action `logAttempt()` returning `{ success, data?, error? }`.

### Day 2: Review loop + mobile
- [x] `lib/review.ts`: fixed-interval scheduler (Features §4) + tests.
- [x] `unlocks` follow-ups (watching a video creates its "recall" item).
- [x] Review flashcard page, Notes page, Backlog page (add/reorder/STRETCH).
- [x] Progress page: per-track bars + projected finish date.
- [x] Mobile layout, bottom nav, PWA manifest.

### Day 3: Ship
- [x] Single-user auth (password env var → signed cookie, checked in `proxy.ts`).
- [x] `/api/cron/morning` + Resend email + `vercel.json` cron `30 1 * * *`.
- [ ] Deploy to Vercel, install the PWA on your phone, then a real dry run of Tuesday's list.
- [x] README: problem, queue algorithm, screenshots (portfolio).

**Rule:** if a feature isn't done by Mon 12 Oct night, it moves to "later". **Tuesday 13 Oct you study, not build.** (The start moved up from Thu 15 Oct; weeks now run Tue–Mon.) Polish only on a Sunday WebDev block (it counts as portfolio work).

---

## Extension (decided Wed 2 Dec 2026)

Too little of the plan was done by week 8, so the program now runs to **Sun 31 Jan 2027** (111 days) and adds an **AI engineering** track (`seed/ai.json`, `seed/ai-guides.json`):
- Weeks 3–14 are Build, weeks 15–16 Perform: timed sets on week-15 Mon/Wed/Fri, then the catch-up on every FAILED/HINTED problem in week 16 (26–31 Jan). Keep-warm starts Mon 1 Feb.
- No more commute/desk split: Mon–Sat is one 6-hour pool, Sunday 12 hours. Build weekdays: flashcards 30, DSA 105, HLD 45, LLD 60, WebDev 45, AI 75 (career tasks come from Sunday's block). Sunday: contest 90, DSA 90, LLD 120, HLD 90, WebDev 90, AI 90, catch-up 60, career 60, retro 30.
- AI has 9 sections in a fixed order. Each section's checked resources go on the commute, then its in-app guide, then desk build parts that grow one portfolio project.
- Simulated from 3 Dec with everything still open (the worst case), every core item in DSA, HLD and AI finishes by 28 Jan; LLD (31/34) and WebDev (62/65) are a few items short, and Career 20/22.
- Needs one database change: `AI` added to the `Track` enum (`npx prisma db push`, additive). Then `npx prisma db seed` adds the AI items and removes the two old WebDev AI items you hadn't started.

## Part B: The 8 Weeks (Tue 13 Oct → Mon 7 Dec 2026, extended to Sun 31 Jan 2027)

| Week | Dates | Phase | Focus | Sunday |
|---|---|---|---|---|
| 1 | 13–19 Oct | Get back up to speed | DSA diagnostic (1 medium per pattern), C++ STL warm-up, HLD fundamentals videos, OOP/SOLID refresh | 18 Oct: first contest, LLD Parking Lot |
| 2 | 20–26 Oct | Get back up to speed | Weakest patterns first; design patterns; caching/sharding/replication | 25 Oct: resume rewritten for SWE roles |
| 3 | 27 Oct–2 Nov | Build | DSA ~3/day; HLD case studies begin; WebDev project walkthrough #1 | 1 Nov: **start applying (5+/week)** |
| 4 | 3–9 Nov | Build | Graphs/DP depth; LLD: Splitwise, BookMyShow | 8 Nov: HLD mock (URL shortener / rate limiter) |
| 5 | 10–16 Nov | Build | Hard problems in strong patterns; Next.js/React fundamentals | 15 Nov: walkthrough #2 recorded |
| 6 | 17–23 Nov | Build | Finish CORE backlog; HLD: chat, feed, video streaming | 22 Nov: take-home practice (3 h app build) |
| 7 | 24–30 Nov | Perform | Timed sets (2 mediums in 60 min), daily mock designs, peer mocks | 29 Nov: full mock loop (DSA + LLD + HLD) |
| 8 | 1–7 Dec | Perform | Re-solve all FAILED/HINTED problems, revise from Notes, interviews | 6 Dec: final mock + retro |

### Success criteria by 7 Dec
- ~120 DSA problems logged, ≥ 70 % CLEAN on second attempt, mediums in ≤ 25 min.
- ~25 HLD topics designable from memory; ~10 LLD problems implemented on GitHub.
- 2–3 polished project walkthrough stories + this app deployed as a portfolio piece.
- ≥ 30 applications sent; interviews in progress.
