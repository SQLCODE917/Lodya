# D1 · Review the deliveries behind Plan

**Deferred · Re-estimate after the [schedule backlog](2026-12-23-weekly-menu-planning.md#schedule-backlog)**

S8 presents demand and exclusions in Weekly Schedule before the user clicks Plan.
This document covers the later Customer Menus workflow.
Reuse the S8 decisions and revise this proposal when the kitchen supplies its minimum rules.
Keep the existing Plan behavior throughout Epic S.

First slice of the [weekly menu backlog](2026-12-23-weekly-menu-planning.md#implementation-backlog).

## Context & Problem

The Kitchen User needs to catch omitted customers before generating a menu.
Weekly Schedule currently refreshes Dated Demand and sends a list to a browser stub.
Customer Menus shows the same placeholder for an empty week and a week with conflicts.

**Dated Demand** means the eligible deliveries on saved Schedule Lines for a range.
A **planning review** shows that demand plus the scheduled entries Core excluded and their reasons.
The review will remain visible alongside future menu choices.

1. The Kitchen User fills Weekly Schedule and waits for edits to save.
2. The Kitchen User clicks **Plan**.
3. Lodya reads the selected week from SQLite and opens Customer Menus.
4. The Kitchen User checks each date, recipient, purchase and Meal Plan Day.
5. The Kitchen User follows a link back to the same week to resolve a conflict.

## Goals

- See exactly which entries the planner will use.
- Distinguish an empty week from one where all entries conflict.
- Review a week without changing Orders, schedules or accepted plans.

## Requirements

### Core

- CO-01. Classify each numbered entry once using the C3 calendar, eligibility and overlap decisions.
  Both the Weekly Schedule preview and the planning review use that result.
- CO-02. Resolve each displayed recipient from the saved Customer ID and Order Line.
  Retain distinct line identities for namesakes.
- CO-03. Return explicit reasons for exclusions and separate warnings for uncertain limits.

### Network and Backend

- NE-01. Core owns one planning query contract and diagnostics.
  Reject extra fields, including browser-supplied customers or placements.
- BE-01. Backend supplies one kitchen date per query and reads saved facts through existing Ports.
  A failed read returns an error rather than a successful empty week.

### Frontend

- UI-01. Disable Plan while edits, selection, saves or a Plan request remain pending.
  Keep failed week loads and historical weeks unavailable for planning.
- UI-02. Show the selected range, eligible entries and issues separately.
  Give each issue a route back to Weekly Schedule.
- UI-03. Invalidate stale results on week changes, schedule edits and refresh notifications.
  Ignore superseded responses, including failures.

## Proposed Architecture

```text
Weekly Schedule -- Plan --> App composition --> Customer Menus
                                                    |
                                          Core network contract
                                                    |
                                              HTTP adapter
                                                    |
                                           Core planning query
                                                    |
                                           SQLite read adapters
```

Weekly Schedule supplies the selected range.
Customer Menus owns the request state and renders the review.
Core builds the review from the same decisions that produce the schedule preview.
Backend wires the query to the existing readers.

## Key Interactions

```text
Kitchen User     Browser              Backend           Core            SQLite
    | Plan          |                    |                |                 |
    |-------------->| selected range     |                |                 |
    |               |------------------->| date and Ports |                 |
    |               |                    |--------------->| schedules       |
    |               |                    |                |---------------->|
    |               |                    |                |<----------------|
    |               |                    |<---------------| review          |
    |               |<-------------------|                |                 |
    |<--------------| current result     |                |                 |
```

## Data Model

Reuse Order Lines, Customers, Schedule Lines and Schedule Days.
The review is an unpersisted Derived View.
Keep historical Workbook assignments outside the query.
D1 introduces no new tables or migrations.

## APIs / Interfaces

Core owns the proposed read-only planning query at `POST /api/menu-planning/preview`.
The request carries the inclusive Monday-to-Monday range from Weekly Schedule.
The use case validates both calendar dates, the seven-day difference and the active or future week.
The week containing today stays selectable even when its first dates have passed.
The response identifies the range and provides separate eligible rows and issues.
Each row identifies its service date, Customer ID, display name, Order number, Order Line ID and Meal Plan Day.
An issue includes a reason and identifies the affected entry.
Keep contact details and archived provider responses out of this contract.
D2 and D3 extend this same query with eligibility details and proposed placements.

## Behavior & Domain Rules

- Read the requested range once per Plan action, independently of finder search and pagination.
  Replace the current extra refresh on click with the authoritative planning query.
  Retain the existing preview for sheet display.
- Use today's and future service dates only.
  Omit blank and skipped cells.
  Keep each affected Order Line visible for overlapping deliveries.
  Exclude payment-only entries and entries above the verified limit.
  Preserve C3's explicit entries with unknown allowances and mark the uncertainty.
  Missing package coverage remains a separate planning issue in D2.
- Order entries by service date and Order Line ID.
  Adjacent views of Monday use the same identities.
- Clear the previous result on a new request.
  On a current failure, explain the failed read and permit retry.
  A stale response cannot navigate the user away from another week.
- Replace the stub and its placeholder assertions in this slice.
  Label the table **Scheduled meals**.
  D1 does not expose acceptance or imply that the kitchen has selected recipes.

## Acceptance Criteria

| Requirements | Planned proof |
| --- | --- |
| CO-01–03 | Compare preview and review for a mixed week, all blocked, all empty, unknown allowance and two namesakes. Include a conflict outside the finder page. |
| NE-01 | Round-trip the Core contract. Reject an invalid date, a past week, an extra line list and an invalid response. Check the route ownership rule. |
| BE-01 | Execute through production HTTP and disposable SQLite. Change a saved row before Plan. Verify the current row appears and all table counts and revisions stay unchanged. |
| UI-01–02 | Complete the walkthrough below. Verify double-click suppression, failed reads, edit blocking and return navigation. |
| UI-03 | Hold a real response, change a schedule in another tab and release it. Repeat after switching weeks. The old table stays cleared. |

Run `npm run demo:kitchen` after D1 ships.
Open the printed address and select Weekly Schedule for April 6–13.
Search for Indigo Moss and select Order 403, PLAN-DAILY.
Choose Nova Fern and enter Day 1 on April 6.
Click **Add to schedule**, wait for the save and click **Plan**.
Expect one scheduled meal for Nova on April 6.
Return to Weekly Schedule and advance two weeks.
Plan again and verify an empty result without Nova or an acceptance action.

## Reference Implementations

- [Dated demand](../packages/core/src/service-scheduling.ts) owns the existing eligibility calculation.
- [Schedule contracts](../packages/core/src/service-scheduling-contract.ts) show the shared codec pattern.
- [Workflow registry](../apps/frontend/src/adapters/browser/workflow-registry.ts) coordinates refreshes.
- [Kitchen demo](../tools/product/tests/browser/kitchen-demo.spec.ts) exercises a real local runtime and held responses.
- [Check Plan](CHECK_PLAN.md) lists the existing regression checks to update with D1.
