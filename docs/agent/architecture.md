# Architecture Rules

## Purpose

Keep dependencies explicit and pointed toward product meaning.

## Boundary

The Domain Core owns records and rules.

The Application Layer owns use cases, Ports, transactions, and cross-record validation.

Adapters translate and persist values through Ports.

The HTTP API validates transport values and composes concrete dependencies.

The Web Application consumes API contracts.

## Forbidden Dependencies

The Domain Core cannot import an outward package.

The Application Layer cannot import a concrete Adapter.

Adapters cannot decide planner meaning or use case outcomes.

The Web Application cannot import Node, SQLite, or product implementation modules.

Product packages cannot import the Agent Harness.

## Checks

Run static import-boundary tests.

Run strict TypeScript checks for every affected package.

Verify each public use case has explicit input and result DTOs.
