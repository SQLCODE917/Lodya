# Inline Settings and Integration

Status: Complete.

## Context & Problem

Recipes, Customer Days, and Menu Assignments now use the shared Editable Cell.

Settings still requires a form save and dependent views retain their initial snapshots.

An Invalidated View is a view whose dependencies changed after its last accepted read.

The planned Primary Flow is:

1. The Kitchen User edits a SKU list or planning date directly.
2. The shared editor submits the complete Settings record through the queue.
3. Core validates dates and SKUs and SQLite commits accepted settings.
4. Application composition invalidates dependent views.
5. Selecting an Invalidated View refreshes its records while retaining unsaved edits elsewhere.

## Goals

- Every currently editable workflow uses the same fast cell interaction.
- Derived reports reflect accepted edits without restarting the application.
- Navigation retains drafts and commits the active cell before hiding its section.
- Operators receive measured warm local save latency.

## Requirements

### Settings

- S-01: Three SKU lists use multiline Editable Cells and two dates use native date cells.
- S-02: Enter or blur sends the complete Settings record.
- S-03: Cross-field errors retain edits so another field can repair the record.
- S-04: Empty settings retain the existing normative empty state.
- S-05: The separate form and Save button are removed.

### Composition

- A-01: Navigation commits the active cell before hiding the previous section.
- A-02: Recipe writes invalidate Menu Assignments and Production List.
- A-03: Customer writes invalidate Menu Assignments and Customer Menus.
- A-04: Menu Position writes invalidate Customer Menus and Production List.
- A-05: Settings writes invalidate Healthy Meals and Free Tastings.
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
 | edit dates       |                  |                  |                |
 |----------------->| whole Settings   |                  |                |
 |                  |----------------->|                  |                |
 |                  |<-----------------| committed        |                |
 |                  |------------------------------------>| invalidate     |
 | select report    |                                     |                |
 |------------------------------------------------------->| refresh        |
 |                                                        |--------------->|
 |<-----------------------------------------------------------------------| current rows
```

## Data Model

SQLite remains the sole canonical store.

Drafts, save sequences, and invalidation generations remain transient memory values.

## APIs / Interfaces

The Settings update route retains the established Save Envelope.

Mounted Features expose refresh and unsaved-state operations through the shared Workflow Handle.

Read-only Features expose refresh while retaining local filter selection.

## Behavior & Domain Rules

SKU lists preserve one value per line.

Native dates retain intrinsic validation and Core owns the inclusive range rule.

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
