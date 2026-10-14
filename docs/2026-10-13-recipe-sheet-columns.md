# Recipe Sheet Columns

## Status

Complete.

## Context & Problem

The Kitchen User needs to read Recipe ingredients, portions, and notes directly in the catalog.

A Recipe Component is one stored ingredient or instruction row from the Recipes sheet.

The current catalog displays a Recipe Component count instead of the Recipe Component fields.

The catalog and editor also expose spreadsheet source-row numbers.

The planned Primary Flow is:

1. The Kitchen User opens Recipes.
2. The Frontend projects each Recipe Component into the ten sheet columns.
3. The catalog displays the Recipe Component values and inline name warnings.
4. The Kitchen User selects Edit for a Recipe and saves through the existing contract.

## Goals

- The Kitchen User reads ingredients, portions, and notes without opening an editor.
- The Kitchen User sees operational values instead of internal row numbers and counts.
- The Kitchen User retains explicit Recipe edits and visible translation warnings.

## Requirements

### View Model

- VM-01: The projector exposes all ten Recipe Component text fields in their existing order.
- VM-02: The projector maps empty ingredient, portion, and note fields to empty display strings.
- VM-03: The projector preserves Recipe grouping and Recipe Component ordering from Core.
- VM-04: The editor projector assigns component labels consecutive numbers starting at one.
- VM-05: The projector retains source-row numbers only for existing component edit identity.
- VM-06: The catalog uses the current Recipe name when a Recipe Component name is empty.

### Renderer

- R-01: The catalog displays one row per Recipe Component.
- R-02: A Recipe with zero Recipe Components displays one empty row with its Recipe names.
- R-03: Both tables use the ten sheet headings in their original order.
- R-04: The catalog adds one Action column and one Edit button per Recipe.
- R-05: Both tables omit Source row and the Recipe Component count.
- R-06: The editor identifies the Recipe by its display name.
- R-07: The editor labels fields by consecutive component number instead of source-row number.
- R-08: The renderer retains the shared Missing Marker for Core translation warnings.
- R-09: The renderer escapes every displayed text value and retains horizontal overflow scrolling.

## Proposed Architecture

Core continues to own Recipe records, grouping, warnings, and update rules.

The Frontend View Model exposes Recipe Component text as display strings.

The Frontend renderer uses the same column definitions for the catalog and editor.

The browser adapter continues to send edits through the existing Core contract.

```text
+-----------------+     +------------------+     +------------------+
| Core Recipe DTO | --> | Recipe View Model| --> | Catalog / Editor |
+-----------------+     +------------------+     +--------+---------+
                                                         |
                                                +--------v---------+
                                                | Browser Adapter  |
                                                +--------+---------+
                                                         |
                                                +--------v---------+
                                                | Core Contract    |
                                                +------------------+
```

## Key Interactions

```text
Kitchen User       Browser Adapter      View Model       Renderer
     | open Recipes       |                  |               |
     |------------------->| project snapshot |               |
     |                    |----------------->|               |
     |                    | render columns   |               |
     |                    |--------------------------------->|
     |<-------------------| ingredient rows                  |
     | Edit / Save        |                                  |
     |------------------->| existing update contract         |
```

## Data Model

Existing Recipe and Recipe Component records contain every requested value.

This change requires no schema migration.

## APIs / Interfaces

The existing list and update contracts remain the network interfaces.

The catalog View Model contains Recipe groups with display values for each Recipe Component.

The editor retains hidden component identity for the existing update contract.

## Behavior & Domain Rules

Core remains the authority for name warnings and accepted edits.

Blank optional fields remain blank cells.

The ten headings are Chinese Name, Raw ingredient, Amount/portion, Cooked ingredient,
Amount/portion, Note, English Dish Name, English Raw Ingredient, English Amount/portion, and Note.

The catalog retains each nonempty Recipe Component name, including bilingual variations.

## Acceptance Criteria

- AC-VM-01: Projector tests prove VM-01 through VM-06 with multiple Recipe Components.
- AC-R-01: Renderer tests prove R-01 through R-09, including escaping and zero components.
- AC-R-02: Browser tests prove all ten headings, multiple ingredient rows, and explicit save.
- AC-R-03: Private Workbook tests compare every rendered row with its stored Recipe Component values.
- AC-R-04: Repository checks prove type, import, and test boundaries.

## Reference Implementations

- Projection and rendering: `apps/frontend/src/features/recipe-catalog/`.
- Missing Marker: `apps/frontend/src/shared/presentation/missing-marker.ts`.
- Seed grouping: `packages/core/src/recipe-seed.ts`.

## Constraints and Halt Conditions

Recipe grouping and update rules remain Core responsibilities.

This change adds no Create or Delete operation.

## Verification

`npm run check` passes 287 unit and integration tests, 14 architecture tests, and 20 browser tests.

The private Recipe browser check compares all ten columns across 1,208 Recipe Component rows.

`npm run smoke:local-runtime` passes with the built product.
