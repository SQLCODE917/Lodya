# Local Runtime Cutover

## Context & Problem

Lodya already has a Local Runtime that serves browser assets and HTTP routes from one listener.

The Local Runtime stores canonical records in one SQLite database.

The root command still depends on a legacy CommonJS launcher and obsolete server tooling.

An unfinished Transfer prototype also exists in the implementation worktree.

The Transfer prototype implements a general-purpose JSON format for Planner-oriented records.

The Spreadsheet-Parity MVP does not require that Transfer format.

The Local Runtime Cutover removes the obsolete runtime boundary without changing product records.

The Primary Flow is:

1. A developer installs the root Workspace dependencies.
2. A developer builds the ESM Workspaces and browser assets.
3. A Kitchen User starts Lodya through the root start command.
4. One Local Runtime opens SQLite and binds one loopback listener.
5. The listener serves every retained browser route and HTTP route.
6. Lodya shuts down its HTTP and SQLite resources cleanly.

## Goals

- The Kitchen User starts the retained local product through one root command.
- The production product uses one HTTP listener and one SQLite database.
- The repository uses one ESM TypeScript toolchain.
- The repository contains no obsolete legacy runtime or server generator.
- Every completed product slice retains its current behavior.
- The repository reaches a clean stopping point before Workbook Parity work begins.

## Requirements

### Root Tooling

- RT-01: The root start command launches the built API production entry point directly.
- RT-02: The root build command builds every ESM Workspace and the browser assets.
- RT-03: The root development command starts the API and Vite development services.
- RT-04: The root test command runs Vitest Workspace tests and architecture tests.
- RT-05: The root lockfile remains the only JavaScript lockfile.
- RT-06: The root package removes Jest, Tsoa, Swagger, nodemon, and legacy server dependencies.

### Local Runtime

- LR-01: The Local Runtime binds to `127.0.0.1` by default.
- LR-02: The Local Runtime serves browser assets and `/api` routes through one listener.
- LR-03: The Local Runtime opens one configured SQLite database.
- LR-04: The Local Runtime reports sanitized startup failures.
- LR-05: The Local Runtime closes HTTP and SQLite resources exactly once.

### Retained Product

- RP-01: The cutover retains Recipe HTTP and browser behavior.
- RP-02: The cutover retains Customer HTTP and browser behavior.
- RP-03: The cutover retains Plan Template and Subscription behavior.
- RP-04: The cutover retains Kitchen Plan behavior.
- RP-05: The cutover retains the four completed Application Shell routes.
- RP-06: The cutover preserves SQLite schema version `004`.
- RP-07: The cutover preserves existing Planner code for MVP+1.

### Legacy Retirement

- LT-01: The repository contains no production module under the root `src` directory.
- LT-02: The repository contains no root Jest configuration.
- LT-03: The repository contains no Tsoa configuration or generated Swagger output.
- LT-04: The architecture registry records every retired legacy production path.
- LT-05: Production modules import no development Recipe fixture.
- LT-06: The development Recipe seed validates its own deterministic record digest.

### Transfer Prototype

- TP-01: The cutover exposes no `/api/transfers` route.
- TP-02: The Application Shell exposes no `/transfer` route.
- TP-03: The product exports no general-purpose Transfer contract.
- TP-04: The SQLite store exposes no Transfer repository.
- TP-05: The repository retains no Transfer smoke command.
- TP-06: The cutover removes superseded Transfer implementation files.
- TP-07: The cutover retires the superseded Transfer acceptance contract and fixture.

### Documentation

- DC-01: The README describes the retained four-view local product.
- DC-02: The Check Plan contains no superseded Transfer checks.
- DC-03: The Check Plan covers the direct ESM runtime commands.
- DC-04: The central product brief names this TDD as the only next implementation TDD.

## Proposed Architecture

```text
+------------------+
| Browser          |
+--------+---------+
         |
         | HTML, assets, and /api
         v
+--------+---------+       +------------------+
| Local Runtime    | ----> | Application      |
| one listener     |       | use cases        |
+--------+---------+       +--------+---------+
         |                          |
         v                          v
+--------+---------+       +--------+---------+
| Browser assets   |       | SQLite Adapter   |
+------------------+       +--------+---------+
                                  |
                                  v
                         +--------+---------+
                         | lodya.sqlite     |
                         +------------------+
```

The root commands own build, development, test, and start behavior.

The Local Runtime owns the production listener and static browser delivery.

The HTTP API composes retained use cases and SQLite Adapters.

The SQLite Adapter owns the canonical local database.

## Key Interactions

```text
Kitchen User   Root Command   Local Runtime   SQLite   Browser Assets
     |              |              |            |            |
     | start        |              |            |            |
     |------------->| launch       |            |            |
     |              |------------->| open       |            |
     |              |              |----------->|            |
     |              |              | verify                  |
     |              |              |------------------------>|
     |              |              | listen     |            |
     |<-------------| ready origin |            |            |
     | stop         |              |            |            |
     |------------->| close HTTP and SQLite     |            |
```

## Data Model

This change creates no canonical record.

This change creates no SQLite migration.

The Local Runtime continues to open schema version `004`.

The cutover preserves Recipe, Customer, Plan Template, Subscription, and Plan Revision records.

## APIs / Interfaces

The root start command remains the Kitchen User's production entry point.

The Local Runtime continues to serve retained `/api` routes.

The Local Runtime continues to serve browser history fallbacks.

The cutover removes the unfinished `/api/transfers` routes.

The cutover changes no retained request or response contract.

## Behavior & Domain Rules

The cutover changes composition and tooling only.

The cutover makes no planning decision.

The cutover makes no canonical record migration.

The cutover retains the current loopback default and explicit configuration overrides.

The cutover retains clean shutdown after normal operation and startup failure.

The cutover keeps the development Recipe seed outside production imports.

## Acceptance Criteria

- AC-RT-01: A production smoke test starts Lodya through `npm start`.
- AC-RT-02: `npm run build` builds every ESM Workspace and browser assets.
- AC-RT-03: A development smoke test starts the API and Vite through `npm run dev`.
- AC-RT-04: `npm test` runs Vitest Workspace tests and architecture tests.
- AC-RT-05: A boundary test finds one JavaScript lockfile.
- AC-RT-06: A package check finds no obsolete dependency or command.
- AC-LR-01: A configuration test proves the loopback default.
- AC-LR-02: A smoke test reads browser and retained API responses from one origin.
- AC-LR-03: A restart test reopens records from one file SQLite database.
- AC-LR-04: Startup tests assert sanitized browser-root, SQLite, and listener failures.
- AC-LR-05: Shutdown tests prove idempotent HTTP and SQLite cleanup.
- AC-RP-01: The retained Recipe protected contract passes.
- AC-RP-02: The retained Customer protected contract passes.
- AC-RP-03: The retained schedule protected contract passes.
- AC-RP-04: The retained Kitchen Plan protected contract passes.
- AC-RP-05: Application Shell tests cover Recipes, Customers, Schedule, and Plans.
- AC-RP-06: SQLite tests open schema version `004` without a new migration.
- AC-RP-07: Planner unit and protected tests pass unchanged.
- AC-LT-01: The architecture check rejects every production path under root `src`.
- AC-LT-02: A repository check finds no Jest configuration or dependency.
- AC-LT-03: A repository check finds no Tsoa configuration or Swagger output.
- AC-LT-04: Architecture tests verify the complete retirement registry.
- AC-LT-05: Import checks reject production references to the Recipe seed.
- AC-LT-06: Seed tests reject changed Recipe bytes with the retained digest.
- AC-TP-01: HTTP tests receive `404` for `/api/transfers` routes.
- AC-TP-02: Application Shell tests route `/transfer` to the local not-found view.
- AC-TP-03: Package export tests find no Transfer contract.
- AC-TP-04: Adapter contract tests find no Transfer repository.
- AC-TP-05: Root command tests find no Transfer smoke command.
- AC-TP-06: A repository check finds no Transfer implementation module.
- AC-TP-07: Harness checks find no active superseded Transfer contract or fixture.
- AC-DC-01: README checks find exactly four retained product views.
- AC-DC-02: Check Plan validation finds no Transfer check.
- AC-DC-03: Check Plan command examples pass.
- AC-DC-04: The central product brief names this TDD as the only next TDD.

## Reference Implementations

- Production entry point: `apps/api/src/production.ts`.
- Local Runtime: `apps/api/src/local-runtime.ts`.
- Runtime configuration: `apps/api/src/runtime-config.ts`.
- HTTP composition: `apps/api/src/composition.ts`.
- Application Shell: `apps/web/src/application-shell.tsx`.
- Retirement registry: `tools/architecture/legacy-modules.json`.

## Constraints and Halt Conditions

The implementer must preserve user-owned work outside this TDD.

The implementer must not change a canonical product record.

The implementer must not add a SQLite migration.

The implementer must not redesign a retained view.

The implementer must not change Planner behavior.

Halt if a retained protected contract requires the legacy root runtime.

Halt if Transfer prototype removal would discard uncommitted work without an explicit backup.
