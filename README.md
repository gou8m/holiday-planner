# HolidayWise

Smart holiday & leave optimizer. Next.js 16 · TypeScript · Tailwind 4 · Zustand · Vitest · Playwright.

## Run
```bash
npm install --legacy-peer-deps
npm run dev            # http://localhost:3000
npm test               # unit + integration (vitest)
npx next build && npx playwright test   # end-to-end (needs: npx playwright install chromium)
```
Screenshots of every page: [screenshots/](screenshots/).

## Architecture (src/lib)
| Layer | Files |
|---|---|
| Date primitives (date-only, UTC day numbers, half-open ranges) | `dates.ts` |
| Holiday providers (replaceable, fallback chain, never throw) | `providers/*` – GOV.UK (official, UK), Nager.Date (~100 countries, regions), Google public ICS feeds (India, UAE) |
| Region binding + data-quality warnings | `holidays/bind.ts`, `holidays/issues.ts`, `holidays/service.ts` |
| Eligibility engine (policy, overrides, observed dates) | `engine/eligibility.ts` |
| Calendar model – single source of truth per date | `engine/model.ts` |
| Leave balance engine (per-year split, dedupe, consumption rules) | `engine/balance.ts` |
| Breaks & stats | `engine/breaks.ts`, `engine/stats.ts` |
| Optimizer (exhaustive candidates + budgeted DP) | `engine/optimizer.ts` |
| Import/export (CSV, XLSX, ICS, PDF) | `io/*` |

## Optimizer
1. For every working day in the year (± 21 days padding) compute a leave cost from the calendar model.
2. Enumerate **every** contiguous run of leave days (cap 12 cost), expand over free days off on both sides → one candidate break each. Candidates need a holiday/shutdown/existing leave unless "plain bridges" is on.
3. Score by mode (max-consecutive, min-leave, efficiency, balanced, long-weekends, custom budget).
4. Choose the best **non-overlapping** set within the leave budget with a DP (weighted interval scheduling × knapsack); verified against brute force in `tests/dp-bruteforce.test.ts`. User selections are honoured first, rejections removed.

## Data sources & accuracy
* Every holiday carries source, source type (official / provider / user) and verification (confirmed / estimated / awaiting / manual).
* **India state holidays (e.g. Telangana) are NOT available from any free feed** – add them via *Policies → Add or import* (CSV/XLSX/ICS or manual). National Indian holidays come from Google's public feed; tentative dates are flagged *estimated*.
* Nager.Date does not compute observed/substitute days for every country (e.g. US). Set an observed date per holiday (calendar day panel). GOV.UK substitute days are already dated correctly.
* Provider failure / empty / partial data shows a banner; missing holidays are never silently treated as working days.

## Database
`supabase/migrations/0001_init.sql` – normalized schema + indexes + RLS (own rows only). **The UI currently persists to browser localStorage; wiring Supabase Auth + sync is not done.** Put the DB URL in `.env.local` (git-ignored) as `DATABASE_URL`.

## Known limitations
* No auth / multi-device sync yet (schema ready).
* One primary client calendar per country; regions per calendar.
* Half-day *leave* is not modelled (half-day *holidays* are).
* Time zone only affects "today" and reminders; dates are plain dates by design.
* Browser notifications fire when the app is opened (no push service).
* One Playwright test (calendar date panel) failed once in a full parallel run and passes in isolation (7/7) – not root-caused.
