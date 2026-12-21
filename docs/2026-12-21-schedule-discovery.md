# Schedule Discovery and Dated Demand

## Context & Problem

Service Scheduling and Soup read an entire Order Ledger before the operator selects a line.
The demand resolver needs candidate schedules for the requested dates.
Order Line discovery also needs unresolved historical purchases.

1. Search or page Order Lines in Service Scheduling.
2. Select an Order Line to review its schedule and purchase evidence.
3. Preview Dated Demand for the selected dates.
4. In Soup, search confirmed schedules and choose the exact Order Lines to preview.

## Goals

- The Kitchen User can find a historical unresolved Order Line beyond the first page.
- The Kitchen User can select an exact confirmed Order Line in Soup.
- The Kitchen User sees the same Dated Demand for a date range while changing discovery pages.
- An overlapping delivery withholds soup quantities even when its Order Line is outside the selection.

## Requirements

- UI-01. Service Scheduling requests 25 Order Lines per page and retains its active selection across filters.
- UI-02. Soup requests bounded confirmed matches for each recipient chooser.
- CORE-01. The discovery contract owns search, status, page, and optional retained selection.
- CORE-02. The demand resolver reports every applicable overlap in the date range.
- CORE-03. Discovery, demand, and schedule confirmation apply the existing purchase rules.
- DB-01. SQLite returns a page of Order Lines and at most one separate retained selection for discovery.
- DB-02. SQLite reads dated candidates from stored schedules that start by the requested end date and have a delivery allowance.
- DB-03. Soup can look up a selected line outside the dated candidates for an accurate diagnostic.

## Proposed Architecture

```text
Service Scheduling and Soup
       | discovery            | dated demand
       v                      v
  SQLite page search    Core demand resolver
                              |
                      SQLite schedule candidates
```

Core owns the contracts, purchase classifications, and date calculations.
SQLite owns bounded row selection.
The Frontend holds discovery and dated demand separately.

## Key Interactions

```text
Kitchen User     Frontend      Local Runtime
    | Search -->   | discovery ----> |
    | <----------- | <----- page     |
    | Preview -->  | dates --------> |
    | <----------- | <----- demand   |
```

## Data Model

The slice reads the existing Orders, Order Lines, Customers, and Service Schedules.
The split adds zero stored records.

## APIs / Interfaces

POST `/api/schedule-discovery` returns a page, total match count, Customers, and the retained selection when requested.
POST `/api/dated-demand` requires a date range and returns candidate line labels, Customers, and dated rows.
Soup resolves demand using the same dated query.
Soup uses exact lookups for selected lines absent from the candidates.

## Behavior & Domain Rules

- BR-01. Exact Order number and exact line ID matches rank ahead of substring matches in that order.
- BR-02. Discovery preserves case-insensitive substring matches and stable line order.
- BR-03. The date resolver calculates delivery ordinals, skips, and overlaps after it reads candidates.
- BR-04. Discovery paging supplies zero inputs to the date resolver.
- BR-05. The existing entitlement resolver classifies package rules for discovery and demand.

## Acceptance Criteria

- The protected runtime scenario finds an unresolved line near the end of 5,302 synthetic lines.
- Soup search selects the exact late confirmed line when early SKUs also contain its ID.
- Paging and an unrelated unscheduled row preserve the date's demand.
- An unselected overlapping line blocks soup totals.
- The measurement compares rows returned by SQLite and projected by the runtime on the same synthetic database.

## Verification Evidence

The [protected browser cases](../tools/product/tests/browser/schedule-discovery.spec.ts) use the built Frontend, disposable SQLite, and the Local Runtime.
On the prior implementation at red commit `4019eb823ccefc8a678c03d34d017362111e2ed8`, historical review and the overlap case passed, and the exact Soup selection case failed at the missing “Find menu Order Line” search field.
Both passed at green commit `32a8d4b8a700b0434e924bed10d5ff94dfbb16c7` with the same protected test blob `8dbcd9303daa9588b7a2795999161fc8a30e0aa5`.
A deliberate selected-IDs-only Soup read made the overlap case fail again.
Dated Demand still showed the overlapping third line while the faulty Soup preview showed five portions.

The benchmark used the same 5,302 Order Line seed, 5,302 Orders, two Customers, and three schedules at both checkpoints.
The runtime counted rows returned by SQLite statement executions and Order Line DTOs projected by the read path.
The baseline sent its full discovery result once and searched it in the browser.

| Read | SQLite rows before | SQLite rows after | Order Line DTOs before → after |
| --- | ---: | ---: | ---: |
| Initial discovery | 10,609 | 28 | 5,302 → 25 |
| Exact late confirmed line or late unknown | Included in initial discovery | 4 per search | 5,302 in initial discovery → 1 per search |
| Dated Demand for January 8 | 10,609 | 4 | 5,302 → 2 |
| Soup preview for January 8 | 10,611 | 6 | 5,302 → 2 |

Both dated reads found two deliveries before the third schedule was moved into the date.
The final candidate query plan scans Service Schedules and looks up their Order Lines and Orders by key.

## Reference Implementations

- [Service Scheduling](2026-12-21-service-scheduling.md) defines purchase and delivery rules.
- [Same-Date Soup Preview](2026-12-21-same-date-soup-preview.md) defines overlap and soup quantities.

## Constraints and Halt Conditions

Discovery counts still scan Order Lines in SQLite.
Nonempty searches can sort matches in a temporary B-tree, and status filters invoke the shared Core classification as a SQLite function.
Started historical schedules can remain dated candidates because skipped dates affect expiry.
The Customer list and eligible Soup Recipe catalog are still read in full.
The separate Order Ledger view and schedule save still read the full ledger.
The next leaf owns entitlement consolidation.
