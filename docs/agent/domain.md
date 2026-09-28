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
| Customer | A postpartum meal recipient identified by a display name in the MVP. |
| Recipe | One dish that the kitchen can prepare. |
| Recipe Component | One ingredient or instruction row within a Recipe. |
| Order | One Customer purchase represented by a local business record. |
| Order Line | One purchased product row within an Order. |
| Planning Day | One ordered weekday from Monday through Sunday or Next Monday. |
| Meal Plan Day | The manually selected day in a Customer's postpartum meal plan. |
| Menu Assignment | One dish name selected for one Customer, Planning Day, and menu position. |
| Display Group | The numeric group that orders dishes in the Production List. |
| Production List | Dish quantities aggregated for one Planning Day and Display Group. |
| Derived View | Values calculated from canonical SQLite records. |
| Core | The package that owns domain records, use cases, Ports, and shared types. |
| Port | An interface that Core defines for an external capability. |

## Boundary

Core owns canonical terms, records, intrinsic validation, use cases, Ports, and shared contracts.

Core uses deterministic input and output values.

## Forbidden Dependencies

Core imports no database, filesystem, HTTP, browser, framework, or repository tooling module.

Core does not inspect environment variables or clocks.

## Checks

Run Core unit tests after every Core change.

Run import-boundary tests after every dependency change.

Use data-in and data-out assertions without Backend or Frontend.
