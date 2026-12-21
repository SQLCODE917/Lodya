# Core Rules

## Purpose

Keep Lodya terminology and commercial-kitchen behavior consistent.

## Canonical Terms

| Term | Meaning |
| --- | --- |
| Lodya | The local commercial-kitchen backoffice tool. |
| Kitchen User | A kitchen worker who operates Lodya. |
| Workbook | The Google Sheets tool that defines current kitchen operations. |
| Workbook Parity | Preservation of the Workbook's operational inputs and outputs. |
| Workbook Seed | One validated initialization from a local Workbook export into empty SQLite. |
| Customer | A postpartum meal recipient with a stable local identity and a display name. |
| Recipe | One dish that the kitchen can prepare. |
| Recipe Key | The immutable local Recipe identity created by the Workbook Seed. |
| Recipe Component | One ingredient or instruction row within a Recipe. |
| Source Row | The original one-based sheet row retained for identity and ordering. |
| Order | One Customer purchase represented by a local business record. |
| Order Line | One purchased product row within an Order. |
| Planning Day | One ordered weekday from Monday through Sunday or Next Monday. |
| Meal Plan Day | The manually selected day in a Customer's postpartum meal plan. |
| Menu Position | An ordered Customer row containing a Display Group and eight optional Menu Assignments. |
| Menu Assignment | One dish name selected for one Customer, Planning Day, and menu position. |
| Display Group | The numeric group that orders dishes in the Production List. |
| Production List | Dish quantities aggregated for one Planning Day and Display Group. |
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

Imported weekday values can be nonsequential. Weekly schedule derives dated Meal Plan Days from Service Schedules.

The Workbook Seed requires one exact, unambiguous Customer display-name match for each Menu Position.

Menu Position edits preserve identity, Customer identity, Source Row, and position.

Each Menu Position owns one positive integer Display Group and eight optional Menu Assignments.

Core preserves exact dish text and resolves Recipe links during each Menu Position edit.

One exact Chinese Recipe name match creates a Recipe link.

A missing Recipe link produces a warning and preserves the dish.

Blank dish text removes that Planning Day's Menu Assignment.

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
