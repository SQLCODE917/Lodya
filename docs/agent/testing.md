# Testing Rules

## Purpose

Tests verify contracts and prevent boundary drift.

## Boundary

Core domain tests use data-in and data-out assertions.

Core use-case tests use fake Ports.

Backend adapter tests use disposable real boundaries and fixtures.

HTTP tests exercise transport contracts.

Browser tests exercise visible Kitchen User workflows.

Browser Workflow Tests execute the built Frontend in Playwright Chromium.

Workbook-backed browser mocks derive from canonical Workbook Seed records.

Protected Acceptance Tests define black-box behavior before implementation begins.

## Unit Test Maintainability

Each unit test file imports the narrow module that owns the tested contract.

Each unit test exercises one responsibility boundary.

Controller tests dispatch Actions and assert returned State and Effects.

View Model tests pass State or Core DTOs and assert display-ready values.

Renderer tests pass View Models directly and assert semantic HTML contracts.

Adapter tests inject external functions and assert typed boundary behavior.

Browser Workflow Tests own DOM event translation, focus, native validation, and assembled interactions.

Unit tests assert observable outputs instead of private helper calls or orchestration order.

Renderer tests assert landmarks, labels, controls, messages, and escaped values.

Renderer tests avoid complete HTML snapshots.

Tests use complete named records or domain builders when field meaning affects the assertion.

Tests keep minimal fixtures beside the responsibility that uses them.

Tests share a fixture only when two test files require the same domain-valid setup.

A source move can require import path changes.

A source move must not require assertion changes when behavior remains unchanged.

Tests do not assemble Controllers and Projectors to create Renderer inputs.

Tests do not use partial DOM mocks for behavior owned by Browser Workflow Tests.

## Forbidden Dependencies

Core tests cannot import Backend or Frontend.

Frontend tests cannot import Backend.

Unit tests cannot import a package barrel when a narrower owner module exists.

Controller and View Model tests cannot import browser adapters.

Renderer tests cannot import Controllers or Core domain records.

Adapter unit tests cannot depend on a running external service.

Happy-path fixtures cannot contain dangling references.

Negative fixtures cannot hide or repair their declared failure.

Implementation tasks cannot edit Protected Acceptance Tests.

## Checks

Run the narrowest affected tests during implementation.

Run every applicable check in `docs/CHECK_PLAN.md` before candidate completion.

Every bug fix adds the narrowest test that proves the fix.

Every boundary validation bug adds an exact negative test.

Keep unit assertions stable across file moves and internal helper extraction.
