# Recipe Catalog

## Context & Problem

A Recipe describes one Dish that the kitchen can cook.

A Meal Type identifies breakfast, lunch, dinner, snack, or drink.

A Constraint Tag identifies a property used by a planning rule.

The Recipe Catalog is the canonical collection of Recipes available to the planner.

The current repository stores Recipes in a TypeScript fixture.

The Kitchen User cannot maintain Recipes through a product workflow.

This change will create the first complete hexagonal product slice.

The Primary Flow is:

1. The Kitchen User opens the Recipe Catalog.
2. The Web Application requests Recipes from the HTTP API.
3. The Application Layer loads Recipes through the Recipe Repository Port.
4. The Kitchen User creates or edits a Recipe.
5. The Application Layer validates the Recipe and stores it through SQLite.
6. The Web Application displays the stored Recipe.

## Goals

- The Kitchen User can list, create, and edit Recipes locally.
- The planner can load Recipes without importing a concrete database module.
- Invalid Recipe values produce specific visible errors.
- Recipe records survive application restart.

## Requirements

### Domain Core

- RD-01: A Recipe has a stable identifier and non-empty name.
- RD-02: A Recipe belongs to one or more Meal Types.
- RD-03: A Recipe has zero or more Customer Constraint Tags.
- RD-04: A Recipe has zero or more Within-Meal Tags.
- RD-05: A Recipe has zero or more Between-Day Tags.
- RD-06: Each tag collection contains unique non-empty values.

### Application Layer

- RA-01: The Application Layer defines a Recipe Repository Port.
- RA-02: The list use case returns Recipes in name and identifier order.
- RA-03: The create use case rejects an existing Recipe identifier.
- RA-04: The update use case rejects a missing Recipe identifier.
- RA-05: Create and update results distinguish validation and conflict failures.

### SQLite Adapter

- RS-01: A migration creates canonical Recipe storage.
- RS-02: SQLite preserves all Meal Types and Constraint Tags across restart.
- RS-03: SQLite enforces Recipe identifier uniqueness.
- RS-04: The Adapter maps rows through named mapping functions.
- RS-05: The Adapter fails on malformed deterministic stored values.

### HTTP API

- RH-01: The HTTP API exposes list, create, and update Recipe operations.
- RH-02: The HTTP API validates every request through the API contract.
- RH-03: The HTTP API maps each Application result to one stable response class.

## Proposed Architecture

```text
+-----------------+      +----------+      +------------------+
| Recipe Catalog  | ---> | HTTP API | ---> | Recipe Use Cases |
+-----------------+      +----------+      +--------+---------+
                                                   |
                                 +-----------------+-----------------+
                                 v                                   v
                         +-------+------+                    +-------+------+
                         | Recipe Rules |                    | SQLite       |
                         +--------------+                    | Recipe Repo  |
                                                             +--------------+
```

The Recipe Catalog owns Recipe user interaction.

The HTTP API owns transport validation.

Recipe Use Cases own operation results and repository calls.

Recipe Rules own intrinsic Recipe validation.

The SQLite Recipe Repository implements canonical persistence.

## Key Interactions

```text
Kitchen User   Recipe Catalog   HTTP API   Recipe Use Case   SQLite Repository
     |                |             |              |                 |
     | edit Recipe    |             |              |                 |
     |--------------->| request     |              |                 |
     |                |------------>| validate     |                 |
     |                |             |------------->| store           |
     |                |             |              |---------------->|
     |                |             |              |<----------------|
     |                |<------------| stored Recipe|                 |
     |<---------------| display     |              |                 |
```

## Data Model

The current `Recipe` TypeScript type is a prototype.

The change will create canonical Recipe storage.

```text
Recipe
  id
  name
  meal_types[]
  customer_constraint_tags[]
  within_meal_tags[]
  between_day_tags[]
```

The planner reads the Recipe Catalog by Meal Type and identifier.

## APIs / Interfaces

The Recipe Repository Port can list, find, insert, and replace Recipes.

The API contract preserves all Recipe fields without database-native values.

Create requires a caller-supplied stable identifier.

Update replaces the complete mutable Recipe value for one identifier.

## Behavior & Domain Rules

Recipe identifiers remain stable after creation.

Recipe names do not define identity.

The Recipe Catalog can contain two Recipes with the same name.

A Recipe with no Meal Type is invalid.

The Adapter preserves tag spelling exactly after validation.

## Acceptance Criteria

- AC-RD-01: Domain tests reject an empty identifier and empty name.
- AC-RD-02: Domain tests reject a Recipe without a Meal Type.
- AC-RD-03: Domain tests preserve zero and multiple Customer Constraint Tags.
- AC-RD-04: Domain tests preserve zero and multiple Within-Meal Tags.
- AC-RD-05: Domain tests preserve zero and multiple Between-Day Tags.
- AC-RD-06: Domain tests reject duplicate and empty tags.
- AC-RA-01: A fake Recipe Repository satisfies the Port contract.
- AC-RA-02: A fake-Port test proves deterministic Recipe order.
- AC-RA-03: A fake-Port test returns a conflict for an existing identifier.
- AC-RA-04: A fake-Port test returns not-found for an unknown identifier.
- AC-RA-05: Use case tests distinguish validation and conflict results.
- AC-RS-01: A migration test creates Recipe storage in an empty database.
- AC-RS-02: An Adapter test reopens SQLite and compares every Recipe field.
- AC-RS-03: An Adapter test proves duplicate identifiers fail.
- AC-RS-04: Mapping tests call named row and Recipe mapping functions.
- AC-RS-05: A negative database fixture asserts the exact mapping error.
- AC-RH-01: HTTP tests cover list, create, and update operations.
- AC-RH-02: HTTP tests reject missing, extra, and malformed fields.
- AC-RH-03: HTTP tests cover success, validation, conflict, and not-found results.

## Reference Implementations

- Current Recipe shape: `src/types/index.ts`.
- Current Recipe fixture: `src/data/recipes.ts`.
- Current Recipe queries: `src/repositories/recipes.repository.ts`.
- Adapter rules: `/home/serdm/gits/KoteKomi/docs/agent/adapters.md`.

## Constraints and Halt Conditions

The Recipe Catalog excludes price, inventory, and ingredient management.

The identifier strategy must be fixed before the create API contract freezes.

Halt if a tag requires planner meaning that this TDD does not define.
