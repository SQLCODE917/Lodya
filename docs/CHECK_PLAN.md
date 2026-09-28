# Lodya Check Plan

## 1. Agent Harness checks

- Validate every versioned Task Manifest.
- Run task preflight before implementation.
- Run scope and budget audits before candidate completion.
- Run the candidate lifecycle gate before expensive verification.
- Run `verification-plan` for the candidate revision range.
- Run every planned check through `run-check`.
- Run `verify-checks` against all check records.
- Run Agent Harness unit tests when harness configuration changes.

## 2. Product checks

- Run `npm ci --no-audit --no-fund` from the root lockfile.
- Run formatting, lint, strict typecheck, unit tests, integration tests, and architecture tests.
- Run `npm run build` and verify all three Workspaces and Frontend assets build.
- Run `npm run check` for the complete repeatable repository check.
- Run `npm run test:workspaces` and enforce configured coverage thresholds.
- Run the protected Workbook Recipe Seed contract.
- Verify the product contains only Core, Backend, and Frontend Workspaces.
- Verify Backend and Frontend import product code only from Core.
- Verify Core imports no outward product, database, HTTP, browser, or Agent Harness module.
- Verify Frontend imports no Backend, Node, SQLite, or server module.
- Verify React, component frameworks, client state frameworks, and global CSS files remain absent.
- Verify Planner, schedule, prototype Recipe, prototype Customer, and compatibility code remain absent.
- Verify SQLite applies the versioned Recipe schema once and preserves empty canonical tables.
- Run Core Runtime Status contract tests.
- Run Core Recipe Seed grouping, validation, ordering, and diagnostic tests.
- Run Workbook Adapter header, row mapping, and source-address tests.
- Run SQLite Recipe Seed migration, atomicity, empty-database, and preservation tests.
- Run Workbook Seed command tests and the protected Workbook Recipe Seed contract.
- Run the private Workbook conformance check when the ignored Workbook export is available.
- Run Backend configuration, API, SQLite-open, listener, asset, failure, and shutdown tests.
- Verify Frontend uses semantic HTML, one CSS Module, and narrow status TypeScript.
- Run `npm run smoke:local-runtime` against the built production runtime.
- Verify the root development and production commands start one HTTP process.

## 3. Documentation checks

- Verify TDD structure and requirement-to-acceptance traceability.
- Verify Task Guide links and cross-references resolve.
- Verify root Task Routing covers each indexed repeatable task.
- Verify the Task Guide index contains no retired guide.
- Verify future slice summaries do not claim acceptance without a leaf TDD.
- Verify command examples execute.
- Verify documentation uses canonical terms.

## 4. Forbidden patterns

- Outward product imports from Core.
- Imports between Backend and Frontend.
- Domain decisions inside Backend mapping or HTTP handlers.
- Database rows or Workbook-native maps crossing a Core Port.
- Agent Harness imports in product packages.
- Product package imports in the Agent Harness.
- Manual receipt, goal, or retrospective files.
- Missing planned check records.
- Dual reads or dual writes without an accepted TDD.
