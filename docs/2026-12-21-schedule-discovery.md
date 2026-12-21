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

Discovery returns a page, total match count, Customers, and the retained selection when requested.
Dated Demand takes a date range and returns candidate line labels, Customers, and dated rows.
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

## Reference Implementations

- [Service Scheduling](2026-12-21-service-scheduling.md) defines purchase and delivery rules.
- [Same-Date Soup Preview](2026-12-21-same-date-soup-preview.md) defines overlap and soup quantities.

## Constraints and Halt Conditions

Substring matching and counting can scan the discovery candidates in SQLite.
Started historical schedules can remain dated candidates because skipped dates affect expiry.
The next leaf owns entitlement consolidation.
