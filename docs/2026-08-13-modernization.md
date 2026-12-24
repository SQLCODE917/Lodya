# Lodya automated menu planning

## Product workflow

The kitchen plans from purchases and saved, dated deliveries. The goal is to minimize unique dishes
per service date while respecting each customer's package, restrictions and preferences.

1. Orders lists Squarespace and in-person purchases. The application synchronizes orders and the product catalog on load. Persisted changes refresh affected views. Orders reads whole purchases by page and the two delivery reports request candidates for their planning week.
2. Weekly schedule owns the editable Monday-to-Monday sheet. Find purchases, choose the recipient,
   enter individual Meal Plan Days and adjust skips here. The two Monday cells across adjacent weeks represent the same date.
   [Open purchases](2026-12-23-continuing-schedules.md) carry into later weeks without creating deliveries.
   Closing a row hides it in empty weeks and preserves all recorded entries.
3. **Plan** uses the selected week and its saved Dated Demand and opens **Customer Menus**.
   The Core function `planMenu` currently returns `"not implemented"`. It creates no draft or assignment.
   The current schedule locks past dates at kitchen midnight. Plan requires a successfully loaded week with no pending edits.
4. In the planned workflow, **Accept plan** in Customer Menus makes the reviewed draft actual.
5. **Production List** will total portions from accepted dated placements only. It remains empty until the kitchen accepts a plan.

Recipes, Orders, Healthy Meals and Free Tastings support the planning workflow.
The selected planning week is local to an open tab and resets on reload. Browsing history preserves that selection.
Schedule changes propagate to other tabs. Never treat example output or an imported weekday assignment as a dated draft or approved prep.

## Boundaries

Core owns the single planner entry point, schedule rules, order-line identity and entitlement decisions.
The browser coordinates navigation, edits and presentation. Backend owns local storage, the kitchen clock,
Squarespace and HTTP. Preserve existing SQLite rows and the optional Workbook seed as import sources.
Imported weekday assignments remain seed data only. No operational workflow reads or updates them.
The runtime status API is for diagnostics only.

## Architecture Direction

Lodya remains local and binds to loopback by default.

SQLite remains the only canonical store.

The production runtime serves browser assets and HTTP routes through one listener.

Core owns canonical records, intrinsic rules, use cases, Ports, and shared contracts.

Core owns each Lodya HTTP method, route, request codec, response codec, and failure codec.

Backend maps local seed Workbook and SQLite values through explicit boundaries.

Backend owns protocol mechanics and vendor protocol adapters.

Frontend consumes explicit Core contracts.

Frontend owns pure controllers, View Model projectors, renderers, and browser-edge adapters.

The product contains Core, Backend, and Frontend Workspaces.

Backend and Frontend import product code only from Core.

MVP work will not add an architectural layer without an accepted boundary requirement.

## Web Direction

The Web Application will prioritize tabular reading and editing.

Views will use semantic `table`, `form`, `label`, `input`, `select`, and `button` elements.

Views will use native browser behavior for form submission, focus, and validation feedback.

TypeScript will coordinate only interactions that HTML cannot express.

CSS Modules will own view styles.

The MVP will not add a component library or utility CSS framework.

The MVP will not add client state infrastructure beyond view-local state.

Frontend uses no component framework or client state framework.


## Supporting design records

The maintained Task Guides own recurring architecture, domain, and testing rules.

| Design record | Current contract |
| --- | --- |
| [Workbook Recipe Seed](2026-09-27-workbook-recipe-seed.md) | Recipe grouping, source preservation, and seed diagnostics |
| [Order intake](2026-12-20-order-intake.md) | Additive local purchases and Squarespace response retention |
| [Order Ledger](2026-09-28-workbook-order-ledger.md) | Order snapshots, source mapping, and read-only presentation |
| [Healthy Meals](2026-09-28-healthy-meals.md) | Exact SKU selection and inclusive Order Created On dates |
| [Free Tastings](2026-09-28-free-tastings.md) | Active SKU selection and inclusive delivery dates |
| [Workbook Cutover](2026-09-28-workbook-cutover.md) | Optional import and seed-backed query checks |
| [Runtime Empty State and Diagnostics](2026-09-28-runtime-empty-state-diagnostics.md) | Empty snapshots, typed failures, and sanitized logging |
| [Frontend Feature Organization](2026-09-28-frontend-feature-organization.md) | Feature roles, import boundaries, and maintainable tests |
| [Full-Width Table Layout](2026-09-28-full-width-table-layout.md) | Navigation spacing and contained table overflow |
| [Queued Writes](2026-10-14-queued-writes.md) | Save Envelope, sequence acknowledgements, and queue lifecycle |
| [Inline Recipes](2026-10-14-inline-recipes.md) | Shared cell editing, recovery, stable rendering, and Recipe renames |
| [Planning, catalog and inline integration](2026-10-14-inline-settings-integration.md) | Catalog sync, dependent refresh, navigation, and save latency |
| [Persistent Weekly Schedule](2026-12-22-persistent-weekly-schedule.md) | Order-backed recipients, explicit dated entries, skips, history and Dated Demand |
| [Initialize historical schedules](2026-12-22-historical-schedules.md) | Private one-week import, incomplete in-person purchases and safe replay |
| [Schedule Discovery](2026-12-21-schedule-discovery.md) | Bounded purchase search independent of the displayed week |

## Squarespace order fidelity

The [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md) owns the planning backlog.
[A1 · Squarespace response contract](2026-12-21-squarespace-response-contract.md) defines the offline checks for provider fixtures.
[A2 · Representative Order fixtures](2026-12-21-representative-order-fixtures.md) defines fictional purchases and checks their source fields offline.
[A3 · Catalog and inventory fixtures](2026-12-21-catalog-and-inventory-fixtures.md) defines checks across catalog records and historical purchases.
[A4 · Shared Squarespace transport](2026-12-21-shared-squarespace-transport.md) defines offline provider requests for tests and the demo.
[A5 · Production intake in integration and browser tests](2026-12-21-production-intake-integration-and-browser-tests.md) defines how tests exercise production intake.
[A6 · Realistic local kitchen demo](2026-12-21-realistic-local-kitchen-demo.md) defines the isolated offline session for kitchen practice.
[B1 · Purchaser, shipping contact and line recipient](2026-12-21-purchaser-shipping-contact-and-line-recipient.md) defines separate contact roles and the summary for new purchases.
[B2 · Checkout labels and delivery decisions](2026-12-21-checkout-labels-and-delivery-decisions.md) defines how Core resolves delivery instructions on each new Order Line.
[B3 · Automatic upgrade of existing purchases](2026-12-21-automatic-upgrade-of-existing-purchases.md) defines the offline upgrade and durable facts for new purchases.
[B4 · Order Ledger, search and dependent reports](2026-12-21-order-ledger-search-and-dependent-reports.md) defines line contacts, delivery review and shared name search.

## Next release · Prepare Weekly Schedule

The [schedule backlog](2026-12-23-weekly-menu-planning.md#schedule-backlog) ends with a saved, reviewed week.
The Kitchen User can stop with the pointer over **Plan**.
Keep the current Plan action and stub intact throughout this release.
Defer the planning query, generation, acceptance and all menu rules until the kitchen supplies its minimum rules.

## Future planning inputs

The [deferred menu backlog](2026-12-23-weekly-menu-planning.md#implementation-backlog) retains examples for later review.

These are design inputs for a later iteration. No generation or acceptance is implemented in the workflow yet.

The Menu Generator receives saved dated demand and the existing Recipe Catalog.
It can reuse a menu by rule profile and service date while preserving each Customer's package and Meal Plan Day.
The standard six-day rotation is Monday through Saturday.
A full day has eleven slots: congee and egg; lunch rice, protein, and vegetables; dinner rice, protein, and vegetables; soup, snack, and drink.
Package coverage and actual scheduled dates decide which slots the kitchen needs.
When both meals are served, lunch and dinner use the same rice on a given date.
Rice variety across dates is a preference, not a prohibition on repeats.
Treat within-rotation variety and repeats against accepted plans as separate rules.
The kitchen will decide whether protein and soup history need separate controls.
Match a repeat by Recipe identity, not a main ingredient or a similarly spelled name.
An unresolved historic Recipe limits the repeat check; it does not prove there was no repeat.

The Kitchen User owns rule profiles for Meal Plan Days, including which rules are hard constraints and which are preferences.
For example, the early-plan profile can exclude silkie chicken soup on Days 1 through 3.
The generator reports conflicts or missing Recipe classifications rather than relaxing hard rules.
It ranks feasible choices and explains substitutions or unmet preferences.

### Purchased days and menu weeks (draft)

The Kitchen User confirmed that customers buy 1 to 40 postpartum service days.
Thirty days is the most common purchase.
One purchased day grants one scheduled delivery, not one elapsed calendar day.
The Order Ledger still owns source SKU and quantity.
The purchased package determines the service days owed.
Weekly schedule stores each entered Meal Plan Day on its actual date.
Keep source Order Lines unchanged.
Do not assume the Squarespace quantity field is a day count.
Verify each SKU against its checkout or receipt before enabling a rule.
An unknown purchase count leaves the Order Line under review and permits explicit entries.

Represent a full-day menu as eleven placements, not eleven distinct dishes.
Matching rice at lunch and dinner is one Recipe chosen for two placements.
The menu spreadsheets confirm the weekday layout and the prep view's shared rice entry.
They illustrate a full day but do not establish that every purchase includes all placements or their portion sizes.
Get those facts from package policy; do not derive them from workbook cell counts.

The Menu Generator selects from Recipe identities in the canonical catalog.
A Recipe can be shared across all confirmed menu weeks or restricted to explicitly named weeks.
An exact Meal Plan Day restriction can narrow the week's eligible set.
Use an explicit unclassified state rather than treating every unlabeled Recipe as shared.
A menu rotation can serve multiple weeks only where each placement satisfies the policy for each recipient.
If eligibility differs, keep shared placements and show the week-specific substitution.
The user's Week 1 text is the first policy source; the spreadsheets provide shape and candidate examples.
A prepared menu or assistant draft is not authority for an eligibility rule.
Store week mapping as explicit policy.
Week 2 starts on the eighth day after birth, independent of when delivery starts or how many deliveries the Customer skips.
Meal Plan Day still counts deliveries and does not determine the menu week.
Use a local date for the postpartum boundary. Do not infer it from the Order or first Service Date.
Do not guess which menu covers days past Week 4.
