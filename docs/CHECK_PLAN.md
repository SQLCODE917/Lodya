# Lodya Check Plan

## 1. Product checks

- Verify one Backend Write Queue serializes all complete update commands and drains before SQLite closes.
- Verify Core Save Envelope codecs and superseded acknowledgements prevent older snapshots from overwriting newer edits.
- Verify shared edit state remains pure and reusable browser adapters stay outside controllers and renderers.
- Verify native cell selection, commit, cancellation, composition, failure recovery, and DOM identity through Playwright.
- Verify all four editable workflows share native cell editing and preserve complete records through the production runtime.
- Verify dependent views refresh on accepted edits without discarding unsaved editable records.
- Run the isolated `inline-runtime.private.spec.ts` production browser and restart check.
- Run `npm run benchmark:inline-saves` against the ignored Workbook to report warm median and 95th-percentile save latency.

- Run `npm ci --no-audit --no-fund` from the root lockfile.
- Run formatting, lint, strict typecheck, unit tests, integration tests, and architecture tests.
- Run `npm run build` and verify all three Workspaces and Frontend assets build.
- Run `npm run check` for the complete repeatable repository check.
- Run `npm run test:workspaces` and enforce configured coverage thresholds.
- Run `npm run test:browser` for rendered Frontend workflows.
- Run `npm run test:browser:workbook` for private Workbook-backed browser conformance.
- Run `npm run smoke:workbook-cutover` for one-seed, production HTTP, and complete response parity.
- Run the protected Workbook Recipe Seed contract.
- Verify the product contains only Core, Backend, and Frontend Workspaces.
- Verify Backend and Frontend import product code only from Core.
- Verify Core imports no outward product, database, HTTP, or browser module.
- Verify Frontend imports no Backend, Node, SQLite, or server module.
- Verify React, component frameworks, client state frameworks, and global CSS files remain absent.
- Verify the retired Planner, prototype schedule, prototype Recipe, prototype Customer, and compatibility code remain absent.
- Verify SQLite applies all versioned canonical schemas once and preserves empty canonical tables.
- Run Core Runtime Status contract tests.
- Run Core Recipe Seed grouping, validation, ordering, and diagnostic tests.
- Run Workbook Adapter header, row mapping, and source-address tests.
- Run SQLite Recipe Seed migration, atomicity, empty-database, and preservation tests.
- Run Workbook Seed command tests and the protected Workbook Recipe Seed contract.
- Run the private Workbook conformance check when the ignored Workbook export is available.
- Run Backend configuration, API, SQLite-open, listener, asset, failure, and shutdown tests.
- Verify Frontend uses semantic HTML, one CSS Module, and pure workflow controllers.
- Verify Frontend source uses `app`, `adapters/http`, `adapters/browser`, `shared/editing`, `shared/presentation`, and Feature folders.
- Verify each Feature separates Controller, View Model, Renderer, and Browser Adapter roles.
- Verify Features do not import other Features.
- Verify Shared Presentation Primitives do not import Core records or Feature modules.
- Verify Frontend unit tests import narrow role modules and remain beside those modules.
- Run Recipe Catalog use-case, contract, SQLite, browser, restart, and private Workbook checks.
- Verify Recipes display all ten ingredient columns without visible source-row numbers or component counts.
- Verify private Recipe browser checks compare all ten cells with every seeded Recipe Component.
- Check Workbook filter mapping and seed parity. Verify catalog pagination, partial failure, SQLite restart, the kitchen week and shared application progress.
- Verify one clean Workbook Seed transaction writes Recipes and the imported filter snapshot.
- Run Order grouping, Workbook mapping, SQLite, HTTP, table, and private conformance checks.
- Verify that Order Ledger rows remain read-only after imports.
- Verify one automatic order and catalog sync on any landing section with shared progress across navigation.
- Verify failure and retry preserve saved orders and prevent duplicate requests.
- Verify incremental sync after restart, cursor-only continuation and checkpoint retention after partial failures.
- Verify concurrent requests, retry and dependent view refresh.
- Run `npx vitest run packages/core/src/order-intake.test.ts apps/backend/src/import-orders.test.ts apps/backend/src/orders/squarespace-order.test.ts`.
- Verify overlapping pages, manual receipt collisions, response retention, rollback and restart.
- Verify that new pagination tokens alone preserve the archive and that changed fields are retained.
- Verify repeated fetches fill missing purchases after a partial import and preserve existing rows.
- Verify that credentials and raw fields stay outside logs and the Order Ledger response.
- Check CustomerDays import, SQLite readback and private Customer Menus parity. Verify the retired customer routes are absent and old bookmarks open Weekly schedule.
- Check the initial planning week, past-week read-only behavior, configuration defaults and overrides, week changes across reports, and reset on reload.
- Run `npx playwright test weekly-schedule.spec.ts` after building. Check the shared Monday, name selection, saved skips, renumbering and allowance limits.
- Run `npx playwright test service-scheduling.spec.ts` after `npm run build`.
- Verify A1 and A2 through the built manual importer and Local Runtime with disposable SQLite.
- Verify Service Schedule revisions, unresolved allowances, explicit skips, and recipient-date overlaps.
- Verify exact SKU matches, fixed and ranged day counts, manual allocation, balance payments and the 40-day limit.
- Run `npx playwright test schedule-entitlements.spec.ts` after building.
- Restart with a changed synthetic package rule and verify review, withheld demand, rejected Soup and save responses, and explicit repair.
- Run `npx playwright test week-two-menu-preview.spec.ts` after `npm run build`.
- Verify W2 uses the explicit Menu Week while Dated Demand supplies Meal Plan Day 1.
- Verify the soup preview reports missing eligibility and portions and writes zero Menu Assignments.
- Run `npx playwright test same-date-soup-preview.spec.ts` after `npm run build`.
- Verify S2 shares a Recipe only when both Menu Weeks approve its identity.
- Run `npx playwright test approved-dated-soup.spec.ts` after building.
- Verify dated Soup approval, persistence, exact reapply, and unchanged Workbook counts.
- Verify stale, incomplete, and unconfigured approvals preserve all placement rows.
- Verify a SQLite failure on the second placement rolls back both inserts.
- Run `npx playwright test scheduling-trial.spec.ts` after building.
- Run `npx playwright test soup-preview-freshness.spec.ts` after building.
- Verify ordinary edits, pair toggles, and saves immediately clear soup previews in the same tab.
- Verify a saved revision change clears another tab's preview and an old real response cannot restore it.
- Verify unsaved edits and unchanged revisions preserve the other tab's preview.
- Run `npx playwright test schedule-discovery.spec.ts` after building.
- Verify bounded search and paging reach a historical unknown and an exact confirmed Soup line across 5,302 synthetic lines.
- Verify discovery paging and unrelated unscheduled lines preserve demand, and an unselected overlapping schedule withholds soup totals.
- Verify S2 shows separate totals for separate Recipes and withholds totals when a placement is incomplete.
- Verify the Service Schedule migration preserves Order Lines and Customer Meal Plan Days.
- Verify skipped and nonsequential Meal Plan Days persist without deriving missing values.
- Verify Customer display names are not unique identifiers.
- Run Menu Position validation, Input mapping, Recipe-link, SQLite, HTTP, matrix, and private conformance checks.
- Verify one Menu Position save replaces its Display Group and complete Menu Assignment set atomically.
- Verify missing Recipe relationships remain warnings and preserve exact dish names.
- Run Customer Menu derivation, contract, HTTP, selector, and private Workbook parity checks.
- Verify all eight Planning Days preserve Customer order, Menu Position order, and skipped days.
- Verify Customer Menus add no canonical table or write path.
- Run Production List aggregation, bilingual Recipe projection, contract, HTTP, selector, and
  private Workbook parity checks.
- Verify Production Lists count exact dish occurrences across a Planning Day, preserve separate
  Display Groups, and add no canonical table or write path.
- Run Healthy Meal SKU, inclusive Created On date, projection, ordering, contract, HTTP, table, and
  private Workbook parity checks.
- Verify Healthy Meals preserve all nine visible columns and add no canonical table or write path.
- Run Active Free Tasting SKU, inclusive delivery-date, projection, ordering, contract, HTTP,
  table, and private Workbook parity checks.
- Verify Free Tastings preserve all nine visible columns and add no canonical table or write path.
- Verify `docs/WORKBOOK_PARITY.md` lists every visible sheet and approved exclusion.
- Verify a failed second seed preserves the complete first seed.
- Run `npm run smoke:local-runtime` against the built production runtime.
- Verify the root development and production commands start one HTTP process.
- Verify an empty migrated database returns successful empty values from every read route.
- Verify Runtime Status distinguishes empty and present canonical records.
- Verify browser workflows fail on unexpected HTTP, console, and page errors.
- Verify development request logs preserve failures without canonical record values.

## 2. Documentation checks

- Verify TDD structure and requirement-to-acceptance traceability.
- Verify the central brief indexes each retained TDD and names its current contract.
- Verify superseded TDDs remain in Git history rather than active documentation.
- Verify Task Guide links and cross-references resolve.
- Verify root Task Routing covers each indexed repeatable task.
- Verify the Task Guide index contains no retired guide.
- Verify future slice summaries do not claim acceptance without a leaf TDD.
- Verify command examples execute.
- Verify documentation uses canonical terms.

## 3. Forbidden patterns

- Outward product imports from Core.
- Imports between Backend and Frontend.
- Domain decisions inside Backend mapping or HTTP handlers.
- Database rows or Workbook-native maps crossing a Core Port.
- Skipped applicable Check Plan commands.
- Dual reads or dual writes without an accepted TDD.
