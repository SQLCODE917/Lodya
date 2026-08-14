# Kitchen Plan Persistence and Review

## Context & Problem

A Stored Plan is the canonical Kitchen Day Plan for one Service Date.

A Dish Requirement records one Recipe and its assignment quantity in a Stored Plan.

A Plan Revision records one accepted replacement of a Stored Plan.

The coordinated Planner returns an in-memory Kitchen Day Plan value.

The Kitchen User needs durable plans and a safe way to adjust an assignment.

This change will store complete plans and preserve revision history.

The Primary Flow is:

1. The Kitchen User generates a Kitchen Day Plan.
2. The Application Layer stores the complete plan in one transaction.
3. The Kitchen User opens the Stored Plan and its Dish Requirements.
4. The Kitchen User replaces one Customer Menu assignment with a valid Recipe.
5. The Application Layer validates the complete replacement plan.
6. SQLite stores a new Plan Revision and keeps the prior revision.

## Goals

- Kitchen Day Plans survive application restart.
- The Kitchen User can review Customer Menus and aggregated Dish Requirements.
- A manual edit preserves every hard Customer Menu constraint.
- Revision history explains each accepted plan replacement.
- Failed writes leave the current Stored Plan unchanged.

## Requirements

### Application Layer

- PA-01: The Application Layer defines a Kitchen Plan Repository Port.
- PA-02: The create use case accepts only a successful Planner result.
- PA-03: The create use case rejects an existing Stored Plan for the Service Date.
- PA-04: The replace use case validates the complete proposed Kitchen Day Plan.
- PA-05: The replace use case records a non-empty revision reason.
- PA-06: Read use cases return the current revision and revision history.

### Domain Validation

- DV-01: A Stored Plan contains one Customer Menu per Planning Scope entry.
- DV-02: A Stored Plan contains no Customer Menu outside its Planning Scope.
- DV-03: Every Customer Menu satisfies the coordinated planning hard constraints.
- DV-04: Dish Requirements equal the Recipe assignment counts in Customer Menus.
- DV-05: Daily Dish Count equals the number of Dish Requirements.
- DV-06: A manual revision makes no optimality claim.

### SQLite Adapter

- SA-01: Migrations create plan, revision, menu, meal, and Dish Requirement storage.
- SA-02: SQLite stores one current revision pointer per Service Date.
- SA-03: SQLite writes one complete revision in one transaction.
- SA-04: SQLite preserves prior Plan Revisions.
- SA-05: SQLite rejects dangling Customer, Subscription, and Recipe references.
- SA-06: SQLite returns Customer Menus and Meals in canonical order.

### HTTP API

- HA-01: The API exposes generate, read, replace, and revision-history operations.
- HA-02: The replace contract contains the full proposed Kitchen Day Plan.
- HA-03: The API returns a conflict when a Stored Plan already exists.
- HA-04: The API returns exact invalid-assignment diagnostics.

## Proposed Architecture

```text
+----------------+      +----------+      +--------------------+
| Plan Review    | ---> | HTTP API | ---> | Plan Use Cases     |
+----------------+      +----------+      +---------+----------+
                                                    |
                              +---------------------+----------------+
                              v                                      v
                      +-------+---------+                    +-------+------+
                      | Plan Validation |                    | SQLite Plan  |
                      +-----------------+                    | Repository   |
                                                             +--------------+
```

Plan Review owns Kitchen User review and edit interaction.

The HTTP API owns transport validation and result mapping.

Plan Use Cases own creation, replacement, and revision intent.

Plan Validation owns complete plan invariants.

The SQLite Plan Repository owns atomic revision persistence.

## Key Interactions

```text
Kitchen User   Plan Review   HTTP API   Replace Use Case   Validation   SQLite
     |              |            |              |              |          |
     | replace Dish |            |              |              |          |
     |------------->| full plan  |              |              |          |
     |              |----------->| replace      |              |          |
     |              |            |------------->| validate     |          |
     |              |            |              |------------->|          |
     |              |            |              | store revision          |
     |              |            |              |------------------------>|
     |<-------------| current revision          |              |          |
```

## Data Model

This change will create canonical Kitchen Day Plan storage.

```text
StoredPlan
  service_date
  current_revision_id

PlanRevision
  id
  service_date
  revision_number
  reason
  source
  planner_version
  optimal_daily_dish_count

CustomerMenu
PlannedMeal
DishRequirement
```

`source` is `planner` or `manual`.

Only a planner revision can contain `optimal_daily_dish_count`.

## APIs / Interfaces

The Kitchen Plan Repository Port stores and loads complete Plan Revisions.

The create operation requires an absent Stored Plan for the Service Date.

The replace operation requires the current revision identifier.

The current revision identifier provides optimistic conflict detection.

## Behavior & Domain Rules

Plan creation stores the Planner result and its optimal Daily Dish Count.

A manual replacement recalculates Dish Requirements and Daily Dish Count.

A manual replacement preserves the Planner's prior revision without its optimality label.

A stale current revision identifier produces a conflict without a write.

A transaction failure preserves the prior current revision pointer.

Plan Template or Recipe edits do not mutate an existing Plan Revision.

## Acceptance Criteria

- AC-PA-02: A fake-Port test rejects both Planner failure result types.
- AC-PA-01: A fake Kitchen Plan Repository satisfies the Port contract.
- AC-PA-03: A fake-Port test returns conflict for an existing Service Date.
- AC-PA-04: Tests reject every hard constraint violation after a manual edit.
- AC-PA-05: Tests reject an empty revision reason.
- AC-PA-06: Read tests return current and prior revisions in revision order.
- AC-DV-01: Tests reject a missing and duplicate Customer Menu.
- AC-DV-02: Tests reject an extra Customer Menu.
- AC-DV-03: Tests reject each coordinated planning hard constraint violation.
- AC-DV-04: Tests reject incorrect Dish Requirement quantities.
- AC-DV-05: Tests reject an incorrect Daily Dish Count.
- AC-DV-06: Manual revisions expose no optimal Daily Dish Count.
- AC-SA-01: Migration tests create all plan storage in an empty database.
- AC-SA-02: Adapter tests preserve one current revision pointer per Service Date.
- AC-SA-03: Fault tests interrupt each write stage and find no partial revision.
- AC-SA-04: A restart test reads every prior revision.
- AC-SA-05: Negative fixtures assert exact dangling-reference failures.
- AC-SA-06: Shuffled inserts produce canonical read order.
- AC-HA-01: HTTP tests cover all four operations.
- AC-HA-02: HTTP tests reject a partial replacement plan.
- AC-HA-03: HTTP tests map existing and stale revision conflicts.
- AC-HA-04: HTTP tests preserve exact invalid-assignment locations.

## Reference Implementations

- Current Diet Day record: `src/types/index.ts`.
- Current history stub: `src/repositories/history.ts`.
- Transaction ownership: `/home/serdm/gits/KoteKomi/docs/agent/architecture.md`.
- SQLite fault tests: `/home/serdm/gits/KoteKomi/packages/adapters/tests`.

## Constraints and Halt Conditions

This change excludes collaborative editing and concurrent remote users.

The Kitchen User can create a replacement revision but cannot mutate prior revisions.

Halt if a partial Plan Revision becomes visible after any tested fault point.
