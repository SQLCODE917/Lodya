# Use Case Rules

## Purpose

Keep application behavior in pure, testable Core functions.

## Boundary

Core owns commands, queries, result DTOs, use cases, and Ports.

A command requests a state change.

A query requests records or a Derived View without changing canonical records.

A use case validates domain rules and cross-record references.

A use case calls Ports for persistence or external reads.

A Port expresses a capability in domain terms.

Backend adapters implement Ports.

Frontend calls use cases only through First-Party Network Contracts.

## State Changes

Commands return typed success or failure results.

Queries return deterministic records in an explicit order.

Use cases complete a multi-record write through one transactional Port operation.

Use cases report optional missing relationships as warnings when the domain permits them.

## Forbidden Dependencies

Use cases cannot import SQLite, Workbook, HTTP, browser, or repository tooling modules.

Ports cannot expose database rows, Workbook cells, HTTP requests, or browser events.

Adapters cannot decide domain validity or Derived View calculations.

## Checks

Test each use case with in-memory Port fakes.

Test accepted commands, rejected commands, missing references, and deterministic ordering.

Test transactional intent as one Port call for multi-record writes.

Verify every public use case has explicit input and result DTOs.
