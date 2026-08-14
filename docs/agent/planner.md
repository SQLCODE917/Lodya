# Coordinated Planner Rules

## Purpose

Keep kitchen-wide optimization exact, deterministic, and independently testable.

## Boundary

The Planner receives one canonical Planning Scope.

The Planner assigns one valid Customer Menu to every active Subscription together.

The Planner minimizes the Daily Dish Count after all hard constraints pass.

The Planner reports success, infeasibility, or Search Budget exhaustion distinctly.

## Forbidden Dependencies

The Planner cannot load repositories, call HTTP, inspect SQLite, or read clocks.

The Planner cannot plan Customers independently and merge their choices afterward.

The Planner cannot label a budget-limited result optimal or infeasible.

The Planner cannot call the legacy Cartesian product.

## Checks

Run bounded brute-force oracle comparisons.

Run deterministic tie-break and shuffled-input tests.

Run infeasible and Search Budget fixtures.

Run planner counters and scale checks returned by the verification plan.
