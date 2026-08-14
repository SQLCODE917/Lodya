# Testing Rules

## Purpose

Tests verify contracts and prevent boundary drift.

## Boundary

Domain tests use data-in and data-out assertions.

Application tests use fake Ports.

Adapter tests use disposable real boundaries and fixtures.

HTTP tests exercise transport contracts.

Browser tests exercise visible Kitchen User workflows.

Protected Acceptance Tests define black-box behavior before implementation begins.

## Forbidden Dependencies

Domain tests cannot use Adapters.

Application tests cannot import concrete Adapters.

Happy-path fixtures cannot contain dangling references.

Negative fixtures cannot hide or repair their declared failure.

Implementation tasks cannot edit Protected Acceptance Tests.

## Checks

Run the narrowest affected tests during implementation.

Run every check returned by `verification-plan` before candidate completion.

Every bug fix adds the narrowest test that proves the fix.

Every boundary validation bug adds an exact negative test.
