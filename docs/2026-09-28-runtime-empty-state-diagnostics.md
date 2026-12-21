# Runtime Empty State and Diagnostics

Status: Complete.

## Context & Problem

Lodya starts successfully after SQLite creates every canonical table.

The Local Runtime reports `ready` without checking whether SQLite remains queryable.

An empty database is a valid state for the Kitchen User.

Current collection queries already return some empty values.

The Editable Settings query throws when the singleton row is absent.

The Healthy Meals and Free Tastings queries also fail because they require Editable Settings.

The HTTP adapter converts every unexpected query failure into `INVALID_REQUEST`.

The Frontend discards the route, status, failure, and cause for failed requests.

The development command logs startup but does not log requests or failures.

A Runtime State describes whether SQLite is ready and whether canonical records exist.

A Data State has the value `empty` or `present`.

An Empty State is successful view content for a query with no records.

The Primary Flow is:

1. The Kitchen User starts Lodya against a migrated SQLite database.
2. The Backend inspects SQLite and reports its Runtime State.
3. The Frontend reads application data through Core contracts.
4. Core queries return deterministic empty values when canonical records are absent.
5. The Frontend displays an Empty State for each empty result.
6. The Backend logs each request and preserves typed failures for actual faults.

## Goals

- The Kitchen User can open Lodya with an empty SQLite database without API errors.
- The Kitchen User can distinguish an empty view from a failed view.
- The Kitchen User sees whether the ready SQLite store is empty or contains records.
- A developer can trace each local request and unexpected failure from runtime logs.
- Backend and Frontend preserve one Core-owned failure contract.

## Requirements

### Core

- CO-01: Core defines the `empty` and `present` Data State values.
- CO-02: The Runtime Status query reports SQLite readiness and the Data State.
- CO-03: The Editable Settings query returns an explicit empty or available snapshot.
- CO-04: Collection queries return their existing empty collection shape when no records exist.
- CO-05: Healthy Meals returns an empty collection when Orders are empty.
- CO-06: Free Tastings returns an empty collection when Orders are empty.
- CO-07: Derived Order views return a typed configuration failure when Orders exist without Editable Settings.
- CO-08: Core defines API failures for unavailable storage, missing configuration, and unexpected faults.
- CO-09: Each First-Party Network Contract parses its declared failures.
- CO-10: Wire parsing diagnostics remain distinct from declared API failures.

### Backend

- BE-01: A SQLite Runtime State adapter verifies every canonical table is queryable.
- BE-02: The SQLite Runtime State adapter excludes migration records from the Data State.
- BE-03: The SQLite Editable Settings adapter returns an empty snapshot when its row is absent.
- BE-04: The HTTP adapter returns declared Core failures with their assigned HTTP status.
- BE-05: The HTTP adapter returns `INTERNAL_ERROR` for an unexpected exception.
- BE-06: The HTTP adapter logs the original unexpected exception.
- BE-07: The Local Runtime logs each request method, path, status, and duration at debug level.
- BE-08: Development logging includes error names, messages, stacks, and causes.
- BE-09: Runtime logs exclude request bodies and canonical record values.

### Frontend

- FE-01: The Frontend displays workflow-specific empty states. Runtime Status remains an HTTP diagnostic.
- FE-02: Each table workflow displays an informational Empty State for an empty result.
- FE-03: An Empty State does not use an alert role.
- FE-04: An empty table workflow hides controls that cannot act on a record.
- FE-05: The generic Fetch executor preserves the route, method, status, and Core failure.
- FE-06: The browser adapter reports failed requests through one diagnostic sink.
- FE-07: Pure controllers and renderers remain independent from logging and browser APIs.

### Verification

- VE-01: Full-stack tests exercise the complete page against an empty SQLite database.
- VE-02: Full-stack tests exercise the complete page against a Workbook-seeded SQLite database.
- VE-03: Browser tests fail on unexpected HTTP errors, console errors, and page errors.
- VE-04: Tests capture Backend logs without reading process-global console state.

## Proposed Architecture

Core owns Runtime State, empty query results, declared failures, and network codecs.

Backend owns SQLite inspection, HTTP mechanics, and runtime diagnostics.

Frontend owns pure view state and browser-edge diagnostics.

```text
+------------------+       +------------------+
| Browser Adapter  | ----> | Core Contracts   |
| Fetch + logs     |       | results + errors |
+--------+---------+       +--------+---------+
         |                          ^
         v                          |
+--------+---------+       +--------+---------+
| HTTP Adapter     | ----> | Core Use Cases   |
| request logs     |       | queries + Ports  |
+--------+---------+       +--------+---------+
         |                          ^
         v                          |
+--------+--------------------------+---------+
| SQLite Adapters                            |
| canonical records + Runtime State          |
+--------------------------------------------+
```

## Key Interactions

### Empty Database

```text
Kitchen User   Frontend       HTTP API       Core          SQLite
     |             |              |            |              |
     | open        |              |            |              |
     |------------>| GET query    |            |              |
     |             |------------->| parse      |              |
     |             |              |----------->| read         |
     |             |              |            |------------->|
     |             |              |            | empty        |
     |             |              | empty DTO  |<-------------|
     |             | empty DTO    |<-----------|              |
     | Empty State |<-------------|            |              |
```

### Unexpected Failure

```text
Frontend       HTTP API       Core Contract    Runtime Log
    |              |                |               |
    | valid request|                |               |
    |------------->| invoke         |               |
    |              |------X         |               |
    |              | log exception |               |
    |              |------------------------------->|
    |              | encode failure|               |
    |              |--------------->|               |
    | typed failure|<---------------|               |
    | log context  |                                |
```

## Data Model

This change adds no canonical table.

The Backend derives the Data State from existing canonical table row counts.

The Backend excludes `schema_migrations` from the Data State.

The existing Workbook Seed remains the only bulk initialization path.

## APIs / Interfaces

The Runtime Status response adds `dataState` with `empty` or `present`.

The Editable Settings response becomes an empty or available snapshot.

Each collection query preserves its current response shape.

Each declared API failure contains one stable code and one safe message.

`CONFIGURATION_REQUIRED` uses HTTP status `409`.

`STORE_UNAVAILABLE` uses HTTP status `503`.

`INTERNAL_ERROR` uses HTTP status `500`.

The generic Frontend executor returns successful values and throws a typed network error for failures.

The typed network error preserves method, path, status, failure, and parsing diagnostics.

## Behavior & Domain Rules

An empty SQLite database is ready when every canonical table is queryable.

Any canonical row changes the Data State to `present`.

An absent Editable Settings row is valid.

Malformed stored Editable Settings remain a storage failure.

Healthy Meals and Free Tastings return empty collections before they require settings when Orders are empty.

Healthy Meals and Free Tastings report `CONFIGURATION_REQUIRED` when Orders exist without settings.

The Frontend renders Empty States only after a successful contract response.

The Frontend renders failure content only after a transport, contract, or declared API failure.

Development logs include technical exception details.

HTTP responses contain safe failure messages without adapter names, paths, or stacks.

## Acceptance Criteria

- AC-CO-01: Core tests prove Runtime Status round trips both Data State values.
- AC-CO-02: Core tests prove empty and available Editable Settings snapshots.
- AC-CO-03: Core tests prove empty Orders produce empty derived Order views without settings.
- AC-CO-04: Core tests prove Orders without settings produce `CONFIGURATION_REQUIRED`.
- AC-CO-05: Contract tests prove every declared API failure round trips.
- AC-BE-01: SQLite tests prove empty and present Runtime State values.
- AC-BE-02: SQLite tests prove absent Editable Settings return an empty snapshot.
- AC-BE-03: HTTP tests prove an empty database returns successful responses from every read route.
- AC-BE-04: HTTP tests prove unexpected exceptions return `INTERNAL_ERROR` and retain log details.
- AC-BE-05: Logging tests prove request logs contain method, path, status, and duration.
- AC-FE-01: Renderer tests prove every empty workflow uses informational semantic HTML.
- AC-FE-02: Network tests prove failures retain route, method, status, and Core failure.
- AC-FE-03: Browser tests prove the empty Runtime renders no failed view.
- AC-VE-01: The Workbook cutover smoke continues to prove seeded response parity.
- AC-VE-02: Repository checks prove the three-Workspace dependency graph.

## Reference Implementations

- Core contract primitives: follow `packages/core/src/network-contract.ts`.
- SQLite inspection: follow `apps/backend/src/sqlite/open-database.ts`.
- HTTP composition: follow `apps/backend/src/api-handler.ts`.
- Frontend network adapter: follow `apps/frontend/src/adapters/http/fetch-executor.ts`.
- Empty table structure: follow `apps/frontend/src/shared/presentation/empty-state.ts`.

## Constraints and Halt Conditions

The Local Runtime must not read the Workbook.

The change must not add a canonical initialization marker.

The change must not add manual Order entry.

The change must not log canonical record values or HTTP bodies.
