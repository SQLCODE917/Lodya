# Workbook Parity Checklist

## Cutover Gate

Run these commands before the operator retires the Workbook as the backoffice tool:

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
| `Enum` | Canonical Editable Settings | Editable Settings unit, browser, private, SQLite, and cutover checks |
| `Input` | Canonical Menu Positions and Menu Assignments | Menu Assignment unit, browser, private, SQLite, and cutover checks |
| `Orders` | Canonical Order and Order Line snapshots | Order Ledger unit, browser, private, SQLite, and cutover checks |
| `HealthyMeals` | Derived Healthy Meal Rows | Healthy Meals unit, browser, private, HTTP, and cutover checks |
| `FreeTastings` | Derived Free Tasting Rows | Free Tastings unit, browser, private, HTTP, and cutover checks |
| `CustomerDays` | Canonical Customers and Meal Plan Days | Customer Days unit, browser, private, SQLite, and cutover checks |
| `DishesByDayEN` | English Production List projection | Production List unit and private formula checks |
| `Recipes` | Canonical Recipes and Recipe Components | Recipe Catalog unit, browser, private, SQLite, and cutover checks |
| `DishesByDay` | Derived Production Lists | Production List unit, browser, private, HTTP, and cutover checks |
| `Monday Menu` | Derived Monday Customer Menus | Customer Menus unit and private sheet checks |
| `Tuesday Menu` | Derived Tuesday Customer Menus | Customer Menus unit and private sheet checks |
| `Wednesday Menu` | Derived Wednesday Customer Menus | Customer Menus unit and private sheet checks |
| `Thursday Menu` | Derived Thursday Customer Menus | Customer Menus unit and private sheet checks |
| `Friday Menu` | Derived Friday Customer Menus | Customer Menus unit and private sheet checks |
| `Saturday menu` | Derived Saturday Customer Menus | Customer Menus unit and private sheet checks |
| `Sunday Menu ` | Derived Sunday Customer Menus | Customer Menus unit and private sheet checks |
| `NextTuesdayMenus` | Derived Next Monday Customer Menus | Customer Menus unit and private sheet checks |

The legacy `NextTuesdayMenus` sheet name represents Next Monday in Lodya.

## Exclusions

Lodya does not reproduce hidden helper sheets because the Workbook does not use them as operator
workflows.

Lodya excludes the deleted `ThursdayFriday` one-off sheet.

Lodya excludes the Apps Script Menu Page function from the MVP.

Lodya excludes the Squarespace Integration function from the MVP.

The production Local Runtime does not read the Workbook.

The Workbook remains a one-time seed source and private parity oracle.
