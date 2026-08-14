# Local Monorepo Boundaries

## Context & Problem

A Workspace is one locally linked JavaScript package inside the Lodya repository.

The Domain Core defines meal planning records and intrinsic rules.

The Application Layer defines use cases and Ports.

An Adapter implements a Port for SQLite or an external file shape.

The HTTP API is an inbound Adapter and the product composition root.

The Web Application is the local browser interface.

The current repository places these responsibilities under one `src` tree.

The current layout permits business rules to import concrete repositories.

This change will establish package boundaries before product behavior moves.

The Primary Flow is:

1. A developer installs dependencies once at the repository root.
2. The root workspace links every product Workspace.
3. A root command builds, checks, or tests the required Workspaces.
4. Import checks reject dependencies that point outward.
5. The existing product entry point remains available until a leaf replaces it.

## Goals

- A developer can install, build, test, and run Lodya from the repository root.
- Package dependencies make hexagonal boundaries visible and enforceable.
- Product behavior can move through leaf changes without a flag-day rewrite.
- The repository uses one JavaScript dependency lockfile.

## Requirements

### Root Workspace

- RW-01: The root uses npm workspaces for JavaScript packages.
- RW-02: The root owns the JavaScript dependency lockfile.
- RW-03: The root pins a supported Node major version.
- RW-04: Root commands cover build, format, lint, typecheck, test, and development.
- RW-05: A clean install resolves every Workspace from the root.

### Product Workspaces

- PW-01: `packages/domain` imports no other product Workspace.
- PW-02: `packages/application` imports only `packages/domain`.
- PW-03: `packages/adapters` imports `packages/application` and `packages/domain`.
- PW-04: `packages/api-contracts` imports no product implementation Workspace.
- PW-05: `apps/api` can import application, adapters, domain, and API contracts.
- PW-06: `apps/web` can import API contracts and browser dependencies.
- PW-07: `packages/test-support` contains test-only builders and fixtures.

### TypeScript Boundaries

- TB-01: Every product Workspace uses strict TypeScript checking.
- TB-02: Workspace exports expose public modules and hide internal modules.
- TB-03: TypeScript project references follow allowed dependency directions.
- TB-04: Import tests report the exact forbidden dependency edge.

### Transition Boundary

- TR-01: The current `src` tree remains a temporary legacy boundary.
- TR-02: New product behavior enters a target Workspace.
- TR-03: A leaf removes legacy code after its behavior moves.
- TR-04: The transition creates no shared mutable record source.

## Proposed Architecture

```text
+----------+      +---------------+
| apps/web | ---> | api-contracts |
+----------+      +-------+-------+
                           ^
                           |
+----------+      +--------+------+      +-------------+
| apps/api | ---> | application   | ---> | domain      |
+----+-----+      +---------------+      +-------------+
     |
     v
+----+---------+
| adapters     |
+--------------+
```

The root Workspace owns shared commands and dependency installation.

The Web Application owns browser behavior.

API contracts own transport shapes shared by the browser and HTTP API.

The HTTP API composes concrete Adapters with Application Layer use cases.

The Application Layer owns use cases and Ports.

The Domain Core owns product meaning and imports no outward Workspace.

## Key Interactions

```text
Developer   Root Workspace   TypeScript   Import Tests   Product Workspace
    |              |              |             |               |
    | root check   |              |             |               |
    |------------->| build graph  |             |               |
    |              |------------->| typecheck   |               |
    |              |--------------------------->| inspect edges |
    |              |              |             |-------------->|
    |<-------------| one combined result        |               |
```

## Data Model

This change creates no canonical product record.

Each Workspace will define package metadata, exports, and TypeScript references.

The root package metadata will define Workspace membership and root commands.

## APIs / Interfaces

Workspace package names form repository-local import contracts.

Root commands form the developer interface for build and verification.

Each Workspace exports only modules that another allowed Workspace consumes.

## Behavior & Domain Rules

The dependency graph points toward the Domain Core.

The composition root creates concrete Adapters and supplies them to use cases.

Tests can use `test-support`, but production modules cannot import it.

The legacy boundary can call a migrated use case during one leaf cutover.

The migrated use case has one implementation and one canonical record source.

## Acceptance Criteria

- AC-RW-01: A clean fixture install links every declared npm Workspace.
- AC-RW-02: Repository checks find one JavaScript dependency lockfile.
- AC-RW-03: Runtime checks accept the pinned Node major and reject another major.
- AC-RW-04: Root command tests cover all six required command classes.
- AC-RW-05: A clean build resolves every Workspace without manual linking.
- AC-PW-01: An import test rejects an Adapter import from Domain Core.
- AC-PW-02: An import test rejects an Adapter import from Application Layer.
- AC-PW-03: Adapter builds resolve only Application Layer and Domain Core product imports.
- AC-PW-04: An import test rejects application implementation from API contracts.
- AC-PW-05: The API build resolves all four allowed product Workspace classes.
- AC-PW-06: A browser build rejects server-only modules.
- AC-PW-07: An import test rejects `test-support` from production source.
- AC-TB-01: The root typecheck includes every product Workspace.
- AC-TB-02: A fixture import of an internal path fails.
- AC-TB-03: Project-reference tests match every allowed dependency direction.
- AC-TB-04: A negative fixture names the exact source and target Workspace.
- AC-TR-01: Repository checks identify the current `src` tree as legacy.
- AC-TR-02: A static test rejects new product modules under the legacy tree.
- AC-TR-03: Each leaf check rejects superseded legacy code after its cutover.
- AC-TR-04: Review checks find one canonical source for each migrated record.

## Reference Implementations

- Workspace layout: `/home/serdm/gits/KoteKomi/pyproject.toml`.
- Package boundaries: `/home/serdm/gits/KoteKomi/packages/domain/AGENTS.md`.
- Import boundary pattern: `/home/serdm/gits/KoteKomi/packages/domain/tests/test_import_boundary.py`.
- Current root scripts: `package.json`.
- Current TypeScript configuration: `tsconfig.json`.

## Constraints and Halt Conditions

The product Workspaces will remain TypeScript.

The first cutover will preserve the existing HTTP behavior required by characterization tests.

The Agent Harness remains outside the JavaScript product Workspace graph.

Halt if a proposed shared package has no single boundary responsibility.

Halt if the cutover requires two writable sources for one record type.
