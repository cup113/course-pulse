# CoursePulse — project agent notes

Repository-specific guidance. Global instructions still apply. Keep this file about the project, not about one machine's setup.

## Product decisions signed off by the user

- The overview is **one compact gradebook table**. Do not reintroduce the hero, semester/week header, semester-weighted prediction, statistic cards, course radar, card layout, or a sort control.
- Courses contain only **name, credits, and assessment items**. Do not add or ask for course code, type, instructor, or semester fields.
- The order is fixed: **credits descending, then course name** using Chinese pinyin collation (`Intl.Collator('zh-CN')`). No user-controlled sorting.
- Clicking a **course name** opens one editor for course details and its items. Item actions (add, edit, remove) live inside that editor; the table does not carry “edit course” or “add item” links.
- Status values and meanings are fixed: `published`（已公布，real score）, `pending`（未公布，waiting for a grade）, `upcoming`（未完成，deadline or exam ahead）. Both non-published states use estimates.
- A course forecast shows the 70% interval (P15–P85), a mini distribution, P1 / median P50 / P99, and a segmented weight bar. Visible legend copy is deliberately just **“其中 N% 已公布”**; the bar keeps all three colors, and the full breakdown stays in the bar's `title` / `aria-label`. (This was simplified after user acceptance; the older `design/round-a-v3.html` still shows the three-label version.)
- `dueAt` and `location` are optional per item. Large assignments use a deadline; exams use a start time. Display remains local-time based; relative labels use calendar-day differences.
- Data is local-first in `localStorage`; there is no backend. Backup is the JSON export/import pair (envelope `version: 1`). Import replaces existing courses only after confirmation. Always validate imported/stored data with `src/lib/schema.ts`.

## Stack and framework conventions

- Installed stack: Svelte 5 + **SvelteKit 3** + TypeScript 6 + Vite 8 + Tailwind 4. The older SvelteKit 2 patterns (`$lib`, `svelte.config.js`, `$app/stores`) do not apply.
- `package.json` declares `#lib` subpath imports. Inside TS/Svelte files use **`#lib/foo.ts`**, `#lib/foo.svelte`, etc. — module extensions are required. Do not add `alias` config for `#lib`; it is deprecated and overwrites the generated tsconfig `paths`.
- SvelteKit configuration belongs in the `sveltekit(...)` Vite plugin call in `vite.config.ts` (adapter, compilerOptions, output); there is no `svelte.config.js`. Use `$app/env` for `browser` and friends. `tsconfig.json` extends `$app/tsconfig`.
- Svelte 5 details that have already caused bugs here:
  - Snapshotting a prop into local `$state` requires `untrack(() => prop)`; otherwise Svelte reports `state_referenced_locally`.
  - Callback props are lazy getters. When a parent passes `onconfirm={confirm.onconfirm}` and a second callback nulls `confirm`, call the action before the teardown callback (or capture both at handler entry).
  - Avoid `{@const}` inside blocks and `class:` directives; both are deprecated in runes mode. Use `$derived`/small child components and `class={{ ... }}` or arrays.
  - Key every `{#each}` (`{#each STATUSES as status (status)}`).
- **State styling must use the exact data enum names** (`published`, `pending`, `upcoming`) or one shared mapping. CSS class mismatches are invisible to TypeScript. Browser tests must assert real computed styles for selected-state controls (`toHaveCSS`), not just text.

## Estimation and data invariants

- Each ungraded item has three points: **P15 / P50 / P85**. Sample with piecewise truncated-normal interpolation, reuse the nearest segment for tails, and clip to 0–100.
- Each course runs **20,000** seeded Monte Carlo trials (seed derived from the course id). Course predictions are per-course only; never add a cross-course total.
- Only positive weights count. Normalize by the sum of weights, even when it is not 100; a total of 0 produces **no prediction**. Do not block saving just because weights do not total 100 — show the warning instead.
- Histograms contain 20 bins and must count every simulated sample (clamp edge samples into the outer bins). The sparkline is built from this histogram.
- The estimator was inspired by [cup113/G-Score](https://github.com/cup113/G-Score) (percentile piecewise-normal sampling + Monte Carlo, AGPL-3.0), but this implementation is independent. Keep the attribution in the README and method dialog; do not copy G-Score source.

## Verification and documentation

- Run **`pnpm run verify`** before calling UI or estimator work done: svelte-check, Vitest unit tests, Playwright end-to-end tests, and lint. `pnpm run check` alone is not enough.
- Playwright's `webServer` builds and serves on port **4173**; stop any other preview listening there before running the e2e suite.
- Tests must cover persistence after reload, adding/editing/deleting via the course editor, weight/forecast updates, import/export confirmation, schema validation, and the empty-state restore path. Visual/state regressions get explicit style assertions.
- `pnpm run format` before commit; `pnpm run lint` must stay clean.
- `design/round-*.html` files are **historical design-round records**, not the current specification. The app has moved past the accepted mock in small ways (most notably the weight legend copy). When visible UI or screenshots change, regenerate `design/app-desktop.png` and update the README rather than editing a design round to pretend the final UI was always that way.
- Keep `AGENTS.md` free of machine-specific paths, missing local browser binaries, shell sandbox workarounds, and other one-machine quirks; put reusable global behavior in the user-level instructions or skills instead.
