# Customer Meal Plan Days

## Context & Problem

The visible Workbook `CustomerDays` sheet assigns optional Meal Plan Days to Customers.

The first column derives distinct Customer display names from `Input`.

The next eight columns represent Monday through Sunday and Next Monday.

The second `Monday` header represents Next Monday.

A blank cell means that the Customer skips that Planning Day.

Meal Plan Days can be nonsequential because the kitchen enters them manually.

The primary flow is:

1. The Workbook Seed reads each `CustomerDays` row.
2. Core creates one Customer record with eight optional Meal Plan Days.
3. SQLite writes Customers with all prior record groups in one transaction.
4. The Kitchen User opens the Customer Meal Plan Days matrix.
5. The Kitchen User changes any optional Meal Plan Day and explicitly saves one Customer.
6. Core validates and stores the complete Customer record.

## Goals

- The Kitchen User can read and edit every Customer Meal Plan Day.
- A blank value remains an explicit skipped Planning Day.
- Nonsequential Meal Plan Days remain valid.
- Customer identity does not depend on a unique display name.
- Saved values survive a local runtime restart.

## Requirements

### Workbook Adapter

- WA-01: Backend must require the exact `CustomerDays` headers in A1 through I1.
- WA-02: Backend must map the final `Monday` column to Next Monday.
- WA-03: Backend must map blank day cells to `null`.
- WA-04: Backend must map numeric day cells without inferring sequence.
- WA-05: Backend must report an exact sheet and cell for malformed values.

### Core

- CO-01: Core must define Monday through Sunday and Next Monday in one ordered enum.
- CO-02: A Customer must have a stable identifier and a nonempty display name.
- CO-03: Two Customers can have the same display name.
- CO-04: Each Planning Day must contain a positive integer Meal Plan Day or `null`.
- CO-05: Core must preserve skipped and nonsequential values.
- CO-06: Core must list Customers in Workbook source order.
- CO-07: Core must replace one complete Customer through one Port call.
- CO-08: Core must return not-found and validation outcomes without writing.

### Workbook Seed

- WS-01: Core must validate Customer rows before the first write.
- WS-02: SQLite must write Customers with every prior record group in one transaction.
- WS-03: A write failure must leave every canonical table empty.
- WS-04: The seed report must count Customers and assigned Meal Plan Days.

### Network

- NE-01: Core must own Customer list and update contracts.
- NE-02: The update request must contain one complete Customer record.
- NE-03: The update response must distinguish success, validation, and not-found outcomes.
- NE-04: Both contracts must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must map SQLite rows through named Customer mapping functions.
- BE-02: Backend must replace eight Customer day values in one transaction.
- BE-03: Backend must dispatch both routes through Core contracts.

### Frontend

- FE-01: A pure controller must own selection, edits, saves, and failures.
- FE-02: The renderer must use one Customer-by-Planning-Day semantic table.
- FE-03: The renderer must use optional positive-number controls.
- FE-04: The renderer must use an explicit save action for one Customer.
- FE-05: The DOM adapter must translate browser events into typed actions.

### Browser Workflow Tests

- BT-01: A browser test must render Customers created by the Workbook Seed path.
- BT-02: A browser test must save skipped and nonsequential Meal Plan Days.
- BT-03: A browser test must preserve two equal display names with distinct identifiers.
- BT-04: A private test must derive records from the ignored operational Workbook.

## Proposed Architecture

```text
+------------------+       +-----------------------+
| Customer Days UI |------>| Core contracts        |
| matrix + form    |       | rules + use cases     |
+------------------+       +-----------+-----------+
                                    ^  |
                                    |  v
                            +-------+----------+
                            | Backend adapters |
                            | Workbook + HTTP  |
                            +-------+----------+
                                    |
                                    v
                            +-------+----------+
                            | SQLite Customers |
                            +------------------+
```

Core owns Customer records, Planning Day order, use cases, the Port, and network contracts.

Backend owns Workbook decoding, HTTP mechanics, and SQLite mapping.

Frontend owns matrix interaction and semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite
     |           |            |           |           |          |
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

A Customer has an immutable identifier, display name, and first Source Row.

A Customer has one nullable Meal Plan Day for each Planning Day.

The Workbook Seed creates identifiers from `CustomerDays` Source Rows.

SQLite does not apply a unique constraint to Customer display names.

## APIs / Interfaces

The list contract owns `GET /api/customers`.

The update contract owns `PUT /api/customers/update`.

The update request contains one immutable Customer identifier and all eight day values.

## Behavior & Domain Rules

The ordered Planning Days are Monday through Sunday followed by Next Monday.

Core accepts any positive integer Meal Plan Day.

Core does not require adjacent Planning Days or sequential Meal Plan Days.

The edit operation cannot change the Customer identifier or Source Row.

The edit operation can change the display name.

## Acceptance Criteria

- AC-WA-01: Workbook Adapter tests prove WA-01 through WA-05.
- AC-CO-01: Core tests prove CO-01 through CO-08 with duplicate display names.
- AC-WS-01: Seed and SQLite tests prove WS-01 through WS-04.
- AC-NE-01: Contract tests prove NE-01 through NE-04.
- AC-BE-01: SQLite and HTTP tests prove BE-01 through BE-03.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-05.
- AC-BT-01: Playwright tests prove BT-01 through BT-03.
- AC-BT-02: Private Workbook conformance proves BT-04 without tracked output.

## Reference Implementations

- Ordered records: follow `packages/core/src/order-ledger.ts`.
- Transactional edit: follow `apps/backend/src/sqlite/recipe-catalog.ts`.
- Matrix structure: follow `apps/frontend/src/shared/presentation/table-frame.ts`.

## Constraints and Halt Conditions

Stop if Customer identity requires an external sales account.

Stop if skipped days require inferred values.

Stop if a browser mock copies private Customer names into a tracked file.
