# HTTP API Rules

## Purpose

Expose local Lodya use cases through validated transport contracts.

## Boundary

The HTTP API is an inbound Adapter and the composition root.

The HTTP API validates request shapes before it calls a use case.

The HTTP API maps each typed Application result to one stable response class.

## Forbidden Dependencies

Controllers cannot contain domain rules or database queries.

API contracts cannot expose database-native values.

The HTTP API cannot add an account, login, role, session, or tenant boundary.

## Checks

Run request and response contract tests.

Run missing, extra, malformed, conflict, and not-found cases.

Verify the default listener binds to loopback.
