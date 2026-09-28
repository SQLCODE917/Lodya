# Repeatable Vertical Slice Guidance

## Context & Problem

Lodya will implement Workbook Parity through small end-to-end changes.

The repository has package guides but lacks repeatable guides for the work inside each slice.

The current HTTP guide assigns request validation to Backend handlers.

That rule permits Backend and Frontend to duplicate first-party network contracts.

The current Frontend guide does not separate pure interaction logic from browser code.

The Task Guide index also refers to the retired Planner package layout.

A Task Guide is a durable instruction file under `docs/agent/`.

A Vertical Slice is one independently usable and revertible user outcome.

A First-Party Network Contract is a Core-owned request and response contract for Lodya HTTP.

This documentation leaf will establish reusable guidance before the next product slice.

The primary flow is:

1. An implementation agent identifies one task class in root Task Routing.
2. Root Task Routing names every Task Guide that governs the change.
3. The implementation agent follows one repeatable flow across Core, Backend, and Frontend.
4. The implementation agent verifies the slice through the Agent Harness.

## Goals

- Implementation agents can find the complete guidance for a vertical slice from root Task Routing.
- First-party network contracts have one Core owner.
- Frontend changes keep interaction logic independent from browser APIs.
- Workbook mapping and Derived View changes preserve their distinct boundary rules.
- The central product brief presents the complete Workbook Parity sequence.

## Requirements

### Root Task Routing

- TR-01: Root Task Routing must route end-to-end work to the Vertical Slice Task Guide.
- TR-02: Root Task Routing must route Core commands and queries to the Use Case Task Guide.
- TR-03: Root Task Routing must route first-party HTTP contracts to the Network Contract Task Guide.
- TR-04: Root Task Routing must route tabular workflows to the Table Task Guide.
- TR-05: Root Task Routing must route Workbook mapping to the Workbook Import Task Guide.
- TR-06: Root Task Routing must route Derived Views to the Derived View Task Guide.
- TR-07: Existing HTTP and Frontend routes must include the Network Contract Task Guide.

### Task Guides

- TG-01: The Vertical Slice Task Guide must define one ordered end-to-end delivery flow.
- TG-02: The Network Contract Task Guide must assign Lodya wire contracts to Core.
- TG-03: The Use Case Task Guide must separate Core orchestration from adapters.
- TG-04: The Table Task Guide must separate renderers, view models, controllers, and browser code.
- TG-05: The Workbook Import Task Guide must define mapping, diagnostics, and atomic seed rules.
- TG-06: The Derived View Task Guide must assign calculations and ordering to Core.
- TG-07: Each Task Guide must define its boundary, forbidden dependencies, and checks.
- TG-08: Shared UI abstractions must require two consumers or an accepted TDD.

### Existing Guidance

- EG-01: The Architecture Task Guide must describe Core-owned First-Party Network Contracts.
- EG-02: The HTTP Task Guide must keep protocol mechanics in Backend.
- EG-03: The HTTP Task Guide must keep route-specific wire parsing in Core.
- EG-04: The Frontend Task Guide must keep DOM and Fetch APIs at the browser edge.
- EG-05: The Task Guide index must list every routed guide and no removed guide.
- EG-06: Package guidance must point to the new guides used in that package.

### Product Sequence

- PS-01: The central product brief must list each Workbook Parity slice in delivery order.
- PS-02: Each planned slice must state one user outcome and its Workbook source.
- PS-03: The sequence must distinguish completed, next, and later slices.
- PS-04: The sequence must keep Planner and Squarespace work after Workbook Parity.
- PS-05: The sequence must defer each implementation contract to its own accepted TDD.

## Proposed Architecture

Documentation owns development routing without entering the product dependency graph.

```text
Root Task Routing
        |
        v
  Task Guides ------> Accepted Leaf TDD
        |                    |
        +---------+----------+
                  v
       Core <- Backend / Frontend
                  |
                  v
          Agent Harness Evidence
```

Root Task Routing selects guidance by task class.

Task Guides define repeatable repository rules.

An accepted leaf TDD defines feature-specific decisions.

The central product brief defines sequence and scope without pre-designing later slices.

## Key Interactions

```text
Implementation Agent  Root Routing  Task Guides  Leaf TDD  Harness
        |                   |            |           |         |
        | classify task     |            |           |         |
        |------------------>|            |           |         |
        | read guide paths  |            |           |         |
        |<------------------|            |           |         |
        | read rules ------------------->|           |         |
        | read accepted contract ------------------->|         |
        | implement bounded slice                              |
        | verify candidate ----------------------------------->|
        | receive evidence <-----------------------------------|
```

## Data Model

This leaf changes no product record or SQLite schema.

## APIs / Interfaces

Root Task Routing remains the public entry point for task classification.

Each Task Guide remains a repository-relative Markdown file under `docs/agent/`.

The central product brief remains `docs/2026-08-13-modernization.md`.

## Behavior & Domain Rules

An agent must read every guide selected by a change that crosses task classes.

A Task Guide must state durable rules that recur across at least two feature slices.

An accepted leaf TDD must state decisions unique to one feature slice.

The product sequence must not act as an accepted implementation contract.

## Acceptance Criteria

- AC-TR-01: Documentation review confirms root Task Routing contains TR-01 through TR-07.
- AC-TG-01: Documentation review confirms six new Task Guides satisfy TG-01 through TG-08.
- AC-EG-01: Documentation review confirms existing guides satisfy EG-01 through EG-06.
- AC-PS-01: Documentation review confirms the central brief satisfies PS-01 through PS-05.
- AC-LINK-01: The repository check confirms every Task Guide link resolves.
- AC-SCOPE-01: The candidate diff contains documentation and task-control files only.

## Reference Implementations

- Root routing: follow `AGENTS.md`.
- Task Guide structure: follow `docs/agent/architecture.md`.
- Product sequence: follow `docs/2026-08-13-modernization.md`.
- Task evidence: follow `docs/agent/harness.md`.

## Constraints and Halt Conditions

Stop if this leaf requires a product source or test change.

Stop if a guide must define feature-specific Workbook behavior.

Stop if a future Workbook Parity slice needs an implementation TDD in this leaf.
