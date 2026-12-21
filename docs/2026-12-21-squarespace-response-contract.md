# A1 · Squarespace response contract

**Draft for review · 3 points · No prerequisites**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A1 contributes to package AC-01 and AC-02.

## Context & Problem

The Kitchen User needs a demo that distinguishes missing delivery details from incomplete test examples.
Today the demo and the [weekly browser test](../tools/product/tests/browser/weekly-schedule.spec.ts) supply partial responses.
A successful import can hide a missing field because the adapter supplies an empty value.

A **fixture** is a fictional Squarespace response that a test or demo uses.
The **snapshot** is an exact local copy of the published Commerce API schema.
The **manifest** records the snapshot's source, versions and digest.
The **fixture contract** combines the snapshot with explicit completeness rules and observed exceptions.
A1 proposes an offline check for successful list responses.

1. A contributor supplies the operation name and a fictional response page.
2. The check verifies the snapshot and selects the operation's response schema.
3. The check validates the whole page against the fixture contract.
4. The contributor sees a pass or a diagnostic that identifies the failed rule and field.
5. The ordinary repository check fails if any success fixture violates the contract.

## Goals

- Contributors can check examples offline without a store account or customer records.
- A recipient without a shipping address can appear in a realistic example.
- An omitted field or malformed Order Line fails even when another field uses an observed exception.
- A failed check identifies the field without displaying customer details.

## Requirements

### Test tooling

- PIN-01. Test tooling must verify the snapshot before it reads a fixture.
- PIN-02. The repository must contain everything the check reads after dependency installation.
  The check must make zero network requests.
- PIN-03. A schema update must change the snapshot and its recorded digest together.
  The contributor must rerun every positive and negative case against the new revision.

### Fixture contract

- FC-01. The contract must select one of the four operations in the interface table.
  It must resolve references within the snapshot and reject external references.
- FC-02. The contract must enforce the complete records defined below.
  It must distinguish missing properties, explicit nulls, empty values and values of the wrong type.
- FC-03. The contract must apply only the exceptions listed under Behavior & Domain Rules.
  Each exception must have a positive example and a negative control.
- FC-04. The contract must check every record, including test Orders and every Order Line.
  Validation must leave the original response unchanged.

### Test runner

- RUN-01. The root `npm run check` must run these checks offline.
  A1 will supply small fictional examples for the four operations.
  A2 and A3 add the [scenario collection](2026-12-21-squarespace-order-fidelity.md#minimum-scenario-collection).
- RUN-02. The runner must report a stable failure code and a JSON Pointer for a rejected fixture.
  It must omit raw values, bodies, authorization headers, URLs and cursor values.
- RUN-03. Negative tests must start from a passing example and change one condition.
  The runner must verify the expected code and pointer for that condition.

## Proposed Architecture

```text
Contributor -> Test runner -> Fixture contract -> Schema snapshot
                   |                 |
                   |                 +---------> Observed exceptions
                   +--------> Fictional response pages
```

Repository test tooling owns the check under `tools/product/fixtures/squarespace/`.
Use a test-only JSON Schema validator with Draft 2020-12 semantics and local references.
The snapshot owns published property definitions.
A separate set of rules owns fixture completeness and observed exceptions.
Product packages remain independent of repository tooling.

[Backend](../apps/backend/src/orders/squarespace.ts) continues to accept and archive production responses.
[Core](../packages/core/src/order-intake.ts) continues to own purchase validation.
A1 changes neither production acceptance nor the format of manual Orders.

## Key Interactions

```text
Contributor      Runner           Contract          Snapshot
    | run checks    |                 |                 |
    |-------------->| verify pin      |                 |
    |               |---------------->| read local bytes|
    |               |                 |---------------->|
    |               |                 |<----------------|
    |               |<----------------| pin result      |
    |               | validate page   |                 |
    |               |---------------->|                 |
    |               |<----------------| result          |
    |<--------------| pass or code and pointer          |
```

A failed pin stops the run before page validation.
A fixture failure leaves other independent cases available for diagnosis.

## Data Model

The [published download](https://developers.squarespace.com/commerce-apis/latest/schema-processor-version-version-latest.json)
identifies Commerce API version `2` and OpenAPI `3.1.1`.
The download URL changes over time.
The proposed initial snapshot contains 346,054 bytes after HTTP decompression.
Its SHA-256 digest covers the exact bytes before parsing or reformatting.

```text
5dd4b1b7cd387d7db65f2f25418dac62c822ded5d90f4d41bba152fa305db368
```

During implementation, store the snapshot and one manifest with its source URL, versions and digest.
The manifest owns the executable pin.
A newer download with a different digest requires review under PIN-03.
The check must never refresh the snapshot automatically.
Keep the external schema separate from the fictional store examples.
A1 needs no SQLite migration, application setting or production dependency.

## APIs / Interfaces

The check accepts an operation ID and the parsed body of a successful HTTP 200 JSON response.
Use the operation's response schema from the snapshot.

| Operation ID | GET path | Response schema | Array |
| --- | --- | --- | --- |
| `getOrders` | `/1.0/commerce/orders` | `OrderListResponse` | `result` |
| `getStorePages` | `/1.0/commerce/store_pages` | `PaginatedStorePagesResponse` | `storePages` |
| `getProducts` | `/v2/commerce/products` | `PaginatedProductListResponseV2` | `products` |
| `getInventoryItems` | `/1.0/commerce/inventory` | `PaginatedInventoryItemListResponse` | `inventory` |

Each page must include its named array and `pagination`.
An empty result array is valid.
Require every property declared on the following snapshot records for full success examples.

| Records | Scope |
| --- | --- |
| Pagination | The three pagination fields on each response schema |
| Orders | `Order`, `LineItem`, `Address`, `FormItem`, `MonetaryAmount` |
| Catalog | `StorePage`, `InventoryItem`, each selected product and its matching variant type |

These presence rules reflect actual store examples.
The published schema alone allows several incomplete objects.
Preserve additional fields wherever the snapshot allows them.
Use the snapshot's other type, enumeration and structural constraints.
Treat descriptive examples and format annotations as documentation.
Require at least one line per Order and a positive integer quantity per line.

### Diagnostics

Each fixture failure contains the operation ID, a code and an RFC 6901 pointer.
The empty pointer identifies the root.
Use the intended field path for a missing property.
Use only recognized operation names and schema paths in diagnostic output.
For an unknown operation, omit the supplied name.

| Code | Condition |
| --- | --- |
| `SNAPSHOT_MISSING` | The local snapshot or manifest is absent. |
| `SNAPSHOT_MISMATCH` | The digest differs from the manifest. |
| `SCHEMA_REFERENCE` | The response schema is missing or a reference is external or unresolved. |
| `UNKNOWN_OPERATION` | The input does not select an operation from the table. |
| `FIELD_MISSING` | A required property is absent. |
| `FIELD_TYPE` | The JSON type falls outside all permitted shapes. |
| `FIELD_VALUE` | A value violates an enumeration, pattern, range or pagination rule. |

Report snapshot failures once at the root without an operation ID.
For a rejected alternative, identify the failing field within the selected shape.
Do not expose validator dumps or failures from unrelated alternative branches.

## Behavior & Domain Rules

### Pagination

Require a boolean `hasNextPage`.
A continuing page must supply nonempty strings for `nextPageCursor` and `nextPageUrl`.
The store returns explicit nulls for both fields on terminal pages.
Allow those nulls only on terminal pages.
Also accept terminal pages with both published string fields.
Reject a mixed string and null pair at the null field.
A4 owns cursor progression, request parameters and failure simulation.

### Observed nulls

The table lists paths relative to the named record.
A null replaces the entire value at that path, including any enumeration constraint.
A non-null value must satisfy the field's ordinary rules.

| Record | Additional nullable paths |
| --- | --- |
| Order | `externalOrderReference`, `formSubmission`, `fulfilledOn`, `shippingAddress`, `shippingOptionName`, `shippingOptionServiceType` |
| Order billing address | `address1`, `address2`, `city`, `postalCode`, `state` |
| Order shipping address | `address2` |
| Order Line | `customizations`, `imageUrl` |
| Product | `seoOptions`, `images[].altText` |
| Product variant | `image` |
| Physical product variant | `gtin`, `mpn` |

For example, a null `billingAddress.address1` does not permit a null `shippingAddress.address1`.
The contract must retain the difference between an empty array and null.
Both shapes are valid for `customizations`.
Omitting the property fails FC-02.

### Monetary amounts

Accept the published `MonetaryAmount` shape.
Also accept the observed pair of a three-letter uppercase currency string and a decimal string.
The decimal string contains an optional minus sign, digits and an optional fractional part with digits.
Reject whitespace, exponents and nonnumeric text in that string.
Apply this alternative only to references to `MonetaryAmount` in the listed operations.
Keep quantities numeric.

### Product variants

The published product alternatives share a type enumeration and can overlap.
Use the product's `type` to select the matching schema before checking its variants.

| Observed type | Product schema | Variant schema |
| --- | --- | --- |
| `PHYSICAL` | `PhysicalProduct` | `PhysicalProductVariant` |
| `SERVICE` | `ServiceProduct` | `ServiceProductVariant` |
| `GIFT_CARD` | `GiftCardProduct` | `GiftCardProductVariant` |

A1 covers these three store types.
Report other types as `FIELD_VALUE` on the product's `type` in this fixture collection.
That limit has no effect on live imports.
A3 owns the relationships among pages, products, variants and inventory.
A gift card variant can lack an inventory row.

## Acceptance Criteria

| ID | Requirements | Evidence for acceptance |
| --- | --- | --- |
| AC-PIN | PIN-01–03 | Verify the digest offline and test missing bytes, changed bytes and external references separately. |
| AC-PAGE | FC-01, FC-02 | Test complete and empty pages, missing arrays, unknown operations and invalid pagination. |
| AC-ORDER | FC-02–04 | Test the two-line service Order and the independent mutations below. |
| AC-CATALOG | FC-02–04 | Cover all three product types, a missing physical variant field and a string inventory quantity. |
| AC-EXCEPTIONS | FC-03, FC-04 | Test both money shapes and each nullable path against a wrong type without changing the input. |
| AC-RUN | RUN-01–03 | Verify the offline run and exact diagnostics with credentials absent and fictional private values omitted from output. |

Start AC-ORDER with a fictional service Order that has two lines and a null shipping address.
Give the first line null customizations and the second line an empty array.
Use the observed string pair for the total.
Change one field per case.

| Mutation | Expected code | Expected pointer |
| --- | --- | --- |
| Remove shipping address | `FIELD_MISSING` | `/result/0/shippingAddress` |
| Supply an empty string for shipping address | `FIELD_TYPE` | `/result/0/shippingAddress` |
| Replace a valid second quantity with a string | `FIELD_TYPE` | `/result/0/lineItems/1/quantity` |
| Replace a valid second quantity with zero | `FIELD_VALUE` | `/result/0/lineItems/1/quantity` |
| Replace null customizations with an object | `FIELD_TYPE` | `/result/0/lineItems/0/customizations` |
| Supply a malformed decimal string | `FIELD_VALUE` | `/result/0/grandTotal/value` |
| Replace the currency code with a boolean | `FIELD_TYPE` | `/result/0/grandTotal/currency` |

For AC-PAGE, use the Orders operation to check the exact page diagnostics.
Omitting `result` must yield `FIELD_MISSING` at `/result`.
A null cursor on a continuing page must yield `FIELD_TYPE` at `/pagination/nextPageCursor`.
An unknown operation must yield `UNKNOWN_OPERATION` at the root.

For AC-CATALOG, omit `gtin` from the first physical variant of the first product.
Expect `FIELD_MISSING` at `/products/0/variants/0/gtin`.
A string inventory quantity must yield `FIELD_TYPE` at `/inventory/0/quantity`.

## Reference Implementations

- [Order pages](../apps/backend/src/orders/squarespace.ts) define the current vendor endpoint and import flow.
- [Catalog adapter](../apps/backend/src/orders/catalog.ts) defines the other three operations and join keys.
- [Pagination](../apps/backend/src/orders/squarespace-pages.ts) owns live continuation requests.
- [Fixture rules](agent/fixtures.md) define deterministic examples and exact negative cases.
- [Check Plan](CHECK_PLAN.md) defines repository verification.
