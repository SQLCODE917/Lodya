# A2 · Representative Order fixtures

**Implemented · 5 points · Depends on [A1](2026-12-21-squarespace-response-contract.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
A2 contributes to package AC-01, AC-02 and AC-05.

## Context & Problem

A Kitchen User needs to see which recipient expects each meal and on which day.
A contributor needs fictional purchases that reproduce the different ways customers provide those answers.

[A1](2026-12-21-squarespace-response-contract.md) checks the structure of a successful response.
Its example has two service lines without recipient answers.
A page can pass A1 even when a contributor accidentally puts both recipients on the first line.
In the [original sample](2026-12-21-squarespace-order-fidelity.md#evidence-behind-the-design), 226 lines had weekday answers that the mapper missed.
A2 preserves the source evidence for tests of that behavior.

A **page** is a fictional response to `getOrders`.
A **scenario** identifies one or more Orders and the specific facts a test needs from them.
A **checkout answer** belongs to the Order's `formSubmission`.
A **line answer** belongs to one Order Line's `customizations`.
A **recipient** is the person named in the line answers.

### Fixture checks

1. A contributor runs the fixture suite.
2. The test runner loads the page and checks it against A1.
3. The test runner finds the expected Orders and Order Lines by provider ID.
4. The test runner compares the original answers and relationships with the scenario.
5. The contributor sees a pass or a diagnostic that locates the broken example.

## Goals

- A contributor can reproduce a missing weekday or mixed recipient without access to a store.
- A reviewer can distinguish an absent delivery instruction from a conflict between two instructions.
- A reviewer can trace a purchase and a later payment to separate records.
- A contributor can detect a misplaced answer even when each field has the right type.

## Requirements

### Order fixtures

- OF-01. Supply complete fictional pages for every row in the scenario table.
- OF-02. Keep the same provider IDs, array order and timestamps across runs.
  Each read must give the caller an independent page.
- OF-03. Use fictional IDs, SKUs, contacts, URLs, notes and personal answers.
  Preserve the store's field locations, labels, option text and whitespace.
- OF-04. Identify every Order by `id` and every Order Line by its parent ID and line `id`.
  Give each purchase a distinct `orderNumber`.
  Keep product, variant and SKU references consistent across the collection.

### Scenario tests

- ST-01. Run A1 on every page before checking its scenario.
  Include test Orders.
- ST-02. Check each scenario against explicit expectations that a contributor writes independently of the response.
  Use the original fields and their locations as evidence.
- ST-03. Check the exact association between each synthetic package rule and its SKU.
  Keep the rules outside the response.
- ST-04. Reject a broken scenario with the diagnostic defined below.
  Run all checks offline through `npm run test:fixtures`.

## Proposed Architecture

```text
Contributor -> Test runner -> A1 contract
                   |     |
                   |     +--> Fictional Order pages
                   |
                   +--------> Scenario expectations
                   |
                   +--------> Synthetic package rules
```

Repository test tooling owns all four inputs.
The test runner checks facts that the published schema cannot express.
The planned transport in A4 will read the same pages.
A5 will exercise the production adapter.
B1 and B2 will determine how the kitchen sees each contact and delivery choice.
A2 leaves the application, database and demo unchanged.

## Key Interactions

```text
Contributor      Test runner        Pages          A1          Expectations
    | run checks      |                |            |               |
    |---------------->| read page      |            |               |
    |                 |--------------->|            |               |
    |                 |<---------------|            |               |
    |                 | check response              |               |
    |                 |---------------------------->|               |
    |                 |<----------------------------|               |
    |                 | read expected IDs and facts                 |
    |                 |-------------------------------------------->|
    |                 |<--------------------------------------------|
    |                 | compare by ID                               |
    |<----------------| pass or diagnostic                          |
```

An A1 failure stops comparison for that page.
The runner continues with independent pages.

## Data Model

A1 already supplies [two service lines](../tools/product/fixtures/squarespace/orders/two-services.json).
Keep that page as the control for null and empty customizations.
The repository stores complete JSON pages under [orders](../tools/product/fixtures/squarespace/orders/).
Each page represents one terminal response.
A scenario can share an Order with another scenario.

The [scenario expectations](../tools/product/tests/fixtures/order-scenarios.mjs) sit beside the fixture tests.
Each expectation names a scenario, its page, the relevant provider IDs and the distinguishing facts.
Keep expected facts small enough to review without a second copy of each Order.
The [synthetic rules](../tools/product/fixtures/package-rules.json) use the existing [PackageRule](../packages/core/src/purchased-days.ts) shapes.

## APIs / Interfaces

The page directory contains only successful `getOrders` response bodies.
A consumer can read a named page without importing the test runner.
Keep scenario names, rule configuration and expected results outside those bodies.

The runner preserves [A1 diagnostics](2026-12-21-squarespace-response-contract.md#diagnostics).
For a scenario failure, report the fixed scenario name, a code and an RFC 6901 pointer into the page.
Report only the first failing condition for each comparison.
Omit actual values, expected values and provider IDs from diagnostics.

| Code | Pointer |
| --- | --- |
| `DUPLICATE_ID` | The second occurrence of an Order ID, Order number or line ID within its scope |
| `MISSING_RECORD` | The array that lacks the expected Order or Order Line |
| `REFERENCE_MISMATCH` | The inconsistent product, variant or SKU field |
| `SCENARIO_MISMATCH` | The differing field or the answer array that lacks the expected entry |

## Behavior & Domain Rules

### Scenario collection

Use [the observed labels](2026-12-21-squarespace-order-fidelity.md#one-order-with-two-input-adapters) verbatim.
Use `PHYSICAL_PRODUCT`, `SERVICE` and `GIFT_CARD` for the corresponding line types.

| Scenario | Facts the tests must distinguish |
| --- | --- |
| Standard Healthy Meal | One physical line has a shipping address and a checkout weekday only. |
| Independent weekdays | Two physical lines repeat one SKU with different line IDs. The first has Monday and the second has Thursday. Checkout has no weekday. |
| Conflicting weekday | Checkout says Monday. One physical line says Thursday. Another line lacks a weekday. |
| Gift delivery | Billing, shipping and recipient names differ. Checkout and recipient emails differ. Shipping and custom addresses differ. |
| Multiple recipients | Two lines have distinct names, addresses and notes. Only the second supplies a phone. The Order has a separate checkout note. |
| Namesakes | Two purchasers have the same display name and distinct customer IDs. One purchaser places a second Order. |
| Service and gift card | A service has a null shipping address and a custom address. A separate gift card has neither destination. |
| Mixed purchase | A physical line and a service line share one Order. Each retains its own answers. |
| Subscription | The same purchaser makes a quantity-one reservation and a later balance payment under different SKUs. |
| Day pricing | Two SKUs each have quantity seven. Only one has a verified quantity rule. A third example falls outside its rule's range. |
| Tasting dates | A free tasting uses `送餐日期 Meal Delivery Date`. A one-day tasting uses `送餐时期 Meal Delivery Date`. A separate free tasting retains the historical typo. |
| Older forms | Cover both recipient email labels, both allergy labels, the preference label with its trailing space and the due date label. |
| Other choices | Preserve a dated weekday and the postpartum N/A option on separate purchases. Include an explicit answer of no restrictions. |
| Purchase history | Include a discontinued SKU and separate refunded Orders with `FULFILLED` and `CANCELED` fulfillment. |
| Import control | Include a test Order alongside a live example. Keep an unknown provider field on the live example. |

### Identity and purchase evidence

Repeated SKUs can identify different Order Lines.
Moving a line within its parent must preserve the association between its ID and its answers.
Use one product ID and one SKU for each variant ID across the examples.
Keep two historical examples in the [history page](../tools/product/fixtures/squarespace/orders/history.json).
One uses a discontinued SKU.
The other retains earlier product and variant IDs for the same SKU as the standard Healthy Meal.
A3 owns the comparison with the current catalog.

Use a fixed 30-day rule for the reservation and a payment rule for the balance.
Use distinct quantity and review rules for the 3–10 day examples.
Use quantity eleven with the quantity rule for the out-of-range example.
Only Core decides the entitlement.
A2 supplies the inputs for that decision without reading local settings.

### Historical answers

For the historical typo, use a fictional purchase on 2024-11-04.
Keep the original option `Saturday November 9, 20204` in the page.
The [date parser](../apps/backend/src/orders/delivery-dates.ts) owns the correction and warning.
Keep contradictory answers on the page so later tests can detect the conflict.
Leave test Orders in the responses so A5 can prove their exclusion.

## Acceptance Criteria

| ID | Requirements | Evidence for acceptance |
| --- | --- | --- |
| AC-PAGES | OF-01–03, ST-01 | Run all pages through A1 without credentials or private files. Compare two reads after mutating the first. Review every new example for fictional values. |
| AC-IDENTITY | OF-04, ST-02 | Reverse the two repeated-SKU lines and verify each answer by ID. Confirm that namesakes and repeat purchases remain distinct. |
| AC-ANSWERS | OF-01, OF-03, ST-02 | Check each row in the scenario table at its original field location. Include exact whitespace and the historical option. |
| AC-RULES | OF-04, ST-03 | Check the reservation, payment, quantity and review SKUs against their synthetic rules and purchased quantities. |
| AC-FAILURES | ST-01, ST-02, ST-04 | Prove the exact diagnostics below. Verify that the output excludes fictional contacts and answer text. |

Use the independent weekdays scenario as the first Order in its page.
Put the weekday first in each line's answer array.
Start each negative case with a fresh passing page.
Apply one change and confirm that A1 still accepts the result.

| Change | Code | Pointer |
| --- | --- | --- |
| Copy the first line ID to the second line | `DUPLICATE_ID` | `/result/0/lineItems/1/id` |
| Remove the second line | `MISSING_RECORD` | `/result/0/lineItems` |
| Change only the second line's SKU | `REFERENCE_MISMATCH` | `/result/0/lineItems/1/sku` |
| Replace Thursday with Monday | `SCENARIO_MISMATCH` | `/result/0/lineItems/1/customizations/0/value` |

## Reference Implementations

- [Fixture tests](../tools/product/tests/fixtures/squarespace.test.mjs) demonstrate offline checks and isolated negative cases.
- [Order mapper](../apps/backend/src/orders/squarespace-order.ts) identifies the current sources of checkout and line answers.
- [Entitlement tests](../packages/core/src/purchased-days.test.ts) define the existing purchase decisions.
- [Fixture rules](agent/fixtures.md) define reproducibility and privacy requirements.
