# Order intake

## Context & Problem

The Kitchen User needs to record new purchases after the one-time Workbook Seed.
The Workbook Seed supplies a fixed list of purchases.
A manual Order represents an in-person purchase.
A response represents the complete body of a successful Squarespace Orders request.

1. Lodya starts a sync on application load. The Kitchen User can also import a manual Order.
2. Backend stores each response before it maps purchases from Squarespace.
3. Core validates the same Order fields for either source.
4. SQLite appends new purchases and preserves existing purchases.
5. The application shows sync progress and refreshes affected views.

## Goals

- The Kitchen User can repeat an import without increasing quantities for existing purchases.
- The Kitchen User can record an in-person purchase offline.
- The operator can inspect fields that the kitchen does not use.

## Requirements

### Backend

- BE-01. Backend reads all pages on the first sync and every full command-line import.
  Later browser loads request the modification window since the last complete sync.
  A five-minute overlap protects boundary timestamps and a cursor continues the same window.
- BE-02. Backend maps purchased items and delivery fields using the kitchen's form labels.
- BE-03. Backend accepts manual purchases without vendor credentials or vendor fields.
- BE-04. Backend reports counts and positions of failures without printing private values.
- BE-05. Backend checks every returned purchase, including pages already in the archive.
  Only a completed fetch without rejected purchases advances the SQLite checkpoint.
  Use the start time so changes during pagination remain eligible on the next load.
- BE-06. Backend shares one running fetch across concurrent requests in the same runtime.
- BE-07. Backend queues each page write and keeps network waits outside the Write Queue.

### Frontend

- FE-01. Every application load starts one background sync regardless of the initial section.
  Section changes preserve shared progress until both orders and [catalog](2026-10-14-inline-settings-integration.md) finish. They never start a sync.
- FE-02. The application shows counts, warnings and failures and allows one retry at a time.
- FE-03. Orders reads the ledger on demand and preserves visible rows if a refresh fails.
- FE-04. The fetch report's `changed` flag invalidates Orders, Weekly schedule, Healthy Meals and Free Tastings when purchases, available names or Workbook matches change.
  Count committed changes on interrupted fetches. Unchanged overlaps, archived metadata and checkpoint advances alone leave those views intact.
  A lost response also requires a refresh because the import can have committed.

### Core

- CO-01. Core requires an Order number, creation time and at least one valid Order Line.
- CO-02. Core gives manual receipts a separate identity from Squarespace Order numbers.
- CO-03. Core owns the fetch request and report codecs.

### SQLite

- DB-01. SQLite retains each distinct response, including unknown fields and test purchases.
- DB-02. SQLite appends one Order and all its Order Lines in one transaction.
- DB-03. SQLite keeps the first purchase for each identity across restarts and overlapping pages.

## Proposed Architecture

```text
Squarespace -> Backend adapter ---> Core Order intake ---> SQLite adapter
                    |                      ^                    |
                    +-- response archive   |                    v
Manual input -> Backend adapter -----------+              Order Ledger
```

Core owns the Order and the append Port.
Backend owns credentials, vendor requests, input formats and SQLite.

## Key Interactions

```text
Operator        Backend          Squarespace         SQLite          Core
   | fetch         |                  |                 |              |
   |-------------->| list orders      |                 |              |
   |               |----------------->|                 |              |
   |               |<-----------------|                 |              |
   |               | save response                      |              |
   |               |----------------------------------->|              |
   |               | submit each live Order                            |
   |               |-------------------------------------------------->|
   |               |                                    |<-------------|
   |<--------------| report                             |              |
```

## Data Model

The existing Order Ledger stores the kitchen fields of each purchase.
New rows record the source and link Squarespace purchases to the response that supplied them.
The archive stores the original response text separately from canonical Orders.
Squarespace regenerates pagination cursors on each fetch.
SQLite compares JSON pages without `pagination.nextPageCursor` and `pagination.nextPageUrl`.
It retains the first complete response for each distinct page, including its original cursor and URL.
Backend follows pagination from the current request. Invalid JSON is compared as raw text.
New Order Lines take successive ledger positions after existing Workbook rows.

## APIs / Interfaces

The app starts a sync at startup or on retry. The operator can also run a full import command.
The browser sends an empty JSON object to each of `POST /api/orders/fetch` and `POST /api/catalog/sync` concurrently.
Backend returns counts and diagnostics, including any interruption after a partial import.
Backend keeps vendor credentials and raw responses private.
The existing Order Ledger query exposes only the kitchen fields.
The Squarespace adapter follows the [Orders API](https://developers.squarespace.com/commerce-apis/orders).
The manual adapter reads one JSON file with a stable receipt number and nested Order Lines.
The Kitchen User provides a first name and UTC timestamp.
The adapter accepts optional contact and delivery details.
The adapters preserve separate [contact roles](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#data-model).
Core selects the [summary](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#summary-for-new-purchases) from one contact before append.
Each Order Line retains its own custom name, address and combined notes.
Core resolves [delivery instructions](2026-12-21-checkout-labels-and-delivery-decisions.md#behavior--domain-rules) per line.
Backend reports disputed fields on the first import and keeps the original answers in the archive.
Only a weekday alone selects a day in the week after the local purchase date.
The adapter preserves the postpartum N/A option and dated weekday choices as text.
For these options it leaves the Healthy Meals delivery date empty.

The adapter accepts ISO dates, US numeric dates and English month names or abbreviations.
A yearless date requires a matching weekday and cannot precede the local purchase date.
It uses the purchase year, with January following December in the next year.
The checkout option `Saturday November 9, 20204` has a known year typo.
For local purchase dates from 2024-10-31 through 2024-11-09, the adapter maps it to 2024-11-09.
The import report warns about each such correction on a new purchase.
The adapter rejects other malformed dates.

## Behavior & Domain Rules

One database represents one store.
The Squarespace Order number also identifies a purchase in the Workbook.
The [automatic upgrade](2026-12-21-automatic-upgrade-of-existing-purchases.md) can link a Workbook Order when its first archive arrives.
A changed response preserves the fields and quantities of a completed match.
Only live purchases enter the Order Ledger.
Manual receipts use the prefix `manual:` in the ledger.
Both ordinary intake paths require a product name, SKU and positive whole quantity on each line.
[Historical initialization](2026-12-22-historical-schedules.md) can record a confirmed in-person purchase before receipt details are known.
An invalid purchase leaves other valid purchases available.
A failed fetch preserves completed imports and reports failure.
The Kitchen User can run the same command again.

## Acceptance Criteria

- AC-BE-01. Fetch tests verify BE-01 and BE-04 with pagination and HTTP failures.
- AC-BE-02. Mapping tests verify BE-02 and BE-03 with multiple lines and optional fields.
- AC-BE-05. Repeated fetch tests verify BE-05 after a partial import and an interrupted request.
- AC-BE-06. Runtime tests verify BE-06 and BE-07 with concurrent requests and queued writes.
- AC-FE-01. Browser tests verify FE-01 through FE-04 with repeat, failure and refresh cases.
- AC-CO-03. Codec tests verify CO-03 with malformed requests and reports.
- AC-CO-01. Core tests verify CO-01 and CO-02 with overlapping receipt numbers and invalid lines.
- AC-DB-01. SQLite tests verify DB-01 through DB-03 with repeats, rollback and restart.

## Reference Implementations

- Order Ledger query in `packages/core/src/order-ledger.ts`
- Workbook writes in `apps/backend/src/sqlite/recipe-seed-store.ts`
