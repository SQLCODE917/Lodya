# Frontend Feature Organization

Status: Complete.

## Context & Problem

Lodya provides ten browser workflows through files in `apps/frontend/src`.

Most workflow files contain state, projections, rendering, DOM access, and network effects.

This mixture makes ownership difficult to discover.

This mixture also makes unit test changes depend on unrelated implementation details.

A Feature is one Kitchen User workflow with one named product outcome.

A Controller is a pure state transition function with typed Actions and typed Effects.

A View Model Projector converts Controller State into display-ready primitive values.

A Renderer converts one View Model into semantic HTML.

A Browser Adapter translates browser events and executes Effects.

A Shared Presentation Primitive renders domain-free semantic HTML for two or more Features.

The Primary Flow is:

1. The Application Composition Root creates the generic Fetch Executor.
2. The Application Composition Root mounts each Feature Browser Adapter.
3. A Feature Browser Adapter translates a browser event into an Action.
4. The Feature Controller returns the next State and typed Effects.
5. The Feature Browser Adapter executes Effects through Core contracts.
6. The Feature Renderer displays the projected View Model.

## Goals

- A developer can find all code for one Kitchen User workflow in one Feature folder.
- A developer can identify browser-dependent code from its path.
- A developer can unit test state, projection, and rendering without a browser.
- A developer can change one responsibility without rewriting unrelated unit tests.
- The Kitchen User retains every current Workbook Parity workflow and visible behavior.

## Requirements

### Frontend Structure

- FS-01: `src/app` owns application startup, application composition, and application CSS.
- FS-02: `src/adapters/http` owns the generic Fetch Executor and network diagnostics.
- FS-03: `src/shared/presentation` owns domain-free semantic HTML primitives.
- FS-04: `src/features/<feature>` owns one Kitchen User workflow.
- FS-05: Each Feature places Controller code in `controller.ts`.
- FS-06: Each Feature places View Model projection in `view-model.ts`.
- FS-07: Each Feature places semantic HTML rendering in `view.ts`.
- FS-08: Each Feature places DOM access and Effect execution in `browser.ts`.
- FS-09: A Feature can omit a role file when the Feature has no responsibility for that role.
- FS-10: Unit tests remain beside the role that they verify.
- FS-11: The Frontend defines no package barrel that exports internal Feature code.

### Frontend Dependencies

- FD-01: Application code can import Feature Browser Adapters and Frontend Adapters.
- FD-02: Feature Browser Adapters can import their Feature Controller, Projector, and Renderer.
- FD-03: Feature Controllers can import Core types and pure Core functions.
- FD-04: Feature View Model Projectors can import Core types and their Feature Controller types.
- FD-05: Feature Renderers can import their View Model and Shared Presentation Primitives.
- FD-06: Frontend Adapters can import Core network contracts and platform APIs.
- FD-07: Shared Presentation Primitives accept primitive display values.
- FD-08: One Feature cannot import another Feature.
- FD-09: Controllers, View Model Projectors, and Renderers cannot access browser globals.
- FD-10: Renderers and Controllers cannot import the Fetch Executor.
- FD-11: Architecture checks reject a source path or import that violates these rules.

### Unit Tests

- UT-01: Controller tests dispatch Actions and assert State and Effects.
- UT-02: View Model tests pass State or Core DTOs and assert display-ready values.
- UT-03: Renderer tests pass View Models and assert semantic HTML contracts.
- UT-04: Fetch Executor tests use an injected Fetch function and assert Core contract behavior.
- UT-05: Unit tests import the narrow module that owns the tested contract.
- UT-06: Unit tests avoid assertions about private orchestration order.
- UT-07: Browser Workflow Tests verify DOM event translation and complete user actions.
- UT-08: Test fixtures use builders or named records when field meaning affects the assertion.
- UT-09: A file move alone does not require an assertion change.

### Behavior Preservation

- BP-01: Every existing workflow keeps its current headings, controls, tables, and messages.
- BP-02: Every existing workflow keeps its current Core network contract.
- BP-03: The refactor adds no domain rule, HTTP route, or stored record.
- BP-04: The Frontend continues to use semantic HTML and one CSS Module.

## Proposed Architecture

The Frontend uses Feature folders with inward role dependencies.

The Browser Adapter remains the outer edge of each Feature.

```text
+----------------------+     +----------------------+
| Application Root     |---->| Feature Browser      |
| startup + composition|     | DOM + Effect runner  |
+----------+-----------+     +-----+-----------+----+
           |                       |           |
           v                       v           v
+----------+-----------+     +-----+----+ +----+----------+
| HTTP Adapter         |     |Controller| |Renderer       |
| Fetch Executor       |     |State     | |semantic HTML  |
+----------+-----------+     +-----+----+ +----+----------+
           |                       |           |
           v                       v           v
+----------+-----------------------+----+ +----+----------+
| Core contracts and domain DTOs        | |View Model +  |
+---------------------------------------+ |Shared HTML    |
                                          +---------------+
```

## Key Interactions

```text
Kitchen User  Browser Adapter  Controller  HTTP Adapter  Renderer
     | event        |              |            |           |
     |------------->| Action       |            |           |
     |              |------------->|            |           |
     |              | State+Effect |            |           |
     |              |<-------------|            |           |
     |              | execute                   |           |
     |              |-------------------------->|           |
     |              | Result                    |           |
     |              |<--------------------------|           |
     |              | Action       |            |           |
     |              |------------->|            |           |
     |              | View Model                            |
     |              |-------------------------------------->|
     | semantic HTML|<--------------------------------------|
     |<-------------|                                       |
```

## Data Model

This change adds no stored record.

This change adds no SQLite table or migration.

Controller State remains transient browser state.

## APIs / Interfaces

Core continues to own every First-Party Network Contract.

The generic Fetch Executor keeps its current typed interface.

Each Feature Browser Adapter exposes one mount operation to the Application Composition Root.

Controller Actions and Effects remain internal Feature contracts.

View Models contain strings, booleans, numbers, nulls, and readonly collections.

Shared Presentation Primitives accept no Core domain record.

## Behavior & Domain Rules

The folder name identifies the Kitchen User workflow.

The role filename identifies the responsibility inside the Feature.

Only Browser Adapters read DOM values or register DOM events.

Only the HTTP Adapter invokes Fetch.

Controllers return Effects instead of invoking network or browser APIs.

Renderers receive View Models instead of Core DTOs.

Tests assert public role contracts instead of private helper behavior.

Browser Workflow Tests own the assembled interaction contract.

## Acceptance Criteria

- AC-FS-01: Repository inspection proves every workflow resides under `src/features`.
- AC-FS-02: Repository inspection proves application, adapter, and shared code use their folders.
- AC-FS-03: Repository inspection proves the root package barrel is absent.
- AC-FD-01: Architecture tests reject cross-Feature imports.
- AC-FD-02: Architecture tests reject browser globals outside Browser Adapters and application code.
- AC-FD-03: Architecture tests reject Fetch Executor imports from Controllers and Renderers.
- AC-FD-04: Architecture tests reject Core imports from Shared Presentation Primitives.
- AC-UT-01: Controller tests prove State and Effect transitions without DOM mocks.
- AC-UT-02: View Model tests prove display projection without DOM mocks.
- AC-UT-03: Renderer tests prove semantic HTML from View Models.
- AC-UT-04: Fetch Executor tests pass through injected Fetch behavior.
- AC-BP-01: Existing Browser Workflow Tests pass without changed user expectations.
- AC-BP-02: Private Workbook Browser Tests pass against the reorganized Frontend.
- AC-BP-03: Production and local runtime smoke tests pass.
- AC-BP-04: Strict TypeScript, formatting, lint, and coverage checks pass.

## Reference Implementations

- Pure state transitions: follow `apps/frontend/src/features/recipe-catalog/controller.ts`.
- View Model projection: follow `apps/frontend/src/features/recipe-catalog/view-model.ts`.
- Semantic rendering: follow `apps/frontend/src/features/recipe-catalog/view.ts`.
- Browser integration: follow `apps/frontend/src/features/recipe-catalog/browser.ts`.
- Shared network execution: follow `apps/frontend/src/adapters/http/fetch-executor.ts`.
- Shared table rendering: follow `apps/frontend/src/shared/presentation/table-frame.ts`.
- Browser acceptance: follow `tools/product/tests/browser/recipe-catalog.spec.ts`.

## Constraints and Halt Conditions

The refactor must preserve current browser behavior.

The refactor must not add a component framework or client state framework.

The refactor must not create a Shared Presentation Primitive for one Feature.

The refactor must halt if a move requires a Core contract change.
