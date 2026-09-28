# Recipe Row Warnings

## Status

Complete.

## Context & Problem

The Recipe Catalog currently displays every missing-translation warning in one page-level list.

The Core Recipe Catalog Snapshot identifies each warning with a Recipe key.

The Frontend View Model discards that association when it projects the snapshot.

The long warning list obscures the Recipe table after a Workbook Seed.

A Recipe Row Warning is a nonfatal diagnostic associated with one Recipe table row.

The Primary Flow is:

1. The Kitchen User opens the Recipe Catalog.
2. The Frontend associates each Core warning with its Recipe row.
3. The Recipe table marks rows that contain warnings.
4. The affected name cell displays the missing field at a glance.

## Goals

- The Kitchen User can identify each Recipe that has a missing translation.
- The Kitchen User can read a warning beside the field that needs correction.
- The Recipe table remains useful when many Recipes contain warnings.
- Warning content does not change the Recipe table layout.
- The warning state requires no interaction.

## Requirements

### Recipe View Model

- VM-01: The View Model associates a warning with the row that matches its Recipe key.
- VM-02: The View Model associates each warning code with the affected name field.
- VM-03: The View Model marks each Recipe row as ready or warning.
- VM-04: The View Model preserves whether each name field has a Core warning.

### Recipe Renderer

- RR-01: The renderer gives each Recipe row a status attribute.
- RR-02: The affected name cell contains a visible `Missing` badge.
- RR-03: Text after the badge identifies the affected name field.
- RR-04: The warning state uses no interactive control.
- RR-05: The warning state does not change table dimensions after page render.
- RR-06: A ready row contains no warning badge.
- RR-07: The renderer keeps save feedback separate from Recipe Row Warnings.
- RR-08: The renderer omits the former Status column and page-level warning list.
- RR-09: Each Recipe action shows `Edit` and identifies its Recipe through its accessible name.

### Recipe Styles

- RS-01: The CSS Module gives warning rows a distinct warning color scheme.
- RS-02: The warning badge remains visible without pointer hover.
- RS-03: The warning badge uses no hover, focus, or active state.

## Proposed Architecture

Core continues to own warning detection and the Recipe key association.

The View Model owns the row status and name-field warning projection.

The renderer owns semantic table and static warning markup.

The CSS Module owns the visual warning treatment.

```text
+----------------------+     +----------------------+     +----------------------+
| Core Recipe Snapshot | --> | Recipe View Model    | --> | Recipe table row     |
| keyed warnings       |     | field warning flags  |     | badge + field label  |
+----------------------+     +----------------------+     +----------------------+
                                                                  |
                                                                  v
                                                        +----------------------+
                                                        | Application CSS      |
                                                        | warning colors       |
                                                        +----------------------+
```

## Key Interactions

```text
Kitchen User       Browser          Renderer          View Model          Core Snapshot
     |                |                 |                  |                    |
     | open page      |                 |                  |                    |
     |--------------->| request view    |                  |                    |
     |                |---------------->| project          |                    |
     |                |                 |----------------->| read keyed warnings|
     |                |                 |                  |------------------->|
     |                |<----------------| warning rows     |                    |
     | read warning   |                 |                  |                    |
     |<---------------| Missing + field |                  |                    |
```

## Data Model

This change creates no stored record and no SQLite migration.

The existing Recipe Catalog Snapshot remains the source of Recipe Row Warnings.

## APIs / Interfaces

This change does not alter a network contract.

Each Recipe row View Model contains a status and warning flag for each name field.

## Behavior & Domain Rules

Core remains the only component that detects a missing Recipe translation.

The Frontend maps Core missing-name warning codes to the affected name fields.

A warning remains nonfatal and does not disable Recipe editing.

The warning state displays `Missing` and the affected field name without interaction.

Color supplements the visible warning text and does not carry status alone.

## Acceptance Criteria

- AC-VM-01: View Model tests map warnings to the matching Recipe row.
- AC-VM-02: View Model tests map warning codes to the affected name fields.
- AC-VM-03: View Model tests distinguish ready and warning rows.
- AC-VM-04: View Model tests preserve each affected field as a warning flag.
- AC-RR-01: Renderer tests prove the Status heading is absent and row status attributes remain.
- AC-RR-02: Renderer tests prove affected cells display `Missing` and the field name.
- AC-RR-03: Renderer tests prove affected cells contain no warning interaction.
- AC-RR-04: Renderer tests prove ready rows contain no warning badge.
- AC-RR-05: Renderer tests prove the page-level warning list is absent.
- AC-RR-06: Renderer tests prove Edit actions have uniform visible text and contextual names.
- AC-RS-01: Browser tests prove the complete field warning remains visible at a glance.
- AC-RS-02: Browser tests prove the warning belongs to the affected name cell.
- AC-RS-03: Repository checks prove the CSS Module remains the only style source.

## Reference Implementations

- View Model projection: follow `apps/frontend/src/features/production-list/view-model.ts`.
- Static warning markup: follow browser-native semantic HTML.
- Browser workflow tests: follow `tools/product/tests/browser/recipe-catalog.spec.ts`.

## Constraints and Halt Conditions

Halt if this change requires a new Core warning or network contract.

Halt if warning visibility requires browser interaction.
