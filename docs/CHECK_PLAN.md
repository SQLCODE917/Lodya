# Lodya Check Plan

## 1. Product checks

- Verify one Backend Write Queue serializes all complete update commands and drains before SQLite closes.
- Verify Core Save Envelope codecs and superseded acknowledgements prevent older snapshots from overwriting newer edits.
- Verify shared edit state remains pure and reusable browser adapters stay outside controllers and renderers.
- Verify native cell selection, commit, cancellation, composition, failure recovery, and DOM identity through Playwright.
- Verify Recipes and Weekly schedule share native cell editing and preserve complete records through the production runtime.
- Verify dependent views refresh on accepted edits without discarding unsaved editable records.
- Run the isolated `inline-runtime.private.spec.ts` production browser and restart check.
- Run `npm run benchmark:inline-saves` against the ignored Workbook to report warm median and 95th-percentile save latency.

- Run `npm ci --no-audit --no-fund` from the root lockfile.
- Run formatting, lint, strict typecheck, unit tests, integration tests, and architecture tests.
- Run `npm run build` and verify all three Workspaces and Frontend assets build.
- Run `npm run check` for the complete repeatable repository check.
- Run `npm run test:fixtures` without credentials to check the [Squarespace response contract](2026-12-21-squarespace-response-contract.md) offline.
- Verify [Order scenarios](2026-12-21-representative-order-fixtures.md) by provider ID, including reordered lines, historical labels, package rules and redacted failures.
- Verify [catalog relationships](2026-12-21-catalog-and-inventory-fixtures.md) against Order Lines, including historical variants, stock flags and missing gift card inventory.
- Run the [offline sync scenarios](2026-12-21-shared-squarespace-transport.md) in `npm run test:fixtures`. Check cursors, interrupted windows across SQLite restarts and catalog retention.
- Run `npm run test:workspaces` and enforce configured coverage thresholds.
- Run `npm run test:browser` for rendered Frontend workflows.
- Build and run `npx playwright test kitchen-demo.spec.ts` for the [offline walkthrough](2026-12-21-realistic-local-kitchen-demo.md).
  Check the four names, skipped date, reset, failed startup and unexpected catalog request.
- Run `npm run demo:kitchen` with no store credentials. Open its printed URL and confirm that Ctrl+C and SIGTERM each remove the session directory.
- Run `npm run test:browser:workbook` for private Workbook-backed browser conformance.
- Run `npm run smoke:workbook-cutover` for one-seed, production HTTP, and seed-backed response parity.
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
- Run `npx vitest run packages/core/src/order-intake.test.ts packages/core/src/delivery.test.ts packages/core/src/purchase-match.test.ts tools/product/tests/integration`.
- Verify [production intake](2026-12-21-production-intake-integration-and-browser-tests.md) against the complete fictional store and replay. Check the exact warnings on first import and their absence on replay.
- Verify [delivery decisions](2026-12-21-checkout-labels-and-delivery-decisions.md#acceptance-criteria) for Orders 201–203, 301–303, 403 and 501.
  Check both reports, conflicting answers, redacted failures, checkpoint retention and manual receipts.
  When the private archive is available, compare saved weekdays, dates and notes to the original answers on a disposable copy.
- Verify [contact roles](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#acceptance-criteria) at append and the summary in the ledger.
  Check duplicate line IDs, partial contacts, conflicting answers and repeat imports with saved schedules.
  When the private archive is available, replay a disposable copy and compare contact roles and provider IDs using only aggregate results.
- Verify the [automatic upgrade](2026-12-21-automatic-upgrade-of-existing-purchases.md#acceptance-criteria) from each retained schema, including the schema-only seed path.
  In a disposable checkout, set only `LODYA_TIME_ZONE` in `.local/squarespace.env` to `America/Chicago`.
  Run `npm run orders:manual -- .local/receipt.json` first and verify the upgrade recorded that zone.
  Force a late write failure, check rollback and restart, then compare saved schedules and dated demand.
  On a disposable private copy, compare matched fields with fresh intake and every original column on unresolved rows.
  Check foreign keys and replay after a time zone change, report only counts and remove the copy.
- Run `npx playwright test --workers=1 application-navigation.spec.ts order-ledger.spec.ts weekly-schedule.spec.ts schedule-entitlements.spec.ts` after building. Check both reports and the saved Customer across restart.
  Verify a new Workbook link or alias refreshes the ledger even when sync adds zero Orders.
  Replay unchanged pages, unrelated archived fields and stock-only changes without invalidating dependent views.
  Verify a held search reply cannot overwrite a newer search. Check last-page lookup, unclipped multiline purchases, and rejection of malformed pages.
  Check that unrelated purchases are never mapped for a page or planning week. Compare every page and both reports with the complete Workbook baseline.
- Check [line review and search](2026-12-21-order-ledger-search-and-dependent-reports.md#acceptance-criteria) with raw page reads disabled after initialization.
  Hold a real pre-sync response until a newer result appears. Verify search and open line identity across refresh.
  Traverse all Workbook pages in order. Compare ledger and schedule names, report membership and saved line identities on disposable copies before and after upgrade.
  Report only aggregate differences and remove the copies.
- Verify overlapping pages, manual receipt collisions, response retention, rollback and restart.
- Verify that new pagination tokens alone preserve the archive and that changed fields are retained.
- Verify repeated fetches fill missing purchases after a partial import and preserve existing rows.
- Verify that credentials and raw fields stay outside logs and the Order Ledger response.
- Check CustomerDays import, SQLite readback and separation from dated menus. Verify the retired customer routes are absent and old bookmarks open Weekly schedule.
- Check the initial planning week, past-week read-only behavior, configuration defaults and overrides, week changes across reports, and reset on reload.
- Run `npx playwright test weekly-schedule.spec.ts service-scheduling.spec.ts schedule-entitlements.spec.ts` after building.
- Verify [C3](2026-12-22-persistent-weekly-schedule.md) through the manual importer and synthetic Squarespace intake.
- Check explicit mid-plan entries, unknown packages, order-backed names, shared Monday, cross-week skips and restart.
- Verify [C4](2026-12-22-historical-schedules.md) with six manual purchases and one exact store line.
  Check all 33 entries, replay, rollback, unchanged future edits, empty planning demand and private diagnostics.
- Verify [S1](2026-12-23-continuing-schedules.md) across empty weeks, past weeks and two tabs.
  End scheduling and resume from the finder. Keep scheduled demand and history intact.
  Check the tooltip on hover and keyboard focus. Dismiss it without saving.
  Hold a save, check busy and disabled states, then fail it and retry. Check the same states on sync retry.
  Check revision conflicts, migration from version 15 and restart on a disposable C4 copy.
- Check kitchen midnight, same-week history, rejected stale edits, changed SKU limits and payment-only lines.
- Verify migration, foreign keys, transactional rollback and preservation of imported weekdays.
- Run `npx playwright test scheduling-trial.spec.ts schedule-discovery.spec.ts menu-planning.spec.ts` after building.
- Verify search and paging across 5,302 lines preserve dated demand and reveal an unknown SKU and a late exact match.
- Verify an unselected overlapping schedule blocks the conflicting delivery.
- Verify Plan uses the active week, opens Customer Menus and shows the explicit unimplemented result.
- Verify past weeks hide Plan and editing disables it. A week change clears the previous result.
- Verify retired routes reject reads and writes. Imported weekday assignments never appear as a draft or prep.
- Verify the Service Schedule migration preserves Order Lines and Customer Meal Plan Days.
- Verify skipped and nonsequential Meal Plan Days persist without deriving missing values.
- Verify Customer display names are not unique identifiers.
- Verify Input mapping, Recipe links, SQLite readback and rollback during the Workbook Seed.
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
