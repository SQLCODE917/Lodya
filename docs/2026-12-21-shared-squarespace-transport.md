# A4 · Shared Squarespace transport

**Implemented · 3 points · Depends on [A2](2026-12-21-representative-order-fixtures.md) and [A3](2026-12-21-catalog-and-inventory-fixtures.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A4 contributes to package AC-01, AC-02 and AC-03.

## Context & Problem

A Kitchen User expects a later sync to recover purchases after a page fails.
The kitchen must keep purchases that Lodya already saved.

A sequence of canned replies can hide a request that selects the wrong dates.
The [Order tests](../tools/product/tests/integration/import-orders.test.mts) and
[weekly browser test](../tools/product/tests/browser/weekly-schedule.spec.ts) use A4.
A4 serves A2 and A3 examples through the existing Backend request boundary.

The **transport** is an offline replacement for the outgoing Squarespace request function.
A **window** selects Orders by their provider modification time.
A **cursor** continues one result set at the next page.
The **checkpoint** is the upper time bound of the last complete Order sync in SQLite.
A **scenario** selects fictional records, a page size and any planned failure.

### Fixture checks

1. A contributor starts a scenario with a disposable database.
2. Backend requests Orders and catalog records through the transport.
3. The transport selects records from the request and returns a page.
4. Backend follows each cursor and saves records through the existing adapters.
5. A later sync resumes from the checkpoint after a simulated interruption.
6. The contributor sees the import report and verifies the saved purchases.

## Goals

- A contributor can reproduce an interrupted sync without credentials or live store access.
- A contributor can verify that a later sync finds a missed purchase exactly once.
- A contributor can detect a wrong date window or a cursor sent to the wrong operation.
- Test and demo authors can use the same fictional store.

## Requirements

### Transport

- TR-01. Accept requests through the existing `SquarespaceOptions.request` boundary.
  Resolve all four A1 operations locally.
  Make zero outbound requests.
- TR-02. Select records from the requested operation and window.
  Keep each cursor bound to its operation and the original selection.
- TR-03. Return a fresh response for each request.
  Validate each successful response against A1 before delivery.
  Preserve the source pages and the original fields of each record.
- TR-04. Support one planned failure on a named operation and page.
  Keep cursor and failure state independent across scenarios.
- TR-05. Reject invalid requests with the fixed diagnostics below.
  Expose enough evidence to check request order without disclosing request or response values.

### Integration tests

- IT-01. Exercise the existing Order adapter and disposable SQLite across a failed continuation and restart.
  Check the saved checkpoint and purchase identities after each attempt.
- IT-02. Exercise the existing catalog adapter with concurrent requests and independent continuations.
  Verify that a failed refresh preserves the previous complete catalog.
- IT-03. Run the offline transport tests and both adapter checks through `npm run check`.

## Proposed Architecture

```text
Test runner -> Backend adapters -> Offline transport -> A2 and A3 pages
                     |                    |
                     v                    v
              Disposable SQLite       A1 contract
```

Repository tooling owns the [transport](../tools/product/fixtures/squarespace/transport.mjs).
The runner supplies the transport and a fictional key to Backend.
Backend owns pagination, the five-minute overlap and the decision to advance the checkpoint.
SQLite owns purchase identity, response retention and catalog replacement.
The transport has no access to SQLite.

A4 adds one focused proof per adapter.
[A5](2026-12-21-production-intake-integration-and-browser-tests.md) uses the transport in integration and browser tests.
[A6](2026-12-21-realistic-local-kitchen-demo.md) connects the local demo.
Production startup continues to use its existing provider connection.

## Key Interactions

```text
Runner           Order adapter        Transport           SQLite
  | start sync        |                  |                   |
  |------------------>| read checkpoint  |                   |
  |                   |------------------------------------->|
  |                   |<-------------------------------------|
  |                   | request window   |                   |
  |                   |----------------->|                   |
  |                   |<-----------------| page one + cursor |
  |                   | archive and save |                   |
  |                   |------------------------------------->|
  |                   | cursor only      |                   |
  |                   |----------------->|                   |
  |                   |<-----------------| HTTP 503          |
  |<------------------| partial report   |                   |
  | reopen and sync   |                  |                   |
  |------------------>| same lower bound |                   |
  |                   |----------------->|                   |
  |                   |<-----------------| all pages         |
  |                   | save and advance checkpoint          |
  |                   |------------------------------------->|
  |<------------------| complete report  |                   |
```

The runner initiates the later sync explicitly.
A failed request triggers no automatic retry.

## Data Model

The [Order pages](../tools/product/fixtures/squarespace/orders/) own the original purchases.
The [catalog pages](../tools/product/fixtures/squarespace/catalog/) own store pages, products and inventory.
Each scenario keeps its selection, cursors, failure state and request evidence in memory.
Each new scenario starts with empty request evidence and no valid cursors.
The existing [SQLite adapter](../apps/backend/src/sqlite/order-intake.ts) owns the durable checkpoint.
A4 requires no new tables, stored fixtures or local configuration.

## APIs / Interfaces

The caller creates a scenario with `createSquarespaceTransport`.
The result supplies `apiKey` and a `request` function compatible with `fetch`.
Pass the result directly as `SquarespaceOptions`.
The [adapter tests](../tools/product/tests/fixtures/transport-adapters.test.mjs) show both integrations.

| Scenario interface | Contract |
| --- | --- |
| `orderPages`, `pageSize`, `through` | Choose filenames from the Order directory, a positive integer and an inclusive limit in UTC milliseconds. |
| `orders` | Supply A5 variations in place of named Order pages. Validate the copy before selection. |
| `repeatBoundary` | Repeat the previous page's last Order on each continuation to exercise duplicate intake. The default is false. |
| `advanceTo(time)` | Move a finite limit forward between attempts. |
| `failOnce(operation, page)` | Return HTTP 503 once at the given operation and one-based page. |
| `requests` | Read a copy of the request evidence. |
| `assertExpected()` | Fail the test on the first unexpected request, including errors that Backend translated. |

Invalid scenario settings fail with `INVALID_SCENARIO`.
By default, serve the complete fictional store.
The limit controls which Orders exist in the fictional store at the start of a request.

Accept only the [four GET paths](2026-12-21-squarespace-response-contract.md#apis--interfaces)
at `https://api.squarespace.com`.
Require the scenario's fictional bearer credential.
Treat an omitted method as GET.
Return standard `Response` objects with JSON bodies for HTTP successes.

| Request | Permitted parameters |
| --- | --- |
| Full Orders or initial catalog request | None |
| Incremental Orders | One `modifiedAfter` and one `modifiedBefore` in UTC ISO format, in increasing order |
| Continuation of any operation | One nonempty `cursor` and no other parameter |

Reject unknown or repeated parameters.
For each request, record only the operation, request kind, page number, outcome and parsed window bounds.
Print only the recognized operation, page number and fixed code on failure.
Omit raw URLs, headers, tokens, customer fields, timestamps and response bodies.
Use the existing A1 diagnostic for an invalid success page.

| Code | Condition |
| --- | --- |
| `UNEXPECTED_REQUEST` | The method, origin or path falls outside the contract. |
| `INVALID_CREDENTIAL` | The fictional bearer credential is absent or incorrect. |
| `INVALID_QUERY` | The parameter set or window violates the request table. |
| `INVALID_CURSOR` | The cursor is empty, unknown, already consumed or belongs to another operation. |
| `PLANNED_FAILURE` | The selected page returns HTTP 503 once. |

Reject unexpected requests locally and record the code before Backend translates the failure.
The test runner must detect unexpected requests even when Backend catches the rejection.

## Behavior & Domain Rules

### Page selection

Use the original `modifiedOn` field for each Order.
Exclude Orders modified after the time limit before applying the requested window.
For deterministic tests, include the lower bound and exclude the upper bound.
This convention describes the fictional store.
Sort Orders by modification time and then by provider ID for equal timestamps.
Preserve the A3 array order for each catalog operation.

A first request fixes the selected records for that page sequence.
An empty selection produces one terminal page with an empty array.
For continuing pages, supply a fresh cursor and the matching URL on the same endpoint.
Include a cursor with characters that require URL encoding in the request tests.
Terminal pages use explicit nulls for both continuation fields.

Dispatch by operation and cursor independently of global request order.
A new initial request starts a new sequence.
Use a page size of two for the concurrent catalog test.
A repeated selection uses fresh cursors and preserves record values.
A planned failure affects only the selected operation and page.
Consume that failure once so the next sync can complete.

### Interrupted Order sync

Use [weekdays](../tools/product/fixtures/squarespace/orders/weekdays.json) and
[people](../tools/product/fixtures/squarespace/orders/people.json) with three records per page.
Set the Backend clock and the fictional store's time limit to the same instant for each attempt.
Use UTC throughout.

| Attempt | Clock | Expected evidence |
| --- | --- | --- |
| First load | 2026-02-11 14:02 | No window. Save 201, 202 and 203. Advance the checkpoint. |
| Interrupted load | 2026-02-14 15:00 | Request from February 11 at 13:57. See 203 again, skip test Order 204 and save 301. Fail page two. |
| Restart | 2026-02-14 15:01 | Keep the previous lower bound. Recognize 203 and 301, skip 204 and add 302. Advance the checkpoint. |
| Empty window | 2026-02-14 15:02 | Request from February 14 at 14:56. Add no Orders. Advance the checkpoint. |
| Explicit full fetch | 2026-02-15 15:00 | Omit the window despite the checkpoint. Add only 303. |

Check each upper bound against the clock at the start of that attempt.
The interrupted load must leave the first checkpoint intact.
The HTTP failure must read `Squarespace HTTP 503 on page 2` in the Order report.
The restart must reuse the same database file.
The final ledger contains six distinct live purchases.
The archive retains the unknown field on 203.
Changing only the cursor and continuation URL must preserve the earlier archived page.

## Acceptance Criteria

| ID | Requirements | Evidence for acceptance |
| --- | --- | --- |
| AC-OFFLINE | TR-01, TR-03, IT-03 | Block network access and use only fictional credentials. Validate all four operations, including empty and terminal pages. |
| AC-WINDOW | TR-02, IT-01 | Verify both boundaries with exact timestamp cases. Check each request and saved purchase in the interrupted sync table. |
| AC-CURSOR | TR-02–04 | Round-trip an encoded cursor. Interleave two operations. Confirm that a later time limit leaves an existing sequence unchanged. |
| AC-FAILURE | TR-04, IT-01 | Verify one 503 on page two, no automatic retry, unchanged checkpoint and successful restart without duplicates. |
| AC-CATALOG | TR-01–04, IT-02 | Load A3 with multiple pages per operation. Fail inventory page two on a later refresh. Compare the stored snapshot before and after failure. |
| AC-PRIVACY | TR-05 | Verify each rejection below and check that diagnostics omit fictional secrets and personal data. |

Start each rejection case with a valid request and change one condition.
Use a fresh scenario for each independent case.

| Change | Expected code |
| --- | --- |
| Replace the origin or change GET to POST | `UNEXPECTED_REQUEST` |
| Remove the bearer credential | `INVALID_CREDENTIAL` |
| Omit one window bound or supply a reversed window | `INVALID_QUERY` |
| Add a window parameter to a continuation | `INVALID_QUERY` |
| Send an Orders cursor to inventory | `INVALID_CURSOR` |
| Reuse a consumed cursor | `INVALID_CURSOR` |

## Reference Implementations

- [Order intake](2026-12-20-order-intake.md) defines the existing checkpoint and archive rules.
- [Provider requests](../apps/backend/src/orders/squarespace-pages.ts) define headers and cursor handling.
- [Order adapter](../apps/backend/src/orders/squarespace.ts) selects full and incremental requests.
- [Catalog adapter](../apps/backend/src/orders/catalog.ts) requests three resources concurrently.
- [Page reader](../tools/product/fixtures/squarespace/pages.mjs) supplies independent copies of the example responses.
