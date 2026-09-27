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
| Workbook Import | One validated transfer from exported Workbook bytes into SQLite. |
| Customer | A meal recipient represented by a local business record. |
| Recipe | One dish that the kitchen can prepare. |
| Recipe Component | One ingredient or instruction row within a Recipe. |
| Order | One Customer purchase represented by a local business record. |
| Order Line | One purchased product row within an Order. |
| Service Date | A calendar date for kitchen service. |
| Menu Assignment | One Recipe selected for one Customer, Service Date, and menu position. |
| Production List | Recipe quantities aggregated for one Service Date. |
| Derived View | Values calculated from canonical SQLite records. |
| Core | The package that owns domain records, use cases, Ports, and shared types. |
| Port | An interface that Core defines for an external capability. |

## Boundary

Core owns canonical terms, records, intrinsic validation, use cases, Ports, and shared contracts.

Core uses deterministic input and output values.

## Forbidden Dependencies

Core imports no database, filesystem, HTTP, browser, framework, or Agent Harness module.

Core does not inspect environment variables or clocks.

## Checks

Run Core unit tests after every Core change.

Run import-boundary tests after every dependency change.

Use data-in and data-out assertions without Backend or Frontend.
