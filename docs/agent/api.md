# HTTP Rules

## Purpose

Expose local Core use cases through validated HTTP contracts.

## Boundary

Backend owns the HTTP adapter and runtime composition.

Core owns each First-Party Network Contract.

The Backend HTTP adapter reads bounded request bytes and creates a protocol-neutral wire request.

The Core contract parses each wire request before the Backend calls a Core use case.

The Core contract encodes each typed use case result as a wire response.

The Backend HTTP adapter writes the encoded status, headers, and body.

## Forbidden Dependencies

HTTP handlers cannot contain domain rules or direct database queries.

HTTP handlers cannot define route-specific request or response DTOs.

HTTP handlers cannot duplicate route strings or inspect route-specific JSON fields.

HTTP contracts cannot expose database-native values.

Backend cannot add an account, login, role, authenticated session, or tenant boundary.

An edit session identifies one page's save sequence without defining a user identity.

## Checks

Run request and response contract tests.

Run missing, extra, malformed, conflict, and not-found cases.

Verify the default listener binds to loopback.
