# Service Scheduling and Dated Demand

## Context & Problem

The Order Ledger shows purchases and buyer snapshots.
The Kitchen User needs to confirm who receives meals and on which dates.
A Service Date is the local calendar date on which the kitchen plans a delivery.
A Service Schedule links one Order Line to a local Customer and a first Service Date.
A Delivery Allowance is the number of deliveries owed for that purchase.
Dated Demand reports planned deliveries and unresolved issues for selected Service Dates.

1. Open Weekly schedule for the current local Monday through the following Monday.
2. Search Orders by name and choose the purchase line and recipient.
3. Confirm the first delivery and any unverified allowance.
4. Edit delivery dates in the sheet. Navigate seven dates at a time in either direction.
5. Use the inline order editor for existing Customer links, allowance review and skips. Plan the loaded week from the sheet.

## Goals

- The Kitchen User can record a delayed first delivery for the exact recipient.
- The Kitchen User can review planned Meal Plan Days and see why demand is unresolved.
- The Kitchen User can reopen the app and review the saved Service Schedule.

## Requirements

- UI-01. The existing recipient picker shows each Customer display name and local ID together.
- UI-02. The Frontend shows the Order number, SKU, quantity, and Order Line identity.
- UI-03. The Frontend keeps the Delivery Allowance blank when the Kitchen User leaves it unconfirmed.
- UI-04. Search matches order number, line ID, SKU, product, order names and linked recipient.
  Exact order numbers and line IDs come before partial matches.
  A matching name never selects a recipient automatically.
  The default includes unknown packages and both confirmed and unresolved lines.
  The operator can filter by review status and page through 25 matches at a time.
  The line filter leaves dated demand and any unsaved schedule intact.
- UI-05. Both Monday cells for the same date show the same saved demand.
  Show active lines including skips and overlaps. Sunday is closed.
  A purchase may name different people in billing, shipping, checkout and recurring delivery fields.
  Match those names across the whole Order, including Manual Orders, and let the operator select a name.
  The first save creates the recipient and schedule together, keyed by line to avoid merging namesakes.
- CORE-01. Core validates the Order Line, Customer, first Service Date, and skipped dates.
- CORE-02. Core counts planned deliveries and reports excluded dates and unresolved Order Lines.
- CORE-03. Core reports same-Customer delivery overlaps with their source Order Lines.
- CORE-04. Core resolves purchased days from verified SKU and quantity conventions.
  Balance payments cannot create a delivery.
  A confirmed allowance must be a whole number from 1 through 40.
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
- BR-03. A fixed package grants its configured days only for quantity one.
  A day-priced package grants the quantity only inside its configured range.
  A receipt or checkout must verify that the exact SKU sells individual days.
  A review-only range flags exceptions without assigning any days.
  The Backend matches exact SKUs for Squarespace purchases in the configured store.
  Unknown products and contradictory quantities leave the count blank.
  Multiple units without verified days require explicit allocation to the selected recipient.
  A verified count is read-only. The saved allowance must match it.
  A conflicting saved count blocks demand until the operator reviews and resaves the schedule.
  The first Service Date is independent of the purchase date.
- BR-04. The Kitchen User chooses a Monday through Saturday first Service Date.
- BR-05. The Kitchen User records a pause as consecutive skipped Service Dates.
- BR-06. The first Service Date must precede every skipped date.
- BR-07. Sunday and explicitly skipped dates consume zero deliveries.
- BR-08. The first delivery is Meal Plan Day 1.
- BR-09. Each later delivery advances Meal Plan Day by one until the Delivery Allowance is exhausted.
- BR-10. A recipient-date overlap withholds that date's conflicting rows and identifies the Order Lines for correction.
- BR-11. Other dates retain their planned Meal Plan Days until the Kitchen User corrects the Service Schedule.
- BR-14. Weeks before the current kitchen Monday are read-only, including the shared Monday in that view.
  A new schedule, a change to historical service, a menu draft or an approval cannot backdate planning.
  A schedule that began earlier can still skip a current or future delivery.
  Past demand remains available for inspection.
- BR-13. Clearing a delivery skips it and shifts later deliveries forward.
  Clearing Day 1 moves the first Service Date to the next available date.
  Entering a number places that Meal Plan Day on the chosen date by recalculating Day 1.
  Keep other exclusions after the new start and remove the chosen date from exclusions.
  This preserves the consecutive sequence and purchased count across weeks without storing a second calendar.
- BR-12. Imported weekday values remain unchanged. Only saved, dated demand feeds Plan.

## Acceptance Criteria

- The schedule discovery browser test checks UI-04 with over 5,000 lines and an unknown product on the last page.
- A1 verifies UI-01, UI-02, CORE-01, and DB-01 using a deduped December 21 manual purchase.
- A1 links the January 8 delivery to one of two Customers with the same name and restarts the Local Runtime.
- Runtime and seeded browser tests verify BR-12 by checking stored weekdays and empty menu views.
- A2 verifies BR-07 through BR-09 using one synthetic unit with an allowance of four deliveries.
- A2 verifies January 8 is Day 3, January 9 is skipped, January 10 is Sunday, and January 11 is Day 4.
- A2 verifies January 12 has zero demand.
- Core and SQLite checks verify unresolved allowances, quantity allocation, overlapping dates, duplicate saves, and stale updates.
- Core and Backend tests verify CORE-04 with fixed, ranged, payment and unknown lines.
- The [Check Plan](CHECK_PLAN.md) lists the repeatable commands.

## Reference Implementations

- [Local Runtime smoke](../tools/product/tests/smoke/local-runtime.mjs) shows production startup and isolated SQLite.
- [Order import](../apps/backend/src/import-orders.ts) defines the built manual importer.
- [Order Ledger](../packages/core/src/order-ledger.ts) defines Order Line identity.

## Constraints and Halt Conditions

The Delivery Allowance records the verified purchase count or an operator confirmation for one Order Line.
Product names and Settings contain no authority for package entitlements.
The kitchen must confirm slot and portion coverage before generation uses those values.
The synthetic shadow roster can use the structure below.
The Kitchen User supplies or designates the private week for reconciliation.

| Local Customer ID | Service Date | Meal Plan Day | Expected slots | Expected portions | Difference | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| synthetic-a | 2027-01-11 | 4 | Unconfirmed | Unconfirmed | Pending shadow comparison | Kitchen User |
