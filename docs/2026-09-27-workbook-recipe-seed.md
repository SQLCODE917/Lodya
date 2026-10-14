# Workbook Recipe Seed

Status: Complete.

## Context & Problem

Lodya needs canonical Recipe data before it can reproduce Workbook views.

The current runtime opens SQLite but creates no canonical Workbook records.

The private Workbook export contains the operational `Recipes` sheet.

A Recipe is one dish that the kitchen can prepare.

A Recipe Component is one source row within a Recipe.

A Workbook Seed is one initialization of an empty SQLite database from a local Workbook export.

A Seed Diagnostic identifies one source cell and describes one warning or error.

The Primary Flow is:

1. An operator places the private Workbook export at the documented local path.
2. The operator runs the Workbook Seed command.
3. Backend reads and validates the `Recipes` sheet.
4. Core creates Recipes, Recipe Components, and Seed Diagnostics.
5. Backend writes the accepted records to SQLite in one transaction.
6. The operator sees a deterministic import summary.

## Goals

- The operator can initialize the Recipe catalog from the private Workbook export.
- The operator can see imported record counts and every missing-translation warning.
- A failed Workbook Seed leaves no partial Recipe data.
- A second Workbook Seed cannot replace existing Recipe data.

## Requirements

### Core

- CO-01: Core owns Recipe, Recipe Component, Seed Diagnostic, and import summary types.
- CO-02: Core groups source rows by their exact Chinese dish name when that name exists.
- CO-03: Core groups an English-only source row by its exact English dish name.
- CO-04: Core preserves each nonempty source value from columns A through J.
- CO-05: Core represents an empty source cell as `null`.
- CO-06: Core emits one warning for each Recipe that lacks a Chinese name.
- CO-07: Core emits one warning for each Recipe that lacks an English name.
- CO-08: Core rejects a nonempty source row that has neither Recipe name.
- CO-09: Core rejects conflicting English names for one Chinese Recipe.

### Workbook Adapter

- WA-01: Backend reads `.local/seed/lodya-workbook.xlsx` by default.
- WA-02: Backend reads only the visible `Recipes` sheet for this leaf.
- WA-03: Backend requires the observed column A through J headers in their exact order.
- WA-04: Backend identifies each source value by its sheet name and one-based cell address.
- WA-05: Backend ignores a row only when all ten source cells are empty.
- WA-06: Backend does not read the Workbook during production runtime startup or requests.

### SQLite Adapter

- DB-01: Backend creates versioned Recipe and Recipe Component tables.
- DB-02: Backend stores one Recipe Component for every accepted nonempty source row.
- DB-03: Backend preserves the exact source row number for each Recipe Component.
- DB-04: Backend accepts a Workbook Seed only when both canonical tables are empty.
- DB-05: Backend checks emptiness and writes all records in one SQLite transaction.
- DB-06: Backend rolls back the transaction after any write failure.

### Seed Command

- SC-01: The root Workbook Seed command accepts optional Workbook and database paths.
- SC-02: The command uses the documented local paths when the operator omits both paths.
- SC-03: The command prints Recipe, Recipe Component, warning, and error counts.
- SC-04: The command prints each Seed Diagnostic with its sheet and cell address.
- SC-05: The command returns a nonzero exit status after validation, database, or write failure.
- SC-06: The command does not print a stack trace for an expected Workbook Seed failure.

### Repository

- RE-01: Git ignores the private Workbook and seeded SQLite database.
- RE-02: Tests use synthetic source rows and temporary SQLite databases.
- RE-03: Product dependencies remain `Backend -> Core <- Frontend`.

## Proposed Architecture

Core owns the Recipe model and source-row validation.

Backend owns Workbook decoding, SQLite persistence, and the command entry point.

The production Local Runtime owns no Workbook dependency.

```text
+------------------+       +------------------+
| Workbook Adapter |------>|       Core       |
| local XLSX       |       | Recipe Seed      |
+------------------+       +--------+---------+
                                  |
                                  v
                         +--------+---------+
                         | SQLite Adapter   |
                         | canonical tables |
                         +------------------+
```

## Key Interactions

```text
Operator       Seed Command     Workbook Adapter       Core       SQLite Adapter
   |                |                  |                 |                |
   | run            |                  |                 |                |
   |--------------->| read Recipes     |                 |                |
   |                |----------------->| source rows     |                |
   |                |<-----------------|                 |                |
   |                | validate and group                |                |
   |                |---------------------------------->|                |
   |                |<----------------------------------| seed + warnings|
   |                | write in one transaction                          |
   |                |--------------------------------------------------->|
   |                |<---------------------------------------------------|
   | summary        |                  |                 |                |
   |<---------------|                  |                 |                |
```

The SQLite Adapter rolls back and returns an error when a write fails.

The Seed Command then reports the failure and returns a nonzero exit status.

## Data Model

`Recipe` contains a generated SQLite identifier, an optional Chinese name, an optional English
name, and its first source row.

One of the two Recipe names is present.

`Recipe Component` belongs to one Recipe.

`Recipe Component` stores the source row and the exact nullable values from `Recipes!A:J`.

The source columns are:

| Column | Header | Recipe Component field |
| --- | --- | --- |
| A | `x` | Chinese dish name |
| B | `Raw ingredient ` | Raw ingredient |
| C | `Amount/portion` | Raw amount |
| D | `Cooked ingredient ` | Cooked ingredient |
| E | `Amount/portion ` | Cooked amount |
| F | `Note` | Chinese note |
| G | `English Dish Name` | English dish name |
| H | `English Raw Ingredient` | English raw ingredient |
| I | `English Amount/portion` | English amount |
| J | `Note` | English note |

The migration ledger records each applied schema version once.

## APIs / Interfaces

The Core source-row contract contains the source row number and ten nullable string values.

The Core seed contract contains ordered Recipes and ordered Seed Diagnostics.

The Core store Port accepts one complete Recipe seed.

The Workbook Adapter maps decoded cell values to the Core source-row contract.

The SQLite Adapter implements the Core store Port.

The Workbook Seed command accepts `--workbook <path>` and `--database <path>`.

This leaf adds no HTTP route.

## Behavior & Domain Rules

Core preserves whitespace in nonempty source values.

Core uses trimmed text only to decide whether a source value is empty.

Core preserves source row order within each Recipe.

Core preserves first-appearance order across Recipes.

A bilingual row belongs to the Recipe selected by its Chinese name.

An English-only row belongs to the Recipe selected by its English name.

Core reports a missing Chinese name at the first source column A cell for that Recipe.

Core reports a missing English name at the first source column G cell for that Recipe.

Warnings do not reject a Workbook Seed.

Errors reject the complete Workbook Seed before Backend writes Recipe data.

The Workbook Seed does not read or create Planner records.

## Acceptance Criteria

- AC-CO-01: Core unit tests prove grouping, ordering, exact-value preservation, and null mapping.
- AC-CO-02: Core unit tests prove both missing-translation warnings and their cell addresses.
- AC-CO-03: Core unit tests prove nameless rows and conflicting translations fail validation.
- AC-WA-01: Workbook Adapter tests prove exact headers, blank-row handling, and source addresses.
- AC-WA-02: A protected contract proves the production Local Runtime has no Workbook read path.
- AC-DB-01: SQLite tests prove migration, row preservation, foreign keys, and source order.
- AC-DB-02: SQLite tests prove a second seed fails without changing existing records.
- AC-DB-03: SQLite tests inject a write failure and prove the transaction leaves both tables empty.
- AC-SC-01: Command tests prove explicit and default paths, summaries, diagnostics, and exit status.
- AC-RE-01: Repository checks prove the private Workbook and SQLite paths remain ignored.
- AC-RE-02: Coverage checks enforce the repository thresholds for the new unit tests.
- AC-RE-03: A private conformance run seeds a temporary database from the local Workbook export.

## Reference Implementations

- SQLite lifecycle: follow `apps/backend/src/composition.ts`.
- Command error handling: follow `apps/backend/src/production.ts`.
- Boundary exports: follow `packages/core/src/index.ts`.
- Test isolation: follow `apps/backend/src/local-runtime.test.ts`.

## Constraints and Halt Conditions

Halt if the Workbook headers differ from the observed A through J contract.

Halt if an accepted source row cannot be represented without discarding a source value.

Halt if the production Local Runtime must read the Workbook.

Halt if the implementation needs another canonical store.
