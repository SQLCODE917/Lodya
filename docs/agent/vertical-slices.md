# Vertical Slice Rules

## Purpose

Deliver one usable and revertible Kitchen User outcome at a time.

## Flow

1. Define the user flow and accept one leaf TDD.
2. Define Core commands, queries, results, rules, and diagnostics.
3. Define the First-Party Network Contract in Core.
4. Define or change Core Ports for required side effects.
5. Implement Backend adapters and SQLite migrations.
6. Connect the Backend HTTP adapter to the Core use case.
7. Implement a pure Frontend controller and View Model projector.
8. Render the workflow with semantic tables and forms.
9. Test each changed boundary and the complete user flow.
10. Update the central product brief and Check Plan.
11. Run the Agent Harness verification plan and every planned check.

## Boundary

One Vertical Slice owns one independently usable Kitchen User outcome.

Each layer adds only the behavior required by that outcome.

The slice removes superseded code within its accepted scope.

## Forbidden Dependencies

A Vertical Slice cannot bypass Core for communication between Backend and Frontend.

A Vertical Slice cannot leave a disconnected route, use case, or view as completed work.

A Vertical Slice cannot introduce an abstraction for an unaccepted future slice.

## Checks

Trace each TDD requirement to a boundary test or end-to-end check.

Run Core unit tests before adapter integration tests.

Run the visible Kitchen User flow through the production runtime.

Run every check returned by the Agent Harness verification plan.
