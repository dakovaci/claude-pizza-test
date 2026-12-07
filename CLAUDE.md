# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A Playwright Test (TypeScript) suite for **Awesome Pizza**, an app that lives in a *separate* repo checked out next to this one (`../awesome-pizza`). This repo contains no application code. `TEST_PLAN.md` is the source of truth for scope, test case IDs, conventions and progress; `docs/known-issues.md` holds the bug write-ups (D1–D14) that the `@known-bug` tests track.

## Commands

```bash
npm test                      # all projects
npm run typecheck             # tsc --noEmit over tests, pages, fixtures, utils, config
npm run test:api              # api project only (no browser)
npm run test:ui               # chromium project (ui + security + a11y specs)
npm run test:mobile           # Pixel 7, only @mobile-tagged ui tests
npm run test:visual           # screenshot comparison (Chromium)
npm run test:visual:update    # regenerate visual baselines
npm run test:smoke | test:security | test:a11y | test:known-bugs   # by tag
npm run report                # open the last HTML report

# Single file / single test
npx playwright test tests/api/orders.spec.ts --project=api
npx playwright test -g "API-O-02" --project=api
```

Always pass `--project` when running UI specs ad hoc, otherwise they run on chromium, firefox and webkit.

The config's `webServer` starts the app with `npm start` in `$APP_DIR` (default `../awesome-pizza`) and waits on `$BASE_URL` (default `http://localhost:3000`). Locally an already-running server is reused. To run with `CI=1` while a local app already holds port 3000, set `PORT=3100 BASE_URL=http://localhost:3100` (the app reads `PORT`).

## CI Workflow

The workflow is `.github/workflows/playwright.yml`. TEST_PLAN.md §6 describes it.

- **What it runs.** It checks out `alexhddev/awesome-pizza` at a pinned commit, set in `APP_REF` (currently `8dab37b`, the tip of the upstream `auth-section` branch). It puts the app next to this repo, so `../awesome-pizza` works unchanged, and every step runs from `claude-pizza-test/`.
  - **Pull requests to `main`** run one job: `pr`. It runs the typecheck, then the `api` project, then the `@smoke` tests on Chromium.
  - **Pushes to `main`, the nightly run (02:00 UTC) and manual runs** use the `full` matrix: one job per project, each with its own fresh app server. The projects are `api`, `chromium`, `firefox`, `webkit`, `mobile` and `visual`.
  - Every job uploads a `playwright-report-*` artifact.
- **What triggers it.** A push to any branch other than `main` runs nothing. To run CI on a branch, open a pull request into `main`. A manual run (`workflow_dispatch`) only works once the workflow is on `main`.
- **Visual baselines.** The `visual` job is skipped, with a notice, until `-linux` baselines are committed. To produce them, run the workflow manually with `update_visual_baselines` ticked, then commit the images from the `visual-baselines-linux` artifact.
- **Running it locally.** These are the CI-equivalent commands. Port 3100 avoids a local app that is already on port 3000, which `CI=true` will not reuse.
  ```bash
  npm run typecheck
  PORT=3100 BASE_URL=http://localhost:3100 CI=true npx playwright test                    # like the full matrix
  PORT=3100 BASE_URL=http://localhost:3100 CI=true npx playwright test --project=api      # like the PR job:
  PORT=3100 BASE_URL=http://localhost:3100 CI=true npx playwright test --project=chromium --grep @smoke
  ```
- **After editing the workflow**, run it locally as above. Then commit and push, and open a PR if the change is on a branch. Follow the run with `gh run watch` (run `gh auth login` first) until GitHub Actions confirms it passes.
- When bumping `APP_REF`, update any tests the app change affects in the same commit.

## Architecture

- **Projects route specs by folder** (`playwright.config.ts`): `api` → `tests/api/**`; `chromium`/`firefox`/`webkit` → `tests/{ui,security,a11y}/**` excluding `@mobile`; `mobile` → `tests/ui/**` with `@mobile` only; `visual` → `tests/visual/**`. A new spec's folder decides which browsers it runs on.
- **Always import `test`/`expect` from `fixtures/test.ts`**, not `@playwright/test`. It provides page objects (`homePage`, `loginPage`, `protectedPage`), `api` (`utils/api-client.ts`), a unique `customerName`, a `newOrder()` factory, and `loggedInPage` (token pre-seeded into localStorage once per tab so logout sticks).
- **Page objects** in `pages/` extend `BasePage` (shared header heading, theme toggle, `goto()` via an abstract `path`).
- **`utils/api-client.ts`** returns raw `APIResponse`s so tests can assert status codes; `*Ok` helpers throw on failure for setup use. `utils/test-data.ts` holds the menu, seed orders, statuses, credentials, the hard-coded `VALID_TOKEN` and `makeToken()` for forging tokens.

## Rules that matter

- **Shared, in-memory backend with no reset or delete (D9).** Never mutate the seed orders `order-001/002/003` (read-only lookups are fine). Any test that changes an order creates its own via `newOrder()` and uses the per-test `customerName`. This is what makes `fullyParallel` safe.
- For logged-in UI state use the `loggedInPage` fixture rather than the login form (except in login tests). No `storageState` setup project.
- Test titles start with the TEST_PLAN case ID (e.g. `API-O-14`, `UI-L-12`, `SEC-01`) and carry tags via `{ tag: [...] }`: `@smoke`, `@regression`, `@security`, `@a11y`, `@mobile`, `@visual`, `@known-bug`.
- **Known bugs:** tag `@known-bug`, add an `annotation: { type: 'issue', description: 'Dn: … (docs/known-issues.md#dn)' }`, and call `test.fail(true, 'Dn: …')`. When a bug is fixed the test reports an unexpected pass; then remove `test.fail()` and the tag, and update `docs/known-issues.md`. When adding a new bug, add it to both `docs/known-issues.md` and the table in TEST_PLAN.md §2.
- Locators: prefer `getByRole`/`getByLabel`/`getByText`; use IDs only where there's no accessible name. The `−`/`+` quantity buttons must be scoped to their menu card. The toast lasts 3 s, so assert on it immediately; never use fixed waits.
- Visual baselines are per-platform (`-darwin` committed; CI on Linux will need `-linux` ones). The logged-out staff page is deliberately not screenshotted because it shows bug D3.
- Keep TEST_PLAN.md's status line and test counts current when adding or finishing cases.

## Test Plan

- The test plan is `TEST_PLAN.md` at the repo root. Its numbered implementation steps are in §7, and the work follows them in order.
- When asked to do "step N", first read step N in §7 of `TEST_PLAN.md`. When it is finished, say which step is done and which step comes next.
- **Progress:** all seven steps in §7 are done:
  1. config, fixtures and page objects
  2. API tests
  3. P1 UI tests and end-to-end journeys
  4. P2 UI tests and mocked error states
  5. security and known-bug tests
  6. accessibility, responsive and visual tests
  7. CI wiring

  The suite has 320 test runs, and all of them pass locally with `CI=true`. Still to do: the Linux visual baselines, the P3 UI cases UI-C-10, UI-P-06, UI-P-07 and UI-L-05, and filing the D1–D14 issues. The issue drafts are in `docs/known-issues.md`, and none have been filed.
