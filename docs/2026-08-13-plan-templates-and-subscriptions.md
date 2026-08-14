# Plan Templates and Subscriptions

## Context & Problem

A Plan Template defines required Recipe counts for each Meal Type and day position.

A Fixed Recipe is a Recipe that a Plan Template requires in one Planned Meal.

A Subscription assigns one Customer to one Plan Template for an inclusive date range.

An Active Subscription contains a Service Date inside that range.

The current `Diet` type mixes a template with generated Recipe history.

The current Subscription adapter depends on unfinished ZeroSheets HTTP access.

This change will create separate canonical Plan Template and Subscription records.

The Primary Flow is:

1. The Kitchen User creates a Plan Template with daily Meal requirements.
2. The Kitchen User assigns the Plan Template to a Customer through a Subscription.
3. The Application Layer validates all Customer and Recipe references.
4. SQLite stores both records through their repository Ports.
5. A planner query loads all Active Subscriptions for one Service Date.
6. The query returns each Subscription with its referenced canonical records.

## Goals

- The Kitchen User can maintain reusable Plan Templates.
- The Kitchen User can schedule a Customer with an inclusive Subscription range.
- The planner can load all Active Subscriptions for one Service Date.
- Generated Customer Menus remain separate from Plan Templates.

## Requirements

### Plan Template Domain

- PT-01: A Plan Template has a stable identifier and non-empty name.
- PT-02: A Plan Template contains one or more ordered Template Days.
- PT-03: A Template Day defines a non-negative required count for every Meal Type.
- PT-04: A Planned Meal cannot contain more Fixed Recipes than its required count.
- PT-05: Every Fixed Recipe must allow the Planned Meal's Meal Type.
- PT-06: A Plan Template repeats its Template Days in declared order.

### Subscription Domain

- SD-01: A Subscription has a stable identifier.
- SD-02: A Subscription references one Customer and one Plan Template.
- SD-03: A Subscription has inclusive start and end Service Dates.
- SD-04: The start Service Date cannot follow the end Service Date.
- SD-05: A Customer can have at most one Active Subscription per Service Date.

### Application Layer

- PA-01: The Application Layer defines Plan Template and Subscription Repository Ports.
- PA-02: Write use cases reject missing Customer, Plan Template, or Recipe references.
- PA-03: The active query uses inclusive date comparison.
- PA-04: The active query returns Subscription identifiers in deterministic order.
- PA-05: The query returns canonical records through an explicit planning DTO.

### SQLite Adapter

- PS-01: Migrations create Plan Template and Subscription storage.
- PS-02: SQLite enforces all stored references.
- PS-03: SQLite prevents overlapping Subscriptions for one Customer.
- PS-04: SQLite preserves Template Day order across restart.

### HTTP API

- PH-01: The API exposes list, create, and update operations for both record types.
- PH-02: The API validates Service Dates as real calendar dates.
- PH-03: The API returns a conflict for overlapping Customer Subscriptions.

## Proposed Architecture

```text
+----------------+      +----------+      +-------------------+
| Schedule Screen| ---> | HTTP API | ---> | Schedule Use Cases|
+----------------+      +----------+      +---------+---------+
                                                   |
                         +-------------------------+---------------------+
                         v                                               v
                 +-------+--------+                              +-------+------+
                 | Schedule Rules |                              | SQLite Repos |
                 +----------------+                              +--------------+
```

The Schedule Screen owns Plan Template and Subscription interaction.

The HTTP API owns transport and Service Date validation.

Schedule Use Cases own reference validation and active queries.

Schedule Rules own intrinsic ranges and Template Day selection.

SQLite Repositories own canonical persistence and overlap enforcement.

## Key Interactions

```text
Planner   Active Query   Subscription Repo   Customer Repo   Template Repo
   |            |                |                 |               |
   | date scope |                |                 |               |
   |----------->| find active    |                 |               |
   |            |--------------->|                 |               |
   |            | load references|                 |               |
   |            |--------------------------------->|               |
   |            |------------------------------------------------>|
   |<-----------| ordered planning DTOs                            |
```

## Data Model

The current `Diet`, `DietDay`, and `Subscription` types are prototypes.

```text
PlanTemplate
  id
  name
  template_days[]

TemplateDay
  position
  meal_requirements[]

MealRequirement
  meal_type
  required_recipe_count
  fixed_recipe_ids[]

Subscription
  id
  customer_id
  plan_template_id
  start_date
  end_date
```

The active query selects Subscriptions by inclusive date containment.

## APIs / Interfaces

Repository Ports can list, find, insert, and replace their canonical records.

The active planning DTO contains Subscription, Customer, and selected Template Day values.

The planning DTO contains no SQLite row or HTTP request shape.

## Behavior & Domain Rules

Template Day position zero applies on a Subscription's start Service Date.

Later Service Dates select positions by elapsed calendar days modulo template length.

Fixed Recipes consume required Recipe positions before planner assignment.

Plan Template edits affect future planning runs and do not rewrite stored plans.

Subscription range edits affect future planning queries.

## Acceptance Criteria

- AC-PT-02: Domain tests reject an empty Template Day collection.
- AC-PT-01: Domain tests reject empty Plan Template identifiers and names.
- AC-PT-03: Domain tests reject missing and negative Meal Type counts.
- AC-PT-04: Domain tests reject excess Fixed Recipes.
- AC-PT-05: Domain tests reject a Fixed Recipe with an incompatible Meal Type.
- AC-PT-06: Domain tests prove template repetition after the final position.
- AC-SD-01: Domain tests reject an empty Subscription identifier.
- AC-SD-02: Domain tests require one Customer and one Plan Template reference.
- AC-SD-03: Domain tests prove both range endpoints are inclusive Service Dates.
- AC-SD-04: Domain tests reject reversed Service Date ranges.
- AC-SD-05: Application and Adapter tests reject each overlap shape.
- AC-PA-01: Fake repositories satisfy both declared Port contracts.
- AC-PA-02: Fake-Port tests cover every missing reference class.
- AC-PA-03: Tests include the start date, end date, and adjacent dates.
- AC-PA-04: A fixture proves deterministic Subscription order.
- AC-PA-05: Planning DTO tests contain canonical records and no Adapter values.
- AC-PS-01: Migration tests create all canonical storage from an empty database.
- AC-PS-02: Negative Adapter fixtures assert exact reference failures.
- AC-PS-03: Adapter tests reject enclosing, enclosed, and touching overlaps.
- AC-PS-04: A restart test preserves Template Day and Fixed Recipe order.
- AC-PH-01: HTTP tests cover both record types and all operations.
- AC-PH-02: HTTP tests reject malformed and impossible calendar dates.
- AC-PH-03: HTTP tests map an overlap to a conflict result.

## Reference Implementations

- Current template prototypes: `src/types/index.ts`.
- Current subscription logic: `src/repositories/subscriptions.repository.ts`.
- Current date helpers: `src/services/core/utils.ts`.
- Current template fixture: `src/data/subscriptions.ts`.

## Constraints and Halt Conditions

The Service Date uses a calendar date without a time or time zone.

This change excludes pauses, cancellations, delivery addresses, and billing state.

Halt if the business requires two active Plan Templates for one Customer and date.
