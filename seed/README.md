# Curriculum sources

How the syllabus in this folder was chosen (last refreshed 12 Oct 2026), and how to change it safely.

## DSA (`dsa.json`, 104 problems, 87 core)

- **Frequency data:** [snehasishroy/leetcode-companywise-interview-questions](https://github.com/snehasishroy/leetcode-companywise-interview-questions) (updated 16 Aug 2026). Each problem was scored by how often it was asked in the last 30 days / 3 months / 6 months (weights 3/2/1) across 20 companies: Google, Amazon, Microsoft, Meta, Uber, Apple, Bloomberg, Goldman Sachs, Salesforce, Atlassian, Flipkart, Adobe, Walmart Labs, LinkedIn, Intuit, Visa, NVIDIA, PhonePe, Meesho and DE Shaw.
- **Result:** most of the old list was already high-signal. 12 low-signal problems were swapped for frequently asked ones (Next Permutation, String Compression, Subarray Product Less Than K, Minimum Remove to Make Valid Parentheses, Basic Calculator II, Capacity To Ship Packages, Split Array Largest Sum, Reorganize String, Letter Combinations, Generate Parentheses, Longest Palindromic Subsequence, First Missing Positive). The 4 weakest bonus problems were dropped so the plan still fits 8 weeks.
- **No Premium:** every slug was checked against LeetCode's API: all exist and none is Premium-only. Alien Dictionary, Meeting Rooms II and Vertical Order Traversal are asked often but are Premium, so they're left out.
- **Recent interview reports** (LeetCode Discuss, Glassdoor, 2026) match this mix: sliding window, monotonic stack, DP and graphs in Amazon SDE-2 loops, and string/array mediums at Google.

## System design (`hld.json`) and LLD (`lld.json`)

- **Videos:** Gaurav Sen's *System Design Playlist* (26 videos, updated Jan 2026) and LLD playlist, and sudoCODE's *System Design Primer*, *Microservices*, *LLD Primer* and *Design Patterns* courses. Where neither covers a case study, Hello Interview, codeKarle, Tushar Roy or NeetCode fill in. Every video ID was checked to exist and to belong to the channel named in `by`.
- **Reading after each recall** (`read`): a written breakdown (Hello Interview's free ones) or a real engineering write-up (Stripe, Discord, Meta, Notion, Figma, Zerodha, Razorpay, Airbnb, Swiggy). A link is included only once it's confirmed live.
- **Added because recent loops ask them:** a stock broker (Zerodha), e-commerce inventory under concurrency, real-time top-K, an LLM chat service (ChatGPT), geospatial indexing, and interview framing/estimation. LLD adds concurrency, ride matching and inventory.
- **AI engineering** (`webdev.json`): RAG, agents and evals, because 2026 loops increasingly ask about LLM apps.

## Applying a new syllabus

- `npx prisma db seed` is safe at any time. Existing items only get content updates (titles, links, hints); new items are appended; your order, bonus/core choices and progress are kept.
- `SEED_SYNC=1 npx prisma db seed` makes the backlogs match these files **exactly**: it removes dropped syllabus items and resets order and core/bonus. It only runs while nothing has been logged, and never touches custom items or job applications.
- Keep a row's `title` unchanged when editing it: the database key comes from the title.
- After changing the syllabus, `npx vitest run` must pass. The 8-week simulation checks that everything still fits.
