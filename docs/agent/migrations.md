# SQLite Migration Rules

## Purpose

Evolve canonical SQLite storage deterministically.

## Boundary

Each migration has one ordered version and one immutable body.

Backend owns migration execution.

Core use cases own transaction intent for product changes.

## Forbidden Dependencies

Migrations cannot encode user workflow decisions.

Applied migration files cannot change.

Migration code cannot infer success from partial schema presence.

## Checks

Run migrations from an empty database.

Run migrations from every retained fixture version.

Run restart, foreign-key, transaction, and failure tests.
