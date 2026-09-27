# MVP Baseline Reset

## Context & Problem

Lodya is a local backoffice tool for a commercial kitchen.

The Kitchen User needs Workbook Parity before Lodya adds automated planning.

Workbook Parity preserves the operational inputs and outputs of the source Google Sheets Workbook.

The current product starts a Planner-oriented model, SQLite schema, HTTP API, and React application.

Those product contracts do not represent the Workbook records documented in the central product brief.

The current repository also divides the product across seven Workspaces.

The approved product boundary contains three Workspaces: Core, Backend, and Frontend.

The MVP Baseline is the smallest running product that preserves local runtime capabilities without obsolete product records.

The Primary Flow is:

1. A developer builds the three Workspaces.
2. A Kitchen User starts Lodya through the root start command.
3. The Backend opens one SQLite database.
4. The Backend binds one loopback HTTP listener.
5. The listener serves the Frontend and a typed runtime status endpoint.
6. The Kitchen User sees that Lodya is ready for Workbook Import work.

## Goals

- The Kitchen User can start one local Lodya process.
- The Kitchen User can see a minimal semantic application page.
- Future work starts without Planner-oriented product records.
- Product code follows the Core, Backend, and Frontend boundary.
- Git history remains the source for removed prototype behavior.

## Requirements

### Core

- CO-01: Core owns shared product and HTTP contract types.
- CO-02: Core imports no Backend, Frontend, database, HTTP, browser, or Agent Harness module.
- CO-03: Core exports the runtime status contract used by Backend and Frontend.

### Backend

- BE-01: Backend imports product code only from Core.
- BE-02: Backend opens one configured SQLite database.
- BE-03: Backend binds to `127.0.0.1` by default.
- BE-04: Backend serves Frontend assets and HTTP routes through one listener.
- BE-05: Backend returns the Core runtime status contract from `/api/status`.
- BE-06: Backend closes the listener and SQLite database exactly once.

### Frontend

- FE-01: Frontend imports product code only from Core.
- FE-02: Frontend uses semantic HTML for the application page.
- FE-03: Frontend uses CSS Modules as its only style source.
- FE-04: Frontend uses TypeScript only to read and display runtime status.
- FE-05: Frontend uses no component framework or client state framework.

### Repository

- RE-01: The repository contains exactly three product Workspaces.
- RE-02: The product dependency graph is `Backend -> Core <- Frontend`.
- RE-03: The repository removes Planner, schedule, prototype Recipe, and prototype Customer product code.
- RE-04: The repository removes SQLite migrations `001` through `004`.
- RE-05: The repository removes the prototype Recipe seed.
- RE-06: The repository removes tests and checks that require removed product behavior.
- RE-07: The Agent Harness continues to validate scope, budget, and checks.
- RE-08: The central product brief records this reset and names Workbook Import as the next slice.

## Proposed Architecture

Core owns shared meaning and boundary contracts.

Backend owns SQLite, HTTP, static asset delivery, and runtime composition.

Frontend owns semantic HTML, CSS Modules, and narrow browser TypeScript.

The Agent Harness remains outside the product dependency graph.

```text
                 +----------------+
                 |      Core      |
                 | shared types   |
                 +-------^--------+
                         |
             +-----------+-----------+
             |                       |
+------------+-----------+ +---------+----------+
|        Backend         | |      Frontend      |
| SQLite + HTTP runtime  | | HTML + CSS + TS    |
+------------------------+ +--------------------+
```

## Key Interactions

```text
Kitchen User        Backend          SQLite          Frontend
     |                  |                |                |
     | start            |                |                |
     |----------------->| open           |                |
     |                  |--------------->|                |
     |                  | bind listener  |                |
     |                  |------.         |                |
     | GET /            |      |         |                |
     |----------------->| serve assets   |--------------->|
     |<---------------------------------------------------|
     | GET /api/status  |                |                |
     |----------------->|                |                |
     |<-----------------| ready          |                |
```

## Data Model

This leaf creates no canonical Workbook tables.

Backend opens the configured SQLite database and enables foreign-key enforcement.

The next Workbook Import TDD defines the first canonical records and migration.

Existing unpublished SQLite files are incompatible with the MVP Baseline.

## APIs / Interfaces

`GET /api/status` returns the Core runtime status contract.

The successful contract identifies the service as ready and SQLite as the canonical store.

Backend returns `404` for every other `/api` path.

## Behavior & Domain Rules

The runtime status response contains no environment path or stack trace.

Backend returns deterministic status content for every successful request.

Backend serves `index.html` for safe browser navigation paths.

Backend rejects unsafe asset paths.

Git history owns every removed Planner and prototype implementation.

The active product tree contains no compatibility alias for removed behavior.

## Acceptance Criteria

- AC-CO-01: Boundary tests prove Core has no outward product import.
- AC-CO-02: Type checks prove Backend and Frontend consume the Core status contract.
- AC-BE-01: Runtime tests prove one configured SQLite database and one listener.
- AC-BE-02: Runtime tests prove loopback defaults and exact-once shutdown.
- AC-BE-03: HTTP tests prove `/api/status`, unknown API, assets, and browser fallback behavior.
- AC-FE-01: The browser build contains semantic HTML and a CSS Module.
- AC-FE-02: Dependency checks prove React and client state frameworks are absent.
- AC-RE-01: The protected reset contract proves the three-Workspace graph.
- AC-RE-02: The protected reset contract proves removed product paths and dependencies stay absent.
- AC-RE-03: Repository checks prove Planner-era contracts, fixtures, migrations, and checks are absent.
- AC-RE-04: The production smoke test starts the root runtime and reads `/api/status` and `/`.
- AC-RE-05: Harness scope and budget audits report the complete reset diff.

## Reference Implementations

- Runtime lifecycle: follow `apps/api/src/local-runtime.ts` at the baseline revision.
- Listener lifecycle: follow `apps/api/src/http-listener.ts` at the baseline revision.
- Runtime configuration: follow `apps/api/src/runtime-config.ts` at the baseline revision.
- Static delivery: follow `apps/api/src/local-runtime.ts` at the baseline revision.

## Constraints and Halt Conditions

Halt if the reset defines a Workbook field before Workbook Import discovery confirms it.

Halt if the reset introduces a second listener or canonical store.

Halt if Backend or Frontend imports the other Workspace.

Halt if removed prototype code remains in the active product dependency graph.
