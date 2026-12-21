# Frontend Rules

## Purpose

Provide local, tabular Kitchen User workflows with browser primitives.

## Boundary

Frontend consumes Core DTOs and First-Party Network Contracts.

Semantic HTML owns document structure, forms, tables, focus, and native validation.

CSS Modules own presentation.

Pure controllers own UI state transitions and typed effects.

View Model projectors map Core DTOs into display values.

Renderers produce semantic HTML and dispatch typed user actions.

The DOM adapter owns browser events, `FormData`, focus, and native validation state.

One generic Fetch executor sends and parses requests through Core contract codecs.

## Application Navigation

Navigation uses native fragment links and browser Back and Forward behavior.

The selected link uses `aria-current="page"`.

An empty or unknown fragment selects Weekly schedule.

Unselected sections remain mounted in the DOM with the `hidden` attribute.

Navigation moves focus to the selected section heading.

Application composition commits the active cell before hiding its section.

Application composition refreshes stale views when selected.

Editable views defer refresh while unfinished, pending, or failed edits remain.

## Forbidden Dependencies

Frontend cannot import Backend, Node, SQLite, or server modules.

Frontend cannot add a component framework, utility CSS framework, or client state framework.

Frontend cannot add a login or account workflow.

Renderers cannot call Fetch or contain domain calculations.

Pure controllers cannot import browser APIs.

Frontend cannot duplicate route strings, network DTOs, or route-specific payload parsing.

## Checks

Run browser tests for visible Kitchen User workflows.

Run Browser Workflow Tests against the built Frontend in Playwright Chromium.

Mock API traffic through Playwright routing and Core contract encoders.

Run keyboard and automated accessibility tests for interactive views.

Run the production browser build and local runtime smoke test.

Unit test pure controllers and View Model projectors without a browser.
