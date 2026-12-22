# Agile package · Squarespace order fidelity

**Status** — Epic A and B1–B3 are complete (37 of 42 points).
[B4 · Order Ledger, search and dependent reports](2026-12-21-order-ledger-search-and-dependent-reports.md) is ready for review.
This feature brief holds the proposed design and the ordered backlog of Technical Design Documents (TDDs).
The package plans ten TDDs with an initial estimate of **42 story points**.
Review and implement one TDD at a time.

## Kitchen outcome

As a Kitchen User, I can find an Order by any person named on it.
I can distinguish the purchaser from each recipient and see where each delivery goes.
I can see conflicting instructions before I schedule a delivery.
The [offline demo](../README.md#offline-kitchen-demo) uses fictional purchases that reproduce the store's contact and delivery cases.

### Planned workflow

1. Lodya syncs Squarespace Orders and the catalog on application load.
2. The Order Ledger shows the purchaser and each Order Line's recipient and delivery instructions.
3. The Kitchen User searches Weekly schedule by any recorded name and chooses an exact Order Line.
4. The Kitchen User reviews conflicts, confirms the Customer and saves the Service Schedule.
5. Weekly schedule and the order reports use the same purchase facts after sync or restart.

The current [Order intake](2026-12-20-order-intake.md) and [scheduling rules](2026-12-21-service-scheduling.md) remain in force.
Each accepted TDD must identify any contract it changes.
Menu generation, dietary interpretation and refund eligibility are outside this package.
The [planner](2026-08-13-modernization.md#product-workflow) stays stubbed.

## Evidence behind the design

The investigation used the local archive and a read-only catalog query on 2026-12-21.
The initial investigation found 11 historical date corrections and no parsing errors.
The figures describe that sample.
Future stores and later imports can have different totals.

| Observation | Design consequence |
| --- | --- |
| 46 pages contained 2,262 live Orders, 13 test Orders and 5,302 live Order Lines across 791 Squarespace customer IDs. | Distinguish purchases, purchasers, Order Lines and local Customers. |
| 1,327 Orders had multiple lines, with up to seven lines per Order. | Include multiline purchases in routine tests. |
| 1,591 Orders contained only physical products, 623 only services, 37 only gift cards and 11 both physical products and services. | Exercise all four compositions. |
| All 2,262 Orders had checkout email. | Show checkout email separately from recipient email. |
| Of 662 Orders without shipping addresses, 625 had custom delivery addresses and 37 were gift cards. | Keep legitimate blanks and show the source of the delivery address. |
| Billing names differed from shipping names on 253 Orders and from custom names on 241 Orders. | Preserve each contact role. |
| Five Orders had three distinct names. | Keep each role searchable without merging namesakes. |
| 60 Orders had different custom and checkout emails. | Preserve both emails. |
| One Order had multiple custom recipient names. | Preserve recipient contacts per Order Line. |
| 274 Orders had both shipping and custom delivery addresses. | Keep both addresses and show which one the kitchen will use. |
| 72 Orders supplied a delivery weekday only on individual lines. | Read both checkout and line answers. |
| The mapper left those 226 lines blank, including 169 with SKUs on the current Healthy Meals page. | Compare normalized fields against expected values even when parsing succeeds. |
| Seven Orders had different weekdays across lines and one Order had a line that contradicted checkout. | Preserve independent days and distinguish a conflict on the same line. |
| Four one-day tasting lines used a second date label that the mapper ignored. | Cover both spellings without reclassifying one-day purchases as free tastings. |
| 440 lines had nonempty allergy answers and 347 had preference answers, including explicit statements of no restrictions. | Preserve the original responses privately and defer interpretation. |
| 102 Orders had a refunded payment state, including 25 with cancelled fulfillment. | Preserve payment and fulfillment separately. |

The catalog contained 20 products across three enabled store pages.
It included 16 physical products, three services and one gift card product.
Six products were hidden.
Of 145 variants, 135 had inventory records.
Those records covered 125 unlimited variants and ten finite variants with zero stock.
All ten variants without inventory belonged to gift cards.
Three historical SKUs accounted for 218 lines absent from the current catalog.
Another 165 lines used SKUs that now belong to different products and variants.
Keep each original product and variant ID even when the current SKU matches.
Current visibility, stock and catalog membership cannot invalidate a historical purchase.

## Proposed design

### External contract and test boundary

Use the [Squarespace OpenAPI schema](https://developers.squarespace.com/commerce-apis/latest/schema-processor-version-version-latest.json)
and the [Orders](https://developers.squarespace.com/commerce-apis/orders),
[Products](https://developers.squarespace.com/commerce-apis/products) and
[Inventory](https://developers.squarespace.com/commerce-apis/inventory) references.
The download URL tracks the latest release.
The [manifest](../tools/product/fixtures/squarespace/snapshot/manifest.json) pins the revision for offline checks.

The published schema describes the provider's fields.
The archive establishes the shapes and checkout labels observed in this store.
A1 distinguishes documented variants from observed exceptions.
For example, every archived live Order used a string for `grandTotal.value` where the schema describes a number.
The archive also contained 662 explicit null values for `shippingAddress` and 4,136 for line `customizations`.
Test null, absent and empty values separately.
Keep exceptions specific to the field and observed shape.

```text
Fictional Squarespace responses -> Mock HTTP transport
                                            |
                                            v
                                  Squarespace adapter
                                            |
Manual receipt -> Manual adapter ------> Core Order -> SQLite -> Lodya HTTP -> Browser
```

The repository keeps shared test examples under `tools/product/fixtures/squarespace/`.
Keep representative responses under `orders/` and `catalog/`.
Small deterministic builders vary identities, dates, quantities and page boundaries.
A shared transport serves Orders, store pages, products and inventory.
Only the provider connection changes in integration tests and the local demo.
Both exercise the production parsers, archive, Core validation, SQLite writes and application queries.

- Use fictional values throughout, including IDs, contacts, notes, URLs, tokens and sensitive answers.
- Preserve relationships, field locations, nulls, arrays and actual store labels.
- Keep private responses and any private replay output outside Git and routine test logs.
- Derive each negative case from a valid example and assert its exact diagnostic.
- Keep pure Core tests independent of Squarespace.
  Browser tests for Lodya HTTP use Core codecs.
  Workbook tests retain the Workbook Seed path.
- Follow the [fixture rules](agent/fixtures.md) and [testing rules](agent/testing.md).

### Minimum scenario collection

| Scenario family | Cases and expected distinction |
| --- | --- |
| Delivery | Standard Healthy Meal, multiline Healthy Meals, different days per line, conflicting checkout and line instructions |
| Purchased days | 30-day reservation, balance payment, verified day-priced SKU, unverified quantity requiring review |
| People | Gift purchase for someone else, differing emails, multiple recipients, identical display names with distinct IDs |
| Fulfillment | Service without shipping, gift card without delivery, mixed physical and service lines |
| History | Older checkout labels, historical date correction, discontinued SKU, refunded and cancelled purchases |
| Import | Test-mode exclusion, repeated pages, partial failure, cursor continuation, repeated sync after restart |
| Catalog | Hidden products, unlimited inventory, zero stock, gift card variants without stock records, mismatched variant references |

Use synthetic package rules for entitlement examples.
Only verified store rules can establish that quantity means purchased days.

### One Order with two input adapters

Backend maps Squarespace responses and manual receipts into the same Core Order.
Manual purchases can omit vendor identifiers and optional contact fields.
The private archive retains complete provider responses.
SQLite stores the kitchen facts needed for ordinary reads.

| Owner | Facts and decisions |
| --- | --- |
| Order | Stable local identity, origin, purchase time, purchaser, shipping contact, payment state and fulfillment state |
| Purchaser | Billing name, checkout email, billing phone and billing address as supplied |
| Shipping contact | Shipping name, phone and address as supplied |
| Order Line | Stable identity, product, SKU, quantity, recipient and delivery instructions |
| Order Line recipient | Custom name, email, phone and delivery address as supplied for that line |
| Service Schedule | Confirmed local Customer, allowance, first delivery, skipped dates and revision |
| Core | Resolve the delivery address, identify conflicts and apply the existing entitlement rules. |
| Frontend | Show the selected address and its source, expose role-specific details and make conflicts visible. |

Use the line's custom delivery address first, then the shipping address.
Keep billing separate.
Leave the destination unresolved if both delivery sources are empty.
Preserve both emails and avoid combining contact fields from different recipients.
Names aid discovery.
The confirmed Customer ID determines who receives a scheduled meal.

Backend owns a single mapping of store labels and their locations.
Core decides what each fact means for the kitchen.

| Fact | Observed input |
| --- | --- |
| Recipient details | `姓名 Name`, `电话 Phone`, `地址 Address` |
| Recipient email | `电子邮箱 Email` and `电子邮件 Email` |
| Tasting date | `送餐日期 Meal Delivery Date` and `送餐时期 Meal Delivery Date` |
| Delivery weekday | `Delivery Day Next Week` in checkout `formSubmission` and line `customizations` |
| Notes | `Note` and `其他备注 Additional Notes` |
| Future dietary and due-date inputs | `饮食禁忌 Food Allergies` with and without trailing whitespace, `饮食偏好 Food Preference` with trailing whitespace and `预产期 Due Date` |

Keep a line's own instructions on that line.
Use an applicable checkout answer for a line that lacks its own answer.
Surface contradictory answers for review.
Preserve dated choices and the postpartum N/A option under the existing intake rules.

### Historical records and cutover

Core selects the [summary](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#summary-for-new-purchases) from one contact for new purchases.
[Weekly schedule](../apps/backend/src/sqlite/schedule-reads.ts) separately extracts names from archived responses.
The proposed design gives all views one set of canonical contact facts.
Retire the [second name parser](../apps/backend/src/orders/recipient-names.ts) when equivalent search coverage passes.

[Ordinary intake](../apps/backend/src/sqlite/order-intake.ts) preserves an existing purchase on repeat fetch.
A mapper change alone cannot repair older rows.
[B3](2026-12-21-automatic-upgrade-of-existing-purchases.md) upgrades existing purchases automatically from the archive in one transaction.
Preserve Order and Order Line identities, quantities, manual purchases, confirmed Customers and Service Schedules.
The sample includes 250 Orders initially imported from the Workbook.
All 250 match the local purchase date in New York.
Only 189 match the UTC calendar date.
One Workbook Order has two lines with the same SKU, product name and quantity.
Three Squarespace Orders have repeated lines and a direct link to the original response.
Prove an unambiguous match before enriching those records.
Keep unresolved matches intact and report them without private values.
Repeated sync and restart must leave the same result without an operator recovery command.

## TDD backlog

Use the [TDD authoring guide](agent/writing-tdds.md) and add a link here when each file exists.
Each row defines one TDD and its planned proof.
The estimates use Fibonacci points and include verification.

### Epic A · Representative fixtures and demo · 21 points

**Medium complexity**

The main risks are privacy, consistent references and schema drift.

| ID | TDD | Points | Depends on | Planned proof |
| --- | --- | ---: | --- | --- |
| A1 | [Squarespace response contract](2026-12-21-squarespace-response-contract.md) | 3 | None | Check a pinned schema offline, explain observed exceptions and reject unrelated malformed values. |
| A2 | [Representative Order fixtures](2026-12-21-representative-order-fixtures.md) | 5 | A1 | Validate fictional examples for all Order scenarios, including line identity and historical labels. |
| A3 | [Catalog and inventory fixtures](2026-12-21-catalog-and-inventory-fixtures.md) | 3 | A1, A2 | Verify catalog relationships, missing gift card stock and historical purchases with discontinued or reused SKUs. |
| A4 | [Shared Squarespace transport](2026-12-21-shared-squarespace-transport.md) | 3 | A2, A3 | Exercise full and incremental requests, overlap, cursors, failures and checkpoint retention. |
| A5 | [Production intake in integration and browser tests](2026-12-21-production-intake-integration-and-browser-tests.md) | 5 | A4 | Import through real adapters into disposable SQLite and remove fabricated Squarespace origins and empty archives from success cases. |
| A6 | [Realistic local kitchen demo](2026-12-21-realistic-local-kitchen-demo.md) | 2 | A5 | Run the shared fixtures offline and let the Kitchen User inspect purchases, find recipients and schedule deliveries. |

The [integration tests](../tools/product/tests/integration/) exercise the production adapters.
The [browser workflows](2026-12-21-production-intake-integration-and-browser-tests.md#migration-scope) use imported purchases.
The [store replay](../tools/product/tests/fixtures/store-replay.test.mjs) checks the gift summary, delivery decisions and first-import warnings.
[Workbook imports](2026-09-28-workbook-order-ledger.md) retain separate conformance tests.

### Epic B · Accurate kitchen records · 21 points

**High complexity**

B3 carries the greatest risk because saved schedules refer to existing Order Lines.

| ID | TDD | Points | Depends on | Planned proof |
| --- | --- | ---: | --- | --- |
| B1 | [Purchaser, shipping contact and line recipient](2026-12-21-purchaser-shipping-contact-and-line-recipient.md) | 5 | A5 | Prove distinct roles and stable identities for both input adapters, including a multiline gift purchase. |
| B2 | [Checkout labels and delivery decisions](2026-12-21-checkout-labels-and-delivery-decisions.md) | 3 | B1 | Test historical aliases, independent line days, checkout fallback and explicit review of conflicts. |
| B3 | [Automatic upgrade of existing purchases](2026-12-21-automatic-upgrade-of-existing-purchases.md) | 8 | B2 | Verify exact matching, rollback, restart, idempotency and preservation of manual records and schedules on a private copy. |
| B4 | [Order Ledger, search and dependent reports](2026-12-21-order-ledger-search-and-dependent-reports.md) | 5 | B3 | Verify role-specific contacts, address source and name search across Orders, Weekly schedule, Healthy Meals and Free Tastings. |

The first eight points establish the domain decisions.
The final 13 points cover persistence and the visible workflow.
B2 keeps contradictory answers available for review.
B3 defines matching rules for older lines without provider IDs, repeated SKUs and multiple archive versions.

## Package acceptance

| ID | Required evidence | TDDs |
| --- | --- | --- |
| AC-01 | The ordinary suite and demo run offline without credentials, private records or live requests. | A1–A6 |
| AC-02 | Every successful Squarespace example satisfies the documented contract or a named observed exception. | A1–A5 |
| AC-03 | Production intake preserves each purchase once, skips test Orders and retains unknown response fields privately. | A4, A5, B3 |
| AC-04 | The kitchen can find every recorded name and distinguish purchaser, shipping contact and recipient without changing the confirmed Customer. | A6, B1, B4 |
| AC-05 | Tests recover line-specific delivery answers and historical label variants and expose conflicts without guessing a date. | A2, B2, B4 |
| AC-06 | Private replay accounts for all 2,262 live Orders and 5,302 lines in the original sample, with stable identities and schedules. | B1–B4 |
| AC-07 | Verify rollback after an interrupted upgrade and identical canonical records after repeated upgrades, syncs and restarts. | B3 |

Run the [Check Plan](CHECK_PLAN.md) for each implemented change.
Use a disposable copy for private verification and compare identities and field values as well as counts.
If the archive grows, report the additional population separately from the original sample.
