# Domain Rules

## Purpose

Keep Lodya terminology and meal planning meaning consistent.

## Canonical Terms

| Term | Meaning |
| --- | --- |
| Lodya | The local Kitchen Day Planner. |
| Kitchen User | A kitchen worker who operates Lodya. |
| Customer | A meal recipient represented by a local business record. |
| Recipe | One dish that the kitchen can cook. |
| Meal Type | Breakfast, lunch, dinner, snack, or drink. |
| Service Date | A calendar date for kitchen service. |
| Customer Menu | One Customer's assigned Recipes for one Service Date. |
| Kitchen Day Plan | Every Customer Menu for one Service Date. |
| Daily Dish Count | The distinct Recipe count in one Kitchen Day Plan. |
| Plan Template | Ordered Meal Type requirements assigned by a Subscription. |
| Subscription | One Customer and Plan Template assignment over an inclusive range. |
| Customer Constraint | A hard rule that excludes matching Recipes. |
| Domain Core | The package that owns domain records and intrinsic rules. |
| Application Layer | The package that owns use cases and Ports. |
| Port | An interface called by the Application Layer. |
| Adapter | A concrete implementation of a Port. |

## Boundary

The Domain Core owns canonical terms, domain records, intrinsic validation, and planner rules.

The Domain Core uses deterministic input and output values.

## Forbidden Dependencies

The Domain Core imports no database, filesystem, HTTP, browser, framework, or Agent Harness module.

The Domain Core does not inspect environment variables or clocks.

## Checks

Run Domain Core unit tests after every Domain Core change.

Run import-boundary tests after every dependency change.

Use data-in and data-out assertions without Adapters.
