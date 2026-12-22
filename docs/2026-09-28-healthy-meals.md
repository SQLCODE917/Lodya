# Healthy Meals

Status: Complete.

## Context & Problem

The visible Workbook `HealthyMeals` sheet selects Order Lines for kitchen review.

Runtime SKU selection uses the [Squarespace catalog](2026-10-14-inline-settings-integration.md). Workbook parity checks use the imported Enum snapshot.

The sheet filters each parent Order Created On calendar date through the inclusive planning range.

The sheet orders selected Order Lines by Healthy Meals Delivery Date.

A Healthy Meal Row includes the nine `HealthyMeals` fields and the [line contact, destination and review status](2026-12-21-order-ledger-search-and-dependent-reports.md#apis--interfaces).

Lodya derives Healthy Meal Rows from Orders, Order Lines and the active planning filters.

The primary flow is:

1. The Kitchen User opens Healthy Meals.
2. Frontend requests Healthy Meal Rows through one Core contract.
3. Core reads current Orders and Planning Filters.
4. Core applies the Workbook SKU, date, projection, and ordering rules.
5. Frontend renders the ordered Healthy Meal Rows in one semantic table.

## Goals

- The Kitchen User can review the current Healthy Meal Rows.
- The view reflects current Orders and Planning Filters.
- The view preserves the nine Workbook values for unresolved purchases.
- An empty selection remains a valid table.

## Requirements

### Core

- CO-01: Core must derive Healthy Meal Rows from the Order Report and Planning Filters Ports.
- CO-02: Core must select an Order Line when its exact SKU occurs in `healthyMealSkus`.
- CO-03: Core must select an Order Line when its parent Order Created On date is in the inclusive planning range.
- CO-04: Core must compare the first ten ISO date characters of Order Created On.
- CO-05: Core must preserve all nine `HealthyMeals` values on unresolved Workbook rows and use the selected line contact on matched purchases.
- CO-06: Core must order null Healthy Meals Delivery Dates before non-null dates.
- CO-07: Core must order non-null Healthy Meals Delivery Dates in ascending ISO date order.
- CO-08: Core must use Order Line Source Row as the final ordering tie break.
- CO-09: Core must return an empty list when no Order Line matches.

### Network

- NE-01: Core must own one Healthy Meals query contract.
- NE-02: The response contains ordered Healthy Meal Rows or an explicit `catalog-required` state when orders exist without a saved catalog.
- NE-03: The contract must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must derive Healthy Meal Rows through the existing Ports.
- BE-02: Backend must dispatch the query through the Core contract.
- BE-03: Backend must add no Healthy Meals table or write path.

### Frontend

- FE-01: A pure controller must own loading and failure states.
- FE-02: The renderer must use one semantic table.
- FE-03: The table must show all nine values, grouping first and last names with the contact role.
- FE-04: The renderer must preserve blank optional values.
- FE-05: The Frontend must expose no Healthy Meals write action.

### Browser Workflow Tests

- BT-01: A browser test must render Healthy Meal Rows from Workbook Seed records.
- BT-02: A browser test must prove exact SKU and inclusive date selection.
- BT-03: A browser test must prove the empty result.
- BT-04: A private test must compare every derived row with the visible `HealthyMeals` sheet.

## Proposed Architecture

```text
+--------------------+       +-------------------------+
| Healthy Meals UI   |------>| Core query contract     |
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

SQLite narrows candidate purchases by creation date and catalog SKUs. Core checks eligible lines on those purchases independently of the open ledger page.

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

The Healthy Meal Row includes these fields in Workbook column order.

1. `firstName`
2. `lastName`
3. `shippingAddress`
4. `phone`
5. `orderNumber`
6. `healthyMealsDeliveryDate`
7. `healthyMealsNote`
8. `lineItemProductName`
9. `lineItemQuantity`

The Healthy Meals view creates no stored record.

## APIs / Interfaces

The query contract owns `GET /api/healthy-meals`.

The browser distinguishes a missing catalog from an empty week.

## Behavior & Domain Rules

Core compares SKU values with case-sensitive exact equality.

Core includes both planning range boundary dates.

Core preserves a null Shipping Address, Healthy Meals Delivery Date, or Healthy Meals Note.

Core returns one Healthy Meal Row for each selected Order Line.

Core uses the Order number and the [line contact](2026-12-21-order-ledger-search-and-dependent-reports.md#contact-and-delivery-details). Unresolved purchases retain their recorded contact.

Core uses the selected Order Line for delivery, note, product, and quantity fields.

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
- Read-only table: follow `apps/frontend/src/features/order-ledger/view.ts`.

## Constraints and Halt Conditions

Stop if the Derived View requires a canonical write.

Stop if selection uses Healthy Meals Delivery Date instead of parent Order Created On.

Stop if a tracked fixture contains an operational Customer or Order value.
