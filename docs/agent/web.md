# Frontend Rules

## Purpose

Provide local, tabular Kitchen User workflows with browser primitives.

## Boundary

Frontend consumes validated Core contracts.

Semantic HTML owns document structure, forms, tables, focus, and native validation.

CSS Modules own presentation.

TypeScript owns interactions that HTML cannot express.

## Forbidden Dependencies

Frontend cannot import Backend, Node, SQLite, or server modules.

Frontend cannot add a component framework, utility CSS framework, or client state framework.

Frontend cannot add a login or account workflow.

## Checks

Run browser tests for visible Kitchen User workflows.

Run keyboard and automated accessibility tests for interactive views.

Run the production browser build and local runtime smoke test.
