# App Description: Escape — 8-Week Interview Prep Autopilot

## 1. Purpose
Escape is a single-user prep app for moving from a core electrical job to a **remote-first, product-based software role (≥ 20 LPA)**.

Its single job is to **remove the daily decision of "what should I practice, revise or learn today?"** You open the app and it already shows today's list. Each item has a link, a timer and a way to log it.

## 2. The User
- About 1000 LeetCode problems solved before, but no hands-on coding for about 10 months. **The goal is to get back up to speed, not to learn from scratch.**
- Interview language: **C++**. WebDev stack: **Next.js + TypeScript** (past projects on GitHub).
- No LeetCode Premium, so no company-tagged frequency data.
- Uses both laptop and mobile.

## 3. Time Budget (fixed, known)
| Slot | When | Duration | Device | Suited for |
|---|---|---|---|---|
| **Commute** | Mon–Sat | 3 h/day | Mobile | Watching: HLD lectures, WebDev lectures, mock-interview recordings, review flashcards |
| **Desk** | Mon–Sat | 3 h/day | Laptop | Doing: timed DSA, LLD coding, HLD design from memory, WebDev hands-on |
| **Sunday** | Sun | 10 h | Laptop | Contest, machine coding, mock designs, project walkthroughs, applications, weekly review |

Weekly: **18 h commute + 18 h desk + 10 h Sunday = 46 h**. Over 8 weeks that's about 225 h of focused work plus about 145 h of watching.

**Timeline:** Tue 13 Oct 2026 → Mon 7 Dec 2026 (8 weeks, Tue–Mon). The app was built before the start.

## 4. Tracks
1. **DSA**: about 120 frequently asked LeetCode problems grouped by pattern, solved **timed, in C++**. A diagnostic in week 1 finds weak patterns; the queue then gives those patterns more problems.
2. **HLD**: watch on the commute (Gaurav Sen and others), then **design it from memory** at the desk the next day.
3. **LLD**: refresh design patterns, then **implement** machine-coding problems in C++ and push them to GitHub.
4. **WebDev**: turn past Next.js projects into interview stories, plus JS/TS/React/Next fundamentals and take-home practice.
5. **Career**: applications, resume and LinkedIn. A weekly target from week 3, so "prepare first, apply later" doesn't use up the whole 2 months.

## 5. Core Principles
- **No calendar, only backlogs.** Each track is an ordered backlog. "Today" is generated on demand, so nothing is ever overdue and nothing needs to roll over.
- **Reviews come first.** Due spaced-repetition reviews always appear at the top of Today.
- **Measure what interviews reward.** Log *solved without hints?*, *time taken* and *could explain it?*, not only a confidence score.
- **Projections, not alarms.** A calm projected finish date shows whether to cut scope. Red error states are never shown.
- **Phone for watching and reviewing, laptop for doing.** Items have a `mode` (COMMUTE / DESK) and each device shows the matching list.

## 6. Daily Workflow
1. **07:00**: morning email with today's commute list and desk list.
2. **Commute (mobile)**: watch the lectures in the commute queue, mark them watched, and clear review flashcards.
3. **Desk (laptop)**: due reviews, then timed DSA, then the SD recall or LLD task, then WebDev.
4. **Log**: for each item, record clean / hinted / failed, minutes taken, confidence 1–5, and a 2-line takeaway. The app schedules the next review automatically.

## 7. Technical Stack
- Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui; installable PWA for mobile
- Neon (serverless Postgres) + Prisma
- Server Actions for mutations; Route Handler for the cron job
- Resend for the morning email, triggered by Vercel Cron
- Vitest for the queue and scheduling logic
- Single-user auth: password from an environment variable, stored in a signed cookie and checked in middleware

This app is also a **portfolio project**. Deploy it, keep the repo public, and explain the queue algorithm in the README.
