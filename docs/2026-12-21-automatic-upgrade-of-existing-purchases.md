# B3 · Automatic upgrade of existing purchases

**Implemented · 8 points · Depends on [B2](2026-12-21-checkout-labels-and-delivery-decisions.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
B3 contributes to package AC-03, AC-06 and AC-07.

## Context & Problem

A Kitchen User opens Lodya with a database that already contains purchases and saved Service Schedules.
The kitchen needs the same contact and delivery decisions for old and new purchases.
A repeat fetch preserves the first saved Order.
Before the upgrade, Order 201 could still show two blank dates after a successful fetch.
The archive already contains the buyer's Monday and Thursday choices.

An incorrect match could attach a recipient to another person's saved deliveries.
The [original sample](2026-12-21-squarespace-order-fidelity.md#historical-records-and-cutover) includes repeated products and Workbook dates without purchase times.
B3 uses different evidence for each origin.

### Glossary

- The **archive** holds the original Squarespace response pages in SQLite.
- A **Source Row** identifies a local Order Line for its entire lifetime.
- A **provider line ID** identifies a purchased line within a Squarespace Order.
- A **match** connects one saved Order and all its lines to one archived purchase.
- An **unresolved Order** lacks evidence for a unique match.
- A **delivery conflict** means that the buyer supplied contradictory answers on a known line.

### Upgrade flow

1. The Kitchen User starts Lodya with the existing database.
2. Backend opens SQLite and reads the archive before it serves purchases.
3. Core checks each match and applies the contact and delivery rules.
4. Backend saves the results together and reports unresolved Orders locally.
5. The Kitchen User opens Orders and sees corrected fields on matched purchases.
6. The Kitchen User opens Weekly schedule and finds the same Customer, dates and skips.

The upgrade runs offline without a recovery command.
[B4](2026-12-21-order-ledger-search-and-dependent-reports.md) uses these roles and [stored aliases](../apps/backend/src/sqlite/order-aliases.ts) for review and search.

## Goals

- Existing purchases show the same corrected dates as fresh imports of the same evidence.
- The kitchen keeps every saved delivery and manual receipt.
- An ambiguous match leaves the complete purchase intact for review.
- A restart after interruption completes the upgrade without duplicate purchases.

## Requirements

### Core

- CO-01. Decide the match for the whole Order under the origin rules below.
  Require a one-to-one match for all lines.
- CO-02. Apply [B1](2026-12-21-purchaser-shipping-contact-and-line-recipient.md) and [B2](2026-12-21-checkout-labels-and-delivery-decisions.md) through the same decisions as ordinary intake.
  Distinguish unresolved Orders from delivery conflicts.
- CO-03. Preserve the identities and saved decisions in the preservation rules below.

### Backend

- BE-01. Run the upgrade before the first application read or import on an existing database.
  Use only local evidence and the configured kitchen time zone.
- BE-02. Map archived purchases through the production adapter.
  Keep each purchase within a single archived version.
- BE-03. Report outcomes under the diagnostic contract below.

### SQLite adapter

- DB-01. Persist purchase facts for matched Orders and new purchases.
  Enforce provider identity and local references.
- DB-02. Apply the historical changes and their completion marker atomically.
  Preserve the prior purchase data on failure.
- DB-03. Keep completed matches stable across repeated startup, ordinary sync and full fetch.

## Proposed Architecture

```text
Kitchen User --> Browser --> Backend <--> SQLite
                                |
                                +--> Squarespace adapter
                                |
                                +--> Core
```

Backend coordinates startup and passes local response pages to the Squarespace adapter.
Core decides which saved lines those purchases describe.
The SQLite adapter stores the accepted facts through one upgrade transaction.
The browser reads the existing ledger after startup.
The normal network sync follows startup independently.

## Key Interactions

```text
Kitchen User       Backend            SQLite              Core
     | start          |                  |                  |
     |--------------->| migrate schema   |                  |
     |                |----------------->|                  |
     |                | begin upgrade    |                  |
     |                |----------------->|                  |
     |                |<-----------------| rows and archive |
     |                | mapped candidates and saved lines   |
     |                |------------------------------------>|
     |                |<------------------------------------|
     |                | matches and unresolved reasons      |
     |                | save facts, reasons and completion  |
     |                |----------------->|                  |
     |                |<-----------------| commit           |
     | open Orders    |                  |                  |
     |--------------->| read ledger      |                  |
     |                |----------------->|                  |
     |<---------------|<-----------------|                  |
```

A completed database skips the historical pass.
Only new evidence can trigger a check for a missing Workbook link.
An empty database needs only the current schema and normal intake.

## Data Model

Before [migration 11](../apps/backend/src/sqlite/migrations.ts), SQLite stored order numbers, origins and Source Rows.
Squarespace purchases also had a provider Order ID and response reference.
Workbook purchases lacked those references.
Neither origin stored provider line IDs.

The current schema stores the following facts.

| Owner | Durable facts |
| --- | --- |
| Order | Purchaser, optional shipping contact and original local origin |
| Matched store purchase | Unique provider Order ID, checkout account ID if supplied, payment and fulfillment states, response and result position |
| Order Line | Optional recipient, including phone and email, and the [delivery evidence](2026-12-21-checkout-labels-and-delivery-decisions.md#backend-to-core-and-the-append-port) |
| Matched store line | Provider line, product and variant IDs, original line position and local Source Row |
| Unresolved Order | Fixed reason and local reference |
| Upgrade | Completed data version and the kitchen time zone used for historical decisions |

Each provider Order ID belongs to at most one local Order.
Each pair of provider Order ID and provider line ID belongs to exactly one matched Source Row.
Keep existing Squarespace references authoritative.
A verified Workbook link uses the same references and keeps its original Workbook origin.
Keep the raw response exclusively in the archive.

Use existing columns for facts they already represent.
Treat ledger summaries, selected dates and combined notes as projections from the accepted purchase.
No second editable contact or delivery record exists.
The ledger and reports must read their saved values without reopening raw responses.

## APIs / Interfaces

### Local startup and imports

Use the same upgrade boundary for application startup and the manual and Squarespace import commands.
A schema-only caller cannot mark historical work complete.
Use the normal [kitchen configuration](../README.md#order-intake) for the calendar.
The upgrade needs no API key, catalog or Workbook file.
Keep the existing HTTP representations, receipt format and sync checkpoint contract.

Core receives the local identity, purchase facts, ordered Source Rows and eligible mapped purchases.
Core returns either one complete match or one unresolved reason per candidate Order.
A match identifies the archive positions and every local-to-provider line pair.
Backend persists new purchases with the same facts in their ordinary append transaction.

### Diagnostics

Report counts of matched Orders and lines by origin, preserved manual receipts and unresolved Orders by reason.
Count delivery conflicts separately.
Only emit the upgrade summary after commit.
Write the summary to standard error on startup and in the import commands.
Preserve the command's existing standard output.
Keep names, emails, addresses, identifiers, credentials, free text and raw responses out of diagnostics.

| Outcome | Fixed reason |
| --- | --- |
| No live candidate for a Workbook Order | `MISSING_SOURCE` |
| A required source cannot be read or mapped | `INVALID_SOURCE` |
| Provider identity, time, email or ownership checks fail | `IDENTITY_MISMATCH` |
| Several eligible archive versions disagree | `AMBIGUOUS_VERSION` |
| Line count, position or purchased facts fail validation | `LINE_MISMATCH` |
| More than one line pairing remains possible | `AMBIGUOUS_LINE` |
| Storage or integrity failure aborts startup | `ORDER_UPGRADE_FAILED` |

Apply the checks in the order above and keep one reason per unresolved Order.
An unreadable unrelated page supplies no candidate.
A malformed page that a saved Order directly references gives `INVALID_SOURCE`.
A referenced page with no unique live record for the saved identity gives `IDENTITY_MISMATCH`.

## Behavior & Domain Rules

### Selecting an archived purchase

Exclude test purchases.
Compare order numbers under the existing intake normalization.
Match product lines on exact SKU, product name and positive whole quantity.
Use the provider IDs on the archived purchase even if the current catalog reuses a SKU.

**Squarespace origin**

Use only the saved response reference.
Require exactly one live record for the stored provider ID and order number on that page.
Require the original purchase instant.
The original writer assigned consecutive Source Rows in response order.
Check the first Source Row, contiguity, line count and every purchased line in that order.
This proves the original positions even when two lines have identical product details.
A later response cannot replace a missing original or reorder its local lines.

**Workbook origin**

Require one provider Order ID for the exact order number across eligible archive pages.
Require the same nonempty checkout email after trimming outer whitespace.
For a midnight UTC Workbook date, compare its written calendar date with the kitchen date of purchase.
For a Workbook timestamp with a time of day, require the same instant.
Names and phone numbers cannot establish or veto a match.

Compare creation time, purchaser, shipping contact, account, payment and fulfillment across versions.
Compare product IDs, variant IDs, purchased facts, contacts and delivery answers per provider line ID.
Require agreement on all these fields and the complete set of provider line IDs.
Ignore paging data, unrelated provider metadata and changes in line order when comparing versions by provider line ID.
If versions agree, select the earliest response ID and then the earliest result position.
If they disagree, keep the Order unresolved.
Require one unique pairing by purchased facts across the whole Order.
Workbook row order alone cannot disambiguate identical products.
Never use a corrected delivery date to prove the identity of the line that needs correction.

**Manual origin**

Keep each manual receipt in its own namespace.
Use only its existing receipt fields for contact roles and destination.
Preserve every entered date, note and line position.
Supply no provider reference, payment state or fulfillment state.

### Preservation and replay

Keep order numbers, origins, creation values, Source Rows, quantities, products and SKUs unchanged.
Preserve Workbook-only fields including entered due dates.
Preserve Customers, Schedule Lines, revisions, skips and Meal Plan Days through the [calendar upgrade](2026-12-22-persistent-weekly-schedule.md).
Leave the archive, catalog, sync checkpoint, Recipes and imported planning data intact.

A matched purchase receives the new projections even when an older summary differs.
A delivery conflict follows B2 on its own line.
An unresolved Order retains all original ledger values and receives no partial links.
The upgrade never adds a purchase found only in the archive.
Ordinary intake continues to append missing purchases.

A Workbook purchase can arrive before its first archived response.
When normal intake later finds an unlinked Workbook Order with missing evidence, apply the same matching rules.
Keep the existing purchase count and local identities.
Backend checks missing links before advancing a successful sync checkpoint.
The next startup checks for missing links if sync stopped after archiving a page.
The browser refreshes dependent views when sync reports existing or added purchases.
A verified link is final.
A later refund, cancellation or changed answer stays in the archive.
Ordinary sync never overwrites a completed match or guesses an ambiguous one.

### Failure and restart

Run schema changes under the [migration rules](agent/migrations.md).
Keep business decisions in Core.
A completed schema migration alone does not establish a successful data upgrade.
Recheck the completion marker under the write transaction before changing purchases.
Commit the complete set of matches, unresolved reasons and completion marker together.
On write or integrity failure, roll back that transaction and close the database.
Serve no partially upgraded data.
The next ordinary startup resumes from the last committed state.
A later time zone change does not recalculate completed purchases.

## Acceptance Criteria

| ID | Requirements | Verification |
| --- | --- | --- |
| AC-START | BE-01–03, DB-02–03 | Start offline through the application and each import command with old SQLite files and verify one successful upgrade before ordinary work. |
| AC-SOURCE | CO-01–02, BE-02 | Replay the original page for 201 beside a reordered response and verify repeated products, provider IDs and independent weekdays by Source Row. |
| AC-WORKBOOK | CO-01, BE-01–02 | Cover midnight UTC, local date rollover, exact instants, different emails, reordered distinct lines and indistinguishable products. |
| AC-VERSIONS | CO-01, BE-02–03 | Exercise every unresolved reason with separate fixtures, including duplicate provider ownership, conflicting versions and a malformed referenced page. |
| AC-CONTACT | CO-02, DB-01 | Compare 202, 302 and 403 with fresh intake for conflicts, one-day dates, all contact roles and address sources after restart. |
| AC-PRESERVE | CO-03, DB-01–03 | Compare complete manual receipts, confirmed Customers, schedules, skips, revisions, dated demand and unrelated tables before and after upgrade. |
| AC-ATOMIC | BE-01, BE-03, DB-02 | Inject a write failure after one match and verify rollback, safe diagnostics, closed resources and successful restart. |
| AC-SYNC | CO-01–03, DB-01–03 | Test empty startup, Workbook Seed, a later first archive with a browser refresh, repeated startup, full and incremental sync, changed pages and an interrupted append. |
| AC-PRIVATE | CO-01–03, BE-01–03, DB-01–03 | On a disposable copy, account for all 2,262 Orders and 5,302 lines using the expected partition below. |
| AC-SUITE | BE-01–03, DB-01–03 | Run migration tests from each retained version, foreign key checks, Chromium, private Workbook checks and `npm run check`. |

Use the New York kitchen time zone for the original sample.
Expect 2,012 linked Squarespace Orders with 4,680 lines.
Expect 249 uniquely matched Workbook Orders with 620 lines.
One Workbook Order with two indistinguishable lines must remain unresolved.
Compare each matched identity and field against the selected source.
Report private results as aggregates and account for additional purchases separately.
Keep private files outside Git and remove disposable copies after verification.

## Reference Implementations

- [Database open](../apps/backend/src/sqlite/open-database.ts) owns connection setup and cleanup.
- [Schema migrations](../apps/backend/src/sqlite/migrations.ts) own versioned changes.
- [Workbook mapping](../apps/backend/src/workbook/order-sheet.ts) preserves sheet dates and Source Rows.
- [Squarespace mapping](../apps/backend/src/orders/squarespace-order.ts) interprets a purchase.
- [Core intake](../packages/core/src/order-intake.ts) validates purchase identity and selects the summary.
- [Core matching](../packages/core/src/purchase-match.ts) checks identity and pairs lines.
- [Archive reader](../apps/backend/src/orders/archived-purchases.ts) groups mapped candidates.
- [Upgrade](../apps/backend/src/sqlite/purchase-upgrade.ts) owns the transaction and summary.
- [Purchase writer](../apps/backend/src/sqlite/purchase-writer.ts) saves accepted facts for both paths.
- [Upgrade tests](../tools/product/tests/integration/order-upgrade.test.mts) exercise rollback and replay.
- [SQLite intake](../apps/backend/src/sqlite/order-intake.ts) assigns Source Rows on first insert.
- [Store replay](../tools/product/tests/fixtures/store-replay.test.mjs) checks saved records across restart.
