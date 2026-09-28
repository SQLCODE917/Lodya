# Editable Workbook Settings

## Context & Problem

The visible Workbook `Enum` sheet stores SKU filters and one inclusive date range.

The `FreeTastings` view uses the Free Tastings SKU and the date range.

The `HealthyMeals` view uses every Healthy Meals SKU and the date range.

The Workbook currently does not use the 1-Day Tasting SKU in a formula.

Lodya must preserve that setting because the Kitchen User maintains it in `Enum`.

Editable Settings is the canonical record for these values in SQLite.

The primary flow is:

1. The Workbook Seed reads Recipes and Editable Settings from one Workbook export.
2. The Workbook Seed writes all accepted records in one SQLite transaction.
3. The Kitchen User opens Editable Settings.
4. The Frontend requests Editable Settings through a Core contract.
5. The Kitchen User edits SKU lists or the inclusive date range.
6. Core validates and replaces Editable Settings in one SQLite transaction.

## Goals

- The Kitchen User can edit every operational value from the `Enum` sheet.
- SKU filters preserve their Workbook order.
- The date range remains explicit and inclusive.
- Saved settings survive a local runtime restart.
- A clean Workbook Seed writes Recipes and Editable Settings atomically.

## Requirements

### Workbook Adapter

- WA-01: Backend must read the exact `Enum` headers in cells A1 through D1.
- WA-02: Backend must identify the From date through the marker in E2.
- WA-03: Backend must identify the To date through the marker in E3.
- WA-04: Backend must map nonempty SKU cells from columns A, B, and C in source order.
- WA-05: Backend must map Workbook dates into `YYYY-MM-DD` calendar dates.
- WA-06: Backend must report an exact sheet and cell for each malformed source value.

### Core

- CO-01: Core must define Free Tasting, 1-Day Tasting, and Healthy Meal SKU lists.
- CO-02: Core must preserve SKU spelling and list order after validation.
- CO-03: Core must reject an empty SKU value in a submitted list.
- CO-04: Core must reject a duplicate SKU within one list.
- CO-05: Core must accept the same SKU in different lists.
- CO-06: Core must require valid `YYYY-MM-DD` From and To dates.
- CO-07: Core must require the From date to precede or equal the To date.
- CO-08: Core must replace Editable Settings through one Port call.

### Workbook Seed

- WS-01: Core must validate Recipes and Editable Settings before the first write.
- WS-02: The SQLite seed adapter must write both record groups in one transaction.
- WS-03: The Workbook Seed must reject a nonempty canonical database.
- WS-04: A write failure must leave every canonical table empty.
- WS-05: The seed report must count all imported setting values.

### Network

- NE-01: Core must own the settings read method, route, and codecs.
- NE-02: Core must own the settings update method, route, and codecs.
- NE-03: The update request must contain the complete Editable Settings record.
- NE-04: The update response must distinguish success and validation results.
- NE-05: Both contracts must reject malformed syntax, fields, and primitive values.

### Backend

- BE-01: Backend must map settings rows through named SQLite mapping functions.
- BE-02: Backend must replace all settings rows in one transaction.
- BE-03: Backend must dispatch both routes through their Core contracts.
- BE-04: The production runtime must inject the SQLite Settings Port.

### Frontend

- FE-01: A pure controller must own settings edits, saves, and visible failures.
- FE-02: The renderer must use one native form with an explicit save action.
- FE-03: The renderer must present the three SKU lists in a semantic table.
- FE-04: The renderer must use native date inputs for the inclusive date range.
- FE-05: The DOM adapter must translate browser events into typed actions.
- FE-06: The renderer and controller must not call Fetch.
- FE-07: Recipe Catalog and Editable Settings must share only domain-neutral table rendering.

### Browser Workflow Tests

- BT-01: A browser test must render settings created by the Workbook Seed path.
- BT-02: A browser test must edit every setting group and submit one encoded request.
- BT-03: A browser test must show Core validation without discarding edits.
- BT-04: A production-runtime test must prove settings survive restart.
- BT-05: A private test must derive settings from the ignored operational Workbook.

## Proposed Architecture

```text
+------------------+       +-----------------------+
| Settings UI      |------>| Core contracts        |
| table + form     |       | rules + use cases     |
+------------------+       +-----------+-----------+
                                    ^  |
                                    |  v
                            +-------+----------+
                            | Backend adapters |
                            | Workbook + HTTP  |
                            +-------+----------+
                                    |
                                    v
                            +-------+----------+
                            | SQLite settings  |
                            +------------------+
```

Core owns settings rules, use cases, the Port, and both network contracts.

Backend owns Workbook decoding, HTTP mechanics, and SQLite mapping.

Frontend owns browser events and semantic rendering.

## Key Interactions

```text
Kitchen User  Frontend  Core Contract  Backend  Core Use Case  SQLite
     |           |            |           |           |          |
     | edit      |            |           |           |          |
     | save      |            |           |           |          |
     |---------->| encode     |           |           |          |
     |           |----------->| request   |           |          |
     |           |----------------------->|---------->| validate |
     |           |            |           |           |--------->|
     |           |            |           |           |<---------|
     |           |<-----------------------| response  |          |
     | result    |            |           |           |          |
     |<----------|            |           |           |          |
```

## Data Model

Editable Settings contains three ordered SKU arrays.

Editable Settings contains one From date and one To date.

SQLite stores the date range in one singleton settings row.

SQLite stores SKU values by category and ordinal position.

The existing Recipe tables remain canonical.

## APIs / Interfaces

The read contract owns `GET /api/settings`.

The update contract owns `PUT /api/settings/update`.

The update request contains all three SKU arrays and both calendar dates.

The successful response contains the stored Editable Settings record.

The validation response contains Core field diagnostics.

## Behavior & Domain Rules

The Workbook Adapter ignores empty SKU cells.

The Frontend represents one SKU per line inside each table cell.

Core trims outer SKU whitespace and preserves internal spelling.

Core permits an empty SKU list.

The From and To dates use calendar dates without times or time zones.

The update operation replaces the complete Editable Settings record.

## Acceptance Criteria

- AC-WA-01: Workbook Adapter tests prove WA-01 through WA-06.
- AC-CO-01: Core tests prove CO-01 through CO-08 with a fake Port.
- AC-WS-01: Seed and SQLite tests prove WS-01 through WS-05.
- AC-NE-01: Contract tests prove NE-01 through NE-05 with malformed values.
- AC-BE-01: SQLite and HTTP tests prove BE-01 through BE-04.
- AC-FE-01: Frontend unit tests prove FE-01 through FE-07 without browser globals.
- AC-BT-01: Playwright tests prove BT-01 through BT-03 through semantic locators.
- AC-BT-02: Runtime restart tests prove BT-04.
- AC-BT-03: Private Workbook conformance proves BT-05 without tracked output.

## Reference Implementations

- Workbook mapping: follow `apps/backend/src/workbook/recipe-sheet.ts`.
- Unified transaction: follow `apps/backend/src/sqlite/recipe-seed-store.ts`.
- Network codecs: follow `packages/core/src/recipe-catalog.ts`.
- Browser controller: follow `apps/frontend/src/features/recipe-catalog/browser.ts`.

## Constraints and Halt Conditions

Stop if the production runtime must read the Workbook.

Stop if a date value requires a time or time zone.

Stop if a browser mock copies a private SKU into a tracked file.
