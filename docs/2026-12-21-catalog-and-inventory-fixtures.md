# A3 · Catalog and inventory fixtures

**Implemented · 3 points · Depends on [A1](2026-12-21-squarespace-response-contract.md) and [A2](2026-12-21-representative-order-fixtures.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A3 contributes to package AC-01 and AC-02.

## Context & Problem

A Kitchen User needs purchased meals to remain identifiable when the store changes its catalog.
A contributor needs examples that distinguish an older purchase from a broken link in the current catalog.

A1 checks each response separately.
A page can pass A1 even when an inventory row names the wrong product variant.
A3 checks relationships across the four operations.
A2 preserves a discontinued SKU and another SKU that now identifies a different variant.
The [store sample](2026-12-21-squarespace-order-fidelity.md#evidence-behind-the-design) contains both cases.

A **store page** groups products under a Squarespace page ID.
A **variant** is a purchasable option within a product.
An **inventory row** reports stock for one variant.
The **catalog** comprises the fictional store pages, products and inventory rows for one store.
A **historical line** is one of the two A2 Order Lines with a retired variant ID.

### Fixture checks

1. A contributor runs the fixture suite.
2. The runner checks each response against A1.
3. The runner checks relationships within the catalog.
4. The runner compares each A2 Order Line with the catalog.
5. The contributor sees a pass or the first broken relationship with its source field.

## Goals

- A reviewer can identify purchases of hidden and sold-out products.
- A reviewer can distinguish zero stock, unlimited stock and a gift card without inventory.
- A contributor can detect an inventory row that names the wrong variant.
- A contributor can prove that a reused SKU leaves the original purchase intact.

## Requirements

### Catalog fixtures

- CF-01. Supply one complete terminal response for each catalog operation in A1.
  Use fictional values and stable IDs throughout.
- CF-02. Include the examples in the coverage table below.
  Keep each response independently readable by the planned A4 transport.

### Fixture tests

- CT-01. Run A1 before comparing records.
  Preserve A1 diagnostics when a page fails its contract.
- CT-02. Verify unique identities, parent references and stock agreement across all three responses.
- CT-03. Verify each A2 Order Line against its current variant or its exact historical evidence.
  Preserve each input page unchanged.
- CT-04. Run the checks offline through `npm run test:fixtures`.
  Report a stable diagnostic for each isolated failure.

## Proposed Architecture

```text
Contributor -> Fixture runner -> A1 contract
                     |
                     +--------> Catalog responses
                     |
                     +--------> A2 Order pages and expectations
```

Repository tooling owns the examples and the [catalog checks](../tools/product/tests/fixtures/check-catalog.mjs).
The planned [A4 transport](2026-12-21-shared-squarespace-transport.md) will serve the same responses.
A5 exercises the production adapter and SQLite.
Core retains ownership of Healthy Meal selection.
A3 changes no application behavior.

## Key Interactions

```text
Contributor       Runner           Page reader       A1
    | run checks     |                  |             |
    |--------------->| read pages       |             |
    |                |----------------->|             |
    |                |<-----------------|             |
    |                | validate each page             |
    |                |------------------------------->|
    |                |<-------------------------------|
    |                | check catalog links            |
    |                | check purchase evidence        |
    |<---------------| pass or diagnostic             |
```

A failed catalog comparison stops dependent purchase checks.
Independent A1 and A2 tests remain available.

## Data Model

The fixtures store [store pages](../tools/product/fixtures/squarespace/catalog/store-pages/sample.json),
[products](../tools/product/fixtures/squarespace/catalog/products/sample.json)
and [inventory](../tools/product/fixtures/squarespace/catalog/inventory/sample.json) in separate responses.
The catalog covers all three product types from A1.
The existing [Order pages](../tools/product/fixtures/squarespace/orders/) own the purchase records.
The [A2 expectations](../tools/product/tests/fixtures/order-scenarios.mjs) identify the two historical lines.
Keep all test expectations outside the provider responses.

## APIs / Interfaces

Use the [page reader](../tools/product/fixtures/squarespace/pages.mjs) and the
[A1 operation IDs](2026-12-21-squarespace-response-contract.md#apis--interfaces).
A relationship failure identifies the operation, a fixed fixture name, a code and an RFC 6901 pointer.
The pointer addresses the original response.
Omit IDs, SKUs, descriptions, customer data, URLs and actual or expected values from diagnostics.

| Code | Source field |
| --- | --- |
| `DUPLICATE_ID` | The second occurrence of a page, product, variant or inventory identity |
| `UNKNOWN_REFERENCE` | The field that names a missing parent or variant |
| `REFERENCE_MISMATCH` | The SKU, product ID or line type that disagrees with its variant |
| `STOCK_MISMATCH` | The differing inventory quantity or unlimited flag |
| `MISSING_INVENTORY` | The ID of a variant that requires an inventory row |
| `SCENARIO_MISMATCH` | The field or containing array that lacks the expected example |

## Behavior & Domain Rules

### Coverage

| Example | Required evidence |
| --- | --- |
| Store pages | Three enabled pages separate Healthy Meals, tastings and other purchases. Exactly one has the slug `meal-order`. |
| Healthy Meal | The existing rice bowl belongs to `meal-order`. Its product is hidden and its purchased variant has finite zero stock. |
| Multiple variants | A second variant of the rice bowl has its own ID, SKU and inventory row. |
| Unlimited stock | A service has unlimited stock and a numeric quantity of zero. |
| Gift card | The A2 gift card belongs to a different page from Healthy Meals and has no inventory row. |
| Current purchases | The catalog includes the exact current variants for the A1 service lines and A2 purchases, including the test Order. |

Keep the physical, service and gift card examples first in the A1 product array.
Keep the physical and service inventory rows first in their original order.
The negative cases below use those positions.

### Catalog relationships

Use separate identity scopes for store pages, products and variants.
Require nonempty IDs and nonempty variant SKUs.
Each product must reference one store page through `storePageId`.
Variant IDs must be unique across products.
Each inventory row must reference exactly one variant by `variantId`.
Reject a second inventory row for the same variant.
Compare each inventory SKU with the variant SKU exactly.

For this fictional store, each physical or service variant requires one inventory row.
Compare the variant's `stock.quantity` and `stock.unlimited` with the row's `quantity` and `isUnlimited`.
Zero alone cannot establish that stock has run out.
The gift card example omits inventory.
These completeness rules apply only to the fixtures.

### Purchase evidence

Match ordinary Order Lines by variant ID.
Check the parent product ID, SKU and line type for that variant.
A `PHYSICAL_PRODUCT` line references a `PHYSICAL` product.
Service and gift card lines use the same type names as their products.
Include hidden products and products with zero stock in this comparison.

Use A2's parent and line IDs to identify each historical line.
Both historical variant IDs must remain absent from the catalog.
The discontinued SKU must remain absent.
The reused SKU must exist under a different product ID and variant ID.
A matching SKU alone cannot establish a current variant match.
Reject every other missing variant, including one that shares a historical SKU.

## Acceptance Criteria

| ID | Requirements | Evidence for acceptance |
| --- | --- | --- |
| AC-PAGES | CF-01, CT-01, CT-04 | Run the suite without credentials, private files or network access. Preserve an A1 type failure on an inventory quantity. |
| AC-CATALOG | CF-02, CT-02 | Check every coverage row. Verify that equal numeric quantities can represent finite and unlimited stock. |
| AC-PURCHASES | CF-02, CT-03 | Compare every Order Line by ID. Confirm both historical cases and identical input pages before and after the check. |
| AC-FAILURES | CT-01–04 | Verify the exact failures below and confirm that diagnostic output omits all source values. |

Start each case with a fresh passing catalog and the original Order pages.
Change one condition and verify that the affected response still passes A1.
Check identity and reference failures before secondary coverage failures.

| Change | Operation | Code | Pointer |
| --- | --- | --- | --- |
| Repeat the first page ID on the second page | `getStorePages` | `DUPLICATE_ID` | `/storePages/1/id` |
| Give the rice bowl an unknown page ID | `getProducts` | `UNKNOWN_REFERENCE` | `/products/0/storePageId` |
| Copy the first variant ID onto its sibling | `getProducts` | `DUPLICATE_ID` | `/products/0/variants/1/id` |
| Give the first inventory row an unknown variant | `getInventoryItems` | `UNKNOWN_REFERENCE` | `/inventory/0/variantId` |
| Use the service SKU on the first inventory row | `getInventoryItems` | `REFERENCE_MISMATCH` | `/inventory/0/sku` |
| Change only the first inventory quantity to one | `getInventoryItems` | `STOCK_MISMATCH` | `/inventory/0/quantity` |
| Remove the first inventory row | `getProducts` | `MISSING_INVENTORY` | `/products/0/variants/0/id` |
| Give the first weekday line the retired variant ID while keeping its SKU | `getOrders` | `UNKNOWN_REFERENCE` | `/result/0/lineItems/0/variantId` |

Run the last case directly against the catalog comparison after A1.
A2 independently checks that line's original identity.

## Reference Implementations

- [Order tests](../tools/product/tests/fixtures/orders.test.mjs) show how to isolate each change and check its diagnostic.
- [Catalog adapter](../apps/backend/src/orders/catalog.ts) defines the current provider joins.
- [Core catalog](../packages/core/src/catalog.ts) defines the Meal Order page and Healthy Meal membership.
- [Catalog tests](../tools/product/tests/integration/catalog.test.mts) cover replacement and retention of the previous snapshot.
