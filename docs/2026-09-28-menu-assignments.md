# Menu Assignments

## Context & Problem

The visible Workbook `Input` sheet stores the dishes selected for each Customer and Planning Day.

Each source row is one Menu Position for one Customer.

A Menu Position is an ordered row that owns one Display Group and eight optional dish cells.

A nonempty dish cell is one Menu Assignment for that Menu Position and Planning Day.

The Workbook contains 55 Menu Positions and 158 Menu Assignments.

The Workbook repeats 11 Menu Positions for each of five Customers.

The Workbook uses the final `Monday` column as Next Monday.

The Workbook formulas use the Customer display name to connect `Input` to `CustomerDays`.

The Workbook formulas use the Chinese Recipe name to connect `Input` to `Recipes`.

The Workbook contains Menu Assignments that do not match a Recipe.

Lodya must preserve these Menu Assignments and report warnings.

The primary flow is:

1. The Workbook Seed reads each `Input` row.
2. Core links each Menu Position to one Customer.
3. Core links each Menu Assignment to a Recipe when one exact Chinese name matches.
4. SQLite writes Menu Positions and Menu Assignments in the unified seed transaction.
5. The Kitchen User opens the Menu Assignments matrix.
6. The Kitchen User edits one Menu Position and saves that complete Menu Position.

## Goals

- The Kitchen User can read every imported Menu Position in Workbook source order.
- The Kitchen User can edit every Display Group and optional dish cell.
- Blank dish cells remain explicit empty Menu Positions for that Planning Day.
- Missing Recipe relationships appear as warnings and do not discard dish names.
- Saved Menu Assignments survive a local runtime restart.

## Requirements

### Workbook Adapter

- WA-01: Backend must require the exact `Input` headers in A1 through J1.
- WA-02: Backend must preserve the whitespace in the A1 and B1 headers.
- WA-03: Backend must map the final `Monday` column to Next Monday.
- WA-04: Backend must map blank dish cells to `null`.
- WA-05: Backend must preserve a row that has a Customer and Display Group but no dishes.
- WA-06: Backend must report the exact `Input` cell for a malformed value.

### Core

- CO-01: Core must define a Menu Position identifier from the immutable `Input` Source Row.
- CO-02: Core must assign a one-based position within each Customer in source order.
- CO-03: Core must require one positive integer Display Group for each Menu Position.
- CO-04: Core must use the existing ordered Planning Day enum for the eight dish cells.
- CO-05: Core must require an exact single Customer display-name match during the seed.
- CO-06: Core must reject a missing or ambiguous Customer relationship before the first write.
- CO-07: Core must preserve each nonempty dish name without normalization.
- CO-08: Core must link a dish to a Recipe only when the Chinese Recipe name has one exact match.
- CO-09: Core must report a warning when a dish has no exact Recipe relationship.
- CO-10: Core must list Menu Positions in Workbook source order.
- CO-11: Core must replace one complete Menu Position through one Port call.
- CO-12: Core must resolve Recipe relationships during each accepted edit.
- CO-13: Core must return not-found and invalid outcomes without writing.

### Workbook Seed

- WS-01: Core must validate every Menu Position before the first write.
- WS-02: SQLite must write Menu Positions and Menu Assignments with prior records in one transaction.
- WS-03: A Menu Position write failure must leave every canonical table empty.
- WS-04: The seed report must count Menu Positions, Menu Assignments, and missing Recipe warnings.

### Network

- NE-01: Core must own the Menu Position list and update contracts.
- NE-02: The update request must contain one complete Menu Position.
- NE-03: The update response must distinguish success, validation, and not-found outcomes.
- NE-04: Both contracts must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must map SQLite rows through named Menu Position mapping functions.
- BE-02: Backend must replace one Menu Position and its Menu Assignments in one transaction.
- BE-03: Backend must dispatch both routes through Core contracts.

### Frontend

- FE-01: A pure controller must own edits, saves, results, and failures.
- FE-02: The renderer must use one semantic Customer-by-Planning-Day table.
- FE-03: Each row must display Customer, Position, Display Group, and eight dish controls.
- FE-04: The renderer must use an explicit save action for one Menu Position.
- FE-05: The renderer must identify missing Recipe relationships as warnings.
- FE-06: The DOM adapter must translate browser events into typed actions.

### Browser Workflow Tests

- BT-01: A browser test must render Menu Positions created by the Workbook Seed path.
- BT-02: A browser test must save empty and nonempty dish cells without inferring values.
- BT-03: A browser test must display a missing Recipe warning after a successful save.
- BT-04: A private test must derive Menu Positions from the ignored operational Workbook.

## Proposed Architecture

```text
+---------------------+       +-----------------------+
| Menu Assignments UI |------>| Core contracts        |
| matrix + row forms  |       | rules + use cases     |
+---------------------+       +-----------+-----------+
                                        ^  |
                                        |  v
                              +---------+----------+
                              | Backend adapters   |
                              | Workbook + HTTP    |
                              +---------+----------+
                                        |
                                        v
                              +---------+----------+
                              | SQLite Menu data   |
                              +--------------------+
```

Core owns Menu Positions, Menu Assignments, Recipe links, use cases, the Port, and contracts.

Backend owns Workbook decoding, HTTP mechanics, and SQLite mapping.

Frontend owns matrix interaction and semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite
     |           |            |           |           |          |
     | edit row  |            |           |           |          |
     | save      |            |           |           |          |
     |---------->| encode     |           |           |          |
     |           |----------->| request   |           |          |
     |           |----------------------->|---------->| validate |
     |           |            |           |           | resolve  |
     |           |            |           |           |--------->|
     |           |            |           |           |<---------|
     |           |<-----------------------| response  |          |
     | result    |            |           |           |          |
     |<----------|            |           |           |          |
```

## Data Model

A Menu Position has an immutable identifier, Customer identifier, Source Row, and position.

A Menu Position has one editable Display Group.

A Menu Position has zero through eight Menu Assignments.

A Menu Assignment has one Planning Day, one exact dish name, and an optional Recipe Source Key.

SQLite stores Menu Positions separately from Menu Assignments.

SQLite enforces one Menu Assignment per Menu Position and Planning Day.

## APIs / Interfaces

The list contract owns `GET /api/menu-positions`.

The update contract owns `PUT /api/menu-positions/update`.

The update request contains the immutable Menu Position fields and all editable values.

The update response contains the resolved Menu Position and its warnings after success.

## Behavior & Domain Rules

The Menu Position order follows the first Source Row.

The Customer position starts at one and increases for each later row with that Customer.

Core treats an empty dish control as no Menu Assignment for that Planning Day.

Core preserves the exact nonempty dish name for Workbook parity.

Core uses a nullable Recipe Source Key for an unresolved Recipe relationship.

Core accepts a missing Recipe relationship and returns a warning.

Core keeps the Menu Position identifier, Customer identifier, Source Row, and position immutable.

## Acceptance Criteria

- AC-WA-01: Workbook Adapter tests prove WA-01 through WA-06.
- AC-CO-01: Core tests prove CO-01 through CO-13.
- AC-WS-01: Seed and SQLite tests prove WS-01 through WS-04.
- AC-NE-01: Contract tests prove NE-01 through NE-04.
- AC-BE-01: SQLite and HTTP tests prove BE-01 through BE-03.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-06.
- AC-BT-01: Playwright tests prove BT-01 through BT-03.
- AC-BT-02: Private Workbook conformance proves BT-04 without tracked operational values.

## Reference Implementations

- Aggregate edit: follow `packages/core/src/customer-days.ts`.
- Seed relationship resolution: follow `packages/core/src/workbook-seed.ts`.
- Transactional replacement: follow `apps/backend/src/sqlite/recipe-catalog.ts`.
- Matrix rendering: follow `apps/frontend/src/features/customer-days/view.ts`.

## Constraints and Halt Conditions

Stop if an `Input` customer name maps to zero or multiple Customer records.

Stop if a missing Recipe relationship would require discarding the dish name.

Stop if a tracked fixture would contain an operational Customer or dish value.
