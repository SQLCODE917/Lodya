# Week 2 Soup Menu Preview

## Context & Problem

Dated Demand counts a Customer's deliveries as Meal Plan Days.
A Menu Week determines Recipe eligibility for a Service Date.
Week 2 starts on the eighth day after birth.
A Customer can receive Meal Plan Day 1 on that date.
The Kitchen User needs a preview that uses both facts independently.

1. Open Soup menu preview in Service Scheduling.
2. Select an Order Line and its Service Date.
3. Enter the effective Week 2 start or confirm Week 1 for that Service Date.
4. Confirm the soup portions and select the eligible Recipes for each week.
5. Preview one soup placement and review its Recipe or diagnostic.

## Goals

- The Kitchen User sees Meal Plan Day 1 with Week 2 on its known start date.
- The Kitchen User can use a shared Recipe in either confirmed week.
- The Kitchen User sees why a placement has no Recipe or confirmed portions.

## Requirements

- UI-01. The Frontend shows one preview form in Service Scheduling.
- UI-02. The Frontend shows the Service Date, recipient, Meal Plan Day, Menu Week, soup portions, and result.
- CORE-01. Core resolves the selected Order Line through Dated Demand.
- CORE-02. Core determines Menu Week from the explicit facts in the request.
- CORE-03. Core selects one existing Recipe from the approvals for that Menu Week.
- CORE-04. Core returns an explained result when a required fact or eligible Recipe is missing.
- DB-01. The Backend reads the existing schedules and Recipe Catalog from SQLite.

## Proposed Architecture

```text
Kitchen User -> Built Frontend -> Local Runtime
                                      |
                       Core demand + soup preview
                                      |
                               Local SQLite
```

Core owns Menu Week classification, placement selection, and the HTTP contract.
Backend supplies the existing Order Ledger, Customer, Service Schedule, and Recipe Catalog Ports.
The Frontend renders the controls and the preview.

## Key Interactions

```text
Kitchen User    Frontend        Backend         Core
     | Preview      |               |              |
     |------------> | request       |              |
     |              |-------------> | resolve      |
     |              |               |------------> |
     |              |               | dated demand |
     |              |               | recipe rules |
     |              | draft result  |<------------ |
     |<------------ |<------------- |              |
```

## Data Model

The preview uses existing Order Lines, Customers, Service Schedules, and Recipes.
The Kitchen User supplies the effective date, portion count, and approved Recipe identities for the preview.
The request holds these facts in memory for one preview.
The preview adds zero SQLite records.

## APIs / Interfaces

The query accepts one Order Line, one Service Date, the Menu Week evidence, the soup portions, and two lists of approved Recipe identities.
It returns a placement or a diagnostic for that same Service Date.
Only a resolved delivery can produce a soup placement.

## Behavior & Domain Rules

- BR-01. A Service Date equal to the supplied Week 2 start classifies as Week 2.
- BR-02. The Kitchen User can confirm Week 1 for one date before any supplied Week 2 start.
- BR-03. A Week 1 confirmation on or after the supplied Week 2 start produces a conflict diagnostic.
- BR-04. A date without applicable week evidence remains unclassified.
- BR-05. An approved Recipe in both lists is eligible in both confirmed weeks.
- BR-06. Core selects the first eligible Recipe in Recipe Catalog source row order.
- BR-07. An absent or invalid soup portion confirmation yields a diagnostic without a Recipe.
- BR-08. A skipped, overlapping, unresolved, or absent delivery yields a diagnostic without a Recipe.
- BR-09. The preview uses the selected Order Line's confirmed portions for this one soup placement.

## Acceptance Criteria

- W2 verifies CORE-01 using a manual purchase, synthetic Recipes, and real SQLite in the built Local Runtime.
- W2 verifies BR-01 by scheduling the first delivery eight days after a synthetic birth fact.
- W2 submits only the effective Week 2 start.
- W2 verifies BR-05 by choosing a shared Recipe in both explicitly confirmed weeks.
- W2 verifies CORE-04 with missing week evidence, missing portions, and an empty eligible set.
- W2 verifies DB-01 by reading Production List and checking the persisted Menu Assignments count.
- A1 and A2 verify the existing scheduling contract with their frozen assertions.

## Reference Implementations

- [Dated Demand](../packages/core/src/service-scheduling.ts) owns confirmed deliveries.
- [Recipe Catalog](../packages/core/src/recipe-catalog.ts) owns Recipe identities and names.
- [Scheduling browser tests](../tools/product/tests/browser/service-scheduling.spec.ts) show the local purchase journey.

## Constraints and Halt Conditions

The app receives an effective date and does not ask for a birth date.
The confirmed Week 2 start classifies that single date in this leaf.
Further Week 2 dates require a confirmed next boundary or another accepted policy.
Real package coverage, postpartum policy beyond these date facts, and Recipe approvals remain Kitchen User decisions.
