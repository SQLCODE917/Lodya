# Inline Menu Assignments

Status: Complete.

## Context & Problem

The Kitchen User currently saves an entire Menu Position with a row Save button.

The shared Editable Cell and Committed Record behavior exists in Inline Recipes.

The planned Primary Flow is:

1. The Kitchen User focuses a Display Group or dish cell.
2. The shared editor captures text and commits on Enter or blur.
3. The browser sends the whole Menu Position through the queued contract.
4. Core resolves optional Recipe links and SQLite commits the accepted assignments.
5. The browser updates the affected values and warnings without replacing the table.

## Goals

- Menu Positions use direct cell editing without row Save actions.
- Missing Recipe links remain visible nonfatal warnings.
- The Kitchen User can clear daily assignments directly.

## Requirements

- V-01: Customer and Position remain read-only columns.
- V-02: Display Group accepts a required positive integer.
- V-03: Eight ordered dish cells accept text or empty assignments.
- V-04: The table omits the Action column and uses the shared inline interaction.
- C-01: Each save sends the whole Menu Position and retains Customer and Position identity.
- C-02: Core owns exact Recipe matching and returns missing Recipe warnings.
- C-03: SQLite replaces Display Group and assignments in one transaction.
- P-01: Pending acknowledgements preserve active editor identity and newer values.

## Proposed Architecture

The Menu Assignment Feature maps fields and projects display values.

Shared modules own editing, markup, and browser effects.

```text
Menu Assignment Feature -> Shared Editing / Cell Renderer
          |                           |
          +------ Browser Adapter ----+
                         |
                   Core contract -> Backend Queue -> SQLite
```

## Key Interactions

```text
User              Editor              Core / Backend         Table
 | edit dish         |                       |                 |
 |------------------>| whole Menu Position   |                 |
 |                   |---------------------->|                 |
 |                   |<----------------------| saved + warnings|
 |                   |---------------------------------------->| patch cells
```

## Data Model

Existing Menu Position and Menu Assignment schemas remain sufficient.

## APIs / Interfaces

The existing Menu Position update contract retains its Save Envelope.

The Feature uses the shared Record Workflow interface.

## Behavior & Domain Rules

Empty dish text removes that Planning Day's assignment.

Core remains the authority for relationship resolution and ordering.

This slice retains Customer and Position identity as read-only values.

## Acceptance Criteria

- AC-V: Renderer and browser tests prove V-01 through V-04.
- AC-C: Pure mapping and existing Core, SQLite, and runtime tests prove C-01 through C-03.
- AC-P: Shared delayed-response tests and Menu Assignment browser tests prove P-01.
- AC-W: Private Workbook checks retain all Menu Position rows and warnings.

## Reference Implementations

- Inline Customer Days: `apps/frontend/src/features/customer-days/`.
- Domain behavior: `packages/core/src/menu-assignments.ts`.
