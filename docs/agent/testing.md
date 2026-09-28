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

## Forbidden Dependencies

Core tests cannot import Backend or Frontend.

Frontend tests cannot import Backend.

Happy-path fixtures cannot contain dangling references.

Negative fixtures cannot hide or repair their declared failure.

Implementation tasks cannot edit Protected Acceptance Tests.

## Checks

Run the narrowest affected tests during implementation.

Run every applicable check in `docs/CHECK_PLAN.md` before candidate completion.

Every bug fix adds the narrowest test that proves the fix.

Every boundary validation bug adds an exact negative test.
