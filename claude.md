# CLAUDE.md - Development Rules & Operational Context

## Technical Stack
- **Framework**: Next.js (App Router, Server Components by default)
- **UI**: Tailwind CSS, shadcn/ui (installable PWA for mobile). No Aceternity/Framer Motion in v0
- **Database & ORM**: Neon (Serverless Postgres), Prisma ORM
- **Backend**: Next.js Route Handlers & Server Actions
- **Testing**: Vitest (pure logic in `lib/` is the priority: queue + review scheduling)
- **Notifications**: Resend morning email triggered by Vercel Cron (no Web Push)
- **Auth**: Single user: `APP_PASSWORD` env var → signed cookie, checked in `proxy.ts` (Next 16 renamed middleware → proxy)

---

## Core Guidelines & Autonomous Execution Rules

### 1. Verification & Quality Assurance (Mandatory)
Before completing any assigned task or reporting a step done:
- **Build Check**: Run `npm run build` to verify there are zero TypeScript or linting errors.
- **Test Suite**: Run `npx vitest run` to ensure all existing and new unit/integration tests pass.
- **Database Safety**: Verify Prisma migrations/schema changes apply cleanly with `npx prisma db push`.
- **Auto-Fix**: If the build, tests, or migrations fail, autonomously debug and resolve errors before returning control.

### 2. Architecture & Directory Conventions
- Components go in `components/` (`components/ui` for primitive shadcn components, `components/today`, `components/review` etc. for feature widgets).
- Server Actions go in `app/actions/` or directly inside feature directories.
- Database schema and client live in `prisma/schema.prisma` and `lib/prisma.ts`.
- Syllabus seed data lives in `seed/*.json`; `prisma/seed.ts` loads it. LeetCode URLs are built from slugs. Videos link a specific `video`/`playlist` ID only after checking it exists and belongs to the named channel (YouTube oEmbed); otherwise a YouTube search URL (never a guessed link). See `seed/README.md`.
- Business logic (`buildToday`, review scheduling, projections) lives in pure, framework-free functions in `lib/` with Vitest tests.
- Keep components small, modular, and explicit about rendering boundaries (`"use client"` vs Server Components).

### 3. UI/UX Rules
- **Component Priority**: Always check if a required primitive exists in `shadcn/ui` before creating custom components.
- **Calm UI**: No red/overdue states. Today is the first screen and requires zero decisions. Mobile-first for commute views, desktop-first for desk views.
- **Retro theme**: Use the tokens and `components/retro.tsx` presets (`pixel-box`, `PX_BTN`, `HudLabel`, `PixelBar`) described in `UiUx.md` §2 instead of raw colours.
- **Styling**: Use Tailwind CSS utilities exclusively. Strictly follow the dark/light design tokens and responsive layout rules defined in `uiux.md`.

### 4. Database & Backend Rules
- Prisma Client must be instantiated as a singleton in `lib/prisma.ts` to prevent connection exhaustion in serverless Next.js environments.
- Use Neon serverless driver `@neondatabase/serverless` with Prisma where appropriate for edge runtime compatibility.
- Never write raw database calls inside Client Components. Use Server Actions or API Route Handlers.
- Ensure all mutations return standardized response objects (`{ success: boolean, data?: T, error?: string }`).

---

## Standard Commands

- **Development Server**: `npm run dev`
- **Build**: `npm run build`
- **Run Tests**: `npx vitest run`
- **Run Watch Tests**: `npx vitest`
- **Prisma Schema Sync**: `npx prisma db push`
- **Prisma Studio**: `npx prisma studio`
- **Prisma Seed**: `npx prisma db seed`
- **Linting**: `npm run lint`

---

## Context Files to Read
Before starting any phase, review these root specification files:
1. `AppDescription.md` — Vision, user profile, time budget (commute / desk / Sunday), tracks.
2. `Features.md` — Item model, Today generator, spaced review, logging, morning email. [v0] vs [later].
3. `UiUx.md` — Design tokens, screens, responsive layout, PWA.
4. `roadmap.md` — 3-day build checklist (12–14 Oct 2026) and the 8-week study plan.