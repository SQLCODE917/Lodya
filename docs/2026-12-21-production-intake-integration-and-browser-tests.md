# A5 · Production intake in integration and browser tests

**Implemented · 5 points · Depends on [A4](2026-12-21-shared-squarespace-transport.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A5 contributes to package AC-01, AC-02 and AC-03.

## Context & Problem

A Kitchen User finds a purchase by name and schedules the intended recipient.
After a restart, the kitchen needs to know whether the purchase still supports the saved allowance.

A partial provider response can hide differences between the Healthy Meals and Free Tastings reports.
A manual receipt cannot prove that a Squarespace reservation supports a saved schedule.
A5 exercises both workflows through the production adapters.

**Production intake** means the existing Squarespace adapters, Core purchase checks and SQLite writes.
The **transport** is the [A4 offline provider](2026-12-21-shared-squarespace-transport.md).
A **variation** changes specific fields on a fresh copy of an A2 or A3 example for one test.
A **mapping gap** is a source fact that the current mapper loses or assigns to the wrong record.

### Flow

1. A contributor starts the built Local Runtime with the transport and an empty disposable database.
2. The browser opens Weekly schedule and triggers the normal application sync.
3. The Kitchen User searches by purchaser name and confirms a recipient on one Order Line.
4. The Kitchen User edits delivery dates and checks both weekly reports.
5. A separate restart scenario changes the verified allowance for an imported purchase.
6. The Kitchen User reviews the conflict and restores dated demand by confirming the new allowance.

## Goals

- A contributor can trace a scheduled line back to the exact purchase that supplied it.
- The Kitchen User can find a gift purchase without confusing the purchaser with a recipient.
- The Kitchen User can see skipped dates and the same confirmed Customer after a reload.
- A reviewer can distinguish a missing checkout answer from a mapping gap.
- A contributor can reproduce the workflows without store credentials or private customer records.

## Requirements

### Repository test tooling

- FX-01. Use A4 for successful Squarespace requests in integration and browser workflows.
  Use complete A1 records for successful mapper examples.
- FX-02. Derive each variation from an identified source record.
  Validate the resulting page against A1 and check the affected relationships before delivery.
- FX-03. Give each workflow its own temporary SQLite file and transport state.
  Bind runtime tests to loopback and an available port.
  Check for unexpected requests before teardown, including requests that Backend catches.

### Integration tests

- IN-01. Verify the complete fictional store through production intake and a repeated fetch.
  Compare identities, archived evidence and accepted fields as well as counts.
- IN-02. Preserve each distinct regression in the migration table.
  Remove superseded mock providers and duplicate proofs after their replacements pass.
- IN-03. Identify mapping gaps using independent source expectations.
  Keep missing or mixed values out of the expected kitchen results.

### Browser tests

- BR-01. Exercise application sync, name selection, weekly edits and the two reports against imported data.
- BR-02. Verify the allowance conflict across a real process restart on the same database.
  Show that demand returns only after explicit review.

## Proposed Architecture

```text
Playwright -> Built Local Runtime -> Production intake -> Disposable SQLite
                     |                    |
                     +--> Core queries    +--> A4 transport
```

Repository test tooling owns scenario setup, variation checks and runtime teardown.
Backend receives the existing `SquarespaceOptions` and synthetic configuration.
Core owns entitlement, scheduling and report selection.
The browser uses the existing Lodya HTTP contracts.
Production packages remain independent of repository tooling.

A5 replaces test inputs and exercises existing behavior.
B1 and B2 own changes to contact roles and delivery decisions.
[A6](2026-12-21-realistic-local-kitchen-demo.md) covers the planned interactive demo.

## Key Interactions

```text
Browser           Runtime           Transport            SQLite
   | open week       |                  |                   |
   |---------------->| request pages    |                   |
   |                 |----------------->|                   |
   |                 |<-----------------| A1 responses      |
   |                 | archive, import and save catalog     |
   |                 |------------------------------------->|
   |<----------------| sync complete    |                   |
   | search by name  |                  |                   |
   |---------------->| read purchases and candidate names   |
   |                 |------------------------------------->|
   |<----------------| matching lines   |                   |
   | confirm and edit|                  |                   |
   |---------------->| save schedule for selected line      |
   |                 |------------------------------------->|
   |<----------------| updated week and dated demand        |
```

The test waits for application sync to finish before selecting a line.
A failed provider request must surface in the test even if the runtime serves cached data.

## Data Model

A2 and A3 own the base pages.
A4 owns request state and pagination.
Each variation starts from a new read and leaves the original examples unchanged.
Keep generated examples reproducible under the [fixture rules](agent/fixtures.md).

SQLite already stores `orders.squarespace_id`, `orders.response_id` and the archived response body.
The local Order Line ID is `order_lines.source_row`.
The current schema retains provider line IDs only in the archive.
Resolve a line by its parent purchase and position within that purchase at initial import.
Check the line's SKU and quantity against the original record.
Use the resulting local ID for subsequent schedule and demand checks.
A5 needs no schema change.

## APIs / Interfaces

Use the [A4 request boundary](2026-12-21-shared-squarespace-transport.md#apis--interfaces).
The [variation checks](../tools/product/fixtures/squarespace/variations.mjs) validate records before A4 selects them.
Keep date filtering, page boundaries, cursors and planned failures in A4.
Keep the default fictional store unchanged.

The runtime receives the [synthetic package rules](../tools/product/fixtures/package-rules.json)
and fictional tasting SKUs that match the A3 catalog.
Set the kitchen date and browser clock explicitly for date-sensitive cases.
Prevent the child process from inheriting store credentials, local database paths or private package rules.
Close listeners and databases before removing temporary files.

Tests can inspect SQLite after intake.
Only production intake can create a successful Squarespace purchase or its archived page.
Tests of a damaged archive can deliberately introduce one fault after valid setup.
Browser tests that isolate Lodya HTTP behavior continue to use Core codecs.
Workbook conformance continues to use the Workbook Seed path.

## Behavior & Domain Rules

### Migration scope

| Test | Regression coverage |
| --- | --- |
| [Order mapper](../tools/product/tests/integration/squarespace-order.test.mts) | Start from complete examples. Keep kitchen timezone, weekday, year rollover, historical warnings and exact invalid-date cases. |
| [Order import](../tools/product/tests/integration/import-orders.test.mts) | Keep the 20–40 then 25–45 overlap, manual number collision, changed content, partial import, rollback, retry, coalescing and confidential error cases. Reuse A4 for window and restart coverage. |
| [Catalog](../tools/product/tests/integration/catalog.test.mts) | Use A3 for complete snapshots. Keep malformed references, missing pages, failed publication and prior snapshot retention. |
| [Local Runtime](../tools/product/tests/integration/catalog.test.mts) | Replace the miniature catalog. Retain HTTP, configuration override and restart assertions. |
| [SQLite discovery](../tools/product/tests/integration/discovery.test.mts) | Use complete archive evidence for the successful name lookup. Keep Workbook matches, manual isolation, notes, test Orders and damaged archive cases distinct. |
| [Weekly schedule](../tools/product/tests/browser/weekly-schedule.spec.ts) | Replace the embedded provider with A4. Retain editing, pending saves, both tabs, history, navigation and planning checks. |
| [Entitlement restart](../tools/product/tests/browser/schedule-entitlements.spec.ts) | Replace the manual receipt, empty archive and origin update with a genuine imported reservation. Keep the production entry point for restart. |

Keep Workspace tests inside the product dependency rules.
Vitest runs the integration tests against Backend source under the existing coverage thresholds.
The [browser launcher](../tools/product/tests/browser/intake-runtime.mjs) runs built adapters in a separate Node process.
The [store replay](../tools/product/tests/fixtures/store-replay.test.mjs) also uses built adapters.
Keep narrow tests for distinct adapter branches.
An isolated negative example starts from a passing response and changes one condition.
Inject malformed data at the boundary under test so A1 cannot hide a production rejection.

### Complete store and replay

Use the unchanged A2 and A3 pages for this comparison.
The current examples contain 14 live Orders, 19 live lines and one test Order.
Use A2 identities to determine which records belong in the ledger.
Prove that each imported Order references an archive page containing its provider ID and Order number.
Keep test Orders in the archive only.
Verify the unknown field on Order 203 and the historical warning on Order 501.
Keep raw fields and credentials outside the Lodya ledger response and diagnostics.

Reopen SQLite and fetch the same records again.
Compare local IDs, line order, origin, archive references and saved schedules before and after replay.
A changed cursor alone must preserve the earlier archive.
A changed provider field must remain available in the archive.
Preserve the existing additive purchase behavior.

### Mapping gaps

Compare the original fields with the imported evidence for these examples.

| Source evidence | Later owner |
| --- | --- |
| Order 403 has two recipients. Only the second supplies a phone. | B1 owns contact separation. |
| Order 201 supplies different weekdays on two lines. Order 202 contradicts checkout on one line. | B2 owns independent answers and conflict review. |
| Order 302 uses the alternate tasting date label. | B2 owns that alias and the distinction between tasting products. |

Assert source presence and location in the archive.
Check supported facts such as checkout email, each line's recipient name and custom address.
Report unresolved differences by fixed scenario and field path during verification.
Avoid assertions that require a lost weekday, an ignored alias or a phone borrowed from another recipient.
A later correction must leave the A5 checks valid.

### Weekly schedule and reports

Use Order 403 for the alternate name search.
Select the day-priced line by purchase and SKU.
Use a quantity-eight variation within its verified range for the existing eight-delivery exercise.
Keep the other recipient's line distinct.
Preserve the selected Customer, skipped dates and allowance through a reload.

Use separate Healthy Meal and free tasting purchases for each of the two adjacent weeks.
Place the report examples away from the shared Monday.
Healthy Meals filters by Order creation date and Meal Order membership.
Free Tastings filters by delivery date and the configured free tasting SKU.
Check inclusion and exclusion in both directions after a week change.
Keep the existing shared Monday, past-week restrictions, Plan stub and empty Production List checks.

### Entitlement restart

Import only the reservation from the A2 packages page using A4's time limit.
Use the production Order adapter before starting the production process.
Start with a synthetic seven-day fixed rule for its exact SKU.
Confirm a Customer from the purchase and save the first delivery.
Restart with the same purchase and a 30-day fixed rule.
The saved schedule must enter review and contribute no demand.
A rejected or unacknowledged edit must preserve the saved allowance and revision.
After review, verify 30 days, the original Customer and the same local line ID.

## Acceptance Criteria

| ID | Requirements | Evidence for acceptance |
| --- | --- | --- |
| AC-STORE | FX-01–03, IN-01 | Check the complete store and replay in disposable SQLite. Verify all archive links, the skipped test purchase and zero duplicate writes. |
| AC-MIGRATION | FX-01, FX-02, IN-02 | Account for every row in the migration table. Verify the five additions in the overlapping fetch and the separate manual purchase. |
| AC-GAPS | IN-03 | Compare source and imported fields for all three mapping cases. Report only safe paths and distinguish unresolved behavior from completed fixes. |
| AC-WEEK | FX-03, BR-01 | Run the weekly Playwright workflow against the built runtime. Check both reports across adjacent weeks, schedule persistence and the other tab. |
| AC-RESTART | FX-03, BR-02 | Run the entitlement Playwright workflow across both process starts. Verify demand, blocked writes and explicit repair by local line ID. |
| AC-SUITE | FX-01–03, IN-02 | Run `npm run check` without private files or live credentials. Retain the existing coverage thresholds and Workbook checks. |

## Reference Implementations

- [Adapter tests](../tools/product/tests/fixtures/transport-adapters.test.mjs) exercise both production adapters against SQLite.
- [Order expectations](../tools/product/tests/fixtures/order-scenarios.mjs) identify independent source facts.
- [Local Runtime](../apps/backend/src/local-runtime.ts) accepts the provider connection and kitchen clock.
- [Schedule reads](../apps/backend/src/sqlite/schedule-reads.ts) resolve names and local line IDs.
- [Entitlement contract](2026-12-21-schedule-entitlements.md) defines review and repair.
