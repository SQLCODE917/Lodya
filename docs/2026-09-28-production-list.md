# Production List

Status: Complete.

## Context & Problem

The visible Workbook `DishesByDay` sheet aggregates dishes for each Planning Day.

The sheet counts every occurrence of a dish name in the corresponding `Input` column.

The sheet groups the same dish separately when Menu Positions use different Display Groups.

Each grouped row keeps the total dish count across all Display Groups.

The sheet orders rows by Display Group and then by the first `Input` Source Row.

The sheet joins Chinese Recipe raw ingredients and amounts into one Preparation Summary.

The visible `DishesByDayEN` sheet projects English Recipe names and Preparation Summaries.

A Preparation Summary is the ordered text join of raw ingredient and amount values.

Missing Recipe relationships and missing translations produce warnings.

The Production List is a Derived View and stores no additional canonical record.

The primary flow is:

1. The Kitchen User opens the Production List.
2. Frontend requests the derived Production List through one Core contract.
3. Core aggregates Menu Assignments and joins current Recipes for all Planning Days.
4. The Kitchen User selects one Planning Day with a native control.
5. Frontend renders grouped quantities, translations, Preparation Summaries, and warnings.

## Goals

- The Kitchen User can select any Planning Day and review the required dish quantities.
- The view preserves Workbook Display Group and tie-break ordering.
- The view shows Chinese and English Recipe information when present.
- Missing Recipes and translations remain visible warnings.
- The view always reflects current Menu Assignment and Recipe records.

## Requirements

### Core

- CO-01: Core must derive one Production List for each Planning Day.
- CO-02: Core must aggregate nonempty Menu Assignments by exact dish name and Display Group.
- CO-03: Core must count all occurrences of a dish name across Display Groups.
- CO-04: Core must preserve separate rows when one dish name has multiple Display Groups.
- CO-05: Core must order rows by Display Group and then first Menu Position Source Row.
- CO-06: Core must preserve the exact Menu Assignment dish name as the Chinese display name.
- CO-07: Core must resolve Recipe data through the optional Recipe Source Key.
- CO-08: Core must join Recipe Component raw ingredient and amount values in Source Row order.
- CO-09: Core must create separate Chinese and English Preparation Summaries.
- CO-10: Core must report missing Recipe and missing translation warnings.
- CO-11: Core must derive all eight Planning Days without reading the Workbook.

### Network

- NE-01: Core must own one Production List query contract.
- NE-02: The response must contain all eight Planning Days in canonical order.
- NE-03: The contract must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must derive the Production List from existing Menu Position and Recipe Ports.
- BE-02: Backend must dispatch the query route through the Core contract.
- BE-03: Backend must add no Production List table or write path.

### Frontend

- FE-01: A pure controller must own loading, Planning Day selection, and failures.
- FE-02: The renderer must use a native Planning Day select control.
- FE-03: The renderer must use a semantic table for Production List rows.
- FE-04: Each row must show Display Group, names, quantity, and both Preparation Summaries.
- FE-05: Each missing Recipe or translation must show a warning.
- FE-06: The DOM adapter must translate the select event into a typed action.

### Browser Workflow Tests

- BT-01: A browser test must render a Production List from Workbook Seed records.
- BT-02: A browser test must switch between populated and empty Planning Days.
- BT-03: A browser test must show grouped quantities and warnings.
- BT-04: A private test must compare all eight derived days with `DishesByDay`.
- BT-05: A private test must compare English Recipe projections with `DishesByDayEN` formulas.

## Proposed Architecture

```text
+--------------------+       +-------------------------+
| Production List UI |------>| Core query contract     |
| select + table     |       | aggregation + warnings  |
+--------------------+       +------------+------------+
                                        ^
                                        |
                              +---------+---------+
                              | Backend HTTP      |
                              | existing Ports    |
                              +---------+---------+
                                        |
                              +---------+---------+
                              | SQLite canonical  |
                              | records           |
                              +-------------------+
```

Core owns Production List records, aggregation, ordering, Preparation Summaries, and warnings.

Backend composes the existing Menu Position and Recipe Ports.

Frontend owns Planning Day selection and semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite Ports
     |           |            |           |           |            |
     | open      |            |           |           |            |
     |---------->| query      |           |           |            |
     |           |----------->|---------->|---------->| read       |
     |           |            |           |           |<-----------|
     |           |<-----------------------| derived   |            |
     | select    |            |           |           |            |
     |---------->| render day |           |           |            |
     | view      |            |           |           |            |
     |<----------|            |           |           |            |
```

## Data Model

A Production List Row has a Planning Day, Display Group, exact dish name, and quantity.

A Production List Row has an optional Recipe Source Key and English Recipe name.

A Production List Row has Chinese and English Preparation Summaries.

The Production List creates no SQLite table.

## APIs / Interfaces

The query contract owns `GET /api/production-list`.

The response contains one ordered Production List for each Planning Day.

Frontend selects one list from the parsed response.

## Behavior & Domain Rules

Core calculates quantity by dish name across the complete Planning Day.

Core uses Display Group only for grouping and display order.

Core preserves the first Menu Position Source Row as the tie break within a Display Group.

Core joins each non-null raw ingredient and raw amount with one space.

Core joins Recipe Component Preparation Summary parts with comma and space.

Core keeps a missing Recipe row and reports a warning.

Core keeps a missing English or Chinese name and reports a warning.

## Acceptance Criteria

- AC-CO-01: Core tests prove CO-01 through CO-11.
- AC-NE-01: Contract tests prove NE-01 through NE-03.
- AC-BE-01: HTTP and architecture tests prove BE-01 through BE-03.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-06.
- AC-BT-01: Playwright tests prove BT-01 through BT-03.
- AC-BT-02: Private Workbook conformance proves BT-04 and BT-05 without tracked values.

## Reference Implementations

- Derived view and contract: follow `packages/core/src/customer-menus.ts`.
- Recipe projection: follow `packages/core/src/recipe-catalog.ts`.
- Planning Day rendering: follow `apps/frontend/src/features/customer-menus/view.ts`.

## Constraints and Halt Conditions

Stop if the Derived View requires a new canonical write.

Stop if quantity uses Customer Meal Plan Days instead of exact Menu Assignment occurrences.

Stop if a tracked fixture would contain an operational Customer or dish value.
