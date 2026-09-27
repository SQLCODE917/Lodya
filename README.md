# Lodya

Lodya is a local Kitchen Day Planner for a subscription meal kitchen.

The repository is pre-release and under modernization.

The seven modern Workspaces use strict ESM TypeScript.

Recipes, Customers, Plan Templates, Subscriptions, and Kitchen Plans use one canonical SQLite
store. The Application Shell exposes four Kitchen User views. One Local Runtime serves the browser
and HTTP API from the same local origin.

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
| `npm run build` | Check boundaries and build every Workspace and browser asset. |
| `npm run format` | Format new Workspace and repository-tooling files with Biome. |
| `npm run format:check` | Check Biome formatting without changing files. |
| `npm run lint` | Lint new Workspace and repository-tooling files with Biome. |
| `npm run typecheck` | Typecheck every strict Workspace project. |
| `npm test` | Run Workspace coverage and architecture unit tests. |
| `npm run check:boundaries` | Check package imports, metadata, references, exports, and the retirement registry. |
| `npm run check` | Run formatting, linting, typechecking, tests, and boundary checks. |
| `npm run dev` | Start the API and Vite browser service with its API proxy. |
| `npm start` | Start the built production Local Runtime. |

Run `npm run build` before `npm start`, then open `http://127.0.0.1:8001/recipes`.

## Modern product development

Start the complete development product from one terminal:

```sh
npm run dev
```

Open `http://127.0.0.1:5173/recipes` for Recipes or
`http://127.0.0.1:5173/customers` for Customers and their hard Recipe exclusions. Open
`http://127.0.0.1:5173/schedule` to maintain reusable Plan Templates and inclusive,
non-overlapping Customer Subscriptions. Open `http://127.0.0.1:5173/plans` to generate, review,
and manually revise a durable Kitchen Plan for one Service Date.

The development API listens on `127.0.0.1:8001`, Vite listens on `127.0.0.1:5173`, and Vite
proxies `/api` to it. `LODYA_WEB_PORT` selects another Vite port for local development.

The production Local Runtime serves browser assets and `/api` through one listener at
`127.0.0.1:8001`. All records and Plan Revisions share `.local/lodya.sqlite`. Override those
defaults with `LODYA_HOST`, `LODYA_PORT`, and `LODYA_DATABASE_PATH`. Selecting a non-loopback host
intentionally makes the listener reachable beyond this computer; the default does not. Record
identifiers are generated locally, and Lodya has no account or login workflow.

The planner-facing Active Subscription query remains an Application-only use case. Exact
coordinated generation is available through `/api/kitchen-plans`; only a proven Planner success is
stored. Manual replacements validate the complete plan against current records, create an
immutable revision, and make no optimality claim.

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

No modern Workspace can reach into a reintroduced `src` tree through a relative import.

## Retired boundary

The repository runs only the ESM Workspaces. Vitest owns product tests.

`tools/architecture/legacy-modules.json` records every retired production path and permits no
production module under `src`.

`npm run check:boundaries` rejects reintroduced legacy modules and invalid retirement records.

See `docs/2026-08-13-modernization.md` for the program roadmap.
