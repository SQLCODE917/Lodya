# Workbook Cutover

Status: Complete.

## Context & Problem

Lodya now implements each Workbook Parity slice.

The operator still needs one final proof before the Workbook can stop serving as the backoffice tool.

A Cutover Verification seeds one empty SQLite database from the ignored Workbook export.

The Cutover Verification reads every product query through the production HTTP process.

The Cutover Verification compares each response with Core results from the same Workbook source.

A Workbook Parity Checklist records the treatment of every visible Workbook sheet.

The primary flow is:

1. The operator runs the Cutover Verification with the ignored Workbook export.
2. The Workbook Seed writes every canonical record in one SQLite transaction.
3. A second Workbook Seed attempt fails and preserves the first seed.
4. The production HTTP process opens the seeded SQLite database.
5. The Cutover Verification reads every MVP query and compares exact Core values.
6. The operator reviews the Workbook Parity Checklist and starts normal local use.

## Goals

- The operator can prove one Workbook export initializes the complete MVP database.
- The operator can prove every MVP query reads the seeded records through production boundaries.
- The operator can prove the one-time seed rejects replacement.
- The operator can identify the Lodya treatment of every visible Workbook sheet.

## Requirements

### Workbook Seed

- SE-01: The Cutover Verification must run the built Workbook Seed command against an empty database.
- SE-02: The first seed must write Recipes, Settings, Orders, Customers, and Menu Positions atomically.
- SE-03: The Cutover Verification must compare stored canonical records with Core seed records.
- SE-04: A second seed attempt must fail with the already-initialized diagnostic.
- SE-05: The failed second attempt must preserve every first-seed record.
- SE-06: The Cutover Verification must delete its temporary database after completion.

### Production Runtime

- RT-01: The Cutover Verification must start one production Local Runtime on the seeded database.
- RT-02: The runtime must serve the built Frontend and all MVP query contracts on one origin.
- RT-03: Each canonical query response must equal its Core seed records.
- RT-04: Each Derived View response must equal its Core calculation from the seed records.
- RT-05: The verification must parse each response through its Core contract.
- RT-06: The verification must close the HTTP listener and SQLite database after completion.

### Frontend

- FE-01: The built Frontend must expose every MVP workflow section.
- FE-02: Browser Workflow Tests must exercise every interactive workflow.
- FE-03: Workbook-backed browser mocks must derive from Workbook Seed records.
- FE-04: The Frontend must contain no Workbook reader or direct SQLite access.

### Documentation

- DO-01: The Workbook Parity Checklist must list every visible Workbook sheet.
- DO-02: The checklist must name each canonical record, Derived View, or exclusion.
- DO-03: The checklist must link each implemented sheet to repeatable verification.
- DO-04: The central plan must mark all thirteen slices Complete after verification passes.
- DO-05: The central plan must name no active MVP leaf TDD after cutover.

## Proposed Architecture

```text
+----------------------+       +----------------------+
| Ignored Workbook     |------>| Built Workbook Seed  |
+----------------------+       +----------+-----------+
                                           |
                                +----------v-----------+
                                | Temporary SQLite     |
                                +----------+-----------+
                                           |
                                +----------v-----------+
                                | Production Runtime   |
                                | HTTP + Frontend      |
                                +----------+-----------+
                                           |
                                +----------v-----------+
                                | Cutover Verification |
                                | Core comparisons     |
                                +----------------------+
```

The existing Workbook Seed owns canonical writes.

The existing Local Runtime owns production reads.

The Cutover Verification owns temporary orchestration and exact comparisons.

The Workbook Parity Checklist owns sheet-level scope evidence.

## Key Interactions

```text
Operator  Verification  Workbook Seed  SQLite  Runtime  Core Contracts
   |           |              |           |       |           |
   | run       |              |           |       |           |
   |---------->| seed         |           |       |           |
   |           |------------->| write     |       |           |
   |           |              |---------->|       |           |
   |           | seed again   |           |       |           |
   |           |------------->| reject    |       |           |
   |           | start                    |------>|           |
   |           | query                    |       |---------->|
   |           |<---------------------------------| parsed    |
   |<----------| pass         |           |       |           |
```

## Data Model

This slice creates no product record or SQLite table.

The Cutover Verification uses one temporary SQLite file.

The verification deletes that file after success or failure.

## APIs / Interfaces

This slice creates no product route.

The verification uses every existing MVP query contract.

The root command `npm run smoke:workbook-cutover` runs the Cutover Verification.

## Behavior & Domain Rules

The verification computes expected values from the same ignored Workbook export.

The verification stores no operational value in Git.

The verification compares complete records instead of fixed Customer, Order, or dish values.

The verification checks Frontend section identifiers without browser-specific domain calculations.

The verification reports one success line after all comparisons pass.

## Acceptance Criteria

- AC-SE-01: The private cutover smoke test proves SE-01 through SE-06.
- AC-RT-01: The private cutover smoke test proves RT-01 through RT-06.
- AC-FE-01: Build, boundary, and Browser Workflow Tests prove FE-01 through FE-04.
- AC-DO-01: Documentation review proves DO-01 through DO-05.
- AC-RE-01: The complete Check Plan passes after the cutover smoke test.

## Reference Implementations

- Seed orchestration: follow `tools/product/tests/smoke/workbook-recipe-seed.mjs`.
- Production lifecycle: follow `tools/product/tests/smoke/local-runtime.mjs`.
- Exact response parsing: follow `apps/frontend/src/adapters/http/fetch-executor.ts`.
- Workbook scope: follow `docs/2026-08-13-modernization.md`.

## Constraints and Halt Conditions

Stop if verification writes the Workbook or seeded database into Git.

Stop if verification adds a product route or canonical table.

Stop if a fixed operational Customer, Order, or dish value enters the repository.
