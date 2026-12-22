# B4 · Order Ledger, search and dependent reports

**Implemented · 5 points · Depends on [B3](2026-12-21-automatic-upgrade-of-existing-purchases.md)**

This is the last TDD in the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
B4 contributes to package AC-04, AC-05 and AC-06.

## Context & Problem

In the [offline demo](../README.md#offline-kitchen-demo), Indigo Moss paid for Order 403.
Glen Bay appears on the shipping address.
Nova Fern and Vale Birch each have a different delivery address.
Only Vale supplied a recipient phone.
An Order summary alone would show Nova on both lines.
The kitchen needs to see who receives each line and which person to call.

[B3](2026-12-21-automatic-upgrade-of-existing-purchases.md) stores those contacts separately.
Healthy Meals and Free Tastings need the same contact decision as Orders.
Weekly schedule needs the same names without rereading private pages.
The import warning for Order 202 identifies a conflict but omits the competing answers.

### Glossary

- The **purchaser** supplies the billing details and checkout email.
- The **shipping contact** appears on the shipping address.
- The **recipient** supplies the custom contact details on one Order Line.
- The **destination** is the delivery address that Core selects for that line.
- An **alias** is an additional person name that helps the kitchen find an Order.
- The **Source Row** is the permanent local identifier for an Order Line.
- The **Customer** is the person the kitchen confirms on a Service Schedule.

### Kitchen workflow

1. The Kitchen User searches Orders for the purchaser or a recipient.
2. The Kitchen User opens one line and compares its contacts and delivery instructions.
3. If answers conflict, the Kitchen User checks the labeled answers with the purchaser.
4. The Kitchen User finds the purchase in Weekly schedule and confirms the Customer.
5. The Kitchen User checks the same line in Healthy Meals or Free Tastings when it qualifies.

## Goals

- A Kitchen User can find both lines of Order 403 by any of its four names.
- Each phone and email clearly belongs to one person.
- The kitchen can tell a missing address from a disputed address.
- A Kitchen User can compare conflicting answers after restart without opening a database.
- Looking up a purchase leaves saved deliveries unchanged.

## Requirements

### Core

- CO-01. Give Orders and both reports the same contact and destination decisions for each line.
- CO-02. Define one set of names per Order for Orders and Weekly schedule.
  Keep Customer confirmation separate from name matching.
- CO-03. Preserve report eligibility, sorting, quantities and planning dates.
- CO-04. Define and validate the read contracts below.

### Backend and SQLite

- BE-01. Map names and disputed contact answers through the production Squarespace adapter.
  Apply the same mapping to existing and new purchases.
- DB-01. Keep the extra facts available after restart and after an interrupted import.
  Serve ordinary reads entirely from normalized records.
- DB-02. Keep schedule search bounded and preserve exact lookup by Source Row.
  Keep dated demand independent of the search and the current page.

### Frontend

- FE-01. Give each Order Line an accessible, read-only view of its contacts and instructions.
- FE-02. Support the same name search on Orders and Weekly schedule.
  Show the exact Order number and line for each result.
- FE-03. Identify the affected field wherever a disputed value would appear.
  Let the Kitchen User inspect its evidence in Orders.
- FE-04. Refresh open views on sync and week changes under the existing application rules.
  Prevent stale replies from restoring an earlier selection.

## Proposed Architecture

```text
Kitchen User --> Browser --> Backend <--> SQLite
                                |
                                +--> Core
                                |
                                +--> Squarespace
```

Backend imports the provider answers once.
Core owns the read contracts, contact selection and report rules.
SQLite supplies the purchase and its names.
The browser keeps the search text and requests one matching page from Backend. SQLite narrows purchases by that search or the report's date and SKU criteria. Core owns report eligibility and ordering.
Orders and Weekly schedule use [stored aliases](../apps/backend/src/sqlite/order-aliases.ts) and the same [Core name rules](../packages/core/src/order-review.ts).
Neither reads raw pages during search.

## Key Interactions

```text
Kitchen User       Browser           Backend           Core          SQLite
     | open Orders    |                 |                |              |
     |--------------->| read ledger     |                |              |
     |                |---------------->| query          |              |
     |                |                 |--------------->| read via Port|
     |                |                 |                |------------->|
     |                |                 |                |<-------------|
     |                |<----------------|<---------------|              |
     | search by name |                 |                |              |
     |--------------->| request page    |                |              |
     |                |---------------->| query          |              |
     |                |                 |--------------->| match names  |
     |                |                 |                |------------->|
     |                |<----------------|<---------------|<-------------|
     |<---------------| matching lines  |                |              |
     | open one line  |                 |                |              |
     |--------------->|                 |                |              |
     |<---------------| roles, destination and evidence  |              |
```

Weekly schedule continues to send its search to Backend.
The reports continue to request the selected planning week.

## Data Model

[Order records](../packages/core/src/order.ts) share the purchase and line fields used by both intake adapters.
The Workbook Seed writes an Order snapshot without generating contacts or display fields.
SQLite attaches each line's recipient facts to that same line. Core projects the read-only Order from those records.

The [purchase schema](../apps/backend/src/sqlite/migrations.ts) already stores roles and provider references.
It also stores weekday and tasting answers, disputed addresses and unresolved purchase reasons.
The B1 mapper leaves a disputed name, phone or email empty.
The import and startup upgrade retain those competing answers as line evidence.

Add durable aliases by store Order number and provider Order ID.
Keep sufficient source order to reproduce the same list after restart.
Preserve disputed recipient names, phones and emails against the matched Source Row.
Keep only the original matched version as evidence for these fields.
Reuse B3 for all other contact and delivery facts.

Populate missing evidence once from the local archive before serving an upgraded database.
Commit that work and its completion marker together.
Keep new aliases current as pages arrive, including pages that add zero purchases.
A failed write must leave the affected work eligible for the next startup or sync.
Preserve B3 matches, unresolved reasons, manual receipts and schedule revisions.

## APIs / Interfaces

Update the existing [ledger](2026-09-28-workbook-order-ledger.md),
[Healthy Meals](2026-09-28-healthy-meals.md) and [Free Tastings](2026-09-28-free-tastings.md) contracts together.
Keep the existing routes and planning week inputs.
The ledger reads a zero-based page, search string and optional selected Source Row in the URI-encoded JSON header `x-lodya-orders`. Without a header it opens the first page.
Return `orders`, `page` and `total` with up to 50 whole purchases. Clamp to the last available page and follow a selected line that still matches.
A new search supersedes pending reads. Never display an earlier result as a match for different search text.
Core owns the following response fields.

| View | Information for the browser |
| --- | --- |
| Orders | Existing ledger values, searchable names, purchaser, shipping contact, payment and fulfillment states, unresolved reason |
| Each Order Line | Source Row, recipient, destination and source, review fields and labeled answers |
| Each report row | Order number, Source Row, contact with role, destination with source, review fields and existing report facts |
| Weekly schedule | Existing name choices, search results, entitlement and confirmed Customer |

Use explicit absence for missing roles and values.
A review field identifies the dispute even when its selected value is empty.
Only Orders exposes competing answers.
Keep raw pages, credentials, provider identifiers and unrelated form fields out of all responses.
Reject extra fields, unknown sources and inconsistent review states with `INVALID_RESPONSE`.
Use the existing storage failure path for malformed stored facts.
Keep diagnostics free of contact values and answer text.

## Behavior & Domain Rules

### Contact and delivery details

Keep one row per Source Row in ledger order.
Show the Order number, product, quantity, line contact, destination source and review status together.
Make the remaining ledger values and labeled details available by keyboard on that row.
Render customer text literally.
Show the purchaser's checkout email separately from the recipient's email.
Show payment and fulfillment as separate observations at purchase import.

For a verified or manual purchase, select the named recipient on this line first.
Otherwise select the named shipping contact, then the named purchaser.
Show the selected role and only that person's phone.
If nobody has a name, leave the contact empty.
Keep partial contacts visible under their own roles in the details.
A disputed recipient name leaves the line contact under review.
Never use another recipient's details or the Order summary to fill a gap.

Use the saved [B2 decisions](2026-12-21-checkout-labels-and-delivery-decisions.md#behavior--domain-rules).
Distinguish line, shipping, missing and review for the destination.
Show the original custom, shipping and billing addresses under their own roles.
For each dispute, show the field, checkout or line source, original label and competing answers.
For Order 202, show checkout Monday and line Thursday on the first line.
Leave its weekday and date empty.
Show Monday and 2026-02-16 on the second line.
A review remains visible across reloads even when the next sync returns no warnings.
Review is read-only and leaves eligibility and schedules unchanged.

For unresolved Orders, show the saved ledger values with the B3 reason in plain language.
Identify the contact as recorded on the original Order.
Preserve Workbook report values where the provider link is unresolved.
Do not attribute those values to a verified provider role.

### Finding a purchase

Match an Order number or any of its person names by case-insensitive substring.
Trim outer whitespace and collapse internal whitespace before comparison.
Keep the first spelling of each distinct name.
Include the summary, purchaser, shipping contact, all line recipients and aliases.
Return every line of a matching Order once, even when several names match.
Search across the full ledger before paging. Keep all lines of each purchase together.
Start a new search on the first page and follow an open line across refreshes.
Keep the existing schedule filters, exact-match ranking and confirmed Customer search.

Recognize structured person names and explicit name answers in checkout and line fields.
Cover full names, first, middle and last names, `Recipient Name`, `姓名`, `名字` and `姓名 Name`.
Exclude product titles, notes, addresses and test purchases from person names.
A later version of the same provider purchase can add an alias.
It cannot replace a purchased contact or delivery decision.
A Workbook Order without a link can use aliases only for one undisputed provider identity.
A second identity removes that association.
An alias establishes no line pairing.
Manual receipts use only their own names.

Keep the [schedule confirmation rules](2026-12-22-persistent-weekly-schedule.md).
Two Orders with the same name retain different identities.
Opening a search result never changes the confirmed Customer.

### Reports and refresh

Healthy Meals uses the catalog SKU filter and the inclusive purchase window.
Keep blank delivery dates first, then sort by date and Source Row.
Free Tastings uses the configured free SKU and the inclusive delivery window.
Sort by delivery date and Source Row.
A disputed tasting date cannot qualify a line.
Keep the one-day tasting date visible in Orders.
Preserve notes, due dates, quantities and the existing behavior when the catalog is missing.

Refresh the results under the [sync rules](2026-12-20-order-intake.md#requirements).
Load each report on demand and clear the old week when the planning dates change.
Retain the current search and identify the open line by Source Row.
Keep the last successful view visible with a clear failure message if refresh fails.

## Acceptance Criteria

| ID | Requirements | Verification |
| --- | --- | --- |
| AC-ROLES | CO-01, FE-01 | Inspect both lines of 403, the gift card in 303, a manual receipt and an unnamed line beside a named recipient. |
| AC-REVIEW | CO-01, BE-01, FE-01, FE-03 | Compare 201 and 202 after restart and test contradictory tasting dates, addresses, names, phones and emails. |
| AC-SEARCH | CO-02, BE-01, DB-02, FE-02 | Compare old and new searches before removing the parser, including 403, multilingual aliases, later names, duplicate names and all exclusions. |
| AC-IDENTITY | CO-02, DB-01–02 | Test two provider IDs, an ambiguous Workbook pairing, manual isolation, a last-page result and unchanged dated demand after paging. |
| AC-REPORTS | CO-01, CO-03, FE-03–04 | Verify 201–203 and 301–303 across both week boundaries, an unavailable catalog, and refunded purchases 502 and 503. |
| AC-API | CO-04, BE-01 | Round-trip all four views and reject malformed records, extra fields and leaked provider data. |
| AC-RESTART | BE-01, DB-01, FE-04 | Interrupt the upgrade, restart, sync with zero additions and hold a real earlier reply across a later refresh. |
| AC-READS | DB-01–02 | Deny access to raw pages after initialization and exercise all four reads, exact lookup and schedule confirmation. |
| AC-PRIVATE | CO-01–03, DB-01–02 | Compare names, line identities, report membership and schedules on a disposable copy of the original sample. |
| AC-SUITE | CO-04, FE-01–04 | Run the offline demo in Chromium, keyboard checks, private Workbook checks and `npm run check`. |

For AC-PRIVATE, account for the [B3 partition](2026-12-21-automatic-upgrade-of-existing-purchases.md#acceptance-criteria).
Report only aggregate differences and remove the disposable copy.
For AC-SUITE, preserve the [Workbook checks](WORKBOOK_PARITY.md) for original values.
Test the new role and destination fields separately from the original Workbook columns.

## Reference Implementations

- [Purchase writer](../apps/backend/src/sqlite/purchase-writer.ts) persists normalized facts.
- [Squarespace mapper](../apps/backend/src/orders/squarespace-order.ts) reads labeled answers.
- [Schedule reads](../apps/backend/src/sqlite/schedule-reads.ts) bound search and exact lookup.
- [Discovery tests](../tools/product/tests/integration/discovery.test.mts) exercise name isolation.
- [Order Ledger](../packages/core/src/order-ledger.ts) validates ledger responses.
- [Healthy Meals](../packages/core/src/healthy-meals.ts) selects purchases by creation date.
- [Free Tastings](../packages/core/src/free-tastings.ts) selects purchases by delivery date.
- [Ledger browser tests](../tools/product/tests/browser/order-ledger.spec.ts) cover sync and refresh.
