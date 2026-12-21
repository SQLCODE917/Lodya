# Workbook import coverage

These checks cover the optional Workbook seed and the reports still used by the kitchen.
The automated planning workflow uses dated schedules. Workbook menu sheets cannot supply dated approvals.

```sh
npm run check
npm run test:browser:workbook
npm run smoke:workbook-cutover
```

The private commands read `.local/seed/lodya-workbook.xlsx`.

The `.local` ignore rule keeps the Workbook and seeded SQLite database outside Git.

## Visible Sheets

| Workbook sheet | Lodya treatment | Repeatable evidence |
| --- | --- | --- |
| `Enum` | Workbook filter snapshot for seed parity | Enum mapping, SQLite and cutover checks. [Runtime filters](2026-10-14-inline-settings-integration.md) use the catalog, kitchen week and tasting configuration. |
| `Input` | Imported positions and assignments only | Seed validation and SQLite readback |
| `Orders` | Canonical Order and Order Line snapshots | Order Ledger unit, browser, private, SQLite, and cutover checks |
| `HealthyMeals` | Derived Healthy Meal Rows | Healthy Meals unit, browser, private, HTTP, and cutover checks |
| `FreeTastings` | Derived Free Tasting Rows | Free Tastings unit, browser, private, HTTP, and cutover checks |
| `CustomerDays` | Imported recipients and weekday snapshot | Seed mapping and SQLite readback |
| `DishesByDayEN` | Excluded weekday report | No active projection |
| `Recipes` | Canonical Recipes and Recipe Components | Recipe Catalog unit, browser, private, SQLite, and cutover checks |
| `DishesByDay` | Excluded weekday report | No active projection |
| `Monday Menu`, `Tuesday Menu`, `Wednesday Menu`, `Thursday Menu`, `Friday Menu`, `Saturday menu`, `Sunday Menu `, `NextTuesdayMenus` | Excluded weekday menus | Seeded browser test checks that the planning pages stay empty |

## Exclusions

Lodya does not reproduce hidden helper sheets because the Workbook does not use them as operator
workflows.

Lodya excludes the deleted `ThursdayFriday` one-off sheet.

Lodya excludes the Apps Script Menu Page function from the MVP.

Lodya excludes the Squarespace Integration function from the MVP.

The production Local Runtime does not read the Workbook.

The Workbook remains a one-time seed source and private parity oracle.
