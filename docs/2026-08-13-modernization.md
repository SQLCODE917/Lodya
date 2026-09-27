# Lodya Spreadsheet-Parity MVP

## Status

This document is the central product brief for current Lodya work.

The Kitchen User's Google Sheets workbook defines MVP behavior.

Completed TDDs remain historical design records for code that already exists.

The unfinished Import, Export, and Legacy Retirement TDD is superseded.

The unfinished Scale Verification TDD is superseded.

Only one implementation TDD can be active at a time.

The only proposed TDD is `docs/2026-09-27-local-runtime-cutover.md`.

The proposed TDD becomes active after human acceptance and a new Task Manifest.

The team will write the next TDD after the active change reaches a verified stopping point.

## Product Direction

Lodya will replace the Kitchen User's operational spreadsheet workflow.

The MVP will reach feature parity before Lodya adds automated planning.

The existing Planner remains useful MVP+1 code.

MVP work must not use Planner assumptions to define spreadsheet records.

The implemented MVP will provide evidence for the next design decision.

The team will prefer a working vertical slice over a complete future roadmap.

## Definitions

A Workbook is the current Google Sheets kitchen tool.

The source Workbook identifier is `1IkngFa61Aa8K_phF3M7B3ManMJDIgfoAPnSgtduFpNc`.

Workbook Parity means Lodya preserves the Workbook's operational inputs and outputs.

A Workbook Import reads one exported Workbook and writes accepted records to SQLite.

A Menu Assignment selects one Recipe for one Customer, Service Date, and menu position.

A Production List aggregates Recipe quantities for one Service Date.

A Derived View displays values calculated from canonical SQLite records.

The Planner is the existing automated Kitchen Day Plan generator.

## Workbook Findings

The inspected Workbook contains 25 sheets.

Seventeen sheets are visible.

The Workbook contains 353 distinct dish names across 1,195 Recipe rows.

The Workbook sample contains four Customers and eight daily menu views.

The Workbook contains 250 Orders across 622 Order Lines.

The `Recipes` sheet stores one ingredient or instruction row per dish component.

The `Orders` sheet stores Order, Customer, delivery, product, and note values.

The `Input` sheet stores Customer menu selections by weekday.

The `CustomerDays` sheet maps each Customer and weekday to a menu day number.

The weekday menu sheets project Customer menus from `Input` and `CustomerDays`.

The `DishesByDay` sheet aggregates dishes, quantities, and preparation notes.

The `HealthyMeals` and `FreeTastings` sheets filter Order Lines by SKU and date.

The `ThursdayFriday` sheet contains a kitchen production list with preparation notes.

The hidden sheets contain formula helpers and third-party spreadsheet configuration.

## Canonical Records and Derived Views

Lodya will preserve Workbook behavior without copying every sheet into one table.

| Workbook area | MVP treatment |
| --- | --- |
| `Recipes` | Canonical Recipe and Recipe Component records |
| `Orders` | Canonical Order and Order Line records |
| `Input` | Editable Menu Assignment table |
| `CustomerDays` | Editable Customer Service Day table |
| Weekday menu sheets | Derived Customer Menu views |
| `DishesByDay` | Derived Production List |
| `HealthyMeals` | Derived Order Line view |
| `FreeTastings` | Derived Order Line view |
| `ThursdayFriday` | Confirm as a Derived View or manual record during Workbook Import work |
| Hidden helper sheets | Import evidence only |

The first Workbook Import TDD will confirm exact record fields before migrations change.

The first Workbook Import TDD will confirm the `ThursdayFriday` ownership rule.

## MVP Outcomes

- The Kitchen User can migrate the operational Workbook into Lodya.
- The Kitchen User can maintain Recipes and Recipe Components in a semantic table.
- The Kitchen User can maintain Customers and their service-day mapping in a semantic table.
- The Kitchen User can review imported Orders and Order Lines in a semantic table.
- The Kitchen User can edit Menu Assignments in a Customer-by-day table.
- The Kitchen User can review each Customer Menu as a Derived View.
- The Kitchen User can review the Production List as a Derived View.
- The Kitchen User can review healthy-meal and free-tasting Order Lines as Derived Views.
- Lodya persists canonical records in one local SQLite database.
- One local HTTP process serves the product without an account workflow.

## MVP Exclusions

The MVP excludes automated Recipe assignment.

The MVP excludes proof of the minimum Daily Dish Count.

The MVP excludes Planner performance work.

The MVP excludes a general-purpose JSON transfer format.

The MVP excludes cloud synchronization and multi-user editing.

The MVP excludes compatibility with unpublished Lodya database shapes.

## Architecture Direction

Lodya remains local and binds to loopback by default.

SQLite remains the only canonical store.

The production runtime serves browser assets and HTTP routes through one listener.

The Domain Core owns canonical records and intrinsic rules.

The Application Layer owns use cases and Ports.

Adapters map Workbook and SQLite values through explicit boundaries.

The Web Application consumes explicit shared contracts.

The current Workspace boundaries remain until Workbook Parity reveals a concrete simplification.

MVP work will not add an architectural layer without an accepted boundary requirement.

## Web Direction

The Web Application will prioritize tabular reading and editing.

Views will use semantic `table`, `form`, `label`, `input`, `select`, and `button` elements.

Views will use native browser behavior for form submission, focus, and validation feedback.

TypeScript will coordinate only interactions that HTML cannot express.

CSS Modules will own view styles.

The MVP will not add a component library or utility CSS framework.

The MVP will not add client state infrastructure beyond view-local state.

The team will evaluate removal of React after the first Workbook Parity vertical slice.

## Migration Direction

The Workbook Import will read exact user-selected Workbook bytes.

The Workbook Import will validate source rows before it writes canonical records.

The Workbook Import will report every safe diagnostic with a source sheet and cell location.

The Workbook Import will write all accepted canonical records in one SQLite transaction.

The Workbook Import will leave SQLite unchanged after a failed validation or write.

The Workbook Import will preserve source values that affect an operational Workbook view.

The Workbook Import will not create Planner records unless Workbook Parity requires them.

The team will define the Workbook Import contract after the Local Runtime Cutover.

## Existing Code

The repository already contains strict TypeScript Workspaces and boundary checks.

The repository already contains one SQLite store and one production Local Runtime.

The repository already contains Recipe, Customer, schedule, and Kitchen Plan slices.

The repository already contains the Planner and Plan Revision history.

The Planner can remain dormant while MVP work establishes canonical Workbook records.

The current Recipe record lacks Workbook ingredient and preparation fields.

The current Customer record lacks Workbook contact and delivery fields.

The current product lacks Order and Order Line records.

The current product lacks a Workbook Import.

The current Web Application uses React and one global stylesheet.

The current collection views use lists and forms instead of editable tables.

## TDD Status

| Design record | Status |
| --- | --- |
| Agent Guidance and Harness | Completed historical record |
| Monorepo Boundaries | Completed historical record |
| Recipe Catalog | Completed historical record |
| Customer Constraints | Completed historical record |
| Plan Templates and Subscriptions | Completed historical record |
| Coordinated Kitchen Day Planning | Completed historical record for MVP+1 |
| Kitchen Plan Persistence and Review | Completed historical record for MVP+1 |
| Local Kitchen Application Shell | Completed historical record |
| Import, Export, and Legacy Retirement | Superseded before completion |
| Scale Verification | Superseded before implementation |
| Local Runtime Cutover | Proposed TDD awaiting human acceptance |

## Iteration Method

The team will maintain this file as the only forward product brief.

The team will maintain one accepted implementation TDD.

Each TDD will deliver one user-visible outcome or one required enabling change.

Each completed change will update this brief with observed facts.

The team will choose the next slice from the highest-risk unknown that blocks Workbook Parity.

The team will not write later TDDs before the current slice produces evidence.

## Current Sequence

1. Complete the Local Runtime Cutover.
2. Inspect the clean runtime and choose the first Workbook Parity vertical slice.
3. Write one TDD for that slice.

The likely next slice is Workbook Import discovery and canonical Recipe Components.

That likelihood is not an implementation commitment.

## Halt Conditions

Halt if a change discards a Workbook value before its operational purpose is known.

Halt if a change makes the Planner the authority for an MVP record.

Halt if a change adds a second canonical store.

Halt if a change requires a network service for local operation.

Halt if a TDD specifies work beyond one independently shippable change.
