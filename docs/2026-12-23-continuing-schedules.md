# S1 · Carry open purchases into later weeks

**Implemented · 3 points · First slice of the [schedule backlog](2026-12-23-weekly-menu-planning.md#schedule-backlog)**

## Context & Problem

A Kitchen User wants to continue a purchase next week without finding it again.
A week can have no entries while a purchase remains open.
The calendar therefore separates row visibility from Dated Demand.

An **open row** is a Schedule Line the kitchen wants to see again.
Ending scheduling for a purchase stops its automatic appearance in empty weeks.
The saved dates and purchase remain available.

1. Open Weekly Schedule after the [C4 historical import](2026-12-22-historical-schedules.md).
2. Advance past the final recorded date.
3. See the same seven customers with blank cells.
4. End scheduling for one purchase, reload and check its earlier entries.
5. Resume scheduling through the finder without creating a second purchase or changing its recipient.

## Goals

- Continue an existing schedule across any number of empty weeks.
- Keep namesakes and reorders separate.
- Hide finished rows while retaining all recorded dates.

## Requirements

- CO-01. Core decides visibility from the requested range, first appearance, dated entries and closure.
- CO-02. Core keeps visibility separate from Dated Demand and validates changes against the saved revision.
- DB-01. Backend preserves C3 and C4 references, dates, skips and revisions on upgrade.
- DB-02. Backend saves closure and reopening through the existing write queue without rewriting calendar cells.
- UI-01. Weekly Schedule presents one row per continuing Schedule Line and retains normal cell editing.
- UI-02. Offer **End scheduling** beside the customer and **Resume scheduling** on retained entries and in search.
  Explain the effect on hover and keyboard focus. Disable the button and show progress while saving.

## Proposed Architecture

```text
Weekly Schedule -> Core contracts -> Backend HTTP
                                         |
                                  Core schedule use cases
                                         |
                                   SQLite adapters
```

Extend the existing schedule query and commands.
Keep one Schedule Line across all weeks.
Core owns the carry-forward decision.
The browser refreshes from the saved result.

## Key Interactions

```text
Kitchen User       Weekly Schedule      Core                SQLite
   | Next week           |               |                    |
   |-------------------->| range         |                    |
   |                     |-------------->| candidates         |
   |                     |               |------------------->|
   |                     |               |<-------------------|
   |<--------------------| rows + demand |                    |
   | End scheduling      |               |                    |
   |-------------------->| ID + revision |                    |
   |                     |-------------->| save once          |
   |                     |               |------------------->|
   |<--------------------| refresh       |<-------------------|
```

## Data Model

Store explicit closure on the existing Schedule Line.
Use its first recorded date for existing schedules.
Keep any existing line without a known first date discoverable in the finder.
S5 supplies a first visible date for a new row without dated cells.
Create no weekly copies, placeholder deliveries or inferred starts.
Leave Orders and the C4 input file unchanged.

## APIs / Interfaces

Extend the schedule preview and discovery contracts with the saved closure state.
The change command identifies the exact Order Line, desired state and expected revision.
Use the existing Core codec conventions, Backend queue and refresh notifications.
Report a missing line or stale conflicting request without changing the schedule.
Applying an already saved state leaves the revision unchanged.

## Behavior & Domain Rules

- Always show rows with entries in the requested range, including a skipped date or shared Monday.
- For current and future weeks include open rows that began on or before the last visible date.
  Past weeks show only recorded entries.
- Closure changes visibility only. Existing future meals remain visible and still contribute to demand.
  Explain that effect on the control.
- Keep an unknown allowance open. A high day number alone cannot establish completion.
  S2 adds the verified progress condition.
- Preserve the same Order Line and Customer IDs through close, reopen and calendar edits.
  Opening a week performs no writes.
  The Plan action stays unchanged.

## Acceptance Criteria

| Requirements | Planned verification |
| --- | --- |
| CO-01, UI-01 | Navigate across two empty weeks, back before the first date and across the shared Monday. Check namesakes, reorders and absence of duplicates. |
| CO-02, DB-01 | Upgrade and replay the fictional C4 case. Seven rows carry forward with zero new demand. Preserve 33 original entries and all blanks. |
| CO-02, DB-02 | Race a calendar save against a stale close. Test rollback, retry, restart and an unrelated future delivery. |
| UI-01, UI-02 | Verify the five-step workflow above in Chromium against disposable SQLite. Confirm that a second tab refreshes. |

For UAT after S1 ships, run `npm run demo:kitchen` and open the printed address.
Follow the [gift walkthrough](../README.md#schedule-a-gift) through adding Nova Fern on April 6.
Leave all later dates blank.
Advance two weeks. Verify one blank row for Nova.
Choose **End scheduling**, reload, return to April 6 and verify Day 1 remains.
Find Order 403, select **Resume scheduling** for the same purchase and check the later week again.
Stop before clicking **Plan**.

## Reference Implementations

- [Schedule query](../packages/core/src/service-scheduling.ts) owns the preview and dated demand.
- [Schedule reads](../apps/backend/src/sqlite/schedule-reads.ts) narrow the candidates.
- [Schedule writer](../apps/backend/src/sqlite/service-schedules.ts) enforces revisions on saved calendar changes.
- [Weekly Schedule](../apps/frontend/src/features/weekly-schedule/browser.ts) owns editing and refresh.
- [Check Plan](CHECK_PLAN.md) defines repository verification.
