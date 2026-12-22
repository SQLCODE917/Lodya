# Free Tastings

Status: Complete.

## Context & Problem

The visible Workbook `FreeTastings` sheet selects Order Lines for kitchen review.

The workbook uses the first Free Tasting SKU. Lodya supplies the configured Free Tasting SKU in that position.

The sheet filters each Order Line Free Tasting Delivery Date through the inclusive planning range.

The sheet orders selected Order Lines by Free Tasting Delivery Date.

A Free Tasting Row includes the nine `FreeTastings` fields and the [line contact, destination and review status](2026-12-21-order-ledger-search-and-dependent-reports.md#apis--interfaces).

Lodya derives Free Tasting Rows from Orders, Order Lines and the active planning filters.

The primary flow is:

1. The Kitchen User opens Free Tastings.
2. Frontend requests Free Tasting Rows through one Core contract.
3. Core reads current Orders and Planning Filters.
4. Core applies the Workbook SKU, date, projection, and ordering rules.
5. Frontend renders the ordered Free Tasting Rows in one semantic table.

## Goals

- The Kitchen User can review the current Free Tasting Rows.
- The view reflects current Orders and Planning Filters.
- The view preserves the nine Workbook values for unresolved purchases.
- An empty selection remains a valid table.

## Requirements

### Core

- CO-01: Core must derive Free Tasting Rows from the Order Report and Planning Filters Ports.
- CO-02: Core must use the first `freeTastingSkus` value as the Active Free Tasting SKU.
- CO-03: Core must return an empty list when `freeTastingSkus` is empty.
- CO-04: Core must select an Order Line when its exact SKU equals the Active Free Tasting SKU.
- CO-05: Core must select an Order Line when its Free Tasting Delivery Date is in the inclusive planning range.
- CO-06: Core must exclude an Order Line with no Free Tasting Delivery Date.
- CO-07: Core must preserve all nine `FreeTastings` values on unresolved Workbook rows and use the selected line contact on matched purchases.
- CO-08: Core must order Free Tasting Delivery Dates in ascending ISO date order.
- CO-09: Core must use Order Line Source Row as the final ordering tie break.

### Network

- NE-01: Core must own one Free Tastings query contract.
- NE-02: The response must contain the ordered Free Tasting Rows.
- NE-03: The contract must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must derive Free Tasting Rows through the existing Ports.
- BE-02: Backend must dispatch the query through the Core contract.
- BE-03: Backend must add no Free Tastings table or write path.

### Frontend

- FE-01: A pure controller must own loading and failure states.
- FE-02: The renderer must use one semantic table.
- FE-03: The table must show all nine values, grouping first and last names with the contact role.
- FE-04: The renderer must preserve blank optional values.
- FE-05: The Frontend must expose no Free Tastings write action.

### Browser Workflow Tests

- BT-01: A browser test must render Free Tasting Rows from Workbook Seed records.
- BT-02: A browser test must prove Active Free Tasting SKU and inclusive date selection.
- BT-03: A browser test must prove the empty result.
- BT-04: A private test must compare every derived row with the visible `FreeTastings` sheet.

## Proposed Architecture

```text
+--------------------+       +-------------------------+
| Free Tastings UI   |------>| Core query contract     |
| read-only table    |       | filter + projection     |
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
                              | Orders + Filters |
                              +-------------------+
```

Core owns selection, projection, and ordering.

SQLite narrows candidate purchases by tasting date and the active free SKU. Core checks eligible lines on those purchases independently of the open ledger page.

Frontend owns semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite Ports
     |           |            |           |           |            |
     | open      |            |           |           |            |
     |---------->| query      |           |           |            |
     |           |----------->|---------->|---------->| read       |
     |           |            |           |           |<-----------|
     |           |<-----------------------| rows      |            |
     | review    |            |           |           |            |
     |<----------|            |           |           |            |
```

## Data Model

The Free Tasting Row includes these fields in Workbook column order.

1. `firstName`
2. `lastName`
3. recurring delivery address with the Workbook `subscriptionDeliveryAddress` heading
4. `phone`
5. `orderNumber`
6. `freeTastingDeliveryDate`
7. `lineItemQuantity`
8. `lineItemProductName`
9. Free Tasting Due Date with the Workbook `freeTasingDueDate` heading

The Free Tastings view creates no stored record.

## APIs / Interfaces

The query contract owns `GET /api/free-tastings`.

The response contains an ordered list of Free Tasting Rows.

The response names the address field `recurringDeliveryAddress`.

The response names the due-date field `freeTastingDueDate`.

Frontend renders the exact Workbook headings.

## Behavior & Domain Rules

Core compares SKU values with case-sensitive exact equality.

Core includes both planning range boundary dates.

Core preserves a null recurring delivery address or Free Tasting Due Date.

Core returns one Free Tasting Row for each selected Order Line.

Core uses the Order number and the [line contact](2026-12-21-order-ledger-search-and-dependent-reports.md#contact-and-delivery-details). Unresolved purchases retain their recorded contact.

Core uses the selected Order Line for address, delivery, quantity, product, and due-date fields.

## Acceptance Criteria

- AC-CO-01: Core tests prove CO-01 through CO-09.
- AC-NE-01: Contract tests prove NE-01 through NE-03.
- AC-BE-01: HTTP and architecture tests prove BE-01 through BE-03.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-05.
- AC-BT-01: Browser tests prove BT-01 through BT-03.
- AC-BT-02: Private Workbook conformance proves BT-04 without tracked operational values.

## Reference Implementations

- Derived view and contract: follow `packages/core/src/healthy-meals.ts`.
- Order projection: follow `packages/core/src/order-review.ts`.
- Read-only table: follow `apps/frontend/src/features/healthy-meals/view.ts`.

## Constraints and Halt Conditions

Stop if the Derived View requires a canonical write.

Stop if selection uses Order Created On instead of Free Tasting Delivery Date.

Stop if selection treats every Free Tasting SKU as active.

Stop if a tracked fixture contains an operational Customer or Order value.
