# Approved Dated Soup

## Context & Problem

The Kitchen User can preview Soup for two recipients on a Service Date.
A preview shows one Soup placement per recipient and the confirmed portions.
The Workbook Production List counts dish occurrences in the weekly assignments.
A dated Soup approval needs to preserve the distinction between placement and portions.

1. The Kitchen User previews two confirmed deliveries on the same Service Date.
2. The preview shows a jointly eligible Soup and the two confirmed portion counts.
3. The Kitchen User explicitly approves the reviewed pair.
4. Customer Menus shows each approved Soup placement for the chosen date.
5. Production List shows the sum of the approved portions for the chosen date.

## Goals

- Two approved placements with two and three portions produce a prep total of five.
- The approved pair survives restart and the same approval can be retried.
- Existing Workbook menus and occurrence quantities remain available.

## Requirements

- UI-01. A complete, shared Soup preview offers explicit approval when the local mapping is confirmed.
- CORE-01. Core uses the same dated demand and Recipe eligibility rules for preview and approval.
- CORE-02. One dated Soup placement carries one exact recipient, Recipe Key, and explicit portion count.
- CORE-03. Core derives prep totals from the approved placements by Recipe Key.
- DB-01. SQLite commits the pair together and preserves the approval evidence.
- DB-02. The date, Customer, and Soup slot identify a unique placement.
- DB-03. An exact retry leaves both records intact. A conflicting approval preserves the existing pair.

## Proposed Architecture

```text
Soup preview     Customer Menus     Production List
       |                |                  |
       +--------------- Local Runtime -----+
                             |
                     Core approval and reads
                             |
                       SQLite placements
```

The existing Workbook routes retain the weekly assignment model.
The two dated panels use the same approved Soup read contract.

## Key Interactions

```text
Kitchen User     Browser          Local Runtime
     | Preview --> | Read demand and eligibility |
     | <---------- | Reviewed pair               |
     | Approve --> | Recheck and commit pair      |
     | Read date > | Read placements and totals  |
```

## Data Model

A dated Soup placement records the Service Date, Customer ID, Soup slot, and Recipe Key.
It records portions with the explicit portion unit.
It keeps the originating Order Line, schedule revision, Meal Plan Day, Menu Week, and reviewed inputs.
The Workbook uses its existing Menu Assignments and Planning Days.

## APIs / Interfaces

The Soup preview exposes approval evidence for a supported shared pair.
The approval command carries the preview inputs and that evidence.
The dated read returns the approved placements and derived prep totals for one Service Date.

## Behavior & Domain Rules

- Approval requires an explicitly configured mapping from the dated Soup slot to prep measured in portions.
- The current slice supports a pair with one jointly eligible Recipe and both confirmed portion counts.
- Stale demand, incomplete portions, unsupported mapping, and incompatible approvals preserve all placement records.
- The generated preview stays read-only.
- A retained Recipe name describes the reviewed placement. Recipe Key identifies prep totals.

## Acceptance Criteria

- AC-UI-01. A built-runtime browser preview of two and three portions writes zero placements until approval.
- AC-CORE-01. A changed schedule, missing portions, or absent mapping prevents writes.
- AC-CORE-02. Customer Menus shows one Soup each. Production List shows five portions.
- AC-DB-01. Restart and exact reapply preserve two placement rows and the prep total.
- AC-DB-02. The existing Friday assignment and its Workbook quantity stay equal before and after approval.

## Verification Evidence

The [protected browser cases](../tools/product/tests/browser/approved-dated-soup.spec.ts) use the built Local Runtime and disposable SQLite.
They prove the five-portion preview and the legacy Friday dish count of one before approval.
Red commit `d66549a53ea9428a2848e2bc6ec0b490180c0c33` failed on the missing approval control and review evidence.
Green commit `0e750fa9ee346fa18164620080389903ff6e4ec9` passed with the same protected test blob `c21dd61c99a04f743f2e78b07d562f6692938f14`.
A deliberate occurrence count showed two in dated prep and failed the five-portion assertion.
A deliberate bypass of the reviewed schedule revision accepted the stale command and failed the rejection assertion.
A SQLite trigger that rejects the second insert rolls back the first insert.

## Reference Implementations

- [Same-Date Soup Preview](2026-12-21-same-date-soup-preview.md) defines the two-recipient preview.
- [Service Schedule Entitlement](2026-12-21-schedule-entitlements.md) defines demand authorization.
- [Workbook Parity](WORKBOOK_PARITY.md) defines the weekly occurrence counts.

## Constraints and Halt Conditions

Live package slot coverage and prep units require separate kitchen confirmation.
The synthetic fixture sets `LODYA_SOUP_APPROVAL_UNIT=portion`.
The runtime leaves approval unavailable until an operator confirms that mapping.
