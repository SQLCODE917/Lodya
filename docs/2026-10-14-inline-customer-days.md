# Inline Customer Days

Status: Complete.

## Context & Problem

The Kitchen User currently edits Customer rows and presses Save.

The shared Editable Cell and Committed Record behaviors exist in Inline Recipes.

The planned Primary Flow is:

1. The Kitchen User focuses a Customer name or Meal Plan Day cell.
2. The shared editor selects the value and captures changes.
3. Enter or blur sends the complete Customer through the queued contract.
4. Core validates the Customer and SQLite persists the accepted record.
5. The browser acknowledges the edit without replacing the table.

## Goals

- Customer names and optional Meal Plan Days use direct cell edits.
- The Kitchen User edits another cell while persistence completes.
- Invalid values remain visible and editable.

## Requirements

- V-01: The table contains Customer and eight ordered Planning Day columns without an Action column.
- V-02: Customer name cells require visible text.
- V-03: Meal Plan Day cells accept positive integers or empty values.
- V-04: The shared editor owns selection, Enter, blur, Tab, Escape, failures, and Retry.
- C-01: Each save sends the whole Customer while preserving its identity and source ordering.
- C-02: Core retains skipped days, nonsequential days, and duplicate display names.
- P-01: Saves update existing cell nodes without interrupting another active cell.

## Proposed Architecture

The Customer Feature maps fields to Customer records and projects display values.

Existing shared modules own editing and browser behavior.

```text
Customer Feature -> Shared Editing / Cell Renderer
       |                        |
       +---- Browser Adapter ---+
                   |
             Core contract -> Backend Queue -> SQLite
```

## Key Interactions

```text
User              Editor          Core / Backend       Table
 | edit day          |                  |                |
 |------------------>| whole Customer   |                |
 |                   |----------------->|                |
 | edit next cell    |                  |                |
 |------------------>|                  |                |
 |                   |<-----------------| committed      |
 |                   |---------------------------------->| update cells
```

## Data Model

The existing Customer schema remains sufficient.

This slice adds no migration.

## APIs / Interfaces

The Customer update contract retains the established Save Envelope.

The Feature uses the shared Record Workflow interface.

## Behavior & Domain Rules

Empty day text maps to a skipped day.

The table identifies records internally by Customer identity rather than display name.

The browser retains invalid numeric drafts without submitting malformed values.

## Acceptance Criteria

- AC-V: Renderer and browser tests prove V-01 through V-04.
- AC-C: Controller and existing Core tests prove C-01 and C-02.
- AC-P: Browser tests prove P-01 during delayed saves and native validation failures.
- AC-W: Private Workbook tests retain Customer and day values.

## Reference Implementations

- Shared workflow: `apps/frontend/src/adapters/browser/record-workflow.ts`.
- Customer rules: `packages/core/src/customer-days.ts`.
