# Coordinated Kitchen Day Planning

## Context & Problem

A Planning Scope contains every Active Subscription for one Service Date.

A Customer Menu assigns Recipes to every required Meal Type for one Customer.

A Candidate Plan contains one complete Customer Menu for every Planning Scope entry.

A Valid Candidate satisfies every hard constraint in this TDD.

An Optimal Candidate has the lowest Daily Dish Count among all Valid Candidates.

A Search Budget sets a finite limit on planner exploration.

The current service creates combinations for one Diet Day independently.

Independent Customer choices cannot minimize dishes across the whole kitchen.

The current Cartesian product can also materialize an impractical candidate count.

This change will generate one coordinated Kitchen Day Plan for all active Customers.

The Primary Flow is:

1. The Kitchen User requests one Service Date.
2. The Application Layer builds the Planning Scope from Active Subscriptions.
3. The Planner assigns Recipes across all Customer Menus together.
4. The Planner rejects assignments as soon as one hard constraint fails.
5. The Planner proves one Optimal Candidate or reaches the Search Budget.
6. The Application Layer returns a complete plan or a typed failure.

## Goals

- Every active Customer receives one complete valid Customer Menu.
- The kitchen receives the lowest provable Daily Dish Count.
- Shared valid Recipes reduce the number of Dishes that the kitchen cooks.
- The same canonical input and planner version produce the same result.
- An infeasible or incomplete search never appears as an optimal plan.

## Requirements

### Planning Scope

- PS-01: The Planning Scope contains every Active Subscription for one Service Date.
- PS-02: The Planning Scope contains the selected Template Day for each Subscription.
- PS-03: The Planning Scope contains the prior Customer Menu for each Customer.
- PS-04: A missing prior Customer Menu represents no prior Recipe assignment.
- PS-05: The Planning Scope contains the canonical Recipe Catalog.
- PS-06: Scope entries use Subscription identifier order.

### Customer Menu Constraints

- CM-01: Each Planned Meal contains its exact required Recipe count.
- CM-02: Each assigned Recipe allows the Planned Meal's Meal Type.
- CM-03: Each assigned Recipe satisfies the Customer Constraints.
- CM-04: Each Fixed Recipe remains assigned to its Planned Meal.
- CM-05: Two Recipes in one Planned Meal cannot share a Within-Meal Tag.
- CM-06: Between-Day Tags cannot recur in one Meal Type on consecutive Service Dates.
- CM-07: One Customer Menu assigns one Recipe identifier at most once.

### Optimization

- OP-01: The Planner minimizes distinct Recipe identifiers across the Candidate Plan.
- OP-02: The Planner counts a Recipe once when multiple Customers receive it.
- OP-03: The Planner counts a Recipe once when it appears in multiple Meal Types.
- OP-04: Equal Daily Dish Counts use canonical assignment order as the tie-breaker.
- OP-05: Canonical assignment order uses Subscription, Meal Type, and Recipe order.
- OP-06: A successful result includes the proven minimum Daily Dish Count.

### Search Boundary

- SB-01: The Planner evaluates assignments without materializing every Customer Menu.
- SB-02: The Planner stops after the declared Search Budget.
- SB-03: The Planner returns `infeasible` after it proves no Valid Candidate exists.
- SB-04: The Planner returns `search_budget_exceeded` without an optimality claim.
- SB-05: The Planner returns no partial Customer Menu in either failure result.
- SB-06: Search counters exclude wall-clock values from deterministic results.

### Application Layer

- AP-01: The Application Layer defines a Kitchen Day Planner Port.
- AP-02: The generation use case validates every Planning Scope reference.
- AP-03: The generation use case returns success, infeasible, or search-budget results.
- AP-04: The generation use case invokes no per-Customer independent planner.

## Proposed Architecture

```text
+----------------+      +------------------+      +----------------+
| Generate Use   | ---> | Scope Builder    | ---> | Planner        |
| Case           |      +------------------+      +-------+--------+
+-------+--------+                                         |
        |                                                  v
        |                                         +--------+-------+
        +---------------------------------------->| Domain Rules   |
                                                  +----------------+
```

The Generate Use Case owns the planning operation result.

The Scope Builder loads canonical records through repository Ports.

The Planner owns coordinated assignment and optimality proof.

Domain Rules own hard constraint evaluation and Daily Dish Count.

## Key Interactions

```text
Kitchen User   Generate Use Case   Scope Builder   Planner   Domain Rules
     |                 |                |              |           |
     | generate date   |                |              |           |
     |---------------->| build scope    |              |           |
     |                 |--------------->|              |           |
     |                 |<---------------| scope        |           |
     |                 | plan                          |           |
     |                 |----------------------------->| validate  |
     |                 |                              |---------->|
     |                 |<-----------------------------| result    |
     |<----------------| complete result or typed failure         |
```

## Data Model

This change creates planner values but does not persist them.

```text
PlanningScope
  service_date
  entries[]
  recipes[]
  planner_version
  search_budget

PlanningScopeEntry
  subscription
  customer
  template_day
  prior_customer_menu

PlanningResult
  status
  kitchen_day_plan
  daily_dish_count
  explored_nodes
  planner_version
```

The success result contains a complete Kitchen Day Plan value.

Failure results contain status, explored nodes, and planner version.

## APIs / Interfaces

The Kitchen Day Planner Port accepts one canonical Planning Scope.

The success result includes every Customer Menu in Subscription identifier order.

Each Customer Menu presents Meal Types in canonical Meal Type order.

The Search Budget uses a maximum explored-node count.

## Behavior & Domain Rules

Hard constraints take precedence over the optimization objective.

The Planner can prefer an already selected Recipe only when the assignment remains valid.

The Planner proves optimality by exhausting every branch that can improve the best candidate.

The Planner compares equal candidates through the canonical assignment order.

The Planner treats Fixed Recipes as assignments before it fills open positions.

An empty Planning Scope produces a successful empty Kitchen Day Plan with zero Dishes.

## Acceptance Criteria

- AC-PS-01: A scope test includes every and only Active Subscriptions for the date.
- AC-PS-02: A scope test selects the expected Template Day for each Subscription.
- AC-PS-03: Scope tests cover present and missing prior Customer Menus.
- AC-PS-04: A missing-history fixture produces an empty prior assignment.
- AC-PS-05: A scope test contains every canonical Recipe exactly once.
- AC-PS-06: A shuffled fixture produces stable Scope entry order.
- AC-CM-01: Domain tests reject underfilled and overfilled Planned Meals.
- AC-CM-02: Domain tests reject Meal Type mismatches.
- AC-CM-03: Domain tests reject every Customer Constraint conflict.
- AC-CM-04: Domain tests reject a missing Fixed Recipe.
- AC-CM-05: Domain tests reject shared Within-Meal Tags.
- AC-CM-06: Domain tests cover matching and different prior Meal Types.
- AC-CM-07: Domain tests reject duplicate Recipe assignments for one Customer.
- AC-OP-01: A brute-force oracle proves the minimum for small fixture matrices.
- AC-OP-02: A two-Customer fixture selects one shared valid Recipe.
- AC-OP-03: A multi-meal fixture counts one shared Recipe once.
- AC-OP-04: Equal-optimum fixtures produce one canonical result.
- AC-OP-05: Shuffled inputs preserve canonical assignment order.
- AC-OP-06: Success reports the oracle's minimum Daily Dish Count.
- AC-SB-01: A test rejects calls to the legacy Cartesian product from the Planner.
- AC-SB-02: A fixture stops at the exact explored-node limit.
- AC-SB-03: An impossible fixture returns `infeasible`.
- AC-SB-04: A bounded fixture returns `search_budget_exceeded`.
- AC-SB-05: Both failure fixtures contain no Customer Menu.
- AC-SB-06: Repeated runs report identical counters without clock fields.
- AC-AP-01: A fake Planner satisfies the Kitchen Day Planner Port contract.
- AC-AP-02: Fake-Port tests reject each missing reference class.
- AC-AP-03: Use case tests cover all three result classes.
- AC-AP-04: An interaction test observes one coordinated Planner invocation.

## Reference Implementations

- Current combination service: `src/services/dietDay.service.ts`.
- Current combination tests: `src/services/dietDay.service.test.ts`.
- Current restriction service: `src/services/restrictions.service.ts`.
- Current Cartesian product: `src/services/core/cartesianProduct.ts`.

## Constraints and Halt Conditions

This change minimizes distinct Dishes and does not minimize ingredient cost or labor.

One Recipe assignment contributes one Dish quantity unit.

The protected oracle will enumerate only bounded fixtures.

Halt if the Planner cannot distinguish proof of infeasibility from budget exhaustion.

Halt if a solver dependency cannot reproduce the canonical tie-breaker.
