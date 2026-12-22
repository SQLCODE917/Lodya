# A6 · Realistic local kitchen demo

**Implemented · 2 points · Depends on [A5](2026-12-21-production-intake-integration-and-browser-tests.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A6 contributes to package AC-01 and the name search in AC-04.

## Context & Problem

A Kitchen User wants to practise scheduling a gift without changing the kitchen's records.
[A5](2026-12-21-production-intake-integration-and-browser-tests.md) exercises this workflow in automated tests.
The [demo](../README.md#offline-kitchen-demo) leaves the same application open for interactive practice.

### Glossary

- The **fictional store** contains the unchanged [A2 Orders](2026-12-21-representative-order-fixtures.md) and [A3 catalog](2026-12-21-catalog-and-inventory-fixtures.md).
- The **transport** serves the fictional store through the [A4 request interface](2026-12-21-shared-squarespace-transport.md#apis--interfaces).
- The **launcher** is the repository command that starts the Local Runtime for practice.
- A **session** lasts from one launcher start until that process stops.

### Flow

1. The Kitchen User starts the launcher and opens the local link.
2. Lodya syncs the fictional store and shows the purchases in the Order Ledger.
3. The Kitchen User opens Weekly schedule and searches for Indigo Moss.
4. The Kitchen User chooses Order 403, selects the day-priced line and confirms Nova Fern.
5. The Kitchen User skips Tuesday and checks the last delivery in the next week.
6. The Kitchen User reloads the page and verifies the saved Customer and skipped date.

## Goals

- The Kitchen User can practise offline without a store account or a private Workbook.
- The Kitchen User can distinguish two purchases that share a name by checking the Order number.
- The Kitchen User can see seven deliveries move across two weeks after a skipped date.
- The Kitchen User can start again with an empty schedule.

## Requirements

### Launcher

- LA-01. Expose `npm run demo:kitchen` from the repository root after dependency installation.
  Build the application and print a loopback link when the Local Runtime accepts requests.
- LA-02. Give each session a new temporary SQLite file and a free loopback port.
  Ignore production credentials, database paths, store settings and private files.
- LA-03. Supply the fictional store, synthetic purchase rules and fixed kitchen date.
  Keep the connection offline throughout the session.
- LA-04. Close the Local Runtime before removing the session directory on normal shutdown.
  Report a startup failure with a nonzero exit status and remove any temporary files.

### Local Runtime

- RT-01. Use application startup sync to populate the Order Ledger and catalog.
  Keep the existing production intake, archive and scheduling paths.
- RT-02. Preserve the selected Customer and all seven deliveries across navigation and reload.
  Apply the existing [schedule rules](2026-12-22-persistent-weekly-schedule.md#behavior--domain-rules).

### Repository guide and tests

- GD-01. Give the Kitchen User a walkthrough in the README.
  Identify the fictional data, reset behavior and limits of the current mapper and planner.
- QA-01. Exercise the launcher and walkthrough offline in the ordinary suite.
  Fail verification on unexpected provider requests even when the application serves cached data.

## Proposed Architecture

```text
Launcher ------> Local Runtime <------ Browser
                      |
                      +----> A4 transport ----> Fictional store
                      |
                      +----> Temporary SQLite
```

Repository tooling owns the launcher and session lifetime.
The Local Runtime serves the built Frontend and processes the normal browser requests.
The transport replaces the outgoing Squarespace connection.
Backend imports the purchases and Core checks the purchase limit and derives Dated Demand.
The Kitchen User selects the Customer in Weekly schedule.
Production startup and product dependencies stay unchanged.

## Key Interactions

```text
Kitchen User      Launcher       Browser       Local Runtime      Transport
     | start          |              |                |                |
     |--------------->| start isolated session        |                |
     |                |------------------------------>|                |
     |<---------------| local link   |                |                |
     | open link                     |                |                |
     |------------------------------>| sync           |                |
     |                               |--------------->| read store     |
     |                               |                |--------------->|
     |                               |                |<---------------|
     |                               |<---------------| saved records  |
     | find and confirm recipient    |                |                |
     |------------------------------>| save schedule  |                |
     |                               |--------------->|                |
     |<------------------------------|<---------------| dated demand   |
```

The Kitchen User waits for the global sync to finish before searching.
The launcher stays active until the Kitchen User stops it.

## Data Model

The session starts with an empty database.
The existing schema holds the response archive, purchases, catalog and schedules.
The launcher supplies no seed rows.
The session uses the original Order numbers, line positions and quantities.
The [weekly test variation](../tools/product/fixtures/squarespace/variations.mjs) changes Order 403 to eight units.
The fictional store retains the original seven units.

## APIs / Interfaces

The launcher prints the session URL with `/#orders` and identifies the data as fictional.
The launcher tells the Kitchen User that stopping the session discards edits.
The launcher accepts no production configuration.
The Local Runtime receives the following session inputs.

| Input | Value |
| --- | --- |
| Kitchen date | April 6, 2026 in the kitchen calendar |
| Initial planning week | Monday April 6 through Monday April 13, 2026 |
| Purchase rules | [Synthetic SKU rules](../tools/product/fixtures/package-rules.json) |
| Free tasting and one-day tasting | `TASTE-FREE` and `TASTE-DAY` |
| Provider | Default A4 transport with its fictional credential |

The kitchen date controls the editable week.
The browser can retain its own clock for the current-day highlight.
The walkthrough uses explicit dates.

## Behavior & Domain Rules

### Purchase and schedule

The Order Ledger shows 19 lines from 14 live Orders.
The archive retains the test Order.
Order 401 offers 30 deliveries from a chosen start.
Order 402 shows “Payment only” and blocks scheduling.

The same name can match more than one Order.
Indigo Moss also appears on Order 303.
The Kitchen User identifies the intended purchase by Order number and SKU.
Order 403 offers seven deliveries on `PLAN-DAILY`.
The other line, `PLAN-REVIEW`, requires manual review.
The Kitchen User selects Nova Fern and enters Day 1 on April 6.
The Kitchen User enters Days 2 through 7 on April 7 through 11 and April 13.

| Date | Before clearing April 7 | After clearing April 7 |
| --- | --- | --- |
| Monday April 6 | 1 | 1 |
| Tuesday April 7 | 2 | Blank |
| Wednesday April 8 | 3 | 2 |
| Sunday April 12 | No service | No service |
| Monday April 13 | 7 | 6 |
| Tuesday April 14 | Blank | 7 |

Both views of April 13 show the same meal day.
Reload returns to the initial week.
The normal sync preserves the saved schedule without duplicating the purchase.

### Limits and failure behavior

The walkthrough checks the [contact and delivery cases](2026-12-21-production-intake-integration-and-browser-tests.md#mapping-gaps).
A name match identifies a candidate Order.
The Kitchen User still confirms the Customer.
B1 and B2 own contact separation and delivery decisions.
Plan still reports “not implemented”.
The session produces no approved menu or prep totals.

A failed provider request follows the application's existing error path.
The launcher never falls back to the live store.
Ctrl+C and SIGTERM end the session.
After an abrupt process termination, a new session ignores any leftover directory.

## Acceptance Criteria

| ID | Requirements | Verification |
| --- | --- | --- |
| AC-START | LA-01–03, RT-01 | Check the printed link, ledger, catalog and payment control on a clean offline install with external requests blocked. |
| AC-ISOLATION | LA-02–04 | Verify cleanup and an unchanged sentinel database under conflicting local settings after failed startup, Ctrl+C and SIGTERM. |
| AC-GIFT | RT-01–02, GD-01 | Follow the README in Chromium through reload and compare each date with the table. |
| AC-NAMES | RT-02, GD-01 | Verify that Indigo Moss, Glen Bay, Nova Fern and Vale Birch each find both lines of Order 403. |
| AC-RESET | LA-04, RT-02 | Check the original purchase and an empty schedule after restarting the launcher. |
| AC-LIMITS | GD-01, QA-01 | Run the walkthrough and check the documented limits under `npm run check`. |
| AC-ERROR | QA-01 | Verify that the runner detects an unexpected provider request behind a cached response. |

## Reference Implementations

- [Demo launcher](../tools/product/demo/kitchen.mjs) starts and closes the session.
- [Browser tests](../tools/product/tests/browser/kitchen-demo.spec.ts) exercise the walkthrough, failure paths and cleanup.
- [Local Runtime](../apps/backend/src/local-runtime.ts) accepts the kitchen date and isolated database.
- [Store replay](../tools/product/tests/fixtures/store-replay.test.mjs) checks the original purchases.
- [Weekly workflow](../tools/product/tests/browser/weekly-schedule.spec.ts) exercises shared dates and reload.
