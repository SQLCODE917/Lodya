# Lodya

Lodya is a local backoffice tool for a commercial kitchen.

The MVP will replace the kitchen's Google Sheets Workbook before Lodya adds automated planning.

The current product seeds canonical Recipes, Recipe Components, Editable Settings, Orders, Order
Lines, Customers with their Meal Plan Days, and Menu Assignments from a private local Workbook
export.

The Kitchen User can edit those records through the Recipe Catalog, Editable Settings, and Customer
Meal Plan Days and Menu Assignments views, and review the read-only Order Ledger.
The Kitchen User can also review derived Customer Menus and Production Lists for every Planning
Day, plus Healthy Meal and Free Tasting Order Lines for the current planning range.

It runs through one local process and three product boundaries.

## Requirements

Lodya requires Node.js 24 and npm 11.

```sh
nvm use
npm ci --no-audit --no-fund
npm run test:browser:install
```

The root owns the only JavaScript lockfile.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Check boundaries and build Core, Backend, and Frontend. |
| `npm run dev` | Build and start the one-process local runtime. |
| `npm start` | Start the previously built local runtime. |
| `npm run format` | Format product, documentation, and repository tooling files. |
| `npm run lint` | Lint the repository. |
| `npm run typecheck` | Typecheck all three Workspaces. |
| `npm test` | Run Workspace coverage, architecture tests, and browser workflows. |
| `npm run test:browser` | Build and run rendered Frontend workflows in Chromium. |
| `npm run test:browser:workbook` | Run private browser conformance from the ignored Workbook. |
| `npm run test:browser:install` | Install the Chromium binary used by browser tests. |
| `npm run check` | Run the repeatable repository check. |
| `npm run smoke:local-runtime` | Build and exercise the production listener and SQLite file. |
| `npm run smoke:workbook-cutover` | Seed a temporary database and verify every production query. |
| `npm run seed:workbook` | Build and initialize all canonical data from the local Workbook once. |

Run `npm run build` before `npm start`.

Open `http://127.0.0.1:8001/` after startup.

The runtime uses `.local/lodya.sqlite` by default.

An empty migrated database is a valid state.

The Runtime Status displays `empty` until a canonical record exists.

Every empty workflow displays an informational Empty State.

`npm run dev` writes debug request records with the method, path, status, and duration.

Runtime logs exclude HTTP bodies and canonical record values.

Set `LODYA_DATABASE_PATH`, `LODYA_HOST`, or `LODYA_PORT` to override local defaults.

## Product boundaries

```text
Backend -> Core <- Frontend
```

| Workspace | Responsibility | Product dependencies |
| --- | --- | --- |
| `@lodya/core` | Domain records, use cases, Ports, and shared contracts | None |
| `@lodya/backend` | SQLite, Workbook mapping, HTTP, and runtime composition | Core |
| `@lodya/frontend` | Semantic HTML, CSS Modules, and narrow browser TypeScript | Core |

Backend and Frontend do not import each other.

The production runtime serves Frontend assets and `/api` through one loopback listener.

SQLite is the only canonical store.

The private seed Workbook belongs at `.local/seed/lodya-workbook.xlsx`.

The existing `.local` ignore rule keeps the Workbook and seeded SQLite database outside Git.

Run `npm run seed:workbook` to initialize Recipes, Editable Settings, Orders, Customers, Menu
Positions, and their child values.

The command reads `.local/seed/lodya-workbook.xlsx` and writes `.local/lodya.sqlite`.

The production Local Runtime never reads the Workbook.

Run `npm run smoke:workbook-cutover` to verify the ignored Workbook through one temporary seed,
every production query, and the built Frontend before retiring the Workbook workflow.

## Recipe Catalog flow

1. Run `npm run seed:workbook` once against an empty local database when Workbook records are needed.
2. Start Lodya and open the local browser URL.
3. Click a Recipe cell to select its whole value.
4. Type a translation, ingredient, portion, or note.
5. Press Enter or leave the cell to save the whole Recipe in one SQLite transaction.

Lodya shows missing Chinese or English Recipe names as warnings.

Lodya preserves each Workbook Recipe Key and Source Row during edits.

Name edits rename the Recipe across its ingredient rows without changing existing Menu Assignment text.

Tab commits and moves to the next cell; Shift+Tab moves back.

Escape restores text entered since the last commit.

Use Shift+Enter for a newline in notes or SKU lists.

Cells remain editable while saves complete.

The status area distinguishes saving, saved, and failed changes.

Failed changes remain in the open page with Retry.

Lodya warns before leaving with unsaved work; drafts do not survive closing the page.

The Backend serializes complete write commands and acknowledges superseded snapshots without writing them.

Run `npm run benchmark:inline-saves` to measure warm save latency against an isolated Workbook copy.

## Editable Settings flow

1. Open Editable Settings after the Workbook Seed completes.
2. Click any SKU value and enter one SKU per line.
3. Click the inclusive From and To dates to use native date controls.
4. Press Enter or leave a cell to save all settings in one SQLite transaction.

Lodya preserves SKU order and rejects empty or duplicate values within one group.

## Order Ledger flow

1. Run the Workbook Seed to import Order snapshots and their Order Lines.
2. Open the Order Ledger.
3. Review every Workbook column in source-row order.

The MVP keeps Orders read-only because the later Squarespace integration owns automated entry.

## Customer Meal Plan Days flow

1. Run the Workbook Seed to import the `CustomerDays` matrix.
2. Open Customer Meal Plan Days.
3. Click a name or Planning Day cell and enter its new value.
4. Press Enter or leave the cell to save the Customer.

An empty Planning Day represents a skipped day.

Lodya preserves nonsequential values and treats the final Workbook `Monday` column as Next Monday.

Customer display names can overlap; the imported source row provides the local Customer identity.

## Menu Assignments flow

1. Run the Workbook Seed to import the `Input` matrix.
2. Open Menu Assignments.
3. Click the Display Group or any optional dish cell in one Menu Position.
4. Press Enter or leave the cell to save the Menu Position.

Lodya preserves exact dish names and shows a warning when a dish has no exact Chinese Recipe match.

Blank dish cells remain empty and the final Workbook `Monday` column remains Next Monday.

Accepted writes invalidate dependent views, which refresh when selected.

Editable views defer refresh while unsaved changes exist.

## Customer Menus flow

1. Open Customer Menus after the Workbook Seed completes.
2. Select Monday through Sunday or Next Monday with the native Planning Day control.
3. Review each Customer's Meal Plan Day and ordered dish list.

Lodya labels a blank Meal Plan Day as skipped without hiding any entered dishes.

Customer Menus are derived from current Customer and Menu Assignment records and add no stored copy.

## Production List flow

1. Open Production List after the Workbook Seed completes.
2. Select Monday through Sunday or Next Monday with the native Planning Day control.
3. Review exact dish quantities, Display Groups, bilingual names, and preparation summaries.

Lodya counts each dish across the complete Planning Day while preserving a separate row for each
Display Group, matching the Workbook formulas. Missing Recipes and translations remain visible
warnings. Production Lists are derived and add no stored copy.

## Healthy Meals flow

1. Maintain the Healthy Meal SKUs and inclusive planning dates in Editable Settings.
2. Open Healthy Meals.
3. Review the matching Order Lines in Healthy Meals Delivery Date order.

Lodya selects exact SKUs by each parent Order's Created On calendar date. Healthy Meals are derived
from current Orders and Editable Settings and add no stored copy or write action.

## Free Tastings flow

1. Maintain the Active Free Tasting SKU as the first Free Tasting SKU in Editable Settings.
2. Maintain the inclusive planning dates.
3. Open Free Tastings and review matching Order Lines in delivery-date order.

Lodya selects exact SKUs by each Order Line's Free Tasting Delivery Date. Free Tastings are derived
from current Orders and Editable Settings and add no stored copy or write action.
