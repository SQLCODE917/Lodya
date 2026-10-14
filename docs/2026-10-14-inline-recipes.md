# Inline Recipes

Status: Complete.

## Context & Problem

The Kitchen User currently opens a separate Recipe editor and saves the entire form.

An Editable Cell displays text and opens a native editor on focus.

A Committed Record contains edits submitted by Enter or leaving an Editable Cell.

An Active Draft contains unfinished text excluded from saves of other cells.

The planned Primary Flow is:

1. The Kitchen User focuses a Recipe cell and selects its value.
2. The Kitchen User types and commits with Enter or by leaving the cell.
3. The Frontend sends the complete Committed Record to the existing queued contract.
4. Core validates names and SQLite persists the Recipe.
5. The browser updates affected cells without replacing the table or active editor.

## Goals

- Recipe ingredients and names can be edited directly in the table.
- The Kitchen User continues editing while saves complete.
- Failed edits remain visible with Retry.

## Requirements

### Shared Editing

- E-01: Pure edit state tracks acknowledged records, Committed Records, pending attempts, and failures.
- E-02: Unchanged commits emit no save.
- E-03: A later acknowledgement preserves newer Committed Records and Active Drafts.
- E-04: Retry resubmits the latest Committed Record with a new sequence.
- E-05: The browser retains failed text and warns before leaving with unsaved edits.

### Browser

- B-01: Initial cell focus selects the full text once.
- B-02: Enter commits and retains editor focus.
- B-03: Tab and Shift+Tab commit and move between Editable Cells.
- B-04: Escape discards changes since the last commit.
- B-05: Textareas commit on Enter and insert newlines on Shift+Enter.
- B-06: Composition Enter completes Chinese text input without submitting a save.
- B-07: Enter followed by blur produces one save.
- B-08: Activation and acknowledgements retain table nodes, row dimensions, focus, selection, and scroll.
- B-09: Fixed-height status and cell borders distinguish pending and failed changes.
- B-10: Recipe cells replace the separate editor and Action column.

### Core

- C-01: A name edit renames the Recipe and that language on every Recipe Component.
- C-02: Renames preserve Recipe identity, component identity, and Menu Assignment text.
- C-03: One missing name remains a warning and both missing names reject persistence.

## Proposed Architecture

Core owns Recipe edit transformations and persistence rules.

Shared Editing owns pure generic state.

Shared Presentation owns domain-free Editable Cell markup.

The Browser Adapter owns DOM events, targeted updates, and injected network effects.

```text
Recipe Feature -> Shared Editing -> View Model -> Cell renderer
       |                                            |
       +------------ Browser Adapter ---------------+
                            |
                     Core queued contract
```

## Key Interactions

```text
User            Browser Adapter         Edit State         Backend
 | focus / type        |                    |                 |
 |-------------------->| Active Draft       |                 |
 | Enter / blur        |                    |                 |
 |-------------------->| commit             |                 |
 |                     |------------------->|                 |
 |                     | whole Recipe                         |
 |                     |------------------------------------->|
 | type next cell      |                    |                 |
 |-------------------->|                    |                 |
 |                     |<-------------------------------------| acknowledgement
 |                     | acknowledge        |                 |
 |                     |------------------->|                 |
 |<--------------------| targeted display update              |
```

## Data Model

Existing Recipe and Recipe Component schemas remain sufficient.

Browser edit state remains in page memory.

## APIs / Interfaces

The Recipe update route retains the Save Envelope established by Queued Writes.

Frontend composition supplies record loading, saving, projection, and accepted-write callbacks.

Shared Editing accepts generic records without Core or browser imports.

## Behavior & Domain Rules

The browser includes all previously committed edits in each complete Recipe snapshot.

The browser excludes Active Drafts from those snapshots.

The browser preserves a Recipe with zero components and permits its name edits.

Core continues to validate the complete Recipe through its existing use case.

## Acceptance Criteria

- AC-E: Pure tests prove E-01 through E-05 with delayed and reversed acknowledgements.
- AC-B: Seed-backed browser tests prove B-01 through B-10, failures, retry, and composition events.
- AC-C: Core tests prove C-01 through C-03 and unchanged stable identifiers.
- AC-P: Private Workbook tests verify every displayed Recipe Component and missing-name warning.

## Reference Implementations

- Existing Recipe contract: `packages/core/src/recipe-catalog.ts`.
- Existing table: `apps/frontend/src/shared/presentation/table-frame.ts`.
- Queue: `apps/backend/src/write-queue.ts`.
