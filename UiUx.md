# UI/UX Specifications

## 1. Principles
- **Zero decisions on open.** The first screen is always Today (the quest log), with the next item first.
- **One list, any device.** Today shows a single list on phone and laptop alike. The planner still budgets commute (watch/read) and desk (do) time separately, but the screen doesn't split them.
- **Calm, even in a game.** No red, no "GAME OVER", no overdue badges. Being behind is shown in amber as information. Unfinished quests just appear again.
- **Retro game theme ("8-bit quest log").** Game language is flavour, not a barrier: every game term sits next to a plain one (e.g. "Rematch 1/3" = timed re-solve).
- Plain shadcn/ui and Tailwind, restyled through tokens and a few utilities. No canvas, shader or animation libraries.

## 2. Design Tokens (dark only)
Defined in `app/globals.css` as Tailwind theme colours, so classes like `bg-panel` and `text-dsa` work.

| Role | Token | Value |
|---|---|---|
| Screen background | `ink` | `#0b0b16` |
| Panels / cards | `panel`, raised `panel-2` | `#15152a`, `#1d1d38` |
| Panel edge | `edge` | `#34345e` |
| Muted text | `dim` | `#8f8cbf` |
| Primary action ("CLEAR!", active tab) | `coin` | `#ffec27` |
| DSA | `dsa` | `#00e436` |
| HLD | `hld` | `#29adff` |
| LLD | `lld` | `#8b7dff` |
| WebDev | `web` | `#ff77a8` |
| AI engineering | `ai` | `#ffccaa` |
| Career | `career` | `#c2c3c7` |
| Reviews due / needs work / behind | `rematch` | `#ffa300` |

Result colours: Clean = `dsa`, Hinted = `coin`, Failed = `rematch` (`RESULT_STYLE`).

**Type:**
- *Press Start 2P* (`font-pixel`) for HUD labels, titles, tags and buttons, at explicit px sizes (8–18px).
- *VT323* (`font-sans`) for all reading text. The Tailwind text scale is enlarged in `globals.css` (e.g. `text-sm` = 18px) because VT323 runs small.

**Shape and utilities:**
- `--radius: 0`: everything is square.
- `pixel-box`: 2px edge + hard 4px black drop shadow.
- `pixel-btn`: black border + shadow; it shifts down-right when pressed.
- `animate-blink` and `animate-stamp` (stepped animations) are disabled under `prefers-reduced-motion`.
- A fixed scanline overlay on `body::after` gives the CRT look.

**Shared components** (`components/retro.tsx`):
- `HudLabel`, `PixelTitle`, `PixelTag`
- `PixelBar`: a segmented HP/XP bar
- `PX_BTN.{primary,secondary,ghost,icon}` and `PX_TOGGLE` class presets for shadcn `Button` / `ToggleGroupItem`

## 3. Screens (nav name → route)

### 3.1 Quests: Today (`/`)
- **HUD panel:** `World 3-4 · Build` (week–day of week), date, **Easy mode** switch (low-energy day), and a segmented bar showing today's progress (`Cleared 2/10 · 1h 10m / 5h 43m`).
- **One list, no tabs** (`mergeSlots` in `lib/queue.ts`): Quick cards (due flashcards) first, then the desk sections in planner order, then Watch & learn and Free listening.
- **Sections** get a `▸` title that turns into a green `★` once every quest in it is cleared. Fixed blocks have game names: Boss fight (contest), Save point (retro), Side quest (free listening), Quick cards (flashcards), Rematches (review catch-up).
- **Quest card:**
  - track colour stripe, a `[TRACK]` tag (or `Rematch 1/3` / `Card 1/2` for reviews), pattern, difficulty as ★/★★/★★★, and minutes;
  - buttons: **Open**, **▶ Start** (timer) and **Clear!** (primary).
  - Cleared cards dim, strike through the title and show a tilted green **CLEAR!** stamp, plus Undo.
- **Clear!** opens the "Quest report" sheet (bottom on mobile, right on desktop): result (Clean / Hinted / Failed), confidence 1–5, minutes pre-filled from the timer, and a structured takeaway.

### 3.2 Cards: Review (`/review`)
- One flashcard at a time with a deck progress bar: recall out loud → **▶ Reveal note** → **◀ Shaky** / **Got it ▶**. You can also swipe left or right on a phone.
- Rematches (desk re-solves) due today are linked back to Quests. The next 7 days' load is shown as chips.

### 3.3 Backlog (`/tracks/[track]`)
- Track switcher, Open / Done / Skipped filter, and numbered quest order.
- Per item: move to top, up or down; Make bonus/core (STRETCH = "bonus"); Skip/Restore. **+ Add** opens a sheet (pasting a LeetCode URL fills in the title).

### 3.4 Stats: Progress (`/progress`)
- Stat tiles: time played, days active, quests, rematches.
- Per track: a segmented bar in the track colour, projected finish (amber when behind), and a "Cut N bonus" button.
- DSA skills table, weakest first, with mini 5-segment bars for the clean rate.

### 3.5 Journal: Notes (`/notes`)
- Search plus a track filter. Notes are grouped by track · pattern, with a result tag and date. This becomes the week-8 revision sheet.

### 3.6 Login (`/login`) and signup (`/signup`)
- A title screen: big ESCAPE wordmark, email + password panel, **▶ Start**, and a blinking "Press start". Signup is the same screen with **▶ New game**.

### 3.7 Onboarding (`/onboarding`)
- Two big choices, Auto-planned and Self-study. Auto-planned adds track cards (with core hours left), days with quick chips (30 / 60 / 90 / 16 weeks), start date, weekday and Sunday hours, and a live "does it fit?" panel (amber when it doesn't, never red).

### 3.8 Study (`/study`)
- Track tabs, a progress bar, Study time today, a Continue card (the same quest card as Today), due Study rematches, then the syllabus as collapsible sections with ✓ rows. Study cards at `/study/cards`.

### 3.9 Account (`/account`)
- Signed-in email, log out, how you study, save file, morning brief switch, password, devices, delete account.

## 4. Responsive Layout
- **Mobile (< 768 px):** single column, bottom tab bar (Quests · Study · Cards · Journal · Jobs · Stats; Library and Account open from Stats) with icons and pixel labels. Self-study accounts: Study · Jobs · Account.
- **Desktop:** a top bar with the blinking `ESCAPE_` wordmark; content in a single 3xl column.

## 5. PWA
- `manifest.webmanifest`: name "Escape", `display: standalone`, theme colour `#0b0b16`. Icons are a yellow pixel tile with an "E" (`scripts/make-icons.tsx`).
- Installable on Android and iOS home screens. Pages you've opened are cached for spotty commute connectivity. **[later]** queue logs while offline.

## 6. Micro-interactions
- Buttons press down (stepped, 60ms). Completion shows the stamp animation. Toasts are square pixel panels ("Quest cleared!").
- **[later]** Keyboard on desktop: `J/K` move between items, `S` start/stop timer, `D` clear, `N` note.
