# Shared Network Contract Foundation

## Context & Problem

Lodya currently duplicates the runtime-status route and response handling across Core, Backend, and Frontend.

The Frontend entry point directly accesses `document` and `fetch`.

The repository has no test that executes the built Frontend in a browser.

The existing runtime smoke test reads HTML without executing Frontend JavaScript.

A First-Party Network Contract is a Core-owned description of one Lodya HTTP exchange.

A Wire Request contains protocol-neutral request primitives.

A Wire Response contains protocol-neutral response primitives.

A Browser Workflow Test executes the built Frontend in a real browser.

The primary flow is:

1. The Frontend asks the runtime-status contract to encode a Wire Request.
2. The generic Fetch executor sends the Wire Request.
3. The Backend asks the same contract to parse the Wire Request.
4. The Backend encodes the Core result through the contract.
5. The Frontend parses the Wire Response through the contract.
6. The Kitchen User sees the runtime status.

## Goals

- The Kitchen User sees the same runtime status through the production runtime.
- Backend and Frontend share one runtime-status network contract.
- Browser tests execute the built Frontend with controlled network outcomes.
- Future Workbook-backed browser mocks derive from Workbook Seed records.

## Requirements

### Core

- CO-01: Core must define Wire Request and Wire Response primitives without HTTP library types.
- CO-02: Core must own the runtime-status method and route.
- CO-03: Core must encode the runtime-status request.
- CO-04: Core must parse the runtime-status request.
- CO-05: Core must encode a successful runtime-status response.
- CO-06: Core must parse a successful runtime-status response.
- CO-07: Core must reject malformed syntax, unexpected fields, wrong primitive types, and wrong status values.
- CO-08: Core must own the stable API failure response shape.

### Backend

- BE-01: Backend must dispatch the runtime-status route through the Core contract.
- BE-02: Backend must convert Node request values into a Wire Request.
- BE-03: Backend must write the Wire Response without route-specific JSON construction.
- BE-04: Backend must encode unknown-route and unsupported-method failures through Core.
- BE-05: Backend must retain GET and HEAD behavior for runtime status.

### Frontend

- FE-01: Frontend must define one generic Fetch executor for First-Party Network Contracts.
- FE-02: The Fetch executor must use contract request encoding and response parsing.
- FE-03: The runtime-status workflow must receive its executor as a dependency.
- FE-04: The Frontend entry point must contain composition and startup only.
- FE-05: The runtime-status renderer must preserve `Checking`, ready, and unavailable states.
- FE-06: Frontend modules outside composition must not read the global `document` or `fetch` values.

### Browser Workflow Tests

- BT-01: Browser Workflow Tests must execute the built production Frontend in Chromium.
- BT-02: The browser suite must load assets from one local Lodya HTTP process.
- BT-03: The browser suite must intercept API traffic through the browser network layer.
- BT-04: The runtime-status mock must use the Core contract encoder.
- BT-05: Tests must assert visible output through semantic browser locators.
- BT-06: Tests must cover success, malformed response, and network failure.
- BT-07: One browser smoke test must use the unmocked production runtime-status endpoint.
- BT-08: Workbook-backed API mocks must derive from canonical records created by the Workbook Seed path.
- BT-09: Infrastructure API mocks without Workbook values can use Core constants.
- BT-10: Generated private Workbook scenarios must remain outside Git.

### Repository

- RE-01: The root check must include the Browser Workflow Tests.
- RE-02: The repository must use Playwright without a component framework or simulated DOM.
- RE-03: Architecture checks must reject the runtime-status route outside Core.

## Proposed Architecture

```text
                         +------------------------+
                         |          Core          |
                         | contract + codecs      |
                         +-----------^------------+
                                     |
                    +----------------+----------------+
                    |                                 |
          +---------+----------+            +---------+----------+
          | Backend HTTP Edge  |            | Frontend Fetch Edge|
          | Node HTTP mapping  |            | browser mapping    |
          +---------+----------+            +---------+----------+
                    |                                 |
                    +----------------+----------------+
                                     |
                         +-----------v------------+
                         | Browser Workflow Tests |
                         | network interception   |
                         +------------------------+
```

Core owns every route-specific network value.

Backend and Frontend own only their platform mechanics.

Playwright owns browser execution and network interception in tests.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Fetch  Backend
     |           |            |          |       |
     | load      |            |          |       |
     |---------->| encode     |          |       |
     |           |----------->|          |       |
     |           | request    |          |       |
     |           |<-----------|          |       |
     |           |---------------------->| parse |
     |           |            |<-----------------|
     |           |            | encode result     |
     |           |            |----------------->|
     |           |<----------------------| response
     |           | parse      |          |       |
     |           |----------->|          |       |
     | status    |            |          |       |
     |<----------|            |          |       |
```

## Data Model

This slice changes no canonical record or SQLite schema.

## APIs / Interfaces

The runtime-status contract owns `GET /api/status`.

The contract accepts `HEAD /api/status` for Backend compatibility.

A Wire Request contains a method, path, headers, and body string.

A Wire Response contains a status, headers, and body string.

The API failure body contains one error code and one message.

## Behavior & Domain Rules

The successful runtime-status result remains `{ status: "ready", store: "sqlite" }`.

The Frontend displays `ready; sqlite` after a valid successful response.

The Frontend displays `Unavailable` after network or contract failure.

The Backend sends an empty body for HEAD requests.

Browser tests must not copy route-specific response JSON into test code.

## Acceptance Criteria

- AC-CO-01: Core tests prove CO-01 through CO-08 with round trips and malformed values.
- AC-BE-01: Backend tests prove BE-01 through BE-05 for GET, HEAD, POST, and unknown routes.
- AC-FE-01: Frontend tests prove FE-01 through FE-06 with injected executor outcomes.
- AC-BT-01: Playwright tests prove BT-01 through BT-07 in Chromium.
- AC-BT-02: Fixture guidance and test helpers enforce BT-08 through BT-10.
- AC-RE-01: Root checks prove RE-01 through RE-03.

## Reference Implementations

- Core status shape: follow `packages/core/src/runtime-status.ts`.
- Backend edge: follow `apps/backend/src/api-handler.ts`.
- Frontend composition: follow `apps/frontend/src/app/main.ts`.
- Runtime startup: follow `tools/product/tests/smoke/local-runtime.mjs`.

## Constraints and Halt Conditions

Stop if the browser test requires React, jsdom, Testing Library, or MSW.

Stop if a product package imports Playwright.

Stop if a Workbook-backed mock requires committing private Workbook values.
