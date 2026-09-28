# Workbook Recipe Catalog

## Context & Problem

The Workbook stores Recipes and Recipe Components on the visible `Recipes` sheet.

The Workbook Seed writes those records to SQLite.

Lodya does not yet let the Kitchen User read or edit the stored records.

A Recipe Aggregate contains one Recipe and its ordered Recipe Components.

A Recipe Key is the immutable identity created by the Workbook Seed.

Source Row is the immutable Workbook row number retained for traceability and ordering.

The primary flow is:

1. The Kitchen User opens the Recipe Catalog.
2. The Frontend requests Recipe Aggregates through a Core contract.
3. Core lists Recipe Aggregates through the Recipe Catalog Port.
4. The Kitchen User selects one Recipe and edits its names or component values.
5. Core validates and replaces that Recipe Aggregate in one SQLite transaction.
6. The Frontend displays the stored values and translation warnings.

## Goals

- The Kitchen User can read every seeded Recipe and Recipe Component.
- The Kitchen User can explicitly save edits to one Recipe Aggregate.
- The Kitchen User sees a warning when either Recipe translation is missing.
- Saved Recipe values survive a local runtime restart.

## Requirements

### Core

- CO-01: Core must define the Recipe Catalog Port in domain terms.
- CO-02: Core must list Recipe Aggregates in Source Row order.
- CO-03: Core must list Recipe Components in Source Row order.
- CO-04: Core must preserve the Recipe Key and each Source Row during an edit.
- CO-05: Core must reject a Recipe with no Chinese name and no English name.
- CO-06: Core must reject missing, extra, duplicate, or changed Recipe Components.
- CO-07: Core must return a warning for each missing Recipe translation.
- CO-08: Core must replace one accepted Recipe Aggregate through one Port call.
- CO-09: Core must return a not-found result for an unknown Recipe Key.

### Network

- NE-01: Core must own the list method, route, and codecs.
- NE-02: Core must own the update method, route, and codecs.
- NE-03: The update request must contain the complete mutable Recipe Aggregate.
- NE-04: The update response must distinguish success, validation, and not-found results.
- NE-05: Both contracts must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must map SQLite rows through named mapping functions.
- BE-02: Backend must replace one Recipe and its Recipe Components in one transaction.
- BE-03: Backend must read bounded request bodies before contract parsing.
- BE-04: Backend must dispatch both routes through their Core contracts.
- BE-05: The production runtime must inject the SQLite Recipe Catalog Port.

### Frontend

- FE-01: The Frontend must project Recipe Aggregates into table-ready values.
- FE-02: A pure controller must own selection, edits, saves, and visible failures.
- FE-03: The renderer must use a semantic Recipe table and one native edit form.
- FE-04: The form must use explicit save submission.
- FE-05: The renderer must show Recipe Components in a semantic table.
- FE-06: The renderer must show Core warnings without blocking edits.
- FE-07: The DOM adapter must translate browser events and `FormData` into typed actions.
- FE-08: The renderer and controller must not call Fetch.

### Browser Workflow Tests

- BT-01: A browser test must render mocked Recipe records created by the Workbook Seed path.
- BT-02: A browser test must select a Recipe and edit both translation and component values.
- BT-03: A browser test must verify the encoded update request and stored success response.
- BT-04: A browser test must display a missing-translation warning.
- BT-05: A production-runtime test must prove one Recipe edit survives restart.
- BT-06: A private test must derive its mock records from the ignored operational Workbook.

## Proposed Architecture

```text
+-------------------+       +--------------------+
| Recipe Catalog UI |------>| Core contracts     |
| table + form      |       | controller + views |
+-------------------+       +---------+----------+
                                  ^   |
                                  |   v
                            +-----+----------+
                            | Backend HTTP   |
                            +-----+----------+
                                  |
                                  v
                            +-----+----------+
                            | SQLite Recipe  |
                            | Catalog Port   |
                            +----------------+
```

Core owns Recipe rules, use cases, the Port, and both network contracts.

Backend owns HTTP mechanics and SQLite mapping.

Frontend owns browser events, semantic rendering, and CSS.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite
     |           |            |           |           |          |
     | select    |            |           |           |          |
     | edit      |            |           |           |          |
     | save      |            |           |           |          |
     |---------->| encode     |           |           |          |
     |           |----------->| request   |           |          |
     |           |----------------------->|---------->| validate |
     |           |            |           |           |--------->|
     |           |            |           |           |<---------|
     |           |<-----------------------| response  |          |
     | result    |            |           |           |          |
     |<----------|            |           |           |          |
```

## Data Model

The existing `recipes` and `recipe_components` tables remain canonical.

The Recipe Key remains `recipes.source_key`.

Source Row remains `recipe_components.source_row`.

The Recipe Catalog Port exposes domain records instead of database rows.

The edit operation changes only names and component text values.

## APIs / Interfaces

The list contract owns `GET /api/recipes`.

The update contract owns `PUT /api/recipes`.

The update request contains one Recipe Key, both optional names, and all existing components.

Each update component contains its Source Row and all Workbook component fields.

The successful update response contains the stored Recipe Aggregate and its warnings.

## Behavior & Domain Rules

The Recipe Catalog preserves whitespace inside nonempty Workbook text values.

The Recipe Catalog converts an empty form value to `null`.

The Recipe Catalog requires at least one Recipe translation.

The Recipe Catalog treats one missing translation as a warning.

The Recipe Catalog uses Source Row order instead of alphabetical order.

An update replaces the mutable values for exactly one existing Recipe Aggregate.

This slice does not create or delete Recipes or Recipe Components.

## Acceptance Criteria

- AC-CO-01: Core tests prove CO-01 through CO-09 with a fake Port.
- AC-NE-01: Contract tests prove NE-01 through NE-05 with round trips and malformed values.
- AC-BE-01: SQLite and HTTP tests prove BE-01 through BE-05.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-08 without browser globals.
- AC-BT-01: Playwright tests prove BT-01 through BT-04 through semantic locators.
- AC-BT-02: Runtime restart tests prove BT-05.
- AC-BT-03: Private Workbook conformance proves BT-06 without tracked output.

## Reference Implementations

- Recipe records: follow `packages/core/src/recipe-seed.ts`.
- Network codecs: follow `packages/core/src/runtime-status.ts`.
- SQLite transaction: follow `apps/backend/src/sqlite/recipe-seed-store.ts`.
- Browser composition: follow `apps/frontend/src/features/runtime-status/browser.ts`.

## Constraints and Halt Conditions

Stop if this slice requires a new public Recipe identity.

Stop if a Recipe edit changes Workbook source provenance.

Stop if a browser mock copies private Workbook values into a tracked file.
