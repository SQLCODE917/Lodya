# Production List Row Warnings

## Status

Complete.

## Context & Problem

The Production List displays Core warnings in a dedicated Warnings column.

The column consumes width in a table whose operational values have higher priority.

The Recipe Catalog already displays missing values inside the affected cells.

A Missing Marker is the static `Missing` badge followed by a missing value label.

The Primary Flow is:

1. The Kitchen User opens the Production List.
2. The View Model associates each Core warning code with its affected cell.
3. The table marks warning rows with the shared warning color scheme.
4. The affected cell displays a Missing Marker without user interaction.

## Goals

- The Kitchen User sees Production List warnings at the affected values.
- The Production List devotes no column to diagnostics.
- Recipes and Production List use the same Missing Marker.
- Warning presentation remains static and visible at a glance.

## Requirements

### Shared Presentation

- SP-01: Shared Presentation owns one domain-free Missing Marker renderer.
- SP-02: The Missing Marker displays the `Missing` badge followed by its label.
- SP-03: The Missing Marker escapes its label.
- SP-04: Recipes and Production List use the shared Missing Marker renderer.
- SP-05: The CSS Module applies one warning-marker style to both Features.

### Production List View Model

- VM-01: The View Model associates warnings with the matching Production List row.
- VM-02: `MISSING_RECIPE` sets the missing Recipe flag.
- VM-03: `MISSING_CHINESE_NAME` sets the missing Chinese name flag.
- VM-04: `MISSING_ENGLISH_NAME` sets the missing English name flag.
- VM-05: Any warning flag sets the row status to warning.

### Production List Renderer

- PR-01: The renderer omits the Warnings column.
- PR-02: The Chinese Dish cell preserves the operational dish name.
- PR-03: A missing Recipe appends `Missing Recipe` to the Chinese Dish cell.
- PR-04: A missing Chinese name appends `Missing Chinese name` to the Chinese Dish cell.
- PR-05: A missing English name displays `Missing English name` in the English Dish cell.
- PR-06: The renderer gives warning rows the shared warning status attribute.
- PR-07: A ready row contains no Missing Marker.

## Proposed Architecture

Core continues to own warning detection and warning codes.

The Production List View Model maps warning codes to cell flags.

Shared Presentation owns Missing Marker markup.

Feature renderers place the Missing Marker in their affected cells.

```text
+----------------------+     +----------------------+     +----------------------+
| Core warnings        | --> | Production List View | --> | Affected table cell  |
| row key + code       |     | Model cell flags     |     | shared marker        |
+----------------------+     +----------------------+     +----------+-----------+
                                                                  |
                                                                  v
                                                        +----------------------+
                                                        | Application CSS      |
                                                        | shared warning style |
                                                        +----------------------+
```

## Key Interactions

```text
Kitchen User       Production List       View Model        Core Snapshot
     |                    |                   |                   |
     | open view          |                   |                   |
     |------------------->| project rows      |                   |
     |                    |------------------>| read warnings     |
     |                    |                   |------------------>| 
     |                    |<------------------| cell flags        |
     |<-------------------| marked cells      |                   |
```

## Data Model

This change creates no stored record and no SQLite migration.

The existing Production List warning codes remain unchanged.

## APIs / Interfaces

This change does not alter a network contract.

Each Production List row View Model contains three warning flags and one row status.

The Missing Marker renderer accepts a display label and returns static semantic markup.

## Behavior & Domain Rules

Core remains the only component that detects Production List warnings.

The Frontend maps each Core warning code without inspecting its message.

Warnings remain nonfatal and preserve every Production List row.

The Missing Marker contains no interactive element.

## Acceptance Criteria

- AC-SP-01: Shared Presentation tests prove Missing Marker markup and escaping.
- AC-SP-02: Renderer tests prove Recipes and Production List use the shared marker hook.
- AC-VM-01: View Model tests prove all three warning-code mappings.
- AC-VM-02: View Model tests prove ready and warning row status.
- AC-PR-01: Renderer tests prove the Warnings heading is absent.
- AC-PR-02: Renderer tests prove each Missing Marker appears in its affected cell.
- AC-PR-03: Renderer tests prove ready rows contain no Missing Marker.
- AC-PR-04: Browser tests prove Production List warnings remain visible after day selection.
- AC-PR-05: Private Workbook tests prove Production List row counts remain unchanged.

## Reference Implementations

- Recipe warning projection: follow `apps/frontend/src/features/recipe-catalog/view-model.ts`.
- Recipe warning rendering: follow `apps/frontend/src/features/recipe-catalog/view.ts`.
- Shared HTML escaping: follow `apps/frontend/src/shared/presentation/html.ts`.

## Constraints and Halt Conditions

Halt if this change requires a new Core warning code or network contract.

Halt if a Missing Marker requires hover, focus, or click behavior.

Halt if the renderer interprets a Core warning message.
