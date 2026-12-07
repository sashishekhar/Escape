# Escape

**An interview-prep planner that decides what to study today, so you don't have to.**

I built Escape for my move from core electrical engineering into software. My constraints are fixed: 6 hours on weekdays and 12 on Sunday (it started as 3 hours of commute plus 3 at a desk, and 10 on Sunday), across DSA, HLD, LLD, WebDev and (added later) AI engineering, from 13 Oct 2026 to 31 Jan 2027. Generic to-do apps left me spending my best energy deciding *what* to do. Escape opens on one screen with today's list already built.

## How it works

### Backlogs, not a calendar
Most planners pin tasks to dates. When you miss a day, everything turns red and has to be shuffled. Escape keeps an **ordered backlog per track** and generates "Today" on demand:

```
buildToday(date, items, reviews) → { sections: Section[] }   // one list, one pool of time
```

- **Reviews first:** due spaced-repetition reviews lead their track's section, capped (e.g. 60 % of DSA time) so new problems keep flowing.
- **Per-phase time budgets:** weeks 1–2 are mostly DSA (getting back up to speed), weeks 3–6 are balanced, weeks 7–8 move toward mock interviews.
- **Unused time goes to DSA:** if system design has nothing unlocked yet, its minutes go to DSA instead of being lost.
- **Learn → recall pairs:** watching a system-design video unlocks a "design it from memory" task *the next day*. New videos pause while 3 recalls are waiting, so watching never runs ahead of doing.
- **Unfinished work just stays at the front of its backlog.** Nothing is ever "overdue", and no rollover logic is needed.

`buildToday` is a pure function. Its tests include a **simulation of all 8 weeks over the real syllabus**. That simulation found two planning bugs before launch: unused time was being thrown away, and a 4-hour task could never fit in any day.

### Spaced repetition tuned for interviews
| Outcome | Next |
|---|---|
| DSA solved with hints, failed, or low confidence | Timed **re-solve** at +3, +10, +25 days |
| DSA solved cleanly | Phone flashcard at +7/+21 (or +21 if very confident) |
| HLD recalled from memory | Flashcards at +7, +21 |
| LLD implemented | Redraw the class diagram at +14 |

A failed review restarts the plan from the first interval.

### Projections instead of alarms
Each track shows a projected finish date (remaining core minutes ÷ the last 7 days' pace). If a track is behind, one click skips just enough optional ("stretch") items to finish on time.

## Features
- **Today:** one list for the whole day, from one pool of time (each track's practice and learning take turns), a timer that survives reloads, one-tap logging (result, minutes, confidence, takeaway), undo, and a low-energy mode that halves budgets.
- **Review:** swipeable flashcards built from your own notes.
- **Notes:** searchable takeaways grouped by track and pattern. This becomes the week-8 revision sheet.
- **Backlog:** reorder, mark core/stretch, skip or restore, add items (pasting a LeetCode link fills in the title).
- **Progress:** projections per track, and DSA patterns ranked by how often the first attempt was solved cleanly.
- **Morning email** at 07:00 IST (Vercel Cron → Resend).
- **Installable PWA** with an offline cache of pages you've opened.

## Stack
Next.js 16 (App Router, Cache Components, Server Actions) · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) · Prisma 7 + Neon Postgres · Vitest · Resend · Vercel Cron

```
lib/queue.ts        buildToday(): the planner (pure, tested)
lib/review.ts       spaced-repetition plans
lib/projection.ts   finish-date projection + scope-cut suggestion
prisma/seed-items.ts  syllabus → items; seed-items.test.ts runs the 8-week simulation
app/actions/        Server Actions, all returning { success, data?, error? }
proxy.ts            single-user auth gate (HMAC-signed session cookie)
app/api/cron/morning  morning email
seed/*.json         syllabus: 110 LeetCode problems with revision blocks, 36 HLD topics, 45 LLD lectures and builds, WebDev, AI engineering (9 sections, 90 checked resources, 27 build parts), career
```

## Running locally
```bash
cp .env.example .env          # fill in DATABASE_URL, APP_PASSWORD, ...
npm install
npx prisma db push
npx prisma db seed            # safe to re-run: refreshes content, keeps progress
npm run dev
npx vitest run
```
Preview the morning email: `curl -H "Authorization: Bearer $CRON_SECRET" "localhost:3000/api/cron/morning?dry=1"`.

## Deploying (Vercel)
1. Import the repo. Set `DATABASE_URL`, `APP_PASSWORD`, `RESEND_API_KEY`, `EMAIL_TO`, `CRON_SECRET` (and optionally `APP_URL`, `EMAIL_FROM`).
2. `vercel.json` schedules the cron at `30 1 * * *` UTC (07:00 IST).
3. Open the site on your phone → *Add to Home Screen*.
4. Optional: the public demo at `/demo` (a temporary sample workspace for visitors, no login). Setup, migration and limits are in [DEMO.md](DEMO.md).
