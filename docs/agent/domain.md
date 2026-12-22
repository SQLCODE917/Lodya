# Core Rules

## Purpose

Keep Lodya terminology and commercial-kitchen behavior consistent.

## Canonical Terms

| Term | Meaning |
| --- | --- |
| Lodya | The local commercial-kitchen backoffice tool. |
| Kitchen User | A kitchen worker who operates Lodya. |
| Workbook | The optional source of historical kitchen records. |
| Workbook Parity | Verification of the supported imports and reports. |
| Workbook Seed | One validated initialization from a local Workbook export into empty SQLite. |
| Customer | A postpartum meal recipient with a stable local identity and a display name. |
| Recipe | One dish that the kitchen can prepare. |
| Recipe Key | The immutable local Recipe identity created by the Workbook Seed. |
| Recipe Component | One ingredient or instruction row within a Recipe. |
| Source Row | The original one-based sheet row retained for identity and ordering. |
| Order | One Customer purchase represented by a local business record. |
| Order Line | One purchased product row within an Order. |
| Planning Day | One ordered weekday from Monday through Sunday or Next Monday. |
| Meal Plan Day | The ordinal of a delivery in a saved Service Schedule. |
| Menu Position | An imported Customer row containing a Display Group and eight optional Menu Assignments. |
| Menu Assignment | One imported dish name recorded for one Customer, Planning Day, and menu position. |
| Display Group | An ordering value in the imported weekday snapshot. |
| Production List | The planned view of portions from approved dated placements. |
| Derived View | Values calculated from canonical SQLite records. |
| Core | The package that owns domain records, use cases, Ports, and shared types. |
| Port | An interface that Core defines for an external capability. |

## Boundary

Core owns canonical terms, records, intrinsic validation, use cases, Ports, and shared contracts.

Core uses deterministic input and output values.

## Workbook Record Rules

Recipe edits preserve the Recipe Key and every Recipe Component Source Row.

A Recipe requires at least one Chinese or English name.

One missing translation produces a warning.

A name edit renames that language across all Recipe Components without rewriting Menu Assignment dish text.

Schedule changes preserve customer identity and the imported Source Row.

Customer display names can overlap.

The read-only CustomerDays import covers Monday through Sunday, then Next Monday.

Each Meal Plan Day is a positive integer or `null` for a skipped day.

Imported weekday values can be nonsequential. Weekly schedule records explicit Meal Plan Days separately from the Workbook.

The Workbook Seed requires one exact, unambiguous Customer display-name match for each Menu Position.

Imported Menu Positions are read-only and separate from the automated planning workflow.

Each Menu Position owns one positive integer Display Group and eight optional Menu Assignments.

Core preserves exact dish text and resolves Recipe links during import.

One exact Chinese Recipe name match creates a Recipe link.

A missing Recipe link produces a warning and preserves the dish.

An empty dish cell supplies no Menu Assignment.

The Workbook Enum snapshot preserves three ordered SKU lists and an inclusive planning-date range. Runtime filters follow the [planning and catalog contract](../2026-10-14-inline-settings-integration.md).

Each SKU list accepts zero entries or unique, nonempty values.

The same SKU can occur in different lists.

Core trims outer SKU whitespace and preserves internal spelling and list order.

Planning dates use calendar dates without times or time zones.

The From date must precede or equal the To date.

## Forbidden Dependencies

Core imports no database, filesystem, HTTP, browser, framework, or repository tooling module.

Core does not inspect environment variables or clocks.

## Checks

Run Core unit tests after every Core change.

Run import-boundary tests after every dependency change.

Use data-in and data-out assertions without Backend or Frontend.
