# Planning, catalog and inline integration

Status: Complete.

## Context & Problem

Recipes and Weekly schedule use the shared Editable Cell.

The kitchen needs the weekly sheet, menu drafts and order reports to use the same planning dates.
Imported calendar dates describe the workbook snapshot. Reusing them at runtime can silently show old orders.

1. Load the current kitchen week, inclusive of the following Monday.
2. Select a current or future week in Weekly schedule. Keep this choice for the open application only.
3. Show the active range in both order reports.
4. Sync orders and catalog on every application load, including direct links.
5. Refresh reports after the week or filters change.

## Goals

- Every currently editable workflow uses the same fast cell interaction.
- Derived reports reflect accepted edits without restarting the application.
- Navigation retains drafts and commits the active cell before hiding its section.
- Operators receive measured warm local save latency.

## Requirements

### Planning and catalog

- S-01. Resolve the Squarespace store page with slug `meal-order` and include its variant SKUs regardless of stock or visibility. Order history includes products unavailable for sale.
- S-02. Publish one SQLite snapshot only after all pages of store pages, products and inventory validate. Keep variant IDs, product details and stock. Variants without inventory, such as gift cards, remain in the catalog.
  A failed refresh leaves the previous snapshot intact. Indicate when there is no catalog. Orders commit independently.
  One application progress indicator stays active until both operations settle. Retry is available after failure.
- S-03. Local configuration can override each tasting SKU separately. Whitespace-only values use the defaults.
- S-04. Runtime settings work without a workbook. Imported dates and all Workbook SKUs remain seed data only.
- S-05. Report reads use the selected Monday and derive the inclusive end date in Core.
  Previous weeks are available for inspection in Weekly schedule without changing planning state.
  A page reload returns to the current week. Different browser tabs can plan different weeks.

### Composition

- A-01: Navigation commits the active cell before hiding the previous section.
- A-02: Recipe writes reset the planning result.
- A-03: Schedule changes refresh Weekly schedule and clear the planning result across open tabs.
- A-04: Selecting a planning week updates Customer Menus and Production List.
- A-05: Catalog sync reports `mealSkusChanged` when the first catalog arrives or the Meal Order SKU set changes. These changes and lost responses invalidate Healthy Meals. Week changes invalidate both order reports.
- A-06: Invalidated Views refresh when selected or when a dependency commits while they are selected.
- A-07: Editable views defer refresh while they contain drafts, pending saves, or failures.
- A-08: A refresh preserves active text and ignores acknowledgements from a replaced snapshot generation.
- A-09: Failed reads remain invalidated and retry on the next selection.
- A-10: Features communicate through composition callbacks rather than Feature imports.

### Verification

- P-01: Core codecs correlate every save acknowledgement with its request sequence.
- P-02: Browser tests verify all workflows against seeded mocks and the production runtime.
- P-03: Private Workbook and cutover checks verify the active import and report contracts.
- P-04: A temporary seeded runtime reports warm median and 95th-percentile save latency for Recipe edits.

## Architecture

The application starts the orders and catalog requests concurrently. The backend shares in-flight requests across tabs.
Store pages, products and inventory use separate cursor streams and a single queued snapshot replacement.
The current week comes from the kitchen clock. The browser supplies the chosen Monday to report queries.
The Workbook Enum remains a seed snapshot. No Settings page or editable filter API is available.

Application composition supplies invalidation relationships and navigation callbacks.
The refresh registry coordinates mounted features through the shared Workflow Handle.
Editable features expose refresh and unsaved-state operations. Read-only features retain local selections on refresh.
Drafts, save sequences and invalidation generations stay in memory.

## APIs and behavior

`GET /api/planning-week` supplies the current kitchen Monday. Report requests carry the selected Monday
in the `x-lodya-planning-week` header. Omitting it uses the kitchen week. Core derives the range.
The browser registers its leave warning only while unsaved work exists.
The backend drains accepted writes during graceful shutdown.

## Acceptance Criteria

- AC-S. Core, adapter and browser tests prove S-01 through S-05.
- AC-A. Registry tests and production browser flows prove A-01 through A-10.
- AC-P. Codec, browser, private Workbook and smoke checks prove P-01 through P-04.

## Reference Implementations

- [Shared workflow](../apps/frontend/src/adapters/browser/record-workflow.ts)
- [Application composition](../apps/frontend/src/app/main.ts)
- [Production smoke](../tools/product/tests/smoke/workbook-cutover.mjs)
