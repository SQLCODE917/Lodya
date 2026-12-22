# B1 · Purchaser, shipping contact and line recipient

**Draft for review · 5 points · Depends on [A5](2026-12-21-production-intake-integration-and-browser-tests.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
B1 contributes to package AC-04 and AC-06.

## Context & Problem

A Kitchen User needs to know whose phone number appears beside a name on a gift purchase.
Open the [offline demo](../README.md#offline-kitchen-demo) and inspect Order 403.
Indigo Moss bought meals for Nova Fern and Vale Birch.
Glen Bay appears on the shipping address.
Only Vale supplied a recipient phone.
The [current mapper](../apps/backend/src/orders/squarespace-order.ts) pairs Nova's name with Vale's phone.

B1 will keep those people separate when Lodya accepts a purchase.
The current Order Ledger has one pair of name and phone fields per Order.
B1 will correct that pair for new purchases.
B3 will upgrade stored purchases.
B4 will show all contact roles together.

### Glossary

- The **purchaser** supplies the billing details and checkout email.
- The **shipping contact** appears on the shipping address.
- The **recipient** supplies details for one Order Line.
- The **Customer** is the local person the Kitchen User confirms on a Service Schedule.
- The **summary** is the name and phone that the current ledger shows for the Order.
- A **provider ID** identifies a Squarespace record within the store.
- The **local line ID** is the Source Row that a Service Schedule references.

### Planned flow

1. The Kitchen User opens Lodya or imports an in-person receipt.
2. Backend reads the purchase and the contact fields on each line.
3. Core validates the Order and selects one contact for the summary.
4. Backend appends the new purchase through the existing SQLite transaction.
5. The Kitchen User checks the summary and the recipient on each line.
6. The Kitchen User selects a line in Weekly schedule and confirms the Customer separately.

## Goals

- The Kitchen User never sees Vale's phone beside Nova's name on a new Order 403.
- The Kitchen User can still schedule either line after a repeat import.
- Two people with the same name can keep separate purchases and schedules.
- A contributor can trace each recipient field to one purchased line.

## Requirements

### Core

- CO-01. Define one incoming Order for both adapters.
  Keep the purchaser and shipping contact on the Order.
  Keep each recipient on its own Order Line.
- CO-02. Preserve the supplied identities and line order through the append Port.
  Reject a duplicate provider line ID within a purchase before writing any lines.
- CO-03. Select the summary from one contact using the rule below.
  Leave that contact's missing phone empty.
- CO-04. Keep the confirmed Customer independent of contact names and provider IDs.
  Preserve the existing entitlement and scheduling rules.

### Squarespace adapter

- SQ-01. Read the source fields in the mapping table at their original locations.
  Preserve each purchase's payment and fulfillment states independently.
- SQ-02. Archive the response before mapping.
  Retain the current test Order exclusion and safe diagnostics for rejected purchases.
- SQ-03. Recognize both recipient email labels.
  Preserve checkout email independently of any recipient email.

### Manual adapter

- MA-01. Accept the [existing receipt format](2026-12-20-order-intake.md#apis--interfaces).
  Map only the facts on the receipt.
  Keep the manual namespace and reject unknown fields.

### SQLite adapter

- DB-01. Append the summary and the current ledger fields in one transaction.
  Preserve local IDs and saved schedules when a purchase already exists.
  Keep the current schema and Workbook Seed path.

## Proposed Architecture

```text
Squarespace adapter --+
                      +--> Core Order intake --> SQLite adapter --> SQLite
Manual adapter -------+                                  |
                                                         +--> Order Ledger
```

Backend owns translations from external fields.
Both adapters submit the same Core record to the production append path.
Core owns the summary decision and the identity checks.
The SQLite adapter maps the accepted Order to the existing columns.
The Order Ledger continues to read those columns through its existing contract.

## Key Interactions

```text
Kitchen User       Backend              Core                 SQLite
     | load Orders    |                   |                      |
     |--------------->| archive page      |                      |
     |                |----------------------------------------->|
     |                |<-----------------------------------------|
     |                | purchase with contacts and line IDs      |
     |                |------------------>|                      |
     |                |                   | validate and select  |
     |                |                   | append via Port      |
     |                |                   |--------------------->|
     |                |<------------------|<---------------------|
     | read ledger    |                   |                      |
     |--------------->| read saved purchase                      |
     |                |----------------------------------------->|
     |<---------------| summary and line recipients              |
```

A manual import starts at the purchase step.
A rejected purchase leaves its archived response available.
Backend continues with the other purchases on the page.

## Data Model

The [current intake type](../packages/core/src/order-intake.ts) derives its fields from the ledger.
That read model cannot represent several contact roles.
The incoming Order will carry the following facts to the append Port.

| Owner | Facts |
| --- | --- |
| Order | Origin, Order number, purchase time, purchaser, optional shipping contact and ordered lines |
| Squarespace Order | Provider Order ID, checkout customer ID when supplied, archive reference, payment state and fulfillment state |
| Purchaser | First and last names, checkout email, billing phone and billing address |
| Shipping contact | First and last names, shipping phone and shipping address |
| Order Line | Product name, SKU, quantity, recipient and existing delivery fields |
| Squarespace line | Provider line, product and variant IDs from the purchase |
| Recipient | Full name, phone, email and delivery address for that line |

Keep the summary as a projection of those facts.
Do not maintain a second editable copy of any contact.
SQLite already stores the Order number, provider Order ID, archive reference and local line IDs.
The ledger also stores checkout email, billing and shipping addresses and the summary.
Each line already stores a recipient name and address.
Other provider fields remain durable in the private archive until B3.
B1 adds no new manual inputs that SQLite would discard.

## APIs / Interfaces

### Squarespace inputs

| Fact | Exact source |
| --- | --- |
| Purchase identity | `id`, `orderNumber`, `customerId` |
| Purchase states | `paymentState`, `fulfillmentStatus` |
| Purchaser | `billingAddress` and top-level `customerEmail` |
| Shipping contact | `shippingAddress` |
| Purchased line identity | `lineItems[i].id`, `productId` and `variantId` on that line |
| Recipient name, phone and address | `姓名 Name`, `电话 Phone` and `地址 Address` in that line's `customizations` |
| Recipient email | `电子邮箱 Email` or `电子邮件 Email` in the same array |

Keep the recipient's full name intact, including names with no spaces.
Only the existing summary format needs separate first and last names.
A missing, null or whitespace-only optional value supplies no contact fact.
A null shipping address supplies no shipping contact.
A null or empty customization array supplies no recipient fields.
Keep a supplied phone or address even when the same line lacks a name.

Equivalent nonblank answers on one line supply one value after trimming outer whitespace.
For distinct nonblank answers to one contact field, leave that field unresolved.
Report one warning for the affected line and field on first import.
Use `lineItems[i].recipient.<field>: conflicting answers` with the source index.
Use `name`, `phone`, `address` or `email` for the field.
The private archive retains both answers.
B2 owns delivery instructions, date aliases and the choice of delivery address.

### Manual inputs

Use `firstName`, `lastName`, `customerEmail`, `phone` and `billingAddress` for the purchaser.
Use `shippingAddress` only for the shipping address.
Use each line's `recurringCustomerName` and `recurringDeliveryAddress` for that recipient.
The current receipt has no recipient phone, recipient email or separate shipping name.
Keep those fields absent.
The manual adapter supplies no provider IDs or response reference.

### Failure contract

Keep the [intake report](2026-12-20-order-intake.md#apis--interfaces) and HTTP representations unchanged.
Use zero-based source positions for diagnostics.
Report only the response position, field path and fixed reason.
Keep credentials, raw responses, contact values and provider IDs out of diagnostics.

| Failure | Expected diagnostic before the report adds the response position |
| --- | --- |
| Missing or blank provider line ID | `lineItems[0].id` |
| Second line repeats the first line ID | `lineItems[1].id: duplicate` |
| Non-text value for a present recipient phone | `lineItems[0].customizations` |
| Manual receipt includes a provider ID | `order.unknownField` |
| Provider ID conflicts with the saved Order number | `identity conflict` |

## Behavior & Domain Rules

### Summary for new purchases

Keep the current name precedence so the fix changes only how the summary pairs contact details.
For Squarespace, use the first line with a nonblank recipient name in purchase order.
Otherwise use the named shipping contact, then the purchaser.
Use only the selected contact's phone.
If the selected contact has no name, leave the summary name and phone empty.
For manual receipts, keep the purchaser as the summary.
The summary identifies one contact for the Order.
It never supplies missing values to a line.
Always keep checkout email in its own ledger field.
Keep the existing first-name and last-name split for display.

| New purchase | Expected result |
| --- | --- |
| 403 | The summary shows Nova Fern and a blank phone. |
| 403, first line | Nova retains her email and address without a phone. |
| 403, second line | Vale retains her own phone, email and address. |
| 301 | The tasting line retains Rae Field's email under the older label. |
| 303 | The gift card retains its purchaser with no shipping contact or invented recipient. |
| Manual receipt with two recipients | Each line retains its own name and address while the purchaser keeps the receipt phone. |

### Identity and replay

Scope a provider line ID to its provider Order ID.
Match source evidence by those two IDs even when a response changes line order.
Repeated SKUs and repeated variant IDs are valid.
The current catalog cannot replace product or variant IDs on a historical purchase.
SQLite assigns the local line ID at first insert.
A repeat fetch preserves that ID, the original line order and the existing summary.
The same rule applies to a repeated manual receipt number in its own namespace.

A checkout customer ID identifies a store account.
Only explicit confirmation establishes the scheduled Customer.
B3 owns matching historical lines that lack provider IDs in SQLite.
B4 owns the role-specific views and retirement of the archive search parser.
Until then, the existing search must still find every recorded name.

## Acceptance Criteria

| ID | Requirements | Verification |
| --- | --- | --- |
| AC-GIFT | CO-01–03, SQ-01, SQ-03 | Check Order 403 at the append Port and verify the corrected summary in a fresh A6 session. |
| AC-CONTACT | CO-01, CO-03, SQ-01, SQ-03 | Exercise both email labels, blank values, conflicting aliases, partial contacts and the three summary sources. |
| AC-LINES | CO-02, SQ-01, DB-01 | Reverse two lines with the same SKU and verify their provider identities and unchanged stored positions after replay. |
| AC-MANUAL | CO-01–04, MA-01, DB-01 | Import manual receipt 403 twice alongside Squarespace 403 and verify independent identities and contacts. |
| AC-REJECT | CO-02, SQ-02, MA-01, DB-01 | Inject each listed fault separately and check its exact diagnostic, archive behavior and absence of partial writes. |
| AC-HISTORY | SQ-01–02, DB-01 | Check 502 and 503 for their original variant IDs, distinct fulfillment states and common refunded state. |
| AC-SCHEDULE | CO-04, DB-01 | Verify namesakes, four-name discovery, the saved Customer, skips and revision across sync and restart. |
| AC-SUITE | CO-01–04, SQ-01–03, MA-01, DB-01 | Run the complete store replay and `npm run check` with the existing coverage gates. |
| AC-REPLAY | CO-02–04, SQ-01–03 | Compare contact roles and line identities on a disposable copy of the [original sample](2026-12-21-squarespace-order-fidelity.md#evidence-behind-the-design) using aggregate results only. |

## Reference Implementations

- [Squarespace mapper](../apps/backend/src/orders/squarespace-order.ts) reads addresses and line customizations.
- [Manual adapter](../apps/backend/src/orders/manual.ts) checks the receipt fields.
- [SQLite intake](../apps/backend/src/sqlite/order-intake.ts) owns identity checks against stored purchases.
- [Order scenarios](../tools/product/tests/fixtures/order-scenarios.mjs) supply independent contact expectations.
- [Store replay](../tools/product/tests/fixtures/store-replay.test.mjs) compares archive and ledger evidence.
- [A6 walkthrough](../tools/product/tests/browser/kitchen-demo.spec.ts) checks gift scheduling end to end.
