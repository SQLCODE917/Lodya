# Lodya

Lodya is a local Kitchen Day Planner for a subscription meal kitchen.

The repository is pre-release and under modernization.

The existing server remains a CommonJS application under `src`.

The seven new Workspace shells use strict ESM TypeScript.

This boundary change moves no product behavior from `src`.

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

Each Workspace exports only its package root.

Package-internal paths are not public imports.

TypeScript project references follow the same dependency graph.

The Web Application cannot import Node built-ins, server packages, or implementation Workspaces.

Production sources cannot import `@lodya/test-support`.

## Transition boundary

`src` is a temporary legacy boundary.

Jest runs only legacy tests under `src` and ignores stale compiled output under `build`.

Vitest owns tests for the new ESM Workspaces.

`tools/architecture/legacy-modules.json` lists every permitted legacy production module.

`npm run check:boundaries` rejects new legacy modules and stale migration records.

Future leaf changes will move one concept to one canonical Workspace and retire its legacy paths.

See `docs/2026-08-13-modernization.md` for the program roadmap.
