# Frontend Package Guidance

Read the repository `AGENTS.md`, then `docs/agent/web.md`,
`docs/agent/network-contracts.md`, `docs/agent/architecture.md`, and
`docs/agent/testing.md` before changing this package.

Read `docs/agent/tables.md` before changing a tabular workflow.

Frontend owns semantic HTML, CSS Modules, and narrow browser TypeScript.

Frontend imports product code only from Core.

## Source Organization

`src/app` owns startup, application composition, and the application CSS Module.

`src/adapters/http` owns the generic Fetch Executor and network diagnostics.

`src/adapters/browser` owns reusable native cell events, DOM updates, and injected workflow effects.

`src/shared/editing` owns pure generic record and cell draft state without Core or browser imports.

`src/shared/presentation` owns domain-free semantic HTML primitives used by two or more Features.

`src/features/<feature>` owns one Kitchen User workflow.

Each Feature uses these role files:

| File | Responsibility |
| --- | --- |
| `controller.ts` | Pure State, Actions, Effects, and state transitions |
| `view-model.ts` | Pure projection from State or Core DTOs into display values |
| `view.ts` | Pure semantic HTML rendering from one View Model |
| `browser.ts` | DOM events, DOM writes, native validation, and Effect execution |

A Feature can omit a role file when it has no responsibility for that role.

Place each unit test beside its role file.

Features cannot import other Features.

Shared Presentation Primitives cannot import Core records or Feature modules.

Controllers, View Model Projectors, and Renderers cannot access browser globals.

Controllers and Renderers cannot import HTTP or browser Adapters.

Inline workflows use the shared Editable Cell and edit state.

Inline commits update existing cell nodes instead of replacing tables.

The Application Composition Root imports Feature Browser Adapters.

Do not add a root barrel for internal Frontend modules.

The repository architecture check enforces these paths and dependencies.

## Unit Test Placement

`controller.test.ts` asserts State and Effects for Actions.

`view-model.test.ts` asserts display projection from named records.

`view.test.ts` asserts semantic HTML from a directly constructed View Model.

`fetch-executor.test.ts` asserts Core contract execution through an injected Fetch function.

Browser Workflow Tests assert DOM event translation and complete Kitchen User actions.
