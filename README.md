# Lodya

Lodya is a local backoffice tool for a commercial kitchen.

The application syncs Squarespace purchases and products on load. It also accepts manual receipts.
Schedule deliveries on the weekly sheet, edit recipes and review Orders, Healthy Meals and Free Tastings.

**Weekly schedule → Plan → Customer Menus → Production List** is the planning workflow.
The planner currently returns `"not implemented"`. Menu generation, review, approval and prep totals
are pending. No sample dishes or imported weekday assignments appear as plans.

## Requirements

Lodya requires Node.js 24 and npm 11.

```sh
nvm use
npm ci --no-audit --no-fund
npm run test:browser:install
```

The root owns the only JavaScript lockfile.

## Offline kitchen demo

After installing dependencies, run this command from the repository root in a POSIX shell.

```sh
npm run demo:kitchen
```

Open the printed link ending in `/#orders`.
The demo serves the built application on a free loopback port with a fictional store.
It ignores the kitchen database, local store settings and credentials.
You can reload to keep practising.
**Ctrl+C stops the demo and discards your edits.** Run the command again for a fresh session.

### Schedule a gift

1. Wait for sync to finish in **Orders**.
   Expect 14 orders, 19 lines, one skipped test order, nine products and nine inventory records.
   Search for `403`. Nova Fern has a blank phone. Vale Birch has a phone and a different address.
   Open **Details** to compare the recipient, shipping contact Glen Bay and purchaser Indigo Moss. Press **Escape** to return.
   Search for `201` to see delivery dates of February 16 and 19.
   On `202`, open the first line's **Details** to compare Monday at checkout with Thursday on the line.
   Its date stays blank. The second line shows February 16.
   Order 302 has a one-day tasting on February 28.
   Open **2 warnings** for the conflict on order 202 and the historical correction on order 501.
2. Open **Weekly schedule** for April 6–13, 2026.
   Search for `Indigo Moss`. Both orders 303 and 403 match.
   Searching for `Glen Bay`, `Nova Fern` or `Vale Birch` also finds both lines of 403.
3. Choose **#403 · PLAN-DAILY** for seven deliveries.
   The second line, `PLAN-REVIEW`, has no verified limit.
   Choose **Nova Fern**, enter **1** for **Meal day** on April 6 and click **Add to schedule**.
   Enter Days 2–6 in the April 7–11 cells, then Day 7 on Monday April 13.
4. Monday April 13 shows day 7.
   Click Tuesday April 7, press **Delete**, then **Tab** to save.
   Wednesday April 8 now shows day 2 and Monday April 13 shows day 6.
5. Click **Next week**.
   April 13 still shows day 6 and April 14 now shows day 7.
   Reload to return to April 6 and verify that April 7 remains blank.

You can also search for `PLAN-RESERVE` to see 30 deliveries on order 401.
Order 402 is a balance payment and shows **Payment only**.

### Carry a purchase forward

In a fresh demo, follow **Schedule a gift** through adding Nova Fern on April 6.
Leave the later dates blank and click **Next week** twice.
Nova still appears with no meals on April 20–27.
Hover over **End scheduling** or focus it with **Tab** to see which meals are preserved.
Press **Escape** to dismiss the tooltip. Click **End scheduling** to hide this purchase in empty weeks.
Reload and verify Day 1 remains on April 6.
Advance two weeks, search for `403` and click the **PLAN-DAILY** result labeled **Resume scheduling**.
Nova returns to the sheet with blank dates.

Use this session for scheduling practice.
**Plan** still reports “not implemented” and **Production List** has no approved menu.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Check boundaries and build Core, Backend, and Frontend. |
| `npm run demo:kitchen` | Build and run the [offline kitchen demo](#offline-kitchen-demo) with disposable data. |
| `npm run dev` | Build and start the one-process local runtime. |
| `npm start` | Start the previously built local runtime. |
| `npm run format` | Format product, documentation, and repository tooling files. |
| `npm run lint` | Lint the repository. |
| `npm run typecheck` | Typecheck all three Workspaces and the [intake tests](tools/product/tests/integration/). |
| `npm test` | Run fixture checks, Workspace coverage, architecture tests, and browser workflows. |
| `npm run test:fixtures` | Build Backend and check Squarespace fixtures and [offline sync](docs/2026-12-21-shared-squarespace-transport.md) against disposable SQLite. |
| `npm run test:workspaces` | Check Workspace and [production intake](docs/2026-12-21-production-intake-integration-and-browser-tests.md) tests together under the Workspace coverage thresholds. |
| `npm run test:browser` | Build and run rendered Frontend workflows in Chromium. |
| `npm run test:browser:workbook` | Run private browser conformance from the ignored Workbook. |
| `npm run test:browser:install` | Install the Chromium binary used by browser tests. |
| `npm run check` | Run the repeatable repository check. |
| `npm run smoke:local-runtime` | Build and exercise the production listener and SQLite file. |
| `npm run smoke:workbook-cutover` | Seed a temporary database and verify the active seed-backed queries. |
| `npm run orders:fetch` | Fetch Squarespace Orders into the local database. |
| `npm run orders:manual -- <file.json>` | Import one in-person receipt offline. |
| `npm run seed:workbook` | Build and initialize all canonical data from the local Workbook once. |

Run `npm run build` before `npm start`.

Open `http://127.0.0.1:8001/` after startup.

The runtime uses `.local/lodya.sqlite` by default.

An empty migrated database is a valid state.

The diagnostic endpoint `GET /api/status` reports `empty` until a canonical record exists.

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
the active seed-backed queries, and the built Frontend.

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

Healthy Meals and Free Tastings use that inclusive range. Customer Menus and Production List show the same dates.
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

The backend loads this file at startup and for both order import commands.
Manual import uses the local database path and time zone without contacting Squarespace.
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
Orders, Weekly schedule, Healthy Meals and Free Tastings refresh when sync adds a purchase, changes searchable names or updates a Workbook match.
Rechecking unchanged orders leaves those views in place. The first catalog and later changes to the Meal Order SKU set refresh Healthy Meals.
Stock changes still update the saved catalog. A lost response prompts a refresh because an import may have finished.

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
Each line uses its own weekday or the checkout weekday when the line has none.
A weekday alone selects the following Monday through Sunday, even for purchases made on Monday.
If answers disagree, Lodya leaves the disputed weekday and date blank.
Both tasting date labels supply the ledger date.
Only the configured free SKU qualifies for Free Tastings.
The postpartum N/A option and dated weekday choices stay in the ledger as text.
They leave the Healthy Meals delivery date blank, as in the Workbook.

SQLite saves each distinct successful page in full in `squarespace_responses` before mapping Orders.
This archive contains private customer details, including test purchases and unmapped fields.
Keep database files and backups private.
The Order Ledger shows only normalized live purchases.
Each line shows its named recipient, otherwise the named shipping contact or purchaser.
The phone belongs to that person and stays blank if they supplied none.
A disputed recipient name leaves the contact under review. Details separates checkout and recipient email.
An unmatched Workbook purchase keeps its recorded contact and explains why it needs review.
The first import of an order number wins, including an order already present from the Workbook.

On first open, the application and both import commands [upgrade older purchases](docs/2026-12-21-automatic-upgrade-of-existing-purchases.md) from the local archive.
This step works offline without an API key and uses `LODYA_TIME_ZONE`.
It preserves manual receipts, line identities, saved schedules and skipped dates.
If a Workbook purchase has no archived source yet, Lodya checks again when more pages arrive.
The upgrade prints counts and reasons to standard error without customer details.
For example, `AMBIGUOUS_LINE` means several lines could match.
Lodya keeps that entire purchase unchanged.
If the upgrade reports `ORDER_UPGRADE_FAILED`, it rolls back the purchase changes.
After fixing the storage problem, open Lodya again.

A repeat fetch or time zone change leaves completed matches unchanged.
Later changes, including refunds and cancellations, remain in the archive and do not change the ledger.

Run `npm run orders:fetch` again after an interruption or mapping fix.
Every fetch checks all returned purchases, even on pages already in the archive.
It appends missing purchases once and preserves all previously saved Orders and Order Lines.
When only the next-page cursor and URL change, the archive keeps the first complete response.
Changes to purchase data or other fields create a new archive entry.

The command reports added, existing and test orders.
Warnings identify historical date corrections and conflicting contact or delivery answers on newly added purchases.
Lodya leaves a disputed field blank and keeps the original answers in the private archive.
Confirm disputed instructions with the purchaser before arranging delivery.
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
Search by order number, purchaser, shipping contact or recipient. Later names on the same purchase can also match.
Search covers all pages. Lodya reads up to 50 whole orders at a time from SQLite and keeps all lines of a matching purchase together.
Open **Details** on a line to check the source of its address and compare any disputed answers.
Confirm conflicting instructions with the purchaser before arranging delivery.
Searching and reviewing leave saved deliveries unchanged.
Healthy Meals and Free Tastings load when opened and use the same line contacts and destinations for the selected planning week.

## Initialize a historical week

Use this offline command once for a completed week from before Lodya.
Back up the local database first.
Keep the private input under `.local/`.
This fictional example shows the two purchase sources.

```json
{
  "monday": "2026-12-14",
  "rows": [
    {"manualId":"week50-01","name":"Casey Blue","days":[23,null,24,25,26,27,null,null]},
    {"orderNumber":"403","lineId":2,"name":"Nova Fern","days":[null,null,1,2,null,null,null,null]}
  ]
}
```

```sh
npm run schedule:history -- .local/history.json
```

Each row contains eight cells from Monday through the next Monday.
Use `null` for a blank and leave Sunday blank.
Both Mondays must precede today in the kitchen time zone.
Use the exact local Squarespace line ID and order number from Weekly schedule.
For an in-person purchase without receipt details, assign a unique, stable `manualId`.
Lodya adds one Order labeled `manual:history-<manualId>` with the specified recipient.
The ledger shows **Package pending** and leaves unknown receipt fields empty.
Use the same ID on replay, even if you reorder the rows.
The [import](docs/2026-12-22-historical-schedules.md) accepts identical entries and rejects changes to existing schedules.
A failed row rolls back the entire batch.
Refresh Weekly schedule after a successful import.

## From purchase to planning

1. In **Weekly schedule**, search by an order name, order number, line ID, SKU or product.
   Billing, shipping and recipient names can all lead to the same purchase. **Needs review**
   includes unknown packages. The finder shows 25 matches at a time. Filtering leaves the sheet intact.
2. Select a purchase line and a name on that order. Link an existing namesake by ID only for the same recipient.
   Enter the **Delivery date** and **Meal day**, then click **Add to schedule**.
   Day 23 can be the first entry. Only that date is filled.
3. Enter each additional meal day in the grid. Enter, Tab or leaving the cell saves. Escape cancels.
   Open purchases carry into current and future weeks automatically. Enter the next meal in a blank cell.
   **End scheduling** hides an open purchase in weeks without entries. Scheduled meals and history stay intact.
   To resume, search for the same purchase and select **Resume scheduling**. A row with entries also offers **Resume scheduling** directly.
   A verified package limits the day number. Unknown packages remain visible under **Needs review**.
4. Clear a delivery to shift its number and subsequent numbers to the next scheduled dates.
   The last one moves to the next open date. Sundays are closed.
   Past dates are read-only delivery history as of kitchen midnight.
   Both views of the shared Monday read the same entry.
5. Finish or cancel edits and select **Plan**. Customer Menus shows the selected week and the
   planner's response. The stub receives only eligible entries from today onward.
   Production List remains empty until the kitchen can approve a dated menu.

The [Weekly Schedule design](docs/2026-12-22-persistent-weekly-schedule.md) defines persistence and validation.
The first startup after upgrading converts previous finite schedules into dated entries in one transaction.
Existing unconfirmed starts stay blank.

### Purchased days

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
Without a file, the sheet marks packages for review and accepts explicit Meal Plan Days from 1 to 40.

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
