# Service Schedule Entitlement

## Context & Problem

A Service Schedule stores a Delivery Allowance for one Order Line and one Customer.
A later package rule can make that saved allowance conflict with the verified purchase.
The current editor fills in the new count as soon as it opens the saved schedule.
The Kitchen User can save the new count without explicitly reviewing the change.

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

## Reference Implementations

- [Service Scheduling](2026-12-21-service-scheduling.md) defines Order Lines and Service Schedules.
- [Schedule Discovery](2026-12-21-schedule-discovery.md) defines the bounded finder and schedule-based demand.
