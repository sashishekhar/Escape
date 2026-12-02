# Curriculum sources

How the syllabus in this folder was chosen (last refreshed 12 Oct 2026), and how to change it safely.

## DSA (`dsa.json`, 110 problems, 92 core)

- **Frequency data:** [snehasishroy/leetcode-companywise-interview-questions](https://github.com/snehasishroy/leetcode-companywise-interview-questions) (updated 16 Aug 2026). Each problem was scored by how often it was asked in the last 30 days / 3 months / 6 months (weights 3/2/1) across 20 companies: Google, Amazon, Microsoft, Meta, Uber, Apple, Bloomberg, Goldman Sachs, Salesforce, Atlassian, Flipkart, Adobe, Walmart Labs, LinkedIn, Intuit, Visa, NVIDIA, PhonePe, Meesho and DE Shaw.
- **Result:** most of the old list was already high-signal. 12 low-signal problems were swapped for frequently asked ones (Next Permutation, String Compression, Subarray Product Less Than K, Minimum Remove to Make Valid Parentheses, Basic Calculator II, Capacity To Ship Packages, Split Array Largest Sum, Reorganize String, Letter Combinations, Generate Parentheses, Longest Palindromic Subsequence, First Missing Positive). The 4 weakest bonus problems were dropped so the plan still fits 8 weeks.
- **Premium, written up in the app:** every slug was checked against LeetCode's API. Six often-asked Premium-only problems (Meeting Rooms II, Alien Dictionary, Binary Tree Vertical Order Traversal, Encode and Decode Strings, Design Hit Counter, Graph Valid Tree) link to `/problems/<slug>` instead, a page that shows the problem from `premium.json`: statement in our own words, examples, constraints and a C++ signature. To add one, put its row in `dsa.json` and its write-up in `premium.json` (same slug and title).
- **Order:** diagnostics first, then every core problem, then bonus ones, each in file order.

## DSA revision (`refreshers.json`, `striver.json`), before solving

- You come back to DSA after a long gap, so every pattern is revised before its problems: Striver's videos for it on the commute (48 videos, `striver.json`, each with its real length), then a 20–35 minute desk block with an in-app refresher at `/learn/dsa-<pattern>` (how to recognise it, core ideas, C++ templates to re-type from memory, complexity, variants, a self-test, traps). Every template was compiled and tested with sanitizers.
- The planner holds a pattern's problems, its diagnostic included, until its revision is done or skipped. Revision blocks come back as flashcards at 7, 21 and 45 days.
- Each video lists the problems it solves (`solves`). Those problems are never diagnostics (Trie aside: its only core problem is in its video) and are tagged "re-implement from memory".

## Video time

Every video row is pinned to one verified video, with its real length in `seconds`. A video item is planned at 1.5x that length (pausing, rewinding, notes), rounded up to the minute.

## DSA study write-ups (`study.json`, 24 problems)

Important problems with no desk time in the 8 weeks (many were cut from `dsa.json` to make the plan fit): Decode Ways, House Robber II, Target Sum, Stock with Cooldown, K Closest Points, Hand of Straights, Redundant Connection, Min Cost to Connect All Points, Swim in Rising Water, Path With Minimum Effort, Design Twitter, Add and Search Words, Continuous Subarray Sum, Minimum Interval to Include Each Query, Distinct Subsequences, Interleaving String, Surrounded Regions, Longest Valid Parentheses, Maximal Square, Minimum Arrows to Burst Balloons, Kth Smallest in a Sorted Matrix, Find the Duplicate Number, Bus Routes, Maximum Frequency Stack.

- Each is a 10-minute commute item (15 for Hard), `Study: <title>`, opening `/problems/<slug>`: the statement, then (behind *Show the solution*) the key idea, steps, complexity, pitfalls and a C++ solution.
- Every solution was compiled and run against the examples plus edge cases (with address/UB sanitizers) before it was added.
- Logging one schedules phone flashcards (7 and 21 days, or 3 and 10 when it didn't click), never a desk re-solve. Study items don't count toward pattern strength, mocks or the interview warm-up.
- To add one, append to `study.json` with the same fields; its slug must not also be in `dsa.json`.
- **Recent interview reports** (LeetCode Discuss, Glassdoor, 2026) match this mix: sliding window, monotonic stack, DP and graphs in Amazon SDE-2 loops, and string/array mediums at Google.

## LLD (`lld.json`): Coder Army's System Design course

- The spine is Coder Army's (Rohit Negi) "System Design Full Course" playlist, all 40 lectures in course order: intro, OOP, UML, SOLID, then the design patterns, with full builds along the way.
- Core: the fundamentals, the most-asked patterns (Strategy, Factory, Singleton, Observer, Decorator, Command, Adapter, Facade, Composite, Chain of Responsibility, Builder, State) and the builds most asked in machine-coding rounds (Zomato, notification engine, payment gateway, Splitwise, vending machine, Tic Tac Toe). Each build is the lecture on the commute, then a 2-hour implementation at the desk.
- Bonus: the rarer patterns (Template method, Proxy, Bridge, Iterator, Flyweight, Mediator, Prototype, Visitor, Memento, Null Object) and the longer builds (Google Docs, Spotify, coupon engine, Zepto, Tinder, Snake & Ladder, Chess). The planner serves all core LLD before any bonus.
- Kept from before because the course doesn't cover them and they're asked often: concurrency for LLD and Parking Lot, BookMyShow (core); Elevator and rate limiter (bonus).

## System design (`hld.json`) and earlier LLD notes (`lld.json`)

- **Videos:** Gaurav Sen's *System Design Playlist* (26 videos, updated Jan 2026) and LLD playlist, and sudoCODE's *System Design Primer*, *Microservices*, *LLD Primer* and *Design Patterns* courses. Where neither covers a case study, Hello Interview, codeKarle, Tushar Roy or NeetCode fill in. Every video ID was checked to exist and to belong to the channel named in `by`.
- **Reading after each recall** (`read`): a written breakdown (Hello Interview's free ones) or a real engineering write-up (Stripe, Discord, Meta, Notion, Figma, Zerodha, Razorpay, Airbnb, Swiggy). A link is included only once it's confirmed live.
- **Added because recent loops ask them:** a stock broker (Zerodha), e-commerce inventory under concurrency, real-time top-K, an LLM chat service (ChatGPT), geospatial indexing, and interview framing/estimation. LLD adds concurrency, ride matching and inventory.
- **AI engineering** (`webdev.json`): RAG, agents and evals, because 2026 loops increasingly ask about LLM apps.

## WebDev (`webdev.json`, plus in-app reading), for full-stack roles

- **Project code walkthroughs** (`walkthroughs.json`, 4 parts each for GymLog AI and Vault, `/learn/<slug>`): what the code does and why, file by file and flow by flow, with real bugs and tradeoffs found in the code and first-person interview answers. Written from the repositories themselves. The parts unlock one a day on the commute; the Sunday "Project walkthrough" rehearsal waits for the last part.
- **Cheat sheets** (`cheatsheets.json`, `/learn/<slug>`): must-know facts, the most-asked interview questions with answers hidden until tapped, code to know, traps. Each follows its concept video the next day (`cheatsheet` field in `webdev.json`); ones without a video stand alone. Flashcards bring each back at 7, 21 and 45 days (3, 10, 25 if it didn't click), so they stay fresh into interview season.
- **JS exercises** (`js-exercises.json`, 24, `/problems/js-<slug>`): 15–30 minute hands-on problems for the weekday WebDev desk slot (debounce, throttle, Promise.all, bind, deep clone, EventEmitter, retry with backoff, concurrency limit, LRU, Express-style middleware, token bucket, a basic Promise, race-free typeahead…). Each has a solution behind a toggle; every solution runs against its tests in `prisma/seed-items.test.ts`.
- The weekday WebDev slot takes the next exercise that fits (long tasks used to block it, so its time went unused); Sunday's 90-minute block takes long tasks first and fills the rest with exercises.
- Content rule: prose is plain text (no Markdown); code blocks can hold anything.

## AI engineering (`ai.json`, `ai-guides.json`), added 2 Dec 2026

- Nine sections in a fixed order: LLM fundamentals, Python backend, tool calling and structured output and streaming, RAG, agents, evals, production, DevOps, AI coding tools. All core.
- Each topic lists its resources: `video` rows are pinned by ID with their real `seconds` (YouTube oEmbed checks that the ID exists and belongs to the channel in `by`); `read` and `paper` rows are links that returned HTTP 200 with the expected title when added (2 Dec 2026). Papers are arXiv abstract pages, with a note on which parts to read. Each becomes a commute item: `Watch:`, `Read:` or `Paper:`.
- After a section's resources comes its guide (`/learn/ai-…`): must-know facts, interview questions with hidden answers, code in the Python and TypeScript stack these roles use, traps, and Go deeper links. Flashcards bring it back at 7, 21 and 45 days.
- Then the section's build parts at the desk (45–60 min each, chained a day apart, the first the day after the guide). Together they build one portfolio project, ai-portfolio: three-provider script → FastAPI + Postgres service → structured output, tools and streaming → RAG over your own Journal notes with Recall@k and MRR → an agent in plain code, LangGraph and MCP → evals in CI → tracing, caching and injection tests → Docker, CI and a deploy → polish.
- The WebDev "AI engineering basics" video and its cheat sheet were replaced by this track; their interview Q&As live on in the AI guides.

## Applying a new syllabus

- `npx prisma db seed` is safe at any time. Existing items only get content updates (titles, links, hints); new items are appended; your order, bonus/core choices and progress are kept. Items dropped from these files are removed only if you never touched them (still open, nothing logged); anything you finished, skipped or logged is kept and listed.
- `SEED_SYNC=1 npx prisma db seed` makes the backlogs match these files **exactly**: it removes dropped syllabus items and resets order and core/bonus. It also sets the program start date to `PROGRAM_START` in `lib/program.ts` (13 Oct 2026). It only runs while nothing has been logged, and never touches custom items or job applications.
- Keep a row's `title` unchanged when editing it: the database key comes from the title.
- After changing the syllabus, `npx vitest run` must pass. The 8-week simulation checks that everything still fits.
