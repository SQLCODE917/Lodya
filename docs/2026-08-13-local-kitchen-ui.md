# Local Kitchen Application Shell

## Context & Problem

The Application Shell is the browser frame that connects local Kitchen User workflows.

A Workspace View is one route for Recipes, Customers, Schedules, or Kitchen Day Plans.

A Local Runtime serves the HTTP API and production Web Application on one computer.

Product leaf TDDs define each Workspace View's operation contracts.

The repository does not yet provide one navigable local application or production start flow.

This change will integrate the Workspace Views and local runtime behavior.

The Primary Flow is:

1. The Kitchen User starts Lodya through one root command.
2. The Local Runtime opens the database and serves the HTTP API.
3. The Local Runtime serves the built Web Application on loopback.
4. The Kitchen User opens the Application Shell without authentication.
5. The Kitchen User navigates among the four Workspace Views.
6. The Application Shell preserves visible errors and refreshed canonical values.

## Goals

- The Kitchen User can start and navigate the complete local product.
- The product exposes no account or login workflow.
- Each Workspace View presents consistent loading, empty, error, and success states.
- A production build runs without a separate browser development server.
- Keyboard users can operate every primary workflow.

## Requirements

### Application Shell

- AS-01: The Application Shell links all four Workspace Views.
- AS-02: The Application Shell displays the active Workspace View.
- AS-03: Direct navigation restores the requested Workspace View.
- AS-04: Unknown browser routes display a local not-found view.
- AS-05: The Application Shell contains no login or account control.

### Workspace Views

- WV-01: Each Workspace View renders loading, empty, error, and content states.
- WV-02: Each write operation disables its submit action while pending.
- WV-03: A failed write preserves the user's submitted values.
- WV-04: A successful write refreshes canonical values from the HTTP API.
- WV-05: Validation errors identify their corresponding input.
- WV-06: Kitchen Day Plan review displays Customer Menus and Dish Requirements together.

### Browser Boundary

- BB-01: The Web Application imports no Node or SQLite module.
- BB-02: The Web Application accesses product records only through API contracts.
- BB-03: API base configuration defaults to the current local origin.
- BB-04: Browser code displays typed API failures without inspecting server stack traces.

### Local Runtime

- LR-01: The production HTTP server serves the built Web Application.
- LR-02: The HTTP listener binds to `127.0.0.1` by default.
- LR-03: An explicit configuration value can select another bind address.
- LR-04: Startup fails with one clear diagnostic when SQLite cannot open.
- LR-05: Graceful shutdown closes the HTTP listener and SQLite connection.
- LR-06: One root development command starts API and browser development services.

### Accessibility

- AX-01: Every form control has a programmatic label.
- AX-02: Keyboard focus reaches every interactive control in visible order.
- AX-03: Status and validation changes use an accessible announcement region.
- AX-04: Color is not the only indicator for status or validation.

## Proposed Architecture

```text
+-------------------+      +-------------------+
| Browser           | ---> | Application Shell |
+-------------------+      +---------+---------+
                                |
                 +--------------+---------------+
                 v                              v
         +-------+--------+             +-------+--------+
         | Workspace Views| ----------> | API Client     |
         +----------------+             +-------+--------+
                                                 |
                                                 v
                                        +--------+-------+
                                        | Local Runtime  |
                                        +----------------+
```

The Browser hosts the local Web Application.

The Application Shell owns navigation and shared presentation states.

Workspace Views own task-specific interaction defined by product leaf TDDs.

The API Client maps HTTP contracts to browser values.

The Local Runtime serves API and production browser resources.

## Key Interactions

```text
Kitchen User   Root Command   Local Runtime   Application Shell   API Client
     |               |              |                 |              |
     | start         |              |                 |              |
     |-------------->| open SQLite  |                 |              |
     |               |------------->| serve browser   |              |
     | open URL      |              |---------------->|              |
     | navigate plan |              |                 | request      |
     |-------------------------------------------------------------->|
     |<--------------------------------------------------------------|
```

## Data Model

This change creates no canonical product record.

The browser can hold transient form values, route state, and request state.

The HTTP API and SQLite remain the canonical source for product records.

## APIs / Interfaces

The Application Shell exposes browser routes for Recipes, Customers, Schedules, and Plans.

The Local Runtime exposes one local origin for production browser and API requests.

The root start command accepts explicit database path, port, and bind configuration.

## Behavior & Domain Rules

The Application Shell fetches canonical values after each successful write.

The Application Shell retains form values after a validation or conflict response.

The Local Runtime starts no external network dependency.

The default bind address prevents access from another computer.

Development and production modes consume the same API contracts.

## Acceptance Criteria

- AC-AS-01: Browser tests navigate to all four Workspace Views.
- AC-AS-02: Navigation tests identify the active Workspace View.
- AC-AS-03: Browser tests load every Workspace View from a direct URL.
- AC-AS-04: A browser test displays the local not-found view.
- AC-AS-05: Static and browser tests find no login or account control.
- AC-WV-01: Component tests cover all four presentation states.
- AC-WV-02: A pending-write test disables repeat submission.
- AC-WV-03: A failed-write test preserves every submitted value.
- AC-WV-04: A successful-write test displays a refreshed server value.
- AC-WV-05: Validation tests associate each diagnostic with one input.
- AC-WV-06: A plan fixture displays menus and matching Dish quantities.
- AC-BB-01: An import test rejects Node and SQLite modules from browser source.
- AC-BB-02: An import test rejects product implementation packages from browser source.
- AC-BB-03: API Client tests default to the current local origin.
- AC-BB-04: Failure tests display typed messages without stack trace parsing.
- AC-LR-01: A production smoke test serves the built browser entry point.
- AC-LR-02: A runtime test observes the loopback default.
- AC-LR-03: A runtime test observes an explicit bind address override.
- AC-LR-04: A locked or invalid database fixture produces one startup diagnostic.
- AC-LR-05: A shutdown test observes closed HTTP and SQLite resources.
- AC-LR-06: A development smoke test starts both required services.
- AC-AX-01: Automated accessibility tests find a label for every form control.
- AC-AX-02: Browser tests complete primary workflows with keyboard input.
- AC-AX-03: Accessibility tests observe status and validation announcements.
- AC-AX-04: Visual checks find a non-color indicator for every status class.

## Reference Implementations

- Current HTTP entry point: `src/index.ts`.
- Current HTTP routes: `src/routes/index.ts`.
- Recipe workflow contract: `docs/2026-08-13-recipe-catalog.md`.
- Plan review contract: `docs/2026-08-13-kitchen-plan-review.md`.

## Constraints and Halt Conditions

The initial Web Application uses React and Vite.

The initial UI targets current desktop browsers.

The local runtime contains no service worker or offline synchronization protocol.

Halt if a browser feature requires direct SQLite access.
