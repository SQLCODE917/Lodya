# Inline Settings and Integration

Status: Complete.

## Context & Problem

Recipes, Customer Days, and Menu Assignments now use the shared Editable Cell.

The kitchen needs the weekly sheet, menu drafts and order reports to use the same planning dates.
Imported calendar dates describe the workbook snapshot. Reusing them at runtime can silently show old orders.

1. Load the current kitchen week, inclusive of the following Monday.
2. Select a current or future week in Weekly schedule. Keep this choice for the open application only.
3. Show the active range and configured tasting SKUs in Settings.
4. Edit the Healthy Meal SKU list inline. Save only this list in SQLite.
5. Refresh reports after the week or filters change.

## Goals

- Every currently editable workflow uses the same fast cell interaction.
- Derived reports reflect accepted edits without restarting the application.
- Navigation retains drafts and commits the active cell before hiding its section.
- Operators receive measured warm local save latency.

## Requirements

### Settings

- S-01. Healthy Meals uses a multiline Editable Cell with duplicate and blank validation.
- S-02. Enter or blur sends only the Healthy Meal SKU list through the write queue.
- S-03. Local configuration can override each tasting SKU separately. Whitespace-only values use the defaults.
- S-04. Runtime settings work without a workbook. Imported dates and tasting SKUs remain seed data only.
- S-05. Report reads use the selected Monday and derive the inclusive end date in Core.
  Previous weeks are available for inspection in Weekly schedule without changing planning state.
  A page reload returns to the current week. Different browser tabs can plan different weeks.

### Composition

- A-01: Navigation commits the active cell before hiding the previous section.
- A-02: Recipe writes invalidate Menu Assignments and Production List.
- A-03: Customer writes invalidate Menu Assignments and Customer Menus.
- A-04: Menu Position writes invalidate Customer Menus and Production List.
- A-05: Healthy Meal SKU writes invalidate Healthy Meals. Week changes invalidate both order reports.
- A-06: Invalidated Views refresh when selected or when a dependency commits while they are selected.
- A-07: Editable views defer refresh while they contain drafts, pending saves, or failures.
- A-08: A refresh preserves active text and ignores acknowledgements from a replaced snapshot generation.
- A-09: Failed reads remain invalidated and retry on the next selection.
- A-10: Features communicate through composition callbacks rather than Feature imports.

### Verification

- P-01: Core codecs correlate every save acknowledgement with its request sequence.
- P-02: Browser tests verify all workflows against seeded mocks and the production runtime.
- P-03: Private Workbook and cutover checks retain all approved sheet behavior.
- P-04: A temporary seeded runtime reports warm median and 95th-percentile save latency for all four record types.

## Proposed Architecture

The Settings Feature uses the existing shared edit state and browser adapter.

Application composition supplies invalidation relationships and navigation callbacks.

The reusable registry coordinates refresh without owning domain calculations.

```text
Editable Features -> Shared Browser Adapter -> Core contracts
       |                                       |
       v                                  Backend Queue -> SQLite
Application composition
       |
       v
Refresh registry -> Selected Derived or Editable View
```

## Key Interactions

```text
User             Settings           Backend          Composition        Report
 | edit SKUs        |                  |                  |                |
 |----------------->| Healthy SKUs     |                  |                |
 |                  |----------------->|                  |                |
 |                  |<-----------------| committed        |                |
 |                  |------------------------------------>| invalidate     |
 | select report    |                                     |                |
 |------------------------------------------------------->| refresh        |
 |                                                        |--------------->|
 |<-----------------------------------------------------------------------| current rows
```

## Data Model

SQLite owns Healthy Meal SKUs. Local configuration supplies the tasting codes. The application owns the active week.

Drafts, save sequences, and invalidation generations remain transient memory values.

## APIs / Interfaces

The Settings update route retains the established Save Envelope.

Mounted Features expose refresh and unsaved-state operations through the shared Workflow Handle.

Read-only Features expose refresh while retaining local filter selection.

## Behavior & Domain Rules

SKU lists preserve one value per line.

Core derives the week from a Monday. Report requests carry this date in the `x-lodya-planning-week` header. Omitting it uses the current kitchen week.

The browser registers its leave warning only while unsaved work exists.

The Backend drains accepted writes during graceful shutdown.

## Acceptance Criteria

- AC-S: Pure projection, mapping, and browser tests prove S-01 through S-05.
- AC-A: Registry tests and production browser flows prove A-01 through A-10.
- AC-P: Codec, browser, private Workbook, and smoke checks prove P-01 through P-04.

## Reference Implementations

- Shared workflow: `apps/frontend/src/adapters/browser/record-workflow.ts`.
- Application composition: `apps/frontend/src/app/main.ts`.
- Production smoke: `tools/product/tests/smoke/workbook-cutover.mjs`.

## Verification Evidence

The complete repository check passes 307 Workspace tests, 15 architecture tests, and 26 browser tests.

Workspace coverage is 93.87% statements, 88.97% branches, 95.69% functions, and 95.26% lines.

The private Workbook browser suite verifies all ten read views and a production editing flow.

The production flow edits all four record types, verifies dependent reports, restarts the Backend, and reads back persisted records through Core contracts.

Controlled commands verify serialization across all four HTTP write routes and draining before resource closure.

Save Executor tests verify increasing sequences across workflow executors sharing one page session.

The clean lockfile install, local runtime smoke, private cutover smoke, and protected Workbook Seed conformance check pass.

Recipe browser tests verify delayed and reversed acknowledgements, native editor identity, selection, scroll, composition, multiline editing, transport recovery, and the leave warning.

The latency benchmark uses a temporary Workbook-seeded database and loopback HTTP.

Each record type receives five warmup saves followed by 30 measured saves.

The Recipe sample contains 14 Components.

| Whole-record save | Median | 95th percentile |
| --- | --- | --- |
| Recipe | 1.59 ms | 2.16 ms |
| Customer | 1.25 ms | 1.46 ms |
| Menu Position | 12.14 ms | 14.51 ms |
| Settings | 1.40 ms | 1.68 ms |

These measurements describe this machine, not a timing assertion or a universal performance guarantee.

The browser updates committed cell feedback synchronously before awaiting HTTP.
