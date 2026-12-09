# Feature Specifications

Features marked **[v0]** must ship in the 3-day build (12–14 Oct). Everything else is **[later]**.

---

## 1. Backlogs & Items [v0]
Every unit of work is an **Item** that belongs to a track (`DSA | HLD | LLD | WEBDEV | AI | CAREER`). The AI engineering track was added on 2 Dec 2026, when the program was extended to Sun 31 Jan 2027 (111 days, 16 weeks).

| Field | Notes |
|---|---|
| `title`, `url` | DSA URL is built from the LeetCode slug. Video links use YouTube *search* URLs, so they never break |
| `pattern` / `topic` | e.g. `Sliding Window`, `Caching` |
| `difficulty` | DSA only |
| `mode` | `COMMUTE` (mobile, watch/read) or `DESK` (laptop, do) |
| `estMinutes` | Starting estimate; recalibrated from actual times |
| `priority` | `CORE` or `STRETCH`. Scope cuts drop STRETCH items first |
| `order` | Position in the track backlog |
| `unlocks` | Optional follow-up item created when this one is done (e.g. *Watch: Consistent Hashing* → *Recall: Design consistent hashing from memory*) |

Seed data lives in `seed/*.json` and is loaded with `npx prisma db seed`.

---

## 2. The "Today" Generator [v0]
A **pure function** with unit tests: `buildToday(date, items, reviews, settings) → { sections: Section[] }`, one list for the whole day.

1. **Day type**: one pool of time, no commute or desk slots. Mon–Sat is 6 h (360 min); Sunday is 12 h (720 min) on the Sunday template (§6).
2. **Reviews first**: due flashcards open the day (max 30 min); due DSA re-solves lead the DSA section (capped at 60 % of it, so new problems keep flowing); HLD/LLD practice reviews lead their sections. Overflow waits until tomorrow.
3. **Per-track budgets by phase** (minutes, Mon–Sat; `DAILY_BUDGET` in `lib/program.ts`). DSA gets whatever the other tracks leave; time DSA can't use then goes to WebDev, LLD, AI and HLD, and only then does a "Free time" card appear:

   | Phase | Weeks | Cards | DSA | HLD | LLD | WebDev | AI | Career |
   |---|---|---|---|---|---|---|---|---|
   | Get back up to speed | 1–2 | 30 | 150 | 60 | 60 | 30 | 30 | 0 |
   | Build | 3–14 | 30 | 105 | 45 | 60 | 45 | 75 | 0 (Sunday block) |
   | Perform | 15–16 | 30 | 120 (incl. timed sets) | 45 | 45 | 30 | 60 | 30 |
   | Keep warm | from 1 Feb | 30 | 75 | 15 | 15 | 0 | 30 | 0 |

   Week 15 has the Mon/Wed/Fri timed sets; week 16 (26–31 Jan) is the catch-up on every FAILED/HINTED problem. From day 112 (Mon 1 Feb) Today runs the keep-warm plan (practice only, no new lectures).
4. **Fill each track's budget**: its practice items (problems, recalls, implements, builds) and learning items (videos, reading) take turns, in backlog order, core before bonus; which goes first swaps every day. An empty section may take one item up to 2× its budget; anything longer (the 3-h take-home) waits for Sunday or a day with spare time. Weekday WebDev takes items up to 45 min. DSA ordering is adaptive (§3).
5. **Watching never runs far ahead of doing**: new HLD videos pause while 3 recalls are waiting (LLD: 2 implements; AI: all new reading pauses while 2 build parts wait).
6. Unfinished items stay at the front of their backlog and show up again tomorrow, so **no rollover logic is needed**.
7. **Low-energy day** toggle: halves every budget and keeps reviews plus 1 DSA problem.

---

## 3. DSA: Getting Back Up to Speed + Adaptive Ordering
- **[v0] Diagnostic (week 1):** one medium per pattern (flagged `diagnostic: true`), solved timed in C++ with no hints.
- **[v0] Attempt log:** `result: CLEAN | HINTED | FAILED`, `minutes`, `confidence 1–5`, takeaway note.
- **[later] Pattern strength** = weighted mix of clean-solve rate, time against target (E 15 / M 25 / H 40 min) and confidence. Weakest patterns move to the front of the DSA backlog.
- **[later] Sunday contest logging:** LeetCode Weekly Contest (Sun 08:00 IST) is logged as one DSA session. Upsolved problems go into the backlog.
- **Without Premium:** "most asked" is approximated by the overlap of free well-known lists (NeetCode 150, Blind 75, LeetCode Top Interview 150) and recent interview-experience posts. Problems can be added from the UI at any time.

---

## 4. Spaced Review [v0: fixed intervals]
| Track | Trigger | Review schedule | Review format |
|---|---|---|---|
| DSA | `HINTED` / `FAILED`, or confidence ≤ 2 | **Re-solve** at +3, +10, +25 days | DESK, timed |
| DSA | `CLEAN`, confidence 3 | +7, +21 days | COMMUTE flashcard: "Pattern + approach for X?" |
| DSA | `CLEAN` and confidence ≥ 4 | One recall check at +21 days | COMMUTE flashcard: "Pattern + approach for X?" |
| HLD | After the recall item is done | +7, +21 days (+2, +9, +23 if confidence ≤ 2) | COMMUTE flashcard: components, bottleneck, 2 tradeoffs |
| LLD | After implementation | +14 days | DESK: re-draw the class diagram in 10 min |
| WebDev | After a fundamentals topic | +7 days | COMMUTE flashcard |
| AI | After a section's guide | +7, +21, +45 days (+3, +10, +25 if it didn't click) | COMMUTE flashcard: its interview questions |
| AI | After each build part | +14, +45 days | COMMUTE flashcard: explain what you built and why |

A review counts as successful when it's `CLEAN` with confidence ≥ 3; it then moves to the next interval. Otherwise it restarts at the first interval.

---

## 5. Logging & Notes [v0]
- **One tap to start** an item, which starts a timer. **One tap to finish** opens the log sheet: result, minutes (pre-filled from the timer), confidence and note.
- Structured note prompts:
  - **DSA:** pattern → key insight → time/space complexity → edge case.
  - **HLD:** requirements → core components → bottleneck → tradeoffs.
  - **LLD:** entities → pattern(s) used → GitHub link.
  - **WebDev:** STAR story or a 5-line concept summary.
- Notes become the review flashcards and a final **revision sheet** for week 8.

---

## 6. Sunday Template (12 h) [v0]
Each track block takes that track's practice and learning items, like a weekday. Time a block can't use goes to DSA upsolving.

| Block | Duration | Activity |
|---|---|---|
| 08:00–09:30 | 1.5 h | LeetCode Weekly Contest (live, timed) |
| 09:30–11:00 | 1.5 h | Upsolve contest problems + DSA re-solves and problems |
| 11:00–13:00 | 2 h | LLD machine coding: full problem in C++, interview conditions |
| 14:00–15:30 | 1.5 h | HLD mock design and lectures |
| 15:30–17:00 | 1.5 h | WebDev: long tasks first (walkthrough recording, take-home), then exercises |
| 17:00–18:30 | 1.5 h | AI engineering |
| 18:30–19:30 | 1 h | Review queue catch-up |
| 19:30–20:30 | 1 h | Career: 5+ applications, resume and LinkedIn tweaks |
| 20:30–21:00 | 0.5 h | Weekly retro: app shows stats, pick next week's focus |

---

## 7. Progress & Projection [v0: simple / later: charts]
- Per-track progress: done / total CORE items.
- **Projected finish date** per track = remaining minutes ÷ rolling 7-day average of minutes per day. Shown neutrally, e.g. "on track", or "~6 days past 31 Jan, cut 8 STRETCH items?" with a one-click cut.
- **[later]** Pattern-strength heatmap and actual-vs-estimated time chart.

---

## 8. Morning Email [v0]
- Vercel Cron at `30 1 * * *` UTC (= 07:00 IST) calls `/api/cron/morning`, protected by `CRON_SECRET`.
- Contents: today's list as one list, in Today's order (with links), reviews due, projected finish date, and yesterday's summary.
- Sent via Resend. No web push: it's unreliable on iOS, and email is enough for one user.

---

## 9. Later Ideas
- AI follow-up questions on a logged solution or design note ("What if the input streams?").
- Interview pipeline tracker (applied → OA → rounds → offer) once interviews start.
- Mock-interview mode: random previously solved problem, title hidden, 45-min timer.

---

## 10. Accounts, plans and Study (Dec 2026)
- **Accounts:** open signup with email + password, no third-party auth (`lib/accounts.ts`). Login and signup are rate-limited; sessions live in the database (only a token hash is stored) and slide forward with use. Account page: change password (signs out other devices), sign out the others, download a backup, morning brief on/off, delete the account. No reset email: `scripts/reset-password.ts`.
- **Workspaces:** every account has its own copy of the generic syllabus (no owner walkthroughs or owner career plan; generic career tasks dated from its own start). The original owner's account keeps the existing history.
- **Onboarding:** *Auto-planned* (tracks, days, start date, weekday and Sunday hours, with a preview of whether the core work fits) or *Self-study*. Changeable any time from Account.
- **A plan of your own** (`lib/plan.ts`): left-out tracks give their minutes to the kept ones in proportion; the day is scaled to your hours; Sunday 0 h = rest day; phases scale with the program length (Reactivate 2 weeks if ≥ 6 weeks; Perform the last 2 weeks, or 1 under 6). The original plan reproduces the old budgets exactly.
- **Study** (`/study`): any track, any order, a Continue pointer, switch tracks mid-day. Finishing an item marks it done everywhere, but Study's notes, time and flashcards (`source: STUDY`) never show on Today, Cards, the Journal or Stats, and Study work never fills Today's budgets: it's extra on top of the plan. Study has its own flashcards (`/study/cards`) and rematches. Leaving the auto-planned program moves its pending reviews into Study.
