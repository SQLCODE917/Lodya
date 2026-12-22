# C3 · Persistent Weekly Schedule

## Context & Problem

The Kitchen User can know that a Customer needs Day 23 on Wednesday without knowing the package length.
Calculating a start date from Day 23 invents earlier deliveries.
Orders identify the purchase and the possible recipients.
Weekly schedule owns the delivery calendar.

A Schedule Line links one Order Line to the recipient the Kitchen User selected.
A Schedule Day records a date on the Schedule Line.
A Meal Plan Day is the number the Kitchen User assigns to a delivery.
Dated Demand identifies the deliveries the kitchen can plan now.

1. The Kitchen User searches for a name in Weekly schedule and selects the exact Order Line.
2. The Kitchen User selects the Customer and enters a date and Meal Plan Day.
3. The sheet displays the saved entry and leaves other dates blank.
4. The Kitchen User edits cells or opens another week to continue the same Schedule Line.
5. The Kitchen User reviews past deliveries or selects Plan for the active week.

## Goals

- The Kitchen User can start at any known Meal Plan Day.
- The Kitchen User can keep gaps and postpone meals across weeks.
- The Kitchen User can see past deliveries alongside today's plans.

## Requirements

### Weekly schedule

- UI-01. The [finder](2026-12-21-schedule-discovery.md) keeps separate purchases visible for namesakes and reorders.
- UI-02. The sheet shares one Monday across adjacent weeks and shows Sunday as closed.
- UI-03. The editor distinguishes unknown package lengths, verified limits and payment-only lines.
- UI-04. The sheet protects past dates, including earlier dates in the current week.

### Core

- CORE-01. Core requires an existing Order Line and a recipient from that Order for a new Schedule Line.
- CORE-02. Core applies one cell change to the saved Schedule Line under the rules below.
- CORE-03. Core checks each entry against the current purchase evidence.
- CORE-04. Core derives Dated Demand independently of the finder and the imported Workbook weekdays.

### Backend

- DB-01. SQLite saves a new Customer, Schedule Line and Schedule Days in one transaction.
- DB-02. SQLite enforces one revision per Schedule Line across all weeks.
- DB-03. SQLite converts existing schedules once and preserves references and revisions.
- CLOCK-01. The runtime supplies the kitchen date on each read and queued write.

## Proposed Architecture

```text
Kitchen User -> Weekly schedule -> Local Runtime -> SQLite
                                      |
                                      v
                                     Core
```

The browser owns the spreadsheet and navigation.
The Local Runtime supplies HTTP, the kitchen clock and SQLite adapters.
Core owns the contracts, calendar rules and purchase validation.

## Key Interactions

```text
Kitchen User    Browser       Local Runtime     Core               SQLite
    | enter day --> |               |             |                   |
    |               | save cell --> | validate -> | read exact line ->|
    |               |               |             | save revision --->|
    |               | <------------ saved line ---|                   |
    |               | load week --> | query ----> | read dates ------>|
    | <------------- dated sheet and demand ------|                   |
```

## Data Model

Orders and Order Lines retain purchase facts from manual entry and Squarespace.
An Order Line ID also identifies its single continuing Schedule Line.
A reorder supplies a different Order Line ID.
The Schedule Line stores the Customer ID and revision.
The pair of Schedule Line ID and calendar date identifies each Schedule Day.
An explicit skip has no Meal Plan Day.
An absent date has no instruction.
SQLite indexes dates for inclusive range reads and enforces unique Meal Plan Days per Schedule Line.

Migration 14 converts the deliveries on the old finite calendar and keeps explicit skips.
An unconfirmed start remains a blank date and grants no delivery.
The migration removes the old start, allowance and skip list.
The calendar alone supplies both history and planning.

## APIs / Interfaces

The discovery query returns matching purchases, current purchase evidence and the selected Schedule Line.
The save command carries the Order Line ID, Customer ID, date, Meal Plan Day and expected revision.
The first save can supply an Order name to create the Customer.
A null Meal Plan Day requests a skip.
The response returns the saved Schedule Line or a rejection reason.
The week query accepts an inclusive range of 1 to 31 dates.
It returns the kitchen date, matching Schedule Lines, Customers and Dated Demand.
Plan refreshes the week before using eligible deliveries.

## Behavior & Domain Rules

- The Kitchen User can select a matching existing Customer by ID or create a separate namesake.
- The recipient stays fixed across weeks.
- The first entry can be any whole number from 1 through 40 within the verified purchase limit.
- Entries increase by date and can have gaps.
- Entering a number changes only the selected cell.
- Clearing a delivery records a skip and moves its number to the next scheduled delivery date.
  Each later delivery moves in turn.
  The final number moves to the next open date after the last delivery.
  The shift preserves other gaps, explicit skips and Sundays.
- An unchanged cell succeeds without a new revision.
  A stale change fails before it can shift a second time.
- Fixed rules require one unit.
  Verified day-priced rules require an in-range quantity on the exact Squarespace SKU.
  Unknown or ambiguous counts permit explicit entries with a review notice.
  Balance payments grant zero deliveries.
  A changed rule preserves saved dates and flags entries above its limit.
- The kitchen treats a past delivery as delivered at local midnight.
  The calendar records this assumption without a separate fulfillment event.
  Past weeks remain read-only, including their shared Monday.
- Only today's and future valid deliveries contribute to Plan.
  Two deliveries for the same Customer ID and date create an overlap for review.
  Core withholds both deliveries from Plan and retains both cells for correction.

## Acceptance Criteria

| Work | Points | Requirements | Proof |
| --- | ---: | --- | --- |
| C3.1 Calendar | 2 | CORE-01, CORE-02 | Enter Day 23 alone, reject invalid edits and shift across Sunday. |
| C3.2 Persistence | 3 | DB-01–03 | Upgrade, reopen, check foreign keys and roll back a failed shift. |
| C3.3 Demand | 3 | CORE-03, CORE-04 | Change a rule, check payment and unknown cases, and exercise overlaps outside search. |
| C3.4 Sheet | 3 | UI-01–04, CLOCK-01 | Use both purchase sources, advance the clock and verify both Mondays. |
| C3.5 Cutover | 2 | All | Run the [Check Plan](CHECK_PLAN.md) and the offline kitchen demo. |

## Reference Implementations

- [Order intake](2026-12-20-order-intake.md) defines purchase identity and private provider storage.
- [Inline editing](2026-10-14-inline-recipes.md) defines the shared keyboard editor.
- [Product workflow](2026-08-13-modernization.md) defines the planner stub.
