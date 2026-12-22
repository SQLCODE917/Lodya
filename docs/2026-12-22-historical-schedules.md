# C4 · Initialize historical schedules

## Context & Problem

The Kitchen User has an accurate weekly sheet from before Lodya went live.
The kitchen knows which purchases were made in person but lacks their receipt details.
The normal [Weekly Schedule](2026-12-22-persistent-weekly-schedule.md) protects past dates.

1. The Kitchen User identifies each purchase on a private copy of the sheet.
2. The operator runs the [local import](../README.md#initialize-a-historical-week).
3. Lodya checks the week and matches each recipient to the specified purchase.
4. The operator opens the previous week to review the read-only entries.

## Goals

- Preserve all recorded Meal Plan Days and gaps, including a start in the middle of a plan.
- Keep reorders separate from earlier purchases for the same person.
- Let the operator repeat the import safely.

## Requirements

- CLI-01. Backend reads one local file and reports counts or a row and reason without customer details.
- CORE-01. Core accepts only a complete past Monday-to-Monday range with eight cells per row.
- CORE-02. Core checks the exact Order Line, purchase identity, recipient and known limit.
- CORE-03. Core accepts an identical saved week and rejects a changed week for the same line.
- DB-01. SQLite commits new Orders, Customers and schedules together or rolls back the entire week.
- UI-01. Orders and Weekly schedule identify purchases with unknown package details for review.

## Proposed Architecture

```text
Private sheet -> Backend command -> Core calendar rules
                        |
                     SQLite <- Local Runtime <- Weekly schedule
```

The command runs offline.
The browser retains its [normal editing rules](2026-12-22-persistent-weekly-schedule.md#behavior--domain-rules).

## Key Interactions

```text
Operator        Backend           Core                 SQLite
   | file --------> | validate ----> |                    |
   |                | begin and resolve purchases ------> |
   |                | compare rows -> |                  |
   |                | save new lines or roll back ------> |
   | <--- counts or row error -------|                    |
```

## Data Model

An in-person purchase has a stable local ID and one Order Line for the confirmed recipient.
The purchase time, product, SKU and quantity stay null until the receipt is known.
The recipient name belongs to the Order Line.
The existing Schedule Days hold the entire delivery history.
The file supplies initial values only.

## APIs / Interfaces

The [command format](../README.md#initialize-a-historical-week) distinguishes a manual ID from a Squarespace Order number and local line ID.
No HTTP route accepts historical changes.

## Behavior & Domain Rules

- A blank records no instruction. It supplies neither a delivery nor an explicit skip.
- Sunday stays blank. The other dates follow the calendar rules in C3.
- A manual ID identifies a distinct in-person purchase even when a store purchase has the same name.
- A store purchase requires a matching name on that Order and the specified line.
- The command initializes new Schedule Lines only.
  Replay compares the recipient and all eight cells and leaves later weeks and revisions untouched.
- A repeated line, changed entry or incompatible purchase aborts the batch.

## Acceptance Criteria

| Requirements | Check |
| --- | --- |
| CLI-01, CORE-01 | Reject invalid weeks, cells and extra fields with private diagnostics. |
| CORE-02, UI-01 | Review six manual purchases and one store purchase through the normal read paths. |
| CORE-03, DB-01 | Reopen SQLite, replay 33 entries and check revisions and later edits. |
| DB-01 | Force a late conflict and check all earlier inserts rolled back. |

## Reference Implementations

- [Order intake](2026-12-20-order-intake.md) defines the two purchase sources.
- [Schedule discovery](2026-12-21-schedule-discovery.md) defines name matching.
