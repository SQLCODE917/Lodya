# Backend Adapter Rules

## Purpose

Connect Core Ports to SQLite, Workbook files, and HTTP values.

## Boundary

Backend implements Core Ports.

Backend parses external values into Core records and DTOs.

Backend serializes outbound values from validated Core records and DTOs.

Nontrivial translations use named mapping functions.

## Forbidden Dependencies

Backend adapters cannot decide domain meaning or use case outcomes.

Backend adapters cannot pass database rows or file-native maps across a Port.

Backend adapters cannot silently repair invalid deterministic values.

## Checks

Run Port contract tests against fake and concrete implementations.

Run Backend adapter tests with positive and named negative fixtures.

Assert exact failures at each external boundary.
