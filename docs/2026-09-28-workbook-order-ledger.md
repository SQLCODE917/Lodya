# Workbook Order Ledger

Status: Complete.

## Context & Problem

The visible Workbook `Orders` sheet contains one row for each Order Line.

Rows with the same `orderNumber` form one Order.

The Workbook contains 250 Orders and 622 Order Lines in the current export.

Each Order repeats one customer snapshot and one creation timestamp across its Order Lines.

Order Line columns contain purchased product values and delivery metadata.

The `HealthyMeals` and `FreeTastings` formulas read Order Line columns from this sheet.

The [Order intake design](2026-12-20-order-intake.md) covers additional sources after the Workbook Seed.

The primary flow is:

1. The Workbook Seed reads every `Orders` row from the local export.
2. Core groups rows into Orders and validates the repeated snapshots.
3. SQLite writes Recipes, Editable Settings, Orders, and Order Lines in one transaction.
4. The Kitchen User opens the Order Ledger.
5. The Frontend requests the Order Ledger through one Core contract.
6. The Kitchen User reviews each imported Order Line with its Order snapshot.

## Goals

- The Kitchen User can review every imported Order and Order Line.
- Lodya preserves every visible `Orders` source column.
- Lodya preserves customer details as Order snapshots.
- One clean Workbook Seed writes all accepted canonical records atomically.

## Requirements

### Workbook Adapter

- WA-01: Backend must require the exact `Orders` headers in cells A1 through R1.
- WA-02: Backend must map one source row to one plain Order source row.
- WA-03: Backend must map Workbook dates to calendar dates or ISO timestamps by column meaning.
- WA-04: Backend must preserve optional text as `null` and required text as text.
- WA-05: Backend must report an exact sheet and cell for each malformed source value.

### Core

- CO-01: Core must group Order source rows by `orderNumber`.
- CO-02: Core must require repeated Order snapshot values to match within one Order.
- CO-03: Core must preserve the source row as the stable Order Line identity.
- CO-04: Core must preserve the first source row as the Order display position.
- CO-05: Core requires a positive integer quantity for each Workbook line.
- CO-06: Core requires a nonempty product name and SKU for each Workbook line.
- CO-07: Core must preserve every optional delivery value without interpreting it.
- CO-08: Core must list Orders and Order Lines in source row order.

### Workbook Seed

- WS-01: Core must validate all accepted source rows before the first write.
- WS-02: SQLite must write every current record group in one transaction.
- WS-03: The Workbook Seed must reject a nonempty canonical database.
- WS-04: A write failure must leave every canonical table empty.
- WS-05: The seed report must count Orders and Order Lines.

### Network

- NE-01: Core must own the Order Ledger method, route, and codecs.
- NE-02: The response must contain complete Order and Order Line records.
- NE-03: The contract must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must map SQLite rows through named Order mapping functions.
- BE-02: Backend must implement the Order Ledger Port with SQLite.
- BE-03: Backend must dispatch the Order Ledger route through its Core contract.
- BE-04: The production runtime must inject the SQLite Order Ledger Port.

### Frontend

- FE-01: A pure projector must flatten Orders into table-ready Order Line rows.
- FE-02: The renderer must use one semantic table and source-order caption.
- FE-03: The table and its keyboard-accessible details must expose every Workbook Order field.
- FE-04: The Order Ledger must not provide a manual create or edit action.
- FE-05: The DOM adapter must load records through the generic network executor.

### Browser Workflow Tests

- BT-01: A browser test must render Order records created by the Workbook Seed path.
- BT-02: A browser test must verify optional Order Line values remain visible.
- BT-03: A browser test must verify the Order Ledger has no manual write action.
- BT-04: A private test must derive records from the ignored operational Workbook.

## Proposed Architecture

```text
+------------------+       +-----------------------+
| Order Ledger UI  |------>| Core contract         |
| read-only table  |       | grouping + query      |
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
                            | SQLite Orders    |
                            +------------------+
```

Core owns Order records, grouping rules, the query, the Port, and the network contract.

Backend owns Workbook decoding, HTTP mechanics, and SQLite mapping.

Frontend owns table projection and semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Query  SQLite
     |           |            |           |          |        |
     | open      |            |           |          |        |
     |---------->| encode     |           |          |        |
     |           |----------->| request   |          |        |
     |           |----------------------->|--------->| read   |
     |           |            |           |          |------->|
     |           |            |           |          |<-------|
     |           |<-----------------------| response |        |
     | table     |            |           |          |        |
     |<----------|            |           |          |        |
```

## Data Model

An Order uses `orderNumber` as its imported identity.

An Order stores customer email, names, addresses, phone, and creation timestamp.

An Order Line uses Source Row as its imported identity.

A Workbook Order Line stores quantity, product name, SKU, and delivery metadata from H through R.
[Pending in-person purchases](2026-12-22-historical-schedules.md) leave the purchase time and package fields empty.

SQLite stores Orders and Order Lines in separate tables with a foreign key.

## APIs / Interfaces

The Order Ledger contract owns `GET /api/orders`.

The response contains a page of whole Orders with nested Order Lines and [contact, destination and review fields](2026-12-21-order-ledger-search-and-dependent-reports.md#apis--interfaces).

The Order intake design owns the separate Squarespace fetch command.

## Behavior & Domain Rules

Core converts numeric Workbook order numbers into decimal strings.

Core converts `createdOn` to an ISO timestamp.

Core converts delivery-date cells to `YYYY-MM-DD` calendar dates.

Core preserves `deliveryDayNextWeek` and `freeTastingDueDate` as optional source text.

Core permits an absent shipping address.

Each row shows the line contact and destination. Details includes the Order snapshot and any unresolved match reason.

## Acceptance Criteria

- AC-WA-01: Workbook Adapter tests prove WA-01 through WA-05.
- AC-CO-01: Core grouping tests prove CO-01 through CO-08.
- AC-WS-01: Seed and SQLite tests prove WS-01 through WS-05.
- AC-NE-01: Contract tests prove NE-01 through NE-03 with malformed values.
- AC-BE-01: SQLite and HTTP tests prove BE-01 through BE-04.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-05.
- AC-BT-01: Playwright tests prove BT-01 through BT-03 through semantic locators.
- AC-BT-02: Private Workbook conformance proves BT-04 without tracked output.

## Reference Implementations

- Workbook mapping: follow `apps/backend/src/workbook/settings-sheet.ts`.
- Unified seed: follow `packages/core/src/workbook-seed.ts`.
- SQLite mapping: follow `apps/backend/src/sqlite/recipe-catalog.ts`.
- Table rendering: follow `apps/frontend/src/shared/presentation/table-frame.ts`.

## Constraints and Halt Conditions

The Workbook Seed must run offline.

Stop if this slice requires a universal Customer identity.

Stop if a browser mock copies private customer values into a tracked file.
