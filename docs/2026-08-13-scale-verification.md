# Scale Verification

## Context & Problem

A Scale Fixture is a deterministic canonical record set for performance verification.

The Baseline Profile records the machine and runtime used for a benchmark result.

A Scale Report records measured runtime, memory, search, and database behavior.

Lodya expects low thousands of stored Subscriptions and 20 Active Subscriptions.

Functional fixtures alone cannot prove that the local product remains usable at that scale.

This change will create a repeatable scale gate without changing product meaning.

The Primary Flow is:

1. A developer creates a database from the versioned Scale Fixture.
2. The scale command verifies record counts and reference integrity.
3. The command runs representative read, write, and planning workflows.
4. The command records wall time, peak memory, and planner counters.
5. The command compares results with declared budgets.
6. The command writes deterministic metadata and a human-readable Scale Report.

## Goals

- A developer can reproduce the expected Lodya workload locally.
- The Kitchen User can plan one day for 20 Active Subscriptions within the declared budget.
- Catalog and schedule screens remain responsive with thousands of stored records.
- The report separates deterministic counters from machine-dependent measurements.
- A regression identifies the exact workflow and exceeded budget.

## Requirements

### Scale Fixture

- SF-01: The Scale Fixture contains 2,000 valid Subscriptions.
- SF-02: The target Service Date has exactly 20 Active Subscriptions.
- SF-03: The Scale Fixture contains at least 100 Recipes across all Meal Types.
- SF-04: Every Active Subscription has a feasible coordinated Customer Menu.
- SF-05: The fixture has a known minimum Daily Dish Count from construction.
- SF-06: The fixture generator produces byte-identical output for one version.

### Workflow Set

- WS-01: The scale command measures Recipe listing.
- WS-02: The scale command measures Active Subscription loading.
- WS-03: The scale command measures one coordinated Kitchen Day Plan.
- WS-04: The scale command measures Stored Plan creation and reload.
- WS-05: Each workflow starts from a declared database snapshot.

### Deterministic Budgets

- DB-01: Planning explores no more than 1,000,000 search nodes.
- DB-02: Planning materializes no collection of every possible Customer Menu.
- DB-03: Active Subscription loading uses bounded database queries.
- DB-04: Every workflow returns the expected canonical record counts.
- DB-05: Planning returns the Scale Fixture's known minimum Daily Dish Count.

### Machine Budgets

- MB-01: The Baseline Profile records CPU, memory, operating system, Node, and SQLite.
- MB-02: Recipe listing completes within 250 milliseconds on the Baseline Profile.
- MB-03: Active Subscription loading completes within 250 milliseconds on the Baseline Profile.
- MB-04: One-day coordinated planning completes within 10 seconds on the Baseline Profile.
- MB-05: Stored Plan creation and reload completes within 500 milliseconds.
- MB-06: The full workflow uses no more than 512 MiB peak resident memory.

### Scale Report

- SR-01: The Scale Report records fixture and code revision digests.
- SR-02: The Scale Report records each deterministic counter and machine measurement.
- SR-03: The Scale Report marks each budget as pass or fail.
- SR-04: The Scale Report uses stable workflow order.
- SR-05: The scale command exits nonzero when one budget fails.

## Proposed Architecture

```text
+----------------+      +----------------+      +------------------+
| Scale Fixture  | ---> | Scale Runner   | ---> | Product Use Cases|
+----------------+      +-------+--------+      +---------+--------+
                                |                         |
                                v                         v
                        +-------+--------+        +-------+--------+
                        | Measurements |        | SQLite Fixture  |
                        +-------+--------+        +----------------+
                                |
                                v
                        +-------+--------+
                        | Scale Report   |
                        +----------------+
```

The Scale Fixture owns deterministic workload records.

The Scale Runner owns workflow order and budget evaluation.

Product Use Cases execute unchanged production behavior.

Measurements collect planner counters, wall time, and peak memory.

The SQLite Fixture provides a disposable canonical store.

The Scale Report presents results and diagnostics.

## Key Interactions

```text
Developer   Scale Runner   SQLite Fixture   Product Use Cases   Scale Report
    |             |               |                 |                |
    | run scale   |               |                 |                |
    |------------>| load fixture  |                 |                |
    |             |-------------->|                 |                |
    |             | workflows     |                 |                |
    |             |-------------------------------->|                |
    |             | collect and compare             |                |
    |             |------------------------------------------------>|
    |<------------| pass or exact budget failures                    |
```

## Data Model

The Scale Fixture contains canonical import records and expected outcomes.

```text
BaselineProfile
  cpu
  memory_bytes
  operating_system
  node_version
  sqlite_version

WorkflowMeasurement
  workflow_id
  duration_ms
  peak_resident_bytes
  deterministic_counters
  budget_results

ScaleReport
  fixture_digest
  code_revision
  baseline_profile
  measurements[]
  status
```

Scale Reports are verification records and not canonical product records.

## APIs / Interfaces

The root scale command accepts a fixture version and output paths.

The command writes machine-readable JSON and human-readable Markdown.

The Planner exposes explored-node counts through its existing result contract.

## Behavior & Domain Rules

The Scale Runner uses production use cases and disposable Adapters.

The Scale Runner performs one warm-up before measured workflow runs.

The Scale Runner reports machine budgets only for a matching Baseline Profile class.

The Scale Runner always enforces deterministic budgets.

The Scale Runner preserves failure measurements in the Scale Report.

## Acceptance Criteria

- AC-SF-01: Fixture tests count exactly 2,000 valid Subscriptions.
- AC-SF-02: The target date query returns exactly 20 Active Subscriptions.
- AC-SF-03: Fixture tests cover every Meal Type with at least 100 Recipes total.
- AC-SF-04: The Planner returns success for the Scale Fixture.
- AC-SF-05: The Planner reports the fixture's known minimum Daily Dish Count.
- AC-SF-06: Two fixture builds have the same SHA-256 digest.
- AC-WS-05: Tests prove each workflow restores its declared snapshot.
- AC-WS-01: A Scale Report contains one Recipe listing measurement.
- AC-WS-02: A Scale Report contains one Active Subscription measurement.
- AC-WS-03: A Scale Report contains one coordinated planning measurement.
- AC-WS-04: A Scale Report contains one Stored Plan measurement.
- AC-DB-01: The Scale Report records at most 1,000,000 explored nodes.
- AC-DB-02: Instrumentation rejects legacy combination materialization.
- AC-DB-03: Query tracing reports the declared bounded query count.
- AC-DB-04: Every workflow reports exact expected record counts.
- AC-DB-05: The Scale Report contains the known minimum Daily Dish Count.
- AC-MB-01: The report rejects a missing Baseline Profile field.
- AC-MB-02: A matching profile enforces the Recipe listing budget.
- AC-MB-03: A matching profile enforces the Active Subscription loading budget.
- AC-MB-04: A matching profile enforces the planning time budget.
- AC-MB-05: A matching profile enforces the Stored Plan time budget.
- AC-MB-06: A matching profile enforces the peak memory budget.
- AC-SR-01: Report tests preserve fixture and code revision digests.
- AC-SR-02: Report tests preserve counters and measurements for every workflow.
- AC-SR-03: Report tests mark every declared budget as pass or fail.
- AC-SR-04: Shuffled measurements render in stable workflow order.
- AC-SR-05: A fixture budget failure produces a nonzero exit.

## Reference Implementations

- Planner counters: `docs/2026-08-13-coordinated-kitchen-day-planning.md`.
- Current Recipe fixture: `src/data/recipes.ts`.
- Current Subscription fixture: `src/data/subscriptions.ts`.
- Harness retrospective pattern: `/home/serdm/gits/KoteKomi/docs/2026-08-06-agent-retrospective-metrics.md`.

## Constraints and Halt Conditions

The Baseline Profile will be recorded before performance acceptance freezes.

Continuous integration will enforce deterministic budgets on all runners.

Continuous integration will enforce machine budgets only on a matching runner class.

Halt if the Scale Fixture's minimum Daily Dish Count lacks an independent proof.
