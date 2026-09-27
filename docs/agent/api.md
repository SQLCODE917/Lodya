# HTTP Rules

## Purpose

Expose local Core use cases through validated HTTP contracts.

## Boundary

Backend owns the HTTP adapter and runtime composition.

HTTP handlers validate request shapes before they call a Core use case.

HTTP handlers map each typed Core result to one stable response class.

## Forbidden Dependencies

HTTP handlers cannot contain domain rules or direct database queries.

HTTP contracts cannot expose database-native values.

Backend cannot add an account, login, role, session, or tenant boundary.

## Checks

Run request and response contract tests.

Run missing, extra, malformed, conflict, and not-found cases.

Verify the default listener binds to loopback.
