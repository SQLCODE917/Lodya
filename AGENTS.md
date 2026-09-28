# Agent Guidelines for Lodya

## Purpose

Build Lodya as a local commercial-kitchen backoffice tool.

Reach Google Sheets Workbook Parity before adding automated planning.

Prefer simple code, explicit contracts, semantic HTML, and deterministic local behavior.

## Read Order

Before changing the repository, read:

1. This file.
2. The nearest package-level `AGENTS.md`, when one exists.
3. Every Task Guide returned by Task Routing.
4. The accepted leaf TDD named by the Task Manifest.
5. `docs/2026-08-13-modernization.md` for current product context.
6. `docs/CHECK_PLAN.md` before reporting candidate completion.

## Task Routing

| Task | Read |
| --- | --- |
| writing a TDD | `docs/agent/writing-tdds.md`, `docs/agent/documentation-style.md` |
| changing documentation | `docs/agent/documentation-style.md` |
| implementing an end-to-end Vertical Slice | `docs/agent/vertical-slices.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing Core | `docs/agent/domain.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| adding or changing a Core command or query | `docs/agent/use-cases.md`, `docs/agent/domain.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing Backend persistence | `docs/agent/adapters.md`, `docs/agent/migrations.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing Backend HTTP | `docs/agent/api.md`, `docs/agent/network-contracts.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| adding or changing a First-Party Network Contract | `docs/agent/network-contracts.md`, `docs/agent/api.md`, `docs/agent/architecture.md`, `docs/agent/testing.md` |
| changing Frontend | `docs/agent/web.md`, `docs/agent/network-contracts.md`, `docs/agent/testing.md` |
| adding or changing a tabular workflow | `docs/agent/tables.md`, `docs/agent/web.md`, `docs/agent/network-contracts.md`, `docs/agent/testing.md` |
| mapping a Workbook sheet | `docs/agent/workbook-imports.md`, `docs/agent/adapters.md`, `docs/agent/fixtures.md`, `docs/agent/testing.md` |
| adding or changing a Derived View | `docs/agent/derived-views.md`, `docs/agent/use-cases.md`, `docs/agent/domain.md`, `docs/agent/testing.md` |
| changing fixtures | `docs/agent/fixtures.md`, `docs/agent/testing.md` |
| changing the Agent Harness | `docs/agent/harness.md`, `docs/agent/testing.md` |
| finishing any task | `docs/CHECK_PLAN.md`, `docs/agent/output-format.md` |

Read every matching route when one change crosses task classes.

## Authority Order

When files conflict, use this order:

1. `docs/2026-08-13-modernization.md`.
2. The accepted leaf TDD under `docs/`.
3. `packages/core`.
4. `apps/backend`.
5. `apps/frontend`.
6. Fixtures and generated examples.

Update the higher-authority file first.

Update dependent files in the same change.

## Project Status

Lodya is pre-release and local-only.

No API, database shape, file format, or UI is a published contract.

Prefer clean cutovers over compatibility branches.

Delete superseded product code in the same leaf change.

Do not add dual reads, dual writes, or fallback state without an accepted TDD.

## Architecture Rule

Dependencies point toward Core.

```text
Backend -> Core <- Frontend
```

Core owns domain records, use cases, Ports, and First-Party Network Contracts.

Backend owns SQLite, external mapping, HTTP, and runtime composition.

Frontend owns semantic HTML, CSS Modules, and browser TypeScript.

Backend and Frontend do not import each other.

The Agent Harness remains outside the product dependency graph.

## Boundary Validation Rule

Core records and DTOs define boundary shapes.

Every deterministic boundary validates inbound structured values.

Every deterministic boundary fails with an exact diagnostic for invalid values.

Backend maps external values through named mapping functions.

Core use cases validate cross-record references before accepted writes.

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

Done includes formatting, lint, typecheck, tests, documentation, and boundaries.

## Output Formatting

Use `docs/agent/output-format.md` for implementation summaries.

Report checks run and checks not run.
