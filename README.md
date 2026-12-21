# Lodya

Lodya is a local backoffice tool for a commercial kitchen.

The MVP will replace the kitchen's Google Sheets Workbook before Lodya adds automated planning.

The current product seeds canonical Recipes, Recipe Components, Workbook filters, Orders, Order
Lines, Customers with their Meal Plan Days, and Menu Assignments from a private local Workbook
export.
Lodya also appends Squarespace purchases and in-person receipts to the local Order Ledger.

The Kitchen User can edit recipes, schedule deliveries in Weekly schedule, update Menu Assignments
and review the read-only Order Ledger.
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
| `npm run orders:fetch` | Fetch Squarespace Orders into the local database. |
| `npm run orders:manual -- <file.json>` | Import one in-person receipt offline. |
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

Run `npm run seed:workbook` to initialize Recipes, Workbook filters, Orders, Customers, Menu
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

## Catalog and planning week

Lodya starts each page load on the current kitchen week, Monday through the following Monday.
Use the arrows in **Weekly schedule** to plan ahead. **Today** returns to this week.
Earlier weeks are read-only. Browsing them keeps the last current or future planning week active.
Each tab has its own selection. Both order reports show the active range and link back to the sheet.

Healthy Meals and Free Tastings use that inclusive range. The demand filter defaults to the same dates.
Soup drafts and approved Soup lookups start on the selected Monday.
A customer's first delivery is a separate decision.

Lodya supplies default tasting SKUs with or without a Workbook Seed.
To override either default, put the corresponding variable in the ignored `.local/squarespace.env` and restart Lodya.

| Setting | Default | Optional variable |
| --- | --- | --- |
| Free Tasting SKU | `SQ6072850` | `LODYA_FREE_TASTING_SKU` |
| 1-Day Tasting SKU | `SQ5664035` | `LODYA_ONE_DAY_TASTING_SKU` |

Blank overrides use the default. Free Tastings filters by the Free Tasting SKU only.

Healthy Meals includes every variant SKU on the Squarespace store page with slug `meal-order`.
Hidden and sold-out items still count for existing orders. Deleting or moving a product can change
which historical lines match the next snapshot. Imported Workbook filters remain seed data only.

## Order intake

Run the commands from the repository root.
The import commands and the application share `.local/lodya.sqlite` or `LODYA_DATABASE_PATH`.
Use one database per store.
If you want Workbook records, run the one-time Workbook Seed **before** the first order import.
The application uses the kitchen week and store catalog even without a Workbook Seed.

### Squarespace

Store the key in `.local/squarespace.env` at the repository root.
Use a key with read access to orders, store pages, products and inventory.
Git ignores this file. Restrict its permissions to the owner (`chmod 600 .local/squarespace.env`).

```dotenv
SQUARESPACE_API_KEY=your-squarespace-key
```

The backend loads this file at startup and on each command-line fetch.
An existing shell variable takes precedence.
Restart Lodya after rotating the key.

Lodya checks Squarespace automatically whenever you open or reload the application, on any page.
Orders and catalog sync in parallel. The shared progress indicator stays active until both finish.
Switching sections keeps the same requests running. You can work with local records during sync.
Each load reads all store pages, products and inventory. SQLite replaces the single
`squarespace_catalog` snapshot after all three reads succeed and the variant IDs agree.
A failed catalog sync leaves the prior snapshot available. Before the first successful sync,
Healthy Meals identifies missing catalog data. Orders and Free Tastings work independently.
Open **Orders** to see the ledger.
If a sync fails or rejects purchases, check the message and use **Retry sync**.
Service Scheduling, Healthy Meals and Free Tastings refresh after new purchases arrive.

The first order sync reads all pages.
Later loads request purchases modified since the last successful sync with a five-minute overlap.
SQLite advances that checkpoint only after every page succeeds without rejected purchases.
The command line checks the full order history only.

```sh
npm run orders:fetch
```

Both entry points follow pagination from the [Squarespace Orders API](https://developers.squarespace.com/commerce-apis/orders)
with the API's default payment filters.
Set `LODYA_TIME_ZONE` to the kitchen's IANA time zone for the planning week and next-week delivery calculations.
The default is `America/New_York`.
A weekday alone selects the following Monday through Sunday, even for purchases made on Monday.
The postpartum N/A option and dated weekday choices stay in the ledger as text.
They leave the Healthy Meals delivery date blank, as in the Workbook.

SQLite saves each distinct successful page in full in `squarespace_responses` before mapping Orders.
This archive contains private customer details, including test purchases and unmapped fields.
Keep database files and backups private.
The Order Ledger shows only normalized live purchases.
The first import of an order number wins, including an order already present from the Workbook.
Later changes, including refunds and cancellations, remain in the archive and do not change the ledger.

Run `npm run orders:fetch` again after an interruption or mapping fix.
Every fetch checks all returned purchases, even on pages already in the archive.
It appends missing purchases once and preserves all previously saved Orders and Order Lines.
When only the next-page cursor and URL change, the archive keeps the first complete response.
Changes to purchase data or other fields create a new archive entry.

The command reports added, existing and test orders.
Warnings identify corrected historical delivery options on newly added purchases.
For a rejected purchase, inspect the reported response ID and zero-based result index locally.
A failed request or rejected purchase produces a nonzero exit code.

### In-person purchase

Save one receipt as `.local/receipt.json` with these required fields.

```json
{
  "orderNumber": "counter-42",
  "createdOn": "2026-12-20T15:30:00Z",
  "firstName": "Alex",
  "lines": [
    { "sku": "MEAL", "productName": "Meal package", "quantity": 1 }
  ]
}
```

```sh
npm run orders:manual -- .local/receipt.json
```

Use a stable receipt number, a UTC timestamp and one or more Order Lines.
Each line requires a positive whole quantity, product name and SKU.
Optional purchase fields are `lastName`, `customerEmail`, `phone`, `billingAddress` and `shippingAddress`.
Each line can include `recurringCustomerName`, `recurringDeliveryAddress`, `healthyMealsNote`,
`deliveryDayNextWeek`, `freeTastingDueDate`, `freeTastingDeliveryDate` and `healthyMealsDeliveryDate`.
Supply delivery dates as `YYYY-MM-DD`.
Manual entry stores these values directly and creates no Squarespace response.
The ledger shows `manual:counter-42` for this example.
Reusing the same receipt number returns `existing` and preserves the original purchase.

### Review purchases

After a command-line import, reload the application and open Orders.
The read-only ledger lists Workbook rows first and appends new Order Lines in import order.
Healthy Meals and Free Tastings use both sources with the configured filters.

## Supervised scheduling trial

Use a database copy with an Order Ledger, Customers and Recipes.
Set `LODYA_DATABASE_PATH` to the copy before starting the runtime.
Lodya opens **Weekly schedule** (`#week`) on the current kitchen Monday through the following Monday.
Use the arrows to move one week or **Today** to return. Adjacent weeks share the same Monday.
Search for a manual or Squarespace order by billing, shipping, recipient or checkout name, order number or SKU.
Select the line and the recipient name, confirm the first delivery and save.
Names are search terms. Each new line gets its own recipient ID, even when display names match.
Use **Service Scheduling** to link an existing customer by ID or review unresolved lines.

The sheet shows confirmed schedules with activity in the week. A blank means no delivery.
Click a cell to edit. Enter, Tab or leaving the cell saves. Escape cancels an unfinished edit.
Clearing a date moves the remaining deliveries forward. Entering a meal day recalculates the first delivery,
including dates outside the displayed week. Changes that would rewrite a previous week are rejected.
Sunday is closed. Changes update dated demand and invalidate soup drafts.
Already approved placements and the imported `CustomerDays` workbook snapshot remain separate.

In **Service Scheduling**, search by order number, line ID, SKU, product or name.
**Needs review** includes unknown packages.
The finder shows 25 lines per page and leaves the dated demand for all recipients visible.

Select an Order Line, choose the recipient by ID and enter the first delivery date.
A verified package sets the delivery count automatically.
For unverified purchases, check the receipt and enter the confirmed total of 1–40 days.
Leaving the count blank keeps the line unresolved.
Confirm the allocation when several purchased units require a manual total.
**Save schedule** records the schedule on the selected line.
**Preview demand** covers up to 31 calendar days at a time.

For store-specific package rules, set `LODYA_PACKAGE_RULES_FILE` to a private JSON file before startup.
For example, a file for a synthetic store might contain these rules.

```json
[
  {"sku":"FIXED-PACKAGE","rule":{"kind":"fixed","days":30}},
  {"sku":"DAY-RANGE","rule":{"kind":"quantity","min":3,"max":10}},
  {"sku":"UNVERIFIED-RANGE","rule":{"kind":"review","min":11,"max":20}},
  {"sku":"BALANCE","rule":{"kind":"payment"}}
]
```

Verify each exact SKU and quantity convention against the original receipts.
Rules apply only to Squarespace imports.
A fixed package requires quantity one.
Use `quantity` only when the checkout or receipt explicitly confirms that quantity measures days for that SKU.
The range then bounds the accepted quantity.
Use `review` to flag out-of-range quantities while keeping every count manual.
Balance payments cannot create additional deliveries.
Without a file, operators confirm days manually.

Expand **Soup menu preview** to try confirmed schedules on a single date.
Confirm Week 1 or enter the exact Week 2 start date, portions and approved Recipes.
For two recipients, use different confirmed weeks.
Edits clear the prior draft and totals until you preview again.
A preview does not create dated Soup placements.

Set `LODYA_SOUP_APPROVAL_UNIT=portion` before startup only after confirming that this dated Soup slot uses portions as its prep unit.
With that mapping, a complete pair that shares an eligible Recipe offers **Approve Soup placements**.
Review both recipients and their portions before approving.
Customer Menus and Production List each offer a dated Soup panel.
Select the exact Service Date to see the placements and the prep total.
The Workbook Planning Day views retain their existing assignment and quantity rules.

## Workbook customers

Use **Weekly schedule** to edit delivery dates and skips. The Workbook Seed preserves the
undated `CustomerDays` values for weekday Customer Menus, including blank days and the second
Monday. Imported names can overlap. Each imported row retains its own customer ID for linking
orders in Service Scheduling.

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

1. Select the week in Weekly schedule. Confirm that the catalog sync succeeded.
2. Open Healthy Meals.
3. Review the matching Order Lines in Healthy Meals Delivery Date order.

Lodya selects exact SKUs by each parent Order's Created On calendar date. Healthy Meals are derived
from current Orders and planning filters and add no stored copy or write action.

## Free Tastings flow

1. Select the planning week in Weekly schedule.
2. Select the week in Weekly schedule.
3. Open Free Tastings and review matching Order Lines in delivery-date order.

Lodya selects exact SKUs by each Order Line's Free Tasting Delivery Date. Free Tastings are derived
from current Orders and planning filters and add no stored copy or write action.
