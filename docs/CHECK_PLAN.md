# Lodya Check Plan

## 1. Agent guidance checks

- Run the protected agent guidance and harness acceptance contract.
- Verify every Task Routing path resolves to a file.
- Verify every package-level `AGENTS.md` links its required Task Guides.
- Verify canonical terms have one declared meaning.

## 2. Agent Harness checks

- Run Agent Harness unit tests.
- Validate every versioned Task Manifest.
- Run task preflight before implementation.
- Run scope and budget audits before candidate completion.
- Run the candidate lifecycle gate before expensive verification.
- Run `verification-plan` for the candidate revision range.
- Run every planned check through `run-check`.
- Run `verify-checks` against all check records.
- Verify receipt-chain status before phase completion.
- Write the goal report and retrospective through harness commands.

## 3. Product checks

- Run formatting, lint, strict typecheck, unit tests, integration tests, and browser tests.
- Run import-boundary tests for every affected package.
- Run `npm ci --no-audit --no-fund` from the root lockfile.
- Run `npm run build` and verify tracked Swagger output remains unchanged.
- Run `npm run check` for the complete repository check.
- Run the protected monorepo boundary contract.
- Run architecture unit tests for imports, package metadata, project references, exports, the legacy registry, and Node parsing.
- Verify the Node gate accepts major 24 and rejects another major with the exact diagnostic.
- Verify Jest discovers tests only under the legacy `src` tree.
- Verify Vitest owns ESM Workspace tests.
- Run `npm run test:workspaces` and enforce 92 percent statements, lines, and functions and 87
  percent branches across modern production code.
- Run the protected Recipe Catalog contract against public package exports, a temporary SQLite
  database, and the real HTTP listener.
- Run Recipe Domain, Application, API Contract, SQLite migration and mapping, HTTP concurrency,
  Web component, API client, and development seed tests.
- Run Recipe migrations against empty databases, repeat the migration, reopen file databases, and
  prove complete insert and replace rollback.
- Verify the Web production entry point and API production entry point do not import the
  development seed fixture.
- Run the protected Customer Constraints contract against public Domain, Application, SQLite, and
  HTTP exports with restart persistence and retained Recipe routes.
- Run Customer Domain validation and eligibility, fake-Port Application, SQLite migration and
  mapping, HTTP concurrency, Web component, routing, and API client tests.
- Run Customer migration 002 from empty and Recipe-v1 databases, repeat it, reopen file databases,
  and prove complete insert and replace rollback.
- Verify Customer contracts reject account and credential fields and expose no eligibility HTTP
  endpoint.
- Run the protected Plan Templates and Subscriptions contract against public Domain, Application,
  SQLite, and HTTP exports with restart persistence and retained Recipe and Customer routes.
- Run Plan Template and Subscription Domain validation, reference-precedence Application tests,
  fake-Port conformance, migration 003 and mapping tests, HTTP contract/concurrency tests, and the
  `/schedule` browser and API-client tests.
- Verify migration 003 from empty and Customer-v2 databases, idempotency, checksum mismatch,
  rollback, foreign keys, ordered aggregate persistence, and exact inclusive overlap triggers.
- Verify every Template Day has five canonical Meal Type rows, Fixed Recipes are compatible and
  capped by required counts, and Active Subscription results select repeating Template Days in
  Subscription identifier order.
- Verify `/api/active-subscriptions` remains absent and no Customer Menu is generated or persisted
  by the scheduling slice.
- Run a real API, Vite, and file-SQLite smoke test through `/schedule`, then restart the API and
  confirm Schedule, Recipe, and Customer reads.
- Run the protected Coordinated Kitchen Day Planning contract through public Domain, Application,
  and real Leaf 5 SQLite exports.
- Run Customer Menu and Planning Scope Domain tests for every hard constraint, ordered diagnostic,
  prior-calendar-day boundary, immutable result, and exact Daily Dish Count.
- Run Scope Builder and generation tests for validation-before-read, reference precedence,
  canonical ordering, prior-menu validation, all Planner results, and exactly one coordinated call.
- Run exact Planner and independent brute-force oracle tests for optimality, infeasibility, Search
  Budget boundaries, fixed-only plans, pruning, canonical tie-breaks, deterministic counters, and a
  20-Subscription easy case.
- Verify the frozen `/api/kitchen-day-plans` route and Leaf 6 table names remain absent, and modern
  Workspaces reject exact relative-import paths into legacy `src`.
- Run the protected Kitchen Plan Persistence and Review contract through public Domain,
  Application, SQLite, HTTP, retained-resource, restart, and prior-menu boundaries.
- Run Stored Plan and Plan Revision Domain tests for metadata, immutable structure, exact Dish
  Requirements, complete-plan membership, every retained hard constraint, and ordered diagnostics.
- Run Kitchen Plan fake-Port and use-case tests for validation-before-read, Planner failures,
  current-scope replacement, missing-reference precedence, optimistic conflicts, and exceptional
  infrastructure failures.
- Run migration 004 and SQLite mapping tests for empty and v3 upgrades, idempotency, checksum
  mismatch, foreign keys, immutable row triggers, exact malformed-row diagnostics, atomic rollback
  at every insert stage, same-date races, stale replacements, and prior-menu reads.
- Run strict Kitchen Plan request and response contracts plus HTTP tests for generate, current read,
  complete replacement, history, every status class, exact issue paths, and sanitized failures.
- Run `/plans` browser and API-client tests for loading, empty, error, generation, complete editing,
  retained values, pending operations, filtered Recipe selectors, Dish Requirements, immutable
  history inspection, explicit manual optimality semantics, routing, labels, and keyboard use.
- Run `npm run smoke:kitchen-plans` against the real API, Vite proxy, and file SQLite database;
  generate and replace a plan, restart the API, read both revisions, and confirm retained Recipe,
  Customer, Plan Template, and Subscription routes.
- Run the protected Local Kitchen Application Shell contract through public Web and API exports,
  a built browser, a temporary file SQLite database, one real listener, explicit configuration,
  startup failure, shutdown, and frozen root commands.
- Run Application Shell tests for all four direct routes, active navigation, History restoration,
  the local not-found view, no-account presentation, current-origin clients, and retained
  Workspace behavior.
- Run automated accessibility and keyboard tests for programmatic labels, visible focus order,
  status and validation announcements, and non-color active and error indicators.
- Run Local Runtime tests for API/static dispatch, browser fallback, content types, `GET` and
  `HEAD`, unsafe paths, missing assets, loopback and explicit binding, sanitized SQLite startup
  failure, listener failure cleanup, and idempotent HTTP/SQLite shutdown.
- Run `npm run smoke:local-runtime` after a production build; use the root start command to serve
  browser and API traffic on one origin, write and reopen SQLite state, reject invalid startup,
  and prove process cleanup.
- Run `npm run smoke:dev-runtime`; prove the unchanged root development command starts the API,
  Vite, API proxy, and Swagger watcher and terminates every child on shutdown.
- Verify generated Swagger bytes and the frozen root start, development, and nodemon command
  strings remain unchanged.

## 4. Documentation checks

- Verify TDD structure and requirement-to-acceptance traceability.
- Verify Task Guide links and cross-references resolve.
- Verify command examples execute.
- Verify documentation uses canonical terms.

## 5. Forbidden patterns

- Outward imports from Domain Core.
- Concrete Adapter imports from Application Layer.
- Planner decisions inside Adapters or controllers.
- Agent Harness imports in product packages.
- Product package imports in the Agent Harness.
- Manual receipt, goal, or retrospective files.
- Missing planned check records.
- Dual reads or dual writes without an accepted TDD.
