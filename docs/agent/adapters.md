# Adapter Rules

## Purpose

Connect Lodya Ports to SQLite and external file formats.

## Boundary

Adapters implement Application Layer Ports.

Adapters parse external values into Domain records or Application DTOs.

Adapters serialize outbound values from validated records or DTOs.

Nontrivial translations use named mapping functions.

## Forbidden Dependencies

Adapters cannot decide Customer eligibility, planner objectives, or use case outcomes.

Adapters cannot pass database rows or file-native maps across a Port.

Adapters cannot silently repair invalid deterministic values.

## Checks

Run Port contract tests against fake and concrete implementations.

Run Adapter tests with positive and named negative fixtures.

Assert exact failures at each external boundary.
