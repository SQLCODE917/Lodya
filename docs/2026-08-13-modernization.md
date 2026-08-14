# Lodya Modernization

## Context & Problem

Lodya is a planned local Kitchen Day Planner for a subscription meal kitchen.

The Kitchen User maintains customer menus and the kitchen's daily production plan.

A Customer receives one menu that satisfies the Customer's constraints.

A Kitchen Day Plan contains every Customer Menu for one Service Date.

A Dish is one Recipe that the kitchen must cook on one Service Date.

The Daily Dish Count is the number of distinct Recipe identifiers in a Kitchen Day Plan.

The current repository contains useful TypeScript rules and tests.

The current repository does not generate or store a complete Kitchen Day Plan.

The current repository also mixes business rules, hardcoded records, HTTP calls, and repositories.

The unfinished ZeroSheets adapter was intended to provide storage and a spreadsheet UI.

The modernization will replace those responsibilities with separate local modules.

The modernized product will use hexagonal architecture in a local monorepo.

The modernized repository will also use a deterministic Agent Harness for leaf TDD work.

The Primary Flow is:

1. The Kitchen User selects a Service Date.
2. Lodya loads every active Subscription and its Customer constraints.
3. Lodya assigns one valid Customer Menu to every active Customer.
4. Lodya minimizes the Daily Dish Count across all Customer Menus.
5. Lodya stores the Kitchen Day Plan as one atomic change.
6. The Kitchen User reviews Customer Menus and the aggregated Dish quantities.

## Goals

- The Kitchen User can operate Lodya on one local computer without an account.
- Every active Customer receives one valid Customer Menu for each Service Date.
- The kitchen receives a plan with the minimum provable Daily Dish Count.
- The Kitchen User can maintain Recipes, Customers, Plan Templates, and Subscriptions.
- The Kitchen User can review and edit a stored Kitchen Day Plan.
- The repository gives implementation agents routed, repeatable task instructions.
- The Agent Harness measures each leaf TDD execution through deterministic evidence.
- A representative workload includes thousands of stored Subscriptions and 20 active Customers.

## Requirements

### Local Product

- LP-01: The product runs on one local computer.
- LP-02: The product binds its HTTP listener to the loopback interface by default.
- LP-03: The product provides no account, login, session, role, or tenant boundary.
- LP-04: The product stores canonical product records in one local SQLite database.
- LP-05: The product starts its required local services through one root command.

### Domain Core

- DC-01: The Domain Core owns meal planning records and intrinsic rules.
- DC-02: The Domain Core imports no web, database, filesystem, or Agent Harness module.
- DC-03: The Domain Core represents a Customer separately from an account concept.
- DC-04: The Domain Core treats Customer constraints as hard planning constraints.
- DC-05: The Domain Core defines Daily Dish Count from distinct Recipe identifiers.

### Application Layer

- AL-01: The Application Layer defines product use cases and Ports.
- AL-02: The Application Layer coordinates all active Customers for one Service Date.
- AL-03: The Application Layer owns atomic Kitchen Day Plan creation.
- AL-04: Public use cases use explicit input and result DTOs.
- AL-05: The Application Layer returns typed infeasible and search-budget results.

### Adapters

- AD-01: Adapters implement Application Layer Ports.
- AD-02: Adapters validate external values before they cross a Port.
- AD-03: The SQLite Adapter owns schema migrations and record mapping.
- AD-04: Import and export Adapters own external file shapes.
- AD-05: Adapters make no meal planning decision.

### Web Application

- WA-01: The Web Application exposes local product workflows.
- WA-02: The Web Application uses validated API contracts.
- WA-03: The Web Application displays failures without hiding valid stored records.

### Agent System

- AS-01: Root agent guidance routes repeatable tasks to task-specific guidance.
- AS-02: Package guidance states each package boundary and required checks.
- AS-03: The Agent Harness remains independent from product packages.
- AS-04: Each implementation task uses one accepted leaf TDD and Task Manifest.
- AS-05: Protected acceptance tests remain frozen during implementation.
- AS-06: The Agent Harness records scope, budget, checks, goals, and repair loops.

### Modernization Program

- MP-01: Each leaf TDD defines one independently shippable change.
- MP-02: Each completed leaf removes the superseded code inside its boundary.
- MP-03: The program uses clean cutovers instead of dual-read or dual-write paths.
- MP-04: The program preserves useful current behavior through characterization tests.
- MP-05: The program retires ZeroSheets after SQLite and Web workflows replace it.

## Proposed Architecture

```text
+------------------+       +------------------+
| Web Application  | ----> | HTTP API         |
+------------------+       +--------+---------+
                               |
                               v
                      +--------+---------+
                      | Application Layer|
                      +---+-----------+--+
                          |           |
                          v           v
                  +-------+--+  +-----+----------+
                  | Domain   |  | Adapters       |
                  | Core     |  | SQLite / Files |
                  +----------+  +----------------+

+------------------+
| Agent Harness    |  repository tooling only
+------------------+
```

The Web Application owns local user interaction.

The HTTP API validates transport values and invokes Application Layer use cases.

The Application Layer coordinates use cases and defines Ports.

The Domain Core owns planning records, constraints, and optimization semantics.

Adapters connect Ports to SQLite and external files.

The Agent Harness controls implementation tasks and imports no product package.

## Key Interactions

```text
Kitchen User   Web App   HTTP API   Application   Domain Core   SQLite Adapter
     |            |         |            |             |              |
     | select day |         |            |             |              |
     |----------->| generate|            |             |              |
     |            |-------->| load scope |             |              |
     |            |         |----------->| read records|              |
     |            |         |            |--------------------------->|
     |            |         |            | optimize    |              |
     |            |         |            |------------>|              |
     |            |         |            | store atomically           |
     |            |         |            |--------------------------->|
     |            |<--------| Kitchen Day Plan          |              |
     |<-----------| menus and Dish quantities           |              |
```

```text
Human Reviewer   Task Manifest   Agent Harness   Implementing Agent   Checks
      |                |               |                 |                |
      | accept leaf TDD|               |                 |                |
      |--------------->| preflight     |                 |                |
      |                |-------------->| bounded task    |                |
      |                |               |---------------->| implement      |
      |                |               |                 |--------------->|
      |                |               | verify evidence |<---------------|
      |                |               |<----------------|                |
      |<---------------| retrospective and goal report  |                |
```

## Data Model

The existing TypeScript types are prototypes and are not published contracts.

The modernization will create these canonical records:

```text
Recipe
Customer
CustomerConstraint
PlanTemplate
Subscription
KitchenDayPlan
CustomerMenu
PlannedMeal
DishRequirement
```

A Subscription links one Customer to one Plan Template for an inclusive date range.

A Kitchen Day Plan owns the Customer Menus for one Service Date.

A Customer Menu belongs to one Subscription inside one Kitchen Day Plan.

A Planned Meal contains assigned Recipe identifiers for one meal.

A Dish Requirement aggregates one Recipe across all Customer Menus for one Service Date.

Leaf TDDs will define each stored shape before its first write boundary.

## APIs / Interfaces

The HTTP API is a local inbound Adapter.

The Web Application consumes explicit request and result contracts.

The Application Layer defines repository, transaction, and planning Ports.

The Agent Harness exposes deterministic commands for task lifecycle evidence.

Leaf TDDs will define exact contracts for each independently shippable workflow.

## Behavior & Domain Rules

Customer constraints always outrank the Daily Dish Count objective.

Lodya assigns the same Recipe to multiple Customers when every assignment is valid.

Lodya counts an assigned Recipe once in the Daily Dish Count.

Lodya solves Service Dates in chronological order when prior-day rules apply.

Lodya stores all Customer Menus for a Kitchen Day Plan in one transaction.

Lodya stores no partial Kitchen Day Plan after an infeasible or interrupted run.

Lodya returns the same result for the same canonical input and planner version.

The modernization treats the existing API, database shape, and DTOs as unpublished.

## Acceptance Criteria

- AC-LP-01: A local smoke test starts and uses the product without an account.
- AC-LP-02: A configuration test proves the default listener uses loopback.
- AC-LP-03: Contract and browser tests find no account boundary.
- AC-LP-04: An integration test reopens SQLite and reads canonical records.
- AC-LP-05: A root smoke test starts every required local service.
- AC-DC-01: Domain tests exercise records and intrinsic rules without Adapters.
- AC-DC-02: An import-boundary test rejects outward Domain Core imports.
- AC-DC-03: Domain contracts contain Customer records and no account record.
- AC-DC-04: Planner tests reject every Customer Constraint violation.
- AC-DC-05: Domain tests count distinct Recipe identifiers across Customer Menus.
- AC-AL-01: Application tests use declared Ports and use cases.
- AC-AL-02: An Application test plans at least two Customers together.
- AC-AL-03: A fault test proves Kitchen Day Plan creation is atomic.
- AC-AL-04: Public use case tests parse explicit input and result DTOs.
- AC-AL-05: Tests distinguish infeasible and search-budget results.
- AC-AD-01: Adapter contract tests prove each implementation satisfies its Port.
- AC-AD-02: Negative Adapter fixtures assert exact validation failures.
- AC-AD-03: Migration and mapping tests verify the SQLite Adapter boundary.
- AC-AD-04: File fixture tests verify import and export Adapter boundaries.
- AC-AD-05: Static tests reject planning decisions inside Adapters.
- AC-WA-01: Browser tests cover every workflow named in the leaf TDDs.
- AC-WA-02: Browser and API tests share the same validated contracts.
- AC-WA-03: Browser tests preserve stored records after visible failures.
- AC-AS-01: A static test proves every declared task route resolves to guidance.
- AC-AS-02: Static tests verify each package boundary and check list.
- AC-AS-03: Import tests prove product packages and Agent Harness stay independent.
- AC-AS-04: Harness tests reject implementation without an accepted leaf TDD.
- AC-AS-05: Scope tests reject changes to Protected Acceptance Tests.
- AC-AS-06: A retrospective fixture reports first-pass status and repair loops.
- AC-MP-01: Every Task Manifest names exactly one leaf TDD.
- AC-MP-02: Each leaf verification rejects dead superseded code in its boundary.
- AC-MP-03: Static checks reject declared dual-read and dual-write patterns.
- AC-MP-04: Each migrated rule has a characterization or replacement contract test.
- AC-MP-05: Final checks find no ZeroSheets dependency, type, configuration, or guide.

## Reference Implementations

- Agent guidance: `/home/serdm/gits/KoteKomi/AGENTS.md`.
- TDD style: `/home/serdm/gits/KoteKomi/docs/agent/writing-tdds.md`.
- Agent Harness: `/home/serdm/gits/KoteKomi/packages/devtools`.
- Current combination rules: `src/services/dietDay.service.ts`.
- Current restriction rules: `src/services/restrictions.service.ts`.
- Current subscription prototype: `src/repositories/subscriptions.repository.ts`.

## Constraints and Halt Conditions

The implementation sequence uses these leaf TDDs:

1. `2026-08-13-agent-guidance-and-harness.md`.
2. `2026-08-13-monorepo-boundaries.md`.
3. `2026-08-13-recipe-catalog.md`.
4. `2026-08-13-customer-constraints.md`.
5. `2026-08-13-plan-templates-and-subscriptions.md`.
6. `2026-08-13-coordinated-kitchen-day-planning.md`.
7. `2026-08-13-kitchen-plan-review.md`.
8. `2026-08-13-local-kitchen-ui.md`.
9. `2026-08-13-import-export-and-zerosheets-retirement.md`.
10. `2026-08-13-scale-verification.md`.

An implementation agent must not implement this program from this central TDD alone.

The Human Reviewer must accept each leaf TDD before its implementation begins.

Halt if a leaf requires more than six architectural components.

Halt if a proposed compatibility path creates two canonical sources for one record.
