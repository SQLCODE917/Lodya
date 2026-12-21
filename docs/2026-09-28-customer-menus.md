# Customer Menus

Status: Complete.

## Context & Problem

The Workbook has one visible Customer Menu sheet for each Planning Day.

Each sheet combines `CustomerDays` with one Planning Day column from `Input`.

The sheet shows each Customer display name, optional Meal Plan Day, and ordered dish names.

The dish order follows the Customer's Menu Positions in `Input` source order.

The formulas preserve dish names even when the Customer has no Meal Plan Day for that Planning Day.

The Workbook still names the final legacy sheet `NextTuesdayMenus`.

Lodya maps that sheet behavior to Next Monday.

The Customer Menus view is a Derived View and stores no additional canonical record.

The primary flow is:

1. The Kitchen User opens Customer Menus.
2. Frontend requests the derived menus through one Core contract.
3. Core combines Customers with Menu Positions for all eight Planning Days.
4. The Kitchen User selects one Planning Day with a native control.
5. Frontend renders each Customer, Meal Plan Day, and ordered dish list.

## Goals

- The Kitchen User can select any Planning Day and review every Customer Menu.
- The view preserves Customer source order and Menu Position order.
- The view identifies skipped Planning Days without discarding entered dishes.
- Missing Recipe relationships remain visible warnings.
- The view always reflects current Customer and Menu Assignment records.

## Requirements

### Core

- CO-01: Core must derive one Customer Menu for each Customer and Planning Day.
- CO-02: Core must order Customer Menus by Customer Source Row.
- CO-03: Core must copy the selected Meal Plan Day from the Customer record.
- CO-04: Core must use `null` to represent a skipped Planning Day.
- CO-05: Core must include nonempty Menu Assignments in Menu Position order.
- CO-06: Core must preserve a Menu Assignment when the Meal Plan Day is `null`.
- CO-07: Core must preserve each Display Group and optional Recipe Source Key.
- CO-08: Core must identify each unresolved Recipe relationship as a warning.
- CO-09: Core must derive all eight Planning Days without reading the Workbook.

### Network

- NE-01: Core must own one Customer Menus query contract.
- NE-02: The response must contain all eight Planning Days in canonical order.
- NE-03: The contract must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must derive Customer Menus from the existing Customer and Menu Position Ports.
- BE-02: Backend must dispatch the query route through the Core contract.
- BE-03: Backend must add no Customer Menu table or write path.

### Frontend

- FE-01: A pure controller must own loading, Planning Day selection, and failures.
- FE-02: The renderer must use a native Planning Day select control.
- FE-03: The renderer must use a semantic table with one row per Customer.
- FE-04: Each row must show the optional Meal Plan Day and ordered dish names.
- FE-05: Each unresolved Recipe relationship must show a warning.
- FE-06: The DOM adapter must translate the select event into a typed action.

### Browser Workflow Tests

- BT-01: A browser test must render Customer Menus created from Workbook Seed records.
- BT-02: A browser test must switch between a populated and skipped Planning Day.
- BT-03: A browser test must preserve entered dishes for a skipped Planning Day.
- BT-04: A private test must compare all eight derived days with the visible Workbook sheets.

## Proposed Architecture

```text
+--------------------+       +------------------------+
| Customer Menus UI  |------>| Core query contract    |
| select + table     |       | derived-view use case  |
+--------------------+       +-----------+------------+
                                       ^
                                       |
                              +--------+---------+
                              | Backend HTTP     |
                              | existing Ports   |
                              +--------+---------+
                                       |
                              +--------+---------+
                              | SQLite canonical |
                              | records          |
                              +------------------+
```

Core owns Customer Menu records, derivation, ordering, warnings, and the query contract.

Backend composes the existing Customer and Menu Position Ports.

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

A Customer Menu has a Customer identifier, display name, Planning Day, and optional Meal Plan Day.

A Customer Menu has zero or more Customer Menu Items.

A Customer Menu Item has a position, Display Group, dish name, and optional Recipe Source Key.

The Customer Menus view creates no SQLite table.

## APIs / Interfaces

The query contract owns `GET /api/customer-menus`.

The response contains one ordered Customer Menu list for each Planning Day.

Frontend selects one list from the parsed response.

## Behavior & Domain Rules

Core includes every Customer in every Planning Day list.

Core displays a `null` Meal Plan Day as skipped.

Core does not infer a Meal Plan Day from dish values.

Core includes dish values when a Customer is skipped.

Core orders Customer Menu Items by Menu Position.

Core reports unresolved Recipe relationships without suppressing dishes.

## Acceptance Criteria

- AC-CO-01: Core tests prove CO-01 through CO-09.
- AC-NE-01: Contract tests prove NE-01 through NE-03.
- AC-BE-01: HTTP and architecture tests prove BE-01 through BE-03.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-06.
- AC-BT-01: Playwright tests prove BT-01 through BT-03.
- AC-BT-02: Private Workbook conformance proves BT-04 without tracked operational values.

## Reference Implementations

- Derived record composition: follow `packages/core/src/menu-assignments.ts`.
- Read-only contract: follow `packages/core/src/order-ledger.ts`.
- Planning Day rendering: follow `apps/frontend/src/features/menu-assignments/view.ts`.

## Constraints and Halt Conditions

Stop if the Derived View requires a new canonical write.

Stop if parity would require the legacy `NextTuesdayMenus` name in the Lodya domain.

Stop if a tracked fixture would contain an operational Customer or dish value.
