# Service Scheduling and Dated Demand

## Context & Problem

The Order Ledger shows purchases and buyer snapshots.
The Kitchen User needs to confirm who receives meals and on which dates.
A Service Date is the local calendar date on which the kitchen plans a delivery.
A Service Schedule links one Order Line to a local Customer and a first Service Date.
A Delivery Allowance is the number of deliveries the Kitchen User confirms for that Order Line.
Dated Demand reports planned deliveries and unresolved issues for selected Service Dates.

1. Open Service Scheduling and select an Order Line.
2. Choose the recipient by local Customer ID and enter the first Service Date.
3. Enter the Delivery Allowance if confirmed and enter the dates to skip.
4. Save the Service Schedule.
5. Enter a date range and preview Dated Demand.

## Goals

- The Kitchen User can record a delayed first delivery for the exact recipient.
- The Kitchen User can review planned Meal Plan Days and see why demand is unresolved.
- The Kitchen User can reopen the app and review the saved Service Schedule.

## Requirements

- UI-01. The Frontend shows the Customer's display name and local ID together.
- UI-02. The Frontend shows the Order number, SKU, quantity, and Order Line identity.
- UI-03. The Frontend keeps the Delivery Allowance blank when the Kitchen User leaves it unconfirmed.
- CORE-01. Core validates the Order Line, Customer, first Service Date, and skipped dates.
- CORE-02. Core counts planned deliveries and reports excluded dates and unresolved Order Lines.
- CORE-03. Core reports same-Customer delivery overlaps with their source Order Lines.
- DB-01. SQLite saves one Service Schedule per Order Line and preserves the canonical references.
- DB-02. A repeated save of the same values succeeds without another record.
- DB-03. A changed save requires the latest revision of the Service Schedule.

## Proposed Architecture

```text
Kitchen User
    |
Built Frontend
    | Core-owned local HTTP contracts
Backend runtime --------> Core use cases
    |
Local SQLite
```

Core owns Service Schedule rules, Dated Demand, and the contracts.
Backend reads the Order Ledger and Customers and stores Service Schedules.
The Frontend displays Service Schedules, dates, and diagnostics.

## Key Interactions

```text
Kitchen User    Frontend         Backend         Core             SQLite
     | Save        |                |              |                 |
     |-----------> | command        |              |                 |
     |             |--------------> | use case     |                 |
     |             |                |------------> | validate/save   |
     |             |                |<-------------|                 |
     |             |                |------------------------------> |
     |             |<---------------| result       |                 |
     | Preview     |                |              |                 |
     |-----------> | date range     |              |                 |
     |             |--------------> | read records |                 |
     |             |                |------------------------------> |
     |             |                |------------> | resolve demand  |
     |             |<---------------| dated rows   |                 |
```

## Data Model

Orders, Order Lines, and Customers already exist in SQLite.
Each Service Schedule adds an Order Line reference, Customer ID, first Service Date, optional Delivery Allowance, skipped dates, and revision.
Dated Demand is a derived view.

## APIs / Interfaces

The preview query accepts an inclusive date range of up to 31 days.
The initial query returns Order Lines, Customers, and unresolved issues without a date range.
The save command returns the Service Schedule or a reason the save failed.
The query returns the Service Dates, confirmed deliveries, exclusions, and unresolved issues.

## Behavior & Domain Rules

- BR-01. All unreviewed Order Lines appear as unresolved candidates while eligibility is unconfirmed.
- BR-02. A blank Delivery Allowance keeps the Service Schedule unresolved.
- BR-03. A multiple-unit Order Line stays unresolved until the Kitchen User confirms a quantity allocation rule.
- BR-04. The Kitchen User chooses a Monday through Saturday first Service Date.
- BR-05. The Kitchen User records a pause as consecutive skipped Service Dates.
- BR-06. The first Service Date must precede every skipped date.
- BR-07. Sunday and explicitly skipped dates consume zero deliveries.
- BR-08. The first delivery is Meal Plan Day 1.
- BR-09. Each later delivery advances Meal Plan Day by one until the Delivery Allowance is exhausted.
- BR-10. A recipient-date overlap withholds that date's conflicting rows and identifies the Order Lines for correction.
- BR-11. Other dates retain their planned Meal Plan Days until the Kitchen User corrects the Service Schedule.
- BR-12. The existing workbook matrix, Customer Menus, and Production List continue to use their existing inputs.

## Acceptance Criteria

- A1 verifies UI-01, UI-02, CORE-01, and DB-01 using a deduped December 21 manual purchase.
- A1 links the January 8 delivery to one of two Customers with the same name and restarts the Local Runtime.
- A1 verifies BR-12 by reading the same Customer's existing Friday value.
- A2 verifies BR-07 through BR-09 using one synthetic unit with an allowance of four deliveries.
- A2 verifies January 8 is Day 3, January 9 is skipped, January 10 is Sunday, and January 11 is Day 4.
- A2 verifies January 12 has zero demand.
- Core and SQLite checks verify unresolved allowances, quantity allocation, overlapping dates, duplicate saves, and stale updates.
- The [Check Plan](CHECK_PLAN.md) lists the repeatable commands.

## Reference Implementations

- [Local Runtime smoke](../tools/product/tests/smoke/local-runtime.mjs) shows production startup and isolated SQLite.
- [Order import](../apps/backend/src/import-orders.ts) defines the built manual importer.
- [Order Ledger](../packages/core/src/order-ledger.ts) defines Order Line identity.

## Constraints and Halt Conditions

The Delivery Allowance records an operator confirmation for one Order Line.
Product names and Settings contain no authority for package entitlements.
The first leaf requires confirmation of a real package source and its slots and portions before menu generation uses those values.
The synthetic shadow roster can use the structure below.
The Kitchen User supplies or designates the private week for reconciliation.

| Local Customer ID | Service Date | Meal Plan Day | Expected slots | Expected portions | Difference | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| synthetic-a | 2027-01-11 | 4 | Unconfirmed | Unconfirmed | Pending shadow comparison | Kitchen User |
