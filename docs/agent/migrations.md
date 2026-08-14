# SQLite Migration Rules

## Purpose

Evolve canonical SQLite storage deterministically.

## Boundary

Each migration has one ordered version and one immutable body.

The SQLite Adapter owns migration execution.

Application use cases own transaction intent for product changes.

## Forbidden Dependencies

Migrations cannot encode planner policy or user workflow decisions.

Applied migration files cannot change.

Migration code cannot infer success from partial schema presence.

## Checks

Run migrations from an empty database.

Run migrations from every retained fixture version.

Run restart, foreign-key, transaction, and failure tests.
