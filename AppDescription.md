# App Description: Escape — 8-Week Interview Prep Autopilot

## 1. Purpose
Escape started as a single-user prep app for moving from a core electrical job to a **remote-first, product-based software role (≥ 20 LPA)**. Since Dec 2026 anyone can sign up: each account chooses an auto-planned program (its own tracks, days and hours) or self-study, and the original history belongs to the owner's account.

Its single job is to **remove the daily decision of "what should I practice, revise or learn today?"** You open the app and it already shows today's list. Each item has a link, a timer and a way to log it.

## 2. The User
- About 1000 LeetCode problems solved before, but no hands-on coding for about 10 months. **The goal is to get back up to speed, not to learn from scratch.**
- Interview language: **C++**. WebDev stack: **Next.js + TypeScript** (past projects on GitHub).
- No LeetCode Premium, so no company-tagged frequency data.
- Uses both laptop and mobile.

## 3. Time Budget (fixed, known)
| Day | Duration | What it holds |
|---|---|---|
| **Mon–Sat** | 6 h/day | One list: due flashcards first, then each track's time, where practice (timed DSA, recalls, implements, builds) and learning (lectures, reading) take turns |
| **Sunday** | 12 h | Contest, upsolving, LLD machine coding, HLD mock design, WebDev, AI engineering, review catch-up, applications, weekly retro |

Weekly: **6 × 6 h + 12 h = 48 h**. There are no commute or desk slots (changed on 2 Dec 2026; until then the weekday was 3 h of commute watching on the phone plus 3 h at the desk, and Sunday was 10 h).

**Timeline:** Tue 13 Oct 2026 → Sun 31 Jan 2027 (111 days; weeks run Tue–Mon). The program was planned as 8 weeks to Mon 7 Dec and extended on 2 Dec, when the AI engineering track was added. The app was built before the start.

## 4. Tracks
1. **DSA**: about 120 frequently asked LeetCode problems grouped by pattern, solved **timed, in C++**. A diagnostic in week 1 finds weak patterns; the queue then gives those patterns more problems.
2. **HLD**: watch on the commute (Gaurav Sen and others), then **design it from memory** at the desk the next day.
3. **LLD**: refresh design patterns, then **implement** machine-coding problems in C++ and push them to GitHub.
4. **WebDev**: turn past Next.js projects into interview stories, plus JS/TS/React/Next fundamentals and take-home practice.
5. **AI engineering** (from 2 Dec): LLM fundamentals, Python backend, tool calling and streaming, RAG, agents (LangGraph, MCP), evals, production, DevOps and AI coding tools. Checked videos, articles and papers on the commute, an in-app guide per section, and one portfolio project built at the desk across the sections.
6. **Career**: applications, resume and LinkedIn. A weekly target from week 3, so "prepare first, apply later" doesn't use up the whole 2 months.

## 5. Core Principles
- **No calendar, only backlogs.** Each track is an ordered backlog. "Today" is generated on demand, so nothing is ever overdue and nothing needs to roll over.
- **Reviews come first.** Due spaced-repetition reviews always appear at the top of Today.
- **Measure what interviews reward.** Log *solved without hints?*, *time taken* and *could explain it?*, not only a confidence score.
- **Projections, not alarms.** A calm projected finish date shows whether to cut scope. Red error states are never shown.
- **One pool of time a day.** Items have a `mode`: learning (watch or read) or practice (do). Within each track the two take turns, so watching never runs ahead of doing; neither is tied to a time slot or a device.

## 6. Daily Workflow
1. **07:00**: morning email with today's list.
2. **Commute (mobile)**: watch the lectures in the commute queue, mark them watched, and clear review flashcards.
3. **Desk (laptop)**: due reviews, then timed DSA, then the SD recall or LLD task, then WebDev.
4. **Log**: for each item, record clean / hinted / failed, minutes taken, confidence 1–5, and a 2-line takeaway. The app schedules the next review automatically.

## 7. Technical Stack
- Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui; installable PWA for mobile
- Neon (serverless Postgres) + Prisma
- Server Actions for mutations; Route Handler for the cron job
- Resend for the morning email, triggered by Vercel Cron
- Vitest for the queue and scheduling logic
- Built-in accounts (since Dec 2026): email + password (scrypt), database sessions, rate-limited login and signup; one workspace per account, every query scoped to it

This app is also a **portfolio project**. Deploy it, keep the repo public, and explain the queue algorithm in the README.
