# Service Schedule Entitlement

## Context & Problem

A Service Schedule stores a Delivery Allowance for one Order Line and one Customer.
A later package rule can make that saved allowance conflict with the verified purchase.
The previous editor filled in the new count as soon as it opened the saved schedule.
The previous editor accepted the new count without an acknowledgment.

1. The Kitchen User saves a Service Schedule.
2. The Local Runtime restarts with an updated exact SKU rule.
3. The Kitchen User finds the Order Line under Needs review.
4. The Kitchen User reviews the old and new counts and explicitly confirms the change.
5. Dated Demand and Soup use the corrected schedule.

## Goals

- The Kitchen User sees the saved count and the current verified count after a rule change.
- Dated Demand and Soup withhold a conflicting schedule until the Kitchen User reviews it.
- The Kitchen User can still find manual, ambiguous, and classified payment lines.

## Requirements

- CORE-01. Core uses one typed entitlement decision for an existing or proposed allowance.
- CORE-02. Core applies a configured rule only to its exact Squarespace SKU.
- CORE-03. Core rejects a conflicting proposal and requires acknowledgment to repair a saved conflict.
- DB-01. SQLite supplies exact purchase facts and uses the Core decision for status filters.
- UI-01. The editor displays both counts and requires acknowledgment for a saved conflict.

## Proposed Architecture

```text
Browser editor, discovery, demand, and Soup
                    |
              Local Runtime
               |         |
              Core     SQLite
```

Core owns the interpretation of purchase facts and allowances.
The Local Runtime supplies current configured package rules.
SQLite supplies the purchase facts and saved schedule.

## Key Interactions

```text
Kitchen User     Browser      Local Runtime        Core
     | Review ----> |           |                   |
     |              | Query --> | Evaluate saved --> |
     | <--------- Show saved and verified counts --- |
     | Confirm ---> | Save ----> | Evaluate edit ---> |
     | <----------------- Show saved result -------- |
```

## Data Model

Orders retain their existing origin, SKU, and purchased quantity.
Service Schedules retain their existing allowance, start date, skipped dates, and revision.
The configured rule supplies current evidence on each runtime start.

## APIs / Interfaces

The read contracts carry the Core entitlement decision for the current schedule.
A save uses the current purchase evidence and carries the operator's explicit confirmation when required.
The allowance confirmation field carries the acknowledgment for a saved conflict.

## Behavior & Domain Rules

- A verified fixed grant applies to a single purchased unit under its exact SKU rule.
- A verified quantity rule grants the in-range purchased quantity as days.
- A classified balance payment grants zero additional deliveries.
- A manual or ambiguous line can carry an unknown allowance or an explicitly confirmed count from 1 to 40.
- The first Service Date remains a separate scheduling fact.
- A conflicting saved allowance keeps its stored count and revision until an accepted save.

## Acceptance Criteria

- AC-CORE-01. A changed rule withholds Dated Demand and rejects an exact Soup preview for the conflicting schedule.
- AC-CORE-02. Existing fixed, quantity, payment, manual, and ambiguous cases preserve their observed outcomes.
- AC-CORE-03. A real save rejects the old count and rejects the new count until the conflict is acknowledged.
- AC-DB-01. The protected restart test finds the same line under Needs review and sees it leave Confirmed.
- AC-UI-01. The editor presents both counts and accepts the repair after the Kitchen User acknowledges it.

## Verification Evidence

The [protected browser case](../tools/product/tests/browser/schedule-entitlements.spec.ts) restarts the built Local Runtime with the same disposable SQLite database and a changed local synthetic rule.
It saves seven days before restart and verifies that discovery records the conflict after restart.
It verifies that Dated Demand and Soup withhold the schedule.
The rejected saves preserve the seven-day allowance and revision.
The acknowledged repair stores 30 days and keeps January 8 as Day 1.

Red commit `4988f00bd63ebba56675193d16e60e1a36e20bb8` failed on the missing acknowledgment.
Green commit `81c14ef691f5eca743b2ea14aa02d04f45ba352b` passed with the same protected test blob `a5d25ce34114fb4aa5e1422fefe09727b0b5f192`.
A deliberate change that made Dated Demand rely on the saved allowance reproduced a delivery for line 2 while discovery showed the conflict.
The unchanged protected test failed at the demand assertion.

## Reference Implementations

- [Service Scheduling](2026-12-21-service-scheduling.md) defines Order Lines and Service Schedules.
- [Schedule Discovery](2026-12-21-schedule-discovery.md) defines the bounded finder and schedule-based demand.

## Constraints and Halt Conditions

The editor and Soup still maintain separate bounded search requests.
The editor has paging, a status filter, and an unsaved selection.
Soup searches confirmed lines independently for each recipient.
The two browser adapters own separate response freshness and selection handling.
