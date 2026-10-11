# Feature Specifications

Features marked **[v0]** must ship in the 3-day build (12–14 Oct). Everything else is **[later]**.

---

## 1. Backlogs & Items [v0]
Every unit of work is an **Item** that belongs to a track (`DSA | HLD | LLD | WEBDEV | CAREER`).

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
A **pure function** with unit tests: `buildToday(date, items, attempts, settings) → { commute: Item[], desk: Item[] }`.

1. **Day type**: Mon–Sat gives `commute = 180 min` and `desk = 180 min`. Sunday gives `desk = 600 min` using the Sunday template (§6).
2. **Reviews first, inside their own track**: due DSA re-solves lead the DSA section (capped at 60 % of it, so new problems keep flowing); LLD/HLD desk reviews lead System Design; flashcards lead the commute list (max 30 min). Overflow waits until tomorrow.
3. **Per-track budgets by phase** (desk minutes, Mon–Sat). Time that System Design, WebDev or Career can't use (nothing unlocked yet, backlog finished) **goes to DSA**:

   | Phase | Weeks | DSA | HLD/LLD | WebDev | Career |
   |---|---|---|---|---|---|
   | Get back up to speed | 1–2 | 120 | 45 | 15 | 0 |
   | Build | 3–6 | 90 | 60 | 20 | 10 |
   | Perform | 7–8 | 60 (timed sets) | 60 (mock designs) | 30 | 30 |

   HLD leads System Design on Mon/Wed/Fri, LLD on Tue/Thu/Sat.
4. **Fill each track's budget** with the next unfinished items in backlog order. An empty section may take one item up to 2× its budget; anything longer (e.g. 2-h LLD builds, the 3-h take-home) waits for Sunday. DSA ordering is adaptive (§3).
5. **Commute slot** gets the next COMMUTE items, interleaved HLD → WebDev → LLD. New HLD videos pause while 3 recalls are waiting (LLD: 2), so watching never runs far ahead of doing. Spare commute time shows a "Free listening" card (mock interviews).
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

## 6. Sunday Template (10 h) [v0]
| Block | Duration | Activity |
|---|---|---|
| 08:00–09:30 | 1.5 h | LeetCode Weekly Contest (live, timed) |
| 09:30–10:30 | 1 h | Upsolve contest problems + week's DSA re-solves |
| 11:00–13:00 | 2 h | LLD machine coding: full problem in C++, interview conditions |
| 14:00–15:30 | 1.5 h | HLD mock: 45 min whiteboard design, then compare with references |
| 15:30–17:00 | 1.5 h | WebDev: project walkthrough recording / portfolio polish |
| 17:00–18:00 | 1 h | Review queue catch-up |
| 18:00–19:00 | 1 h | Career: 5+ applications, resume and LinkedIn tweaks (from week 3) |
| 19:00–19:30 | 0.5 h | Weekly retro: app shows stats, pick next week's focus |

---

## 7. Progress & Projection [v0: simple / later: charts]
- Per-track progress: done / total CORE items.
- **Projected finish date** per track = remaining minutes ÷ rolling 7-day average of minutes per day. Shown neutrally, e.g. "on track", or "~6 days past 9 Dec, cut 8 STRETCH items?" with a one-click cut.
- **[later]** Pattern-strength heatmap and actual-vs-estimated time chart.

---

## 8. Morning Email [v0]
- Vercel Cron at `30 1 * * *` UTC (= 07:00 IST) calls `/api/cron/morning`, protected by `CRON_SECRET`.
- Contents: commute list (with links), desk list, reviews due, projected finish date, and yesterday's summary.
- Sent via Resend. No web push: it's unreliable on iOS, and email is enough for one user.

---

## 9. Later Ideas
- AI follow-up questions on a logged solution or design note ("What if the input streams?").
- Interview pipeline tracker (applied → OA → rounds → offer) once interviews start.
- Mock-interview mode: random previously solved problem, title hidden, 45-min timer.
