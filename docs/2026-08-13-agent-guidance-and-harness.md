# Agent Guidance and Harness

## Context & Problem

An Implementation Agent changes Lodya under a bounded Task Manifest.

Task Routing maps a repeatable task to the guidance that governs that task.

A Task Guide contains boundary rules and checks for one repeatable task class.

The Agent Harness validates task scope and records deterministic execution evidence.

A Protected Acceptance Test defines black-box behavior before implementation begins.

A Task Receipt records one execution event and hashes its referenced evidence.

The current repository has no agent guidance, Task Routing, or Agent Harness.

KoteKomi contains a working harness, but its paths and commands name KoteKomi.

This change will port the concepts and behavior through a Lodya project adapter.

The Primary Flow is:

1. A Human Reviewer accepts one leaf TDD and its Protected Acceptance Tests.
2. The Human Reviewer creates a Task Manifest for the leaf TDD.
3. The Implementation Agent reads the root Task Routing entry and Task Guides.
4. The Agent Harness validates scope, budget, lifecycle, and required checks.
5. The Implementation Agent changes only allowed paths and runs planned checks.
6. The Agent Harness writes receipts, a goal report, and a retrospective.

## Goals

- An Implementation Agent can discover every instruction required for its task.
- Repeated Lodya tasks follow the same boundaries and verification steps.
- A Human Reviewer can audit every implementation claim from hashed evidence.
- Each leaf TDD reports first-pass status, repair loops, and failure classes.
- Product packages remain independent from repository development tooling.

## Requirements

### Root Agent Guidance

- RG-01: Root guidance defines purpose, read order, Task Routing, and authority order.
- RG-02: Root guidance routes TDD writing to TDD and documentation Task Guides.
- RG-03: Root guidance routes Domain Core changes to domain, architecture, and test guides.
- RG-04: Root guidance routes Application Layer changes to architecture and test guides.
- RG-05: Root guidance routes Adapter changes to adapter, architecture, and test guides.
- RG-06: Root guidance routes planner changes to planner, domain, and test guides.
- RG-07: Root guidance routes API changes to API, architecture, and test guides.
- RG-08: Root guidance routes Web Application changes to web and test guides.
- RG-09: Root guidance routes migration changes to migration, adapter, and test guides.
- RG-10: Root guidance routes fixture changes to fixture and test guides.
- RG-11: Root guidance routes harness tasks to harness and test guides.
- RG-12: Root guidance routes task completion to the repository Check Plan.

### Task Guides

- TG-01: Every Task Guide names its boundary, forbidden dependencies, and checks.
- TG-02: Package guidance links to the Task Guides required for that package.
- TG-03: A static index lists every Task Guide and its owning task route.
- TG-04: Product terminology uses one canonical term per concept.
- TG-05: The TDD Task Guide preserves KoteKomi's current TDD structure and sizing gate.

### Agent Harness

- AH-01: The Agent Harness runs as repository development tooling.
- AH-02: The Agent Harness imports no Lodya product package.
- AH-03: Lodya product packages import no Agent Harness module.
- AH-04: The port preserves manifest, preflight, scope, budget, and lifecycle checks.
- AH-05: The port preserves verification planning and recorded check execution.
- AH-06: The port preserves receipts, goal coverage, retrospectives, and chain status.
- AH-07: A Lodya adapter owns repository paths, package commands, and check rules.
- AH-08: Harness commands use argument arrays for external commands.
- AH-09: Harness output uses stable machine-readable serialization.
- AH-10: Expected invalid input returns a diagnostic without a traceback.

### Task Evidence

- TE-01: A versioned Task Manifest names one accepted leaf TDD.
- TE-02: A Task Manifest pins each Protected Acceptance Test by SHA-256.
- TE-03: A Task Manifest defines allowed paths and finite change budgets.
- TE-04: A verification plan maps changed paths to every required check.
- TE-05: Check records preserve exact arguments, result, log path, and log digest.
- TE-06: Task Receipts form a verifiable SHA-256 chain.
- TE-07: Runtime receipts live outside canonical product storage.

### TDD Metrics

- TM-01: A retrospective records whether the first candidate passed acceptance.
- TM-02: A retrospective counts candidate and repair attempts.
- TM-03: A retrospective classifies each failure.

The failure classes are implementation, specification, oracle, tooling, and operator.
- TM-04: A retrospective records scope, budget, and verification completion.
- TM-05: A retrospective records elapsed time and production diff lines.
- TM-06: A goal report links every completed goal to hashed evidence.
- TM-07: Reports expose separate metrics instead of one effectiveness score.

## Proposed Architecture

```text
+----------------+       +----------------+       +------------------+
| Root Guidance  | ----> | Task Guide     | ----> | Implementing Agent|
+----------------+       +----------------+       +---------+--------+
                                                            |
                                                            v
+----------------+       +----------------+       +---------+--------+
| Task Records   | <---- | Agent Harness  | ----> | Git and Checks   |
+----------------+       +----------------+       +------------------+
```

Root Guidance owns read order, authority order, and Task Routing.

Task Guides own repeatable task instructions.

The Implementation Agent owns changes inside the Task Manifest boundary.

The Agent Harness owns deterministic gates and record creation.

Task Records store manifests, receipts, goal reports, and retrospectives.

Git and Checks provide repository state and verification results.

## Key Interactions

```text
Human Reviewer   Root Guidance   Agent Harness   Implementation Agent   Checks
      |                |               |                   |               |
      | accept task    |               |                   |               |
      |------------------------------->| preflight         |               |
      |                |<--------------| route reads       |               |
      |                |-------------->|                   |               |
      |                |               |------------------>| edit          |
      |                |               | verification plan |               |
      |                |               |---------------------------------->|
      |                |               |<----------------------------------|
      |<-------------------------------| receipts and retrospective        |
```

## Data Model

The repository will version Task Manifest schemas and Task Manifests.

Runtime Task Receipts and check logs will use a configured local state directory.

```text
TaskManifest
  task_id
  tdd_path
  allowed_paths[]
  protected_artifacts[]
  acceptance_commands[]
  retained_commands[]
  budget

TaskReceipt
  task_id
  record_kind
  result
  created_at
  git
  input_records
  artifacts
  fields

TaskRetrospective
  first_candidate_passed
  repair_attempts
  failure_classes
  scope_status
  budget_status
  verification_status
```

## APIs / Interfaces

The root command exposes the ported harness commands through one stable prefix.

Task Routing uses a Markdown table with task names and required Task Guides.

The root Task Routing table contains these exact routes:

| Task | Required reads |
| --- | --- |
| writing a TDD | `docs/agent/writing-tdds.md`, `docs/agent/documentation-style.md` |
| changing documentation | `docs/agent/documentation-style.md` |
| changing Domain Core | `domain.md`, `architecture.md`, `testing.md` |
| changing Application Layer | `architecture.md`, `domain.md`, `testing.md` |
| adding or changing an Adapter | `adapters.md`, `architecture.md`, `testing.md` |
| changing coordinated planning | `planner.md`, `domain.md`, `testing.md` |
| changing the HTTP API | `api.md`, `architecture.md`, `testing.md` |
| changing the Web Application | `web.md`, `testing.md` |
| adding a SQLite migration | `migrations.md`, `adapters.md`, `testing.md` |
| changing fixtures | `fixtures.md`, `testing.md` |
| changing the Agent Harness | `harness.md`, `testing.md` |
| finishing any task | `docs/CHECK_PLAN.md`, `output-format.md` |

Unqualified Task Guide names in this table resolve under `docs/agent/`.

The verification planner returns ordered checks with exact argument arrays.

The retrospective returns deterministic JSON and Markdown views.

## Behavior & Domain Rules

The Implementation Agent reads the route for every task class in its change.

The Implementation Agent uses all Task Guides returned by those routes.

The Agent Harness rejects a changed path outside the Task Manifest scope.

The Agent Harness rejects candidate completion when a required check lacks a passing record.

The Agent Harness preserves failed attempt evidence for retrospective analysis.

The Human Reviewer owns specification and Protected Acceptance Test changes.

The Implementation Agent writes task state through harness commands.

## Acceptance Criteria

- AC-RG-01: Static tests find purpose, read order, Task Routing, and authority order.
- AC-RG-02: Static tests resolve the TDD route to both required Task Guides.
- AC-RG-03: Static tests resolve every product package route.
- AC-RG-04: Static tests resolve Application Layer changes to both required guides.
- AC-RG-05: Static tests resolve Adapter changes to all three required guides.
- AC-RG-06: Static tests resolve planner changes to the planner Task Guide.
- AC-RG-07: Static tests resolve API changes to all required guides.
- AC-RG-08: Static tests resolve Web Application changes to both required guides.
- AC-RG-09: Static tests resolve migration changes to all required guides.
- AC-RG-10: Static tests resolve fixture changes to both required guides.
- AC-RG-11: Static tests resolve harness changes to both required guides.
- AC-RG-12: Static tests resolve completion work to the Check Plan.
- AC-TG-01: Static tests find boundary, forbidden dependency, and check sections.
- AC-TG-02: Package guidance tests resolve every linked Task Guide.
- AC-TG-03: Static tests prove every routed Task Guide appears in the index.
- AC-TG-04: A terminology test rejects declared synonyms for canonical terms.
- AC-TG-05: A fixture TDD fails when its architecture exceeds the sizing gate.
- AC-AH-01: A package test invokes the Agent Harness without starting Lodya.
- AC-AH-02: Import tests reject product imports from the Agent Harness.
- AC-AH-03: Import tests reject Agent Harness imports from product packages.
- AC-AH-04: Ported protected tests cover all five named gates.
- AC-AH-05: A fixture proves every planned check has one matching passing record.
- AC-AH-06: A fixture proves receipt digest mismatch blocks chain readiness.
- AC-AH-07: Fixture configuration replaces every KoteKomi path and command.
- AC-AH-08: Command tests prove external arguments bypass shell parsing.
- AC-AH-09: Repeated fixtures produce byte-identical stable JSON fields.
- AC-AH-10: Invalid-input tests return diagnostics without tracebacks.
- AC-TE-01: Manifest tests reject a missing or unaccepted leaf TDD reference.
- AC-TE-02: Manifest validation rejects a protected digest mismatch.
- AC-TE-03: Scope and budget fixtures fail independently.
- AC-TE-04: Changed-path fixtures produce the complete expected check plan.
- AC-TE-05: Check records preserve exact arguments, results, paths, and digests.
- AC-TE-06: Chain tests verify every referenced receipt digest.
- AC-TE-07: A repository test finds no runtime receipt in product storage.
- AC-TM-01: A first-pass fixture reports a passing first candidate.
- AC-TM-02: A repair fixture reports the exact repair count.
- AC-TM-03: A mixed fixture reports each failure class separately.
- AC-TM-04: A fixture reports scope, budget, and verification states separately.
- AC-TM-05: A fixture reports exact elapsed time and production diff lines.
- AC-TM-06: A goal fixture links each completed goal to matching hashed evidence.
- AC-TM-07: Report schemas contain no aggregate effectiveness score.

## Reference Implementations

- Root routing: `/home/serdm/gits/KoteKomi/AGENTS.md`.
- Harness boundary: `/home/serdm/gits/KoteKomi/packages/devtools/AGENTS.md`.
- Harness source: `/home/serdm/gits/KoteKomi/packages/devtools/src/kotekomi_devtools`.
- Harness contracts: `/home/serdm/gits/KoteKomi/packages/devtools/tests/acceptance`.
- Copyable routing guidance: `/home/serdm/gits/KoteKomi/docs/agent-harness/h9`.

## Constraints and Halt Conditions

The port will retain Python for the first parity release.

The port will preserve behavior before it renames the executable or Python package.

The port will create fresh Lodya Task Manifests and runtime receipts.

The port will not copy KoteKomi runtime receipts or roadmap state.

Halt if a required KoteKomi behavior has no protected acceptance test.

Halt if Lodya configuration cannot replace a KoteKomi-specific path rule.
