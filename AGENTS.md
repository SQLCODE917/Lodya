# Agent Guidelines for Lodya

## Purpose

Build Lodya as a local Kitchen Day Planner.

Optimize for explicit boundaries, deterministic planning, narrow state, and easy review.

Prefer simple code over clever abstractions.

Prefer explicit contracts over inferred behavior.

## Read Order

Before changing the repository, read:

1. This file.
2. The nearest package-level `AGENTS.md`, when one exists.
3. Every Task Guide returned by Task Routing.
4. The accepted leaf TDD named by the Task Manifest.
5. `docs/2026-08-13-modernization.md` for program context.
6. `docs/CHECK_PLAN.md` before reporting candidate completion.

## Task Routing

| Task | Read |
| --- | --- |
| writing a TDD | `docs/agent/writing-tdds.md`, `docs/agent/documentation-style.md` |
| changing documentation | `docs/agent/documentation-style.md` |
| changing Domain Core | `docs/agent/domain.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing Application Layer | `docs/agent/architecture.md`, `docs/agent/domain.md`, `docs/agent/testing.md` |
| adding or changing an Adapter | `docs/agent/adapters.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing coordinated planning | `docs/agent/planner.md`, `docs/agent/domain.md`, `docs/agent/testing.md` |
| changing the HTTP API | `docs/agent/api.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing the Web Application | `docs/agent/web.md`, `docs/agent/testing.md` |
| adding a SQLite migration | `docs/agent/migrations.md`, `docs/agent/adapters.md`, `docs/agent/testing.md` |
| changing fixtures | `docs/agent/fixtures.md`, `docs/agent/testing.md` |
| changing the Agent Harness | `docs/agent/harness.md`, `docs/agent/testing.md` |
| finishing any task | `docs/CHECK_PLAN.md`, `docs/agent/output-format.md` |

Read every matching route when one change crosses task classes.

## Authority Order

When files conflict, use this order:

1. `docs/2026-08-13-modernization.md`.
2. Accepted leaf TDDs under `docs/`.
3. `packages/domain`.
4. Versioned schemas and API contracts.
5. `packages/application`.
6. `packages/adapters`.
7. `apps/api`.
8. `apps/web`.
9. Fixtures and generated examples.

Update the higher-authority file first.

Then update dependent files in the same change.

## Project Status

Lodya is pre-release and local-only.

No existing API, database shape, file format, or UI is a published contract.

Prefer clean cutovers over compatibility branches.

Delete superseded code in the same leaf change.

Do not add dual reads, dual writes, or fallback state unless an accepted TDD requires them.

## Architecture Rule

Dependencies point inward.

```text
Web Application -> API Contracts
HTTP API -> Application Layer -> Domain Core
Adapters -> Application Layer -> Domain Core
Domain Core -> no outward package
```

The Domain Core imports no Adapter, database, HTTP, browser, or Agent Harness module.

The Application Layer defines use cases and Ports.

Adapters implement Ports.

The HTTP API is the composition root.

The Agent Harness remains outside the product dependency graph.

## Boundary Validation Rule

Domain records and Application DTOs define boundary shapes.

Every deterministic boundary validates inbound structured values.

Every deterministic boundary fails with an exact diagnostic for invalid values.

Adapters map external values through named mapping functions.

Use cases validate cross-record references before accepted writes.

## Agent Harness Rule

Implementation agents use harness commands for task state and evidence.

Implementation agents do not hand-write receipts, goal status, or retrospectives.

Run `verification-plan` before candidate verification.

Run each returned check through `run-check`.

Run `verify-checks` before claiming verification completion.

Protected artifacts remain unchanged during implementation.

## Check Plan

`docs/CHECK_PLAN.md` owns repeatable repository verification.

Run every applicable check before finishing a task.

Update the Check Plan when a new contract needs a repeatable check.

## Done Means

A change is done when its planned checks pass and its evidence chain is complete.

Done includes formatting, lint, typecheck, tests, fixtures, documentation, and boundaries.

## Output Formatting

Use `docs/agent/output-format.md` for implementation summaries.

Report checks run and checks not run.
