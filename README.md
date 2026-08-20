# Lodya

Lodya is a local Kitchen Day Planner for a subscription meal kitchen.

The repository is pre-release and under modernization.

The existing server remains a CommonJS application under `src`.

The seven modern Workspaces use strict ESM TypeScript.

Recipes, Customers, Plan Templates, Subscriptions, coordinated Kitchen Day Planning, and durable
Plan Revisions are canonical modern product slices. The legacy server remains isolated under
`src` until the Application Shell roadmap leaf replaces its root runtime.

## Setup

Lodya requires Node.js 24 and npm 11.

```sh
nvm use
npm ci --no-audit --no-fund
```

The root owns the only JavaScript lockfile.

The install links every package declared by the root npm Workspace.

## Root commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Generate Swagger, build the legacy server, check boundaries, and build every Workspace. |
| `npm run format` | Format new Workspace and repository-tooling files with Biome. |
| `npm run format:check` | Check Biome formatting without changing files. |
| `npm run lint` | Lint new Workspace and repository-tooling files with Biome. |
| `npm run typecheck` | Typecheck the legacy server and every strict Workspace project. |
| `npm test` | Run legacy Jest, Workspace Vitest, and architecture unit tests. |
| `npm run check:boundaries` | Check package imports, metadata, references, exports, and the legacy registry. |
| `npm run check` | Run formatting, linting, typechecking, tests, and boundary checks. |
| `npm run dev` | Run the unchanged legacy development server and Swagger generator. |
| `npm start` | Start the compiled legacy server from `build/index.js`. |

The Swagger UI remains available at `http://localhost:8000/docs/` while the legacy server runs.

## Modern product development

Build once, then run the Lodya API and Web Application in two terminals:

```sh
npm run build
npm run dev --workspace @lodya/api
```

```sh
npm run dev --workspace @lodya/web
```

Open `http://127.0.0.1:5173/recipes` for Recipes or
`http://127.0.0.1:5173/customers` for Customers and their hard Recipe exclusions. Open
`http://127.0.0.1:5173/schedule` to maintain reusable Plan Templates and inclusive,
non-overlapping Customer Subscriptions. Open `http://127.0.0.1:5173/plans` to generate, review,
and manually revise a durable Kitchen Plan for one Service Date.

The API listens on `127.0.0.1:8001`, and Vite proxies `/api` to it. All records and Plan Revisions
share `.local/lodya.sqlite`. Override those defaults with `LODYA_HOST`, `LODYA_PORT`, and
`LODYA_DATABASE_PATH` when starting the API. Record identifiers are generated locally, and Lodya
has no account or login workflow. The planner-facing Active Subscription query remains an
Application-only use case. Exact coordinated generation is available through `/api/kitchen-plans`;
only a proven Planner success is stored. Manual replacements validate the complete plan against
current records, create an immutable revision, and make no optimality claim.

Populate the development database with the 100 fixed prototype Recipes at any time:

```sh
npm run seed:recipes --workspace @lodya/api
```

The seed is explicit and idempotent. The production API does not import it.

## Workspace boundaries

| Workspace | Allowed product dependencies |
| --- | --- |
| `@lodya/domain` | None |
| `@lodya/application` | `@lodya/domain` |
| `@lodya/adapters` | `@lodya/application`, `@lodya/domain` |
| `@lodya/api-contracts` | None |
| `@lodya/api` | Application, Adapters, Domain, and API Contracts |
| `@lodya/web` | API Contracts only |
| `@lodya/test-support` | Domain, Application, and API Contracts for tests only |

Each Workspace exports only its package root. The modern slices follow `Web -> API Contracts` and
`HTTP -> Application -> Domain`, with the SQLite Adapter implementing their Repository Ports at
the API composition root. Customer eligibility uses both Repository Ports in the Application
Layer and keeps exact exclusion rules in the Domain Core. Scheduling adds reusable Template Days,
inclusive non-overlapping Subscription ranges, and deterministic Active Subscription inputs
without generating Customer Menus. The coordinated Planner then builds one canonical scope,
enforces Customer Menu hard constraints, and performs deterministic exact branch-and-bound search
across all Active Subscriptions. A success proves the minimum distinct Daily Dish Count;
infeasibility and Search Budget exhaustion remain explicit failures without partial plans.
SQLite stores each accepted complete Kitchen Day Plan as an immutable Plan Revision, maintains one
optimistically replaced current pointer per Service Date, and derives ordered Dish Requirements
from all Recipe assignments. The current revision also supplies exact prior-day Customer Menus to
later planning scopes.

Package-internal paths are not public imports.

TypeScript project references follow the same dependency graph.

The Web Application cannot import Node built-ins, server packages, or implementation Workspaces.

Production sources cannot import `@lodya/test-support`.

No modern Workspace can reach into the legacy `src` tree through a relative import. This keeps the
exact Planner isolated from the legacy Cartesian-product implementation.

## Transition boundary

`src` is a temporary legacy boundary.

Jest runs only legacy tests under `src` and ignores stale compiled output under `build`.

Vitest owns tests for the new ESM Workspaces.

`tools/architecture/legacy-modules.json` lists every permitted legacy production module.

`npm run check:boundaries` rejects new legacy modules and stale migration records.

Future leaf changes will move one concept to one canonical Workspace and retire its legacy paths.

See `docs/2026-08-13-modernization.md` for the program roadmap.
