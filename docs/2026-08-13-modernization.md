# Lodya Spreadsheet-Parity MVP

## Status

This document is the central product brief for current Lodya work.

The Kitchen User's Google Sheets workbook defines MVP behavior.

Completed TDDs remain only while their accepted contracts describe the current product.

Git history preserves TDDs for removed implementations and superseded contracts.

Only one implementation TDD can be active at a time.

The [Service Scheduling](2026-12-21-service-scheduling.md) TDD owns the weekly home screen.
The kitchen edits confirmed Service Schedules directly through Dated Demand.
The active Planning Week starts on the current kitchen Monday at application load.
Selecting a current or future week updates the inclusive Monday-to-Monday planning range throughout the application.
An earlier week is read-only and leaves the active Planning Week unchanged.
The [Settings contract](2026-10-14-inline-settings-integration.md) owns runtime SKU configuration and planning filters.
The Workbook's undated Customer Days matrix remains separate for parity.
[Soup previews](2026-12-21-same-date-soup-preview.md) expire on input changes.
The [Approved Dated Soup](2026-12-21-approved-dated-soup.md) TDD is the active implementation leaf.
Ferro verified Service Schedule Entitlement at `29b35cbddf131756264dd5408977076984e388b0`.
Ferro verified Schedule Discovery and Dated Demand at `03097faf3fed5f45441c405bdd7640210e8b16f2`.
Ferro verified Soup Preview Freshness at `2714cde3753645191bc17f8cd36f00cd629b0aab`.
It covers schedule changes across open tabs of one Local Runtime.
The [protected freshness cases](../tools/product/tests/browser/soup-preview-freshness.spec.ts) use real schedule saves and delay an actual five-portion response.
Commit `ad60f8f9f18db53e83610e6493739363178c4b09` records both cross-tab failures on the prior implementation.
The freshness leaf protects cross-tab preview invalidation.
Schedule Discovery now returns a bounded page and preserves exact Order Line lookup.
Dated Demand and Soup resolve every candidate schedule independently of that page.
The discovery leaf records the baseline and revised SQLite reads on the same synthetic fixture.
The entitlement leaf uses one Core decision for a saved or proposed allowance.
A change to the verified count needs explicit acknowledgment before the saved schedule supplies demand again.
The dated Soup leaf approves a jointly eligible pair only with a confirmed portion mapping.
Customer Menus and Production List read the same approved records for the chosen Service Date.

## Inline Editing Iteration

The Kitchen User approved inline editing across all four editable workflows.

The Backend owns one queue for complete write commands.

Core owns whole-record save envelopes, diagnostics, and Recipe rename rules.

The Frontend preserves DOM identity and unfinished text while writes complete.

Unsaved edits remain in page memory with Retry and a warning before leaving.

| Slice | Status | Outcome |
| --- | --- | --- |
| 1. Queued Writes | Complete | All writes execute serially with sequence acknowledgements. |
| 2. Inline Recipes | Complete | Recipe cells commit on Enter or blur without table replacement. |
| 3. Inline Customer Days | Complete | Customer names and optional days use the shared editor. |
| 4. Inline Menu Assignments | Complete | Display Groups and optional dishes use the shared editor. |
| 5. Inline Settings and Integration | Complete | Settings, dependent-view refresh, navigation, and production save verification use the shared editing pattern. |

The MVP Baseline Reset is complete.

The Workbook Recipe Seed is complete.

The Repeatable Vertical Slice Guidance is complete.

The Shared Network Contract Foundation is complete.

Workbook Parity is complete.

Runtime Empty State and Diagnostics is complete.

Frontend Feature Organization is complete.

Recipe Row Warnings is complete.

Fixed Section Navigation is complete.

Full-Width Table Layout is complete.

Production List Row Warnings is complete.

Recipe Sheet Columns is complete.

The Recipe Catalog displays all ten ingredient columns across the 1,208 seeded Recipe Components.

Recipe tables retain source-row identity internally without displaying a Source row column.

## Product Direction

Lodya will replace the Kitchen User's operational spreadsheet workflow.

The MVP will reach feature parity before Lodya adds automated planning.

Git history preserves the prior Planner as possible MVP+1 reference code.

MVP work must not use Planner assumptions to define spreadsheet records.

The implemented MVP will provide evidence for the next design decision.

The team will prefer a working vertical slice over a complete future roadmap.

## Definitions

A Workbook is the current Google Sheets kitchen tool.

The source Workbook identifier is `1IkngFa61Aa8K_phF3M7B3ManMJDIgfoAPnSgtduFpNc`.

Workbook Parity means Lodya preserves the Workbook's operational inputs and outputs.

A Workbook Seed reads one local Workbook export and initializes an empty SQLite database.

A Planning Day is one ordered value from Monday through Sunday or Next Monday.

A Meal Plan Day is the manually selected day in a Customer's postpartum meal plan.

A Menu Assignment selects one dish name for one Customer, Planning Day, and menu position.

A Display Group controls a dish's ordering in the Production List.

A Production List aggregates dish quantities for one Planning Day and Display Group.

A Derived View displays values calculated from canonical SQLite records.

The Planner is the existing automated Kitchen Day Plan generator.

## Workbook Findings

The inspected post-deletion Workbook contains 24 sheets.

Seventeen sheets are visible.

The Workbook contains 353 distinct Chinese dish names across 1,195 Recipe Component rows.

The `Recipes` sheet also contains two English-only Recipes across 13 Recipe Component rows.

The Workbook sample contains five Customers and eight daily menu views.

The Workbook contains 250 Orders across 622 Order Lines.

The `Recipes` sheet stores one ingredient or instruction row per dish component.

The `Orders` sheet stores Order, Customer, delivery, product, and note values.

The `Input` sheet stores Customer menu selections by weekday.

The `CustomerDays` sheet maps each Customer and Planning Day to an optional Meal Plan Day.

An absent Meal Plan Day means the Customer skips that Planning Day.

Meal Plan Days can be nonsequential.

The weekday menu sheets project Customer menus from `Input` and `CustomerDays`.

The `DishesByDay` sheet aggregates dishes, quantities, and preparation notes.

The `HealthyMeals` and `FreeTastings` sheets filter Order Lines by SKU and date.

The `Input` sheet column J orders dishes in the `DishesByDay` view.

Display Group 1 is the first display group.

Display Group 2 is Soup.

Display Group 3 is Protein.

Display Group 4 is Vegetable.

The final Planning Day is Next Monday.

The removed `ThursdayFriday` sheet was a one-off record and has no Lodya behavior.

The hidden sheets contain formula helpers and third-party spreadsheet configuration.

## Canonical Records and Derived Views

Lodya will preserve Workbook behavior without copying every sheet into one table.

| Workbook area | MVP treatment |
| --- | --- |
| `Enum` | Workbook SKU and date snapshot, including the initial Healthy Meal SKU list |
| `Recipes` | Canonical Recipe and Recipe Component records |
| `Orders` | Seeded Order and Order Line records |
| `Input` | Editable Menu Assignment table |
| `CustomerDays` | Editable Customer Meal Plan Day table |
| Weekday menu sheets | Derived Customer Menu views |
| `DishesByDay` | Derived Production List |
| `HealthyMeals` | Derived Order Line view |
| `FreeTastings` | Derived Order Line view |
| Removed `ThursdayFriday` | Excluded one-off record |
| Hidden helper sheets | Excluded unused views |
| Apps Script Menu Page | Excluded automation |
| Squarespace Integration | Post-MVP Order source |

The seed mapping will preserve every source column used by an MVP record or Derived View.

Missing Recipe relationships and missing translations produce warnings.

Missing Recipe relationships do not reject Menu Assignments.

The MVP uses Customer display names without claiming a universal cross-channel identity.

Order customer details remain Order snapshots.

## MVP Outcomes

- A local seed command can initialize Lodya from the operational Workbook export.
- The Kitchen User can maintain Healthy Meal SKUs and select a planning week.
- The Kitchen User can maintain Recipes and Recipe Components in a semantic table.
- The Kitchen User can maintain Customers and their Meal Plan Days in a semantic table.
- The Kitchen User can review imported Orders and Order Lines in a semantic table.
- The Kitchen User can edit Menu Assignments in a Customer-by-day table.
- The Kitchen User can review each Customer Menu as a Derived View.
- The Kitchen User can review the Production List as a Derived View.
- The Kitchen User can review healthy-meal and free-tasting Order Lines as Derived Views.
- Lodya persists canonical records in one local SQLite database.
- One local HTTP process serves the product without an account workflow.

## Workbook Parity Plan

This section is the source of truth for Workbook Parity scope, order, and progress.

The plan contains thirteen Vertical Slices numbered 0 through 12.

`Complete` means the slice meets its accepted TDD and applicable repository checks.

`Next` identifies the only slice that can receive a new implementation TDD.

`Planned` identifies an ordered outcome without approving its implementation details.

All thirteen Workbook Parity slices are complete.

### Progress Rules

1. The team writes and accepts a leaf TDD only for the `Next` slice.
2. The team implements and verifies that slice before starting another slice.
3. The team marks the verified slice `Complete` in this table.
4. The team inspects the resulting product and Workbook evidence again.
5. The team promotes exactly one `Planned` slice to `Next`.

The team updates this plan before changing slice order or MVP scope.

Each seed-expansion slice extends the unified Workbook Seed transaction.

| Slice | Status | Depends on | User outcome | Completion evidence |
| --- | --- | --- | --- | --- |
| 0. MVP Baseline Reset | Complete | None | The operator runs one local SQLite-backed HTTP process without obsolete Planner code. | The production smoke test proves one listener, one database, and the three-Workspace boundary. |
| 1. Workbook Recipe Seed | Complete | Slice 0 | The operator initializes Recipes and Recipe Components from the private Workbook. | Seed tests and private conformance prove exact Recipe grouping, diagnostics, and atomic SQLite writes. |
| 2. Shared Network Contract Foundation | Complete | Slice 1 | The Kitchen User sees runtime status through one Core-owned contract used by Backend and Frontend. | Contract tests prove shared request and response parsing, while browser and boundary tests reject integration drift. |
| 3. Recipe Catalog | Complete | Slice 2 | The Kitchen User reads and edits Recipes and Recipe Components in semantic tables. | Browser and persistence tests prove explicit saves, translations, components, and missing-translation warnings. |
| 4. Editable Settings | Complete | Slice 3 | The Kitchen User edits Healthy Meal filters and selects planning dates in Weekly schedule. | The workbook seed preserves imported values. Runtime dates and tasting SKUs follow the Settings contract. |
| 5. Order Ledger | Complete | Slice 4 | The Kitchen User reviews seeded Orders and Order Lines without manual Order entry. | Seed and browser tests prove Workbook Order values remain readable as Order snapshots. |
| 6. Customer Meal Plan Days | Complete | Slice 5 | The Kitchen User edits each Customer's optional Meal Plan Day for each Planning Day. | Core, SQLite, browser, restart, seed, and private Workbook tests prove skipped days, nonsequential Meal Plan Days, and overlapping display names remain representable. |
| 7. Menu Assignments | Complete | Slice 6 | The Kitchen User edits dishes and Display Groups in a Customer-by-day table. | Core, seed, SQLite, browser, restart, and private Workbook tests prove exact `Input` values, optional Recipe links, display order, and missing-Recipe warnings. |
| 8. Customer Menus | Complete | Slice 7 | The Kitchen User selects a Planning Day and reviews each Customer's derived menu. | Core, contract, browser, runtime, and private tests reproduce all eight visible weekday sheets from canonical records. |
| 9. Production List | Complete | Slice 8 | The Kitchen User reviews grouped dish quantities, preparation notes, and warnings. | Core, contract, runtime, browser, and private tests reproduce all eight `DishesByDay` groups plus the bilingual Recipe projections. |
| 10. Healthy Meals | Complete | Slice 9 | The Kitchen User reviews Order Lines selected by the configured healthy-meal SKU and date. | Core, contract, runtime, browser, and private tests reproduce all visible `HealthyMeals` rows, columns, filters, and ordering. |
| 11. Free Tastings | Complete | Slice 10 | The Kitchen User reviews Order Lines selected by the configured free-tasting SKU and date. | Core, contract, runtime, browser, and private tests reproduce all visible `FreeTastings` rows, columns, filters, and ordering. |
| 12. Workbook Cutover | Complete | Slice 11 | The operator verifies every MVP workflow before retiring the Workbook. | The private cutover smoke proves one atomic seed, repeat-seed rejection, every production query, and all 17 visible sheet treatments. |

Slice 2 established the shared network boundary without adding a table abstraction.

Slice 3 established the first record-table implementation for the Recipe Catalog.

Later slices established shared presentation after a second concrete use existed.

Slice 12 verifies the final Workbook Seed writes all canonical records in one transaction.

Planner work starts after Slice 12 provides evidence from the implemented domain.

## Order intake after Workbook Parity

The Kitchen User can append Squarespace and in-person Orders to the same local Order Ledger.
Each browser load starts one background Squarespace sync across all sections.
The app shows shared progress and keeps local work available.
After a complete import, startup requests changes since the previous successful sync.
The command line retains a full import.
Both entry points use the same Backend importer.
Backend keeps complete Squarespace responses in SQLite before it maps Orders.
Only the normalized Order and Order Lines feed kitchen views.
Manual entry writes an Order directly.
Overlapping imports preserve earlier purchases and append each new purchase once.
Without a connection or key the kitchen can still use the local ledger.

## MVP Exclusions

The MVP excludes automated Recipe assignment.

The MVP excludes proof of the minimum Daily Dish Count.

The MVP excludes Planner performance work.

The MVP excludes a general-purpose JSON transfer format.

The MVP excludes cloud synchronization and multi-user editing.

The MVP excludes compatibility with unpublished Lodya database shapes.

The MVP excludes the Apps Script Menu Page function.

The MVP excludes the Squarespace Integration function.

The MVP excludes manual Order entry.

The MVP excludes the removed `ThursdayFriday` one-off record.

The MVP excludes hidden Workbook views.

The MVP excludes a universal cross-channel Customer identity.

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

## Seed Direction

The Workbook is a one-time local seed source.

The production runtime will not read the Workbook or call Google Sheets.

The seed command will read `.local/seed/lodya-workbook.xlsx`.

The repository ignores the real Workbook and seeded SQLite database.

The seed command will validate source rows before it writes canonical records.

The seed command will report every safe diagnostic with a source sheet and cell location.

The seed command will write all accepted canonical records in one SQLite transaction.

The seed command will refuse to write to a nonempty canonical database.

The seed command will leave SQLite unchanged after a failed validation or write.

The seed command will preserve source values that affect an operational Workbook view.

The seed command will not create Planner records.

Recipe links remain optional for seeded Menu Assignments.

Missing Chinese or English Recipe names produce warnings.

Squarespace and Stripe identity reconciliation remains a future domain decision.

## Existing Code

The repository contains three strict TypeScript Workspaces and boundary checks.

The repository contains one SQLite connection and one production Local Runtime.

The active product tree contains 355 seeded Recipes and 1,208 seeded Recipe Components.

The private Workbook conformance run reports 108 missing English names and two missing Chinese
names as non-fatal warnings.

Git history contains the removed Recipe, Customer, schedule, Kitchen Plan, and Planner prototypes.

The current product contains one validated and transactional Workbook Seed command.

The Frontend uses semantic HTML, one CSS Module, and narrow TypeScript.

The current product derives all eight Production Lists from canonical Menu Assignments and Recipes
without storing a second copy.

The current product derives Healthy Meal Rows from current Orders and Editable Settings without
storing a second copy.

The current product derives Free Tasting Rows from current Orders and Editable Settings without
storing a second copy.

The private Workbook cutover smoke verifies the complete seed through SQLite, production HTTP,
Core contracts, and the built Frontend.

## Current Design Records

These completed TDDs retain accepted contracts used by the current product.

Their Context sections describe the baseline before each change.

The maintained Task Guides own recurring architecture, domain, and testing rules.

| Design record | Current contract |
| --- | --- |
| [Workbook Recipe Seed](2026-09-27-workbook-recipe-seed.md) | Recipe grouping, source preservation, and seed diagnostics |
| [Order intake](2026-12-20-order-intake.md) | Additive local purchases and Squarespace response retention |
| [Order Ledger](2026-09-28-workbook-order-ledger.md) | Order snapshots, source mapping, and read-only presentation |
| [Customer Menus](2026-09-28-customer-menus.md) | Eight derived weekday menus, skipped days, and ordering |
| [Production List](2026-09-28-production-list.md) | Dish quantities, Display Groups, and bilingual preparation summaries |
| [Healthy Meals](2026-09-28-healthy-meals.md) | Exact SKU selection and inclusive Order Created On dates |
| [Free Tastings](2026-09-28-free-tastings.md) | Active SKU selection and inclusive delivery dates |
| [Workbook Cutover](2026-09-28-workbook-cutover.md) | Complete seed and production-query parity verification |
| [Runtime Empty State and Diagnostics](2026-09-28-runtime-empty-state-diagnostics.md) | Empty snapshots, typed failures, and sanitized logging |
| [Frontend Feature Organization](2026-09-28-frontend-feature-organization.md) | Feature roles, import boundaries, and maintainable tests |
| [Full-Width Table Layout](2026-09-28-full-width-table-layout.md) | Navigation spacing and contained table overflow |
| [Production List Row Warnings](2026-09-28-production-list-row-warnings.md) | Static Missing Markers without a warning column |
| [Queued Writes](2026-10-14-queued-writes.md) | Save Envelope, sequence acknowledgements, and queue lifecycle |
| [Inline Recipes](2026-10-14-inline-recipes.md) | Shared cell editing, recovery, stable rendering, and Recipe renames |
| [Inline Customer Days](2026-10-14-inline-customer-days.md) | Whole-Customer saves through the shared editor |
| [Inline Menu Assignments](2026-10-14-inline-menu-assignments.md) | Optional dishes and Display Groups through the shared editor |
| [Inline Settings and Integration](2026-10-14-inline-settings-integration.md) | Settings editing, dependent refresh, navigation, and save latency |
| [Service Scheduling and Dated Demand](2026-12-21-service-scheduling.md) | Order Line and Customer links, confirmed delivery allowances, skipped dates, and demand preview |
| [Week 2 Soup Menu Preview](2026-12-21-week-two-menu-preview.md) | One soup placement per preview with explicit Menu Week, Recipe approvals, and portion confirmation |
| [Same-Date Soup Preview](2026-12-21-same-date-soup-preview.md) | Two explicit Menu Weeks, joint Recipe approval, and portion totals for a complete pair |
| [Soup Preview Freshness](2026-12-21-soup-preview-freshness.md) | Same-origin schedule notices clear soup previews and discard older responses |
| [Schedule Discovery and Dated Demand](2026-12-21-schedule-discovery.md) | Bounded Order Line discovery and schedule-first dated reads that preserve unselected overlaps |
| [Service Schedule Entitlement](2026-12-21-schedule-entitlements.md) | One decision for exact purchase evidence and explicit review of a conflicting saved allowance |
| [Approved Dated Soup](2026-12-21-approved-dated-soup.md) | One Soup placement per recipient and Service Date with explicit prep portions |

Remove a TDD when a later design replaces its contracts or its implementation leaves the product.

Preserve still-current rules in maintained Task Guides before deleting their last design record.

The obsolete Planner, transfer, React, capped-layout, and explicit-save designs remain recoverable through Git history.

## Iteration Method

The team will maintain this file as the only forward product brief.

The team will maintain one accepted implementation TDD.

Each TDD will deliver one user-visible outcome or one required enabling change.

Each completed change will update this brief with observed facts.

The team will choose each next slice from observed product use and the highest-risk unresolved requirement.

The team will not write later TDDs before the current slice produces evidence.

## Current Sequence

Workbook Parity and all five inline-editing slices are complete.

Service Scheduling and Dated Demand is the accepted first Order to Menu Planning leaf.
The verified scheduling leaf supplies Dated Demand to the [Week 2 Soup Menu Preview](2026-12-21-week-two-menu-preview.md).

### Order to Menu Planning

The next product outcome is a generated menu for the Customers receiving meals on selected dates.
The generator validates its own proposal before the Kitchen User can review it.
The product does not require a separate menu checker.

```text
Squarespace or manual receipt -> Order Ledger
                                      |
                                      v
                            Subscription scheduling
                                      |
                                      v
                        Resolve dated meal demand
                                      |
                                      v
     Recipe Catalog + kitchen rules + confirmed served history
                                      |
                                      v
                        Generate and validate draft
                                      |
                                      v
                           Review -> Menu Assignments
```

| Boundary | Owns | Does not infer |
| --- | --- | --- |
| [Order intake](2026-12-20-order-intake.md) | What was purchased, when, and from which source | The recipient or first service date from the purchase date |
| Subscription scheduling | The Kitchen User's link from an eligible Order Line to a local Customer and the service schedule | Identity from a shared display name, email, or address |
| Dated meal demand | Which Customer receives which package and Meal Plan Day on each requested service date | Service on a pause, skip, or unresolved schedule |
| Menu Generator | Recipe selection, draft validation, explanations, and unsatisfied rules | Demand from Order timestamps or history from an unserved draft |
| Menu approval | An explicit review and application to Menu Assignments | Permission to update assignments from a preview |

A Service Date is the local calendar date on which the kitchen plans to provide meals.
A Subscription is the service commitment for a Customer; it can represent a prepaid package.
The purchase date and the first Service Date are separate fields.
The Kitchen User can choose a first Service Date in a later planning week.
If that date is not available for delivery, the schedule asks for a choice rather than silently shifting it.
Recurring payments and billing are outside this design.
An imported Order can remain unassigned; the schedule view exposes unresolved eligible Order Lines.
One person can buy meals for another, and a Customer can have multiple purchases.
Retain Order Line references for audit and make schedule creation safe to repeat.
The first slice must define how to split quantities and how to surface overlapping service.

The demand resolver returns dated Customer IDs, package coverage, and Meal Plan Days.
It also returns exclusions and unresolved items with reasons.
The existing Customer Meal Plan Day matrix offers a way to confirm demand during rollout.
The Subscription becomes the owner for its scheduled dates after cutover.
The transition must not silently overwrite an edited matrix or leave two editable schedules for the same delivery.
Use absolute dates for planning; adapt to the existing weekday-based views only at an explicit boundary.

The Menu Generator receives that dated demand and the existing Recipe Catalog.
It can reuse a menu by rule profile and service date while preserving each Customer's package and Meal Plan Day.
The standard six-day rotation is Monday through Saturday.
A full day has eleven slots: congee and egg; lunch rice, protein, and vegetables; dinner rice, protein, and vegetables; soup, snack, and drink.
Package coverage and actual scheduled dates decide which slots the kitchen needs.
When both meals are served, lunch and dinner use the same rice on a given date.
Rice variety across dates is a preference, not a prohibition on repeats.
Treat within-rotation variety and repeats against served history as separate rules.
Compare selected, confirmed served menus separately, with independent protein and soup history controls.
Match a repeat by Recipe identity, not a main ingredient or a similarly spelled name.
An unresolved historic Recipe limits the repeat check; it does not prove there was no repeat.

The Kitchen User owns rule profiles for Meal Plan Days, including which rules are hard constraints and which are preferences.
For example, the early-plan profile can exclude silkie chicken soup on Days 1 through 3.
The generator reports conflicts or missing Recipe classifications rather than relaxing hard rules.
It ranks feasible choices and explains substitutions or unmet preferences.
The same demand, catalog, rules, and history should reproduce the same draft.
Generating or regenerating a draft does not write Menu Assignments.
The approval slice must define how edits and existing assignments survive applying a draft.

| Candidate slice | Points | Complexity and acceptance evidence |
| --- | ---: | --- |
| Confirm Subscription and preview dated demand | 5 | Stable Customer and Order Line links plus dates and exceptions. Import synthetic purchases twice; confirm a later start and a Friday Day 3 to Monday Day 4 transition after a Saturday skip. Show one unresolved Order Line without guessing identity. |
| Generate a six-day menu draft and validate it | 8 | Recipe eligibility, package coverage, hard rules, preferences, and confirmed history interact. Generate from real resolver output and synthetic Recipes; show a satisfiable rotation and an explicit impossible case. Split after the first proof if needed. |
| Review and apply an accepted draft | 5 | Store an approved dated placement with explicit prep portions. Reopen Customer Menus and Production List and verify that both use the approved records alongside their Workbook views. |

Meal Plan Day counts service deliveries, not elapsed calendar days.
Pauses, skipped deliveries, and non-service dates do not advance it.
If Friday is Day 3 and the Customer skips Saturday, the next delivery on Monday is Day 4.
The supervised trial resolves purchased service days from verified package rules or explicit operator confirmation.
Package slot and portion rules remain unconfirmed.
Use its verified demand as the input for the generator's first leaf.

### Protected business acceptance scenarios

A1 and A2 are the protected scenarios for the scheduling leaf.
W2 protects the single-recipient preview.
S2 protects sharing and separation in the same-date preview.
The six-day, history, and approval scenarios remain candidates.

Use synthetic Customers, receipts, menus, and Recipes.
Exercise the built app in Playwright against the production Local Runtime and a disposable SQLite database.
Use the built manual importer for the purchase journey.
Point the importer and the started app at the same disposable SQLite file, using the [local runtime smoke](../tools/product/tests/smoke/local-runtime.mjs) as the setup pattern.
Verify the browser shows one real Order Ledger purchase before recording a scheduling failure.
Do not call Squarespace, use the private Workbook, or mock scheduling and Recipe selection.
Assert visible demand, generated menus, diagnostics, and saved outcomes rather than helper calls or full HTML snapshots.
Use fixed dates and Recipes that make wrong business rules observable.

| Scenario | Fixture and action | Observable assertion |
| --- | --- | --- |
| A1. Purchase is not service | Import the same December 21 receipt twice. The buyer and recipient are different. Link the Order Line to one of two Customers with the same display name. Set the first delivery to Friday, January 8, 2027. | The ledger shows one purchase. Before scheduling, January demand shows the eligible line unresolved, not an inferred Customer. After scheduling, the purchase date creates no demand. January 8 shows only the selected recipient at Day 1. Reload and verify the same result. |
| A2. Skips preserve the next day | Import quantity 1 of synthetic SKU `TEST-PP-4`, which maps explicitly to four deliveries. Start service on Wednesday, January 6, 2027. Deliver Wednesday through Friday, skip Saturday, and request the next planning week. | Friday is Day 3. Saturday and Sunday produce no demand. Monday, January 11 is Day 4. Tuesday produces no demand because the package is exhausted. |
| G1. Generate the full rotation | Resolve six full-day deliveries for January 11–16. Generate with a catalog that has distinct protein and soup options, two rice Recipes, and one suitable vegetable. | The draft shows six dates and all eleven named slots per date. Lunch and dinner share a rice Recipe on each date. Rice can repeat across dates, and the draft includes both options when no hard rule prevents variety. Vegetables can repeat. Customer Menus and Production Lists remain unchanged. |
| G2. Compare served history, not proposals | Put protein A in a confirmed served menu and protein B in an unserved proposal. Put soup C in the served menu. Make these the only otherwise eligible choices for the distinguishing slots. Run with protein history enabled and soup history off, then on. | The first draft excludes A, permits B, and permits C. The second still permits B but reports an explained shortage for the soup. Check a protein previously served at dinner against a new lunch slot. A different Recipe using the same protein ingredient is not itself a repeat. |
| G3. Use the recipient's Meal Plan Day | Schedule two Customers on the same date at Days 3 and 4. Use a Week 1 profile and a catalog whose only soup is silkie chicken soup. | For Day 3, the app explains the soup shortage and does not present the draft as valid. For Day 4, the soup passes this restriction. The same calendar date cannot make the two decisions agree. Add a separate longan counterexample after the Kitchen User confirms the Recipe classification. |
| P1. Review is not publication | Generate a valid draft for a small package with known slot coverage. Reload Customer Menus and Production Lists before approval. In the approval slice, apply once and reload again. | No assignment changes before approval. After approval, both views show the same dishes and expected counts for covered slots only. A repeat application does not double production quantities. |

The planning thread establishes the six-day format and eleven slots.
The Kitchen User explicitly requires same-day rice and allows rice and vegetable repeats.
The Kitchen User also requests different soup-history policies on different rotations.
Model those policies as explicit controls, not as a single default inferred from the last request.

Store Week 1 preferences separately from exclusions.
Capture lean protein, leafy vegetables, lighter sweet soups, and millet as preferences.
Capture the named exclusions as kitchen rules, not clinical claims.
Treat the millet correction as authoritative over the earlier couscous wording.
The thread requests shared menus for multiple postpartum weeks but does not define all of their Recipe eligibility rules.
Do not infer those rules from assistant-generated menus or impose a new restriction on within-rotation repeats without confirmation.
The four-delivery mapping is synthetic. Confirm one real package source before choosing the production mapping.

The [protected browser tests](../tools/product/tests/browser/service-scheduling.spec.ts) exercise the manual importer and the built Local Runtime with disposable SQLite.
The baseline shows one ledger receipt after two imports.
Commit `e96e1e79920e0ba91f381aabfd073dea0805c487` records A1 and A2 failing at the absent Service Scheduling link.
Both scenarios pass without assertion changes after implementation.
For later leaves, prove that changing a business rule makes the expected scenario fail.
Examples include advancing over the skipped day, comparing an unserved draft, or using calendar weekday for soup eligibility.

### Delivery queue

This brief owns the sequence.
Keep decisions and scenario IDs here, and keep executable acceptance tests beside the runtime harness.
Use one active leaf TDD at a time.
The packets below divide work within a leaf; they do not create separate features or merge targets.
Points count implementation uncertainty and verification effort, not hours.

| Order | Packet | Points | Finish when |
| --- | --- | ---: | --- |
| 0A | Trace an Order Line to package coverage | 2 | Read the existing import and settings paths. Report what they prove, what the Kitchen User must supply, and one synthetic mapping for A1 and A2. Do not classify real purchases by a guessed product name. |
| 0B | Prepare the shadow comparison | 2 | Define a private one-week worksheet for expected recipient, date, Meal Plan Day, slots, and portions. Use synthetic examples in Git. Leave the real comparison pending until the Kitchen User supplies or designates a week. |
| 1A | Capture A1 and A2 as protected red tests | 2 | The local Playwright harness imports a synthetic receipt into real SQLite. Tests fail for missing scheduling behavior, not a broken fixture or server. Record the exact red commit and failure. |
| 1B | Confirm recipient and first service date | 3 | Persist one confirmed schedule linked to its Order Line and exact Customer identity. Reload the dated preview. A1 passes and no existing view changes. |
| 1C | Count deliveries across skips and expiry | 3 | Dated demand advances on deliveries only. A2 passes for Friday Day 3, Saturday skip, Monday Day 4, and exhausted Tuesday. |
| 1D | Refactor scheduling and reconcile real demand | 2 | A1 and A2 stay unchanged and green. Compare the private shadow roster at the first handoff if it is available. Record each unexplained difference and its owner. |
| 2A | Preview one soup for an explicitly classified menu week | 2 | W2 proves that Delivery Day 1 can require Week 2. Explicit Recipe eligibility and confirmed portions produce one read-only placement or an explained shortage. |
| 2A.1 | Preview soup for two recipients on one date | 2 | S2 shares a Recipe only with approval for both Menu Weeks. Separate approvals produce separate placements. Missing evidence leaves the preview incomplete. |
| 2B | Generate one six-day full-package draft | 3 | G1 passes with real resolver output, eleven slots, same-day rice, and safe repetition. Show the draft without writing assignments. |
| 2C | Exclude repeats from selected served history | 3 | G2 distinguishes served menus from abandoned drafts and demonstrates independent soup and protein controls. |
| 2D | Apply recipient-day eligibility and explain shortages | 3 | G3 distinguishes Day 3 and Day 4 on one calendar date. Keep hard rules intact when the catalog cannot fill a slot. |
| 2E | Refactor draft generation and test mixed coverage | 2 | Protected tests stay green. One synthetic mixed-package example proves draft slots and portion demand follow the resolver, without duplicating package rules. |
| 3A | Protect approval and downstream counts | 2 | P1 first fails on missing approval behavior. The test distinguishes a preview from a persisted change. |
| 3B | Apply a draft once and reconcile production counts | 3 | P1 passes after reloading both downstream views. Preserve edits and confirm exact date mapping before enabling writes. |

Packet 0A code trace: [Order Lines](../packages/core/src/order-ledger.ts) retain SKU and purchase quantity.
[Editable Settings](../packages/core/src/editable-settings.ts) groups SKUs for existing views.
[Healthy Meals](../packages/core/src/healthy-meals.ts) uses purchase dates, and [Free Tastings](../packages/core/src/free-tastings.ts) uses line delivery dates.
Neither view maps a postpartum purchase unit to the number of deliveries, covered slots, or portions.
Keep ambiguous receipt quantities unresolved until an approved mapping or operator confirmation.
Use the synthetic mapping to verify that one purchased unit can grant four deliveries without assigning real entitlements.

The [scheduling leaf](2026-12-21-service-scheduling.md) includes the synthetic shadow roster for packet 0B.
Packets 1A–1C pass with synthetic Orders and Customers.
Packet 1D preserves the protected tests and awaits a private roster from the Kitchen User.
Ferro reviews the feature branch before the team chooses a generator packet.
The generator needs confirmed slot and portion coverage from a real package source.
Accept the generator and approval leaves in order using evidence from the preceding leaf.
Re-estimate or split any packet that no longer fits one clear outcome.
Do not treat the estimates as an unattended duration or spend authorization.

Ferro owns priorities, product decisions, acceptance tests, and final verification.
One Codex Cloud worker implements one packet at a time using Sol, high effort, standard speed.
The packet states the base commit, branch, scenario, expected output, exclusions, and check.
The worker records red, green, and refactor checkpoints as focused commits on one feature branch per leaf.
The worker hands back the exact SHA, checks, remaining risk, and next action.
Ferro verifies that red failed for the named rule and green did not weaken its assertion.
Ferro runs or verifies the relevant checks on the exact candidate before requesting merge.
A later worker resumes from the last verified Git checkpoint rather than a chat recap.
Use hosted checks to monitor completion when configured; do not repeatedly wake the worker just to ask for status.

The worker fixes routine fixture, build, and implementation failures within the packet.
If a change fails verification, keep the last good checkpoint and record the failing check before resuming.
If a business rule is ambiguous, isolate it and continue only independent packets.
Escalate only a decision that changes kitchen behavior, package entitlements, or approved scope.
A private worksheet, real orders, and customer details never become repository fixtures.

### Purchased days and menu weeks (draft)

The Kitchen User confirmed that customers buy 1 to 40 postpartum service days.
Thirty days is the most common purchase.
One purchased day grants one scheduled delivery, not one elapsed calendar day.
The Order Ledger still owns source SKU and quantity.
The purchased package determines the service days owed.
Service Scheduling records the resolved allowance and the customer’s chosen first Service Date.
Keep source Order Lines unchanged.
Do not assume the Squarespace quantity field is a day count.
Verify each SKU against its checkout or receipt before enabling a rule.
If the receipt does not unambiguously express the total, require an explicit operator confirmation.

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

| Candidate acceptance case | Observable outcome |
| --- | --- |
| Purchase 1, 30, or 40 verified service days | The schedule permits exactly that many delivery dates. A skip does not consume one; the next eligible date does. A confirmed 0 or 41 is rejected. |
| One 30-day purchase, ambiguous receipt encoding | The ledger retains the source SKU and quantity. Demand remains unresolved until an operator confirms the purchased days or a verified mapping resolves them. |
| A shared Recipe and a Week-1-only Recipe | The shared Recipe can appear in both test weeks. The Week-1-only Recipe never appears for a Week 2 recipient, even on the same Service Date. |
| Week 1 Day 3 versus Day 4 | Week eligibility alone does not allow silkie chicken soup on Day 3. Day 4 permits it unless another applicable rule excludes it. |
| First delivery on the eighth day after birth | The resolver shows Meal Plan Day 1, while the generator selects Week 2. A skip on the preceding date cannot move the Week 2 boundary. |
| A delivery with an unclassified week or portion rule | The draft identifies the missing rule rather than choosing a week or claiming a prep quantity. |

For the 30- and 40-day cases, start January 4, 2027, and skip Saturday, January 9.
Preview January 4 through February 3, then February 4 through February 20.
Both second previews start at Day 27.
The 30-day purchase ends February 8 and shows no demand on February 9.
The 40-day purchase ends February 19 and shows no demand on February 20.
Preserve the 31-calendar-day preview limit; changing the range must not reset the delivery ordinal.
Use a synthetic confirmed allowance for these cases.
The existing [Squarespace response archive](../apps/backend/src/orders/squarespace.ts) can support a read-only local check of one verified purchase.
Keep the original receipt and buyer details local; retain only the verified field and its units in the mapping decision.

The supervised trial uses store-specific SKU rules for fixed packages, day quantities and balance payments.
The purchase establishes service days independently of the customer’s chosen first Service Date.
A verified package determines the count. A schedule cannot change it.
Enable a quantity rule only when the checkout or receipt confirms the units for that exact SKU.
A range check alone cannot establish units.
Unknown and out-of-range quantities require explicit confirmation.
A balance payment grants no additional service days.
The first generator leaf proves week-specific and shared eligibility for one soup placement with explicit preview inputs.
The [W2 browser test](../tools/product/tests/browser/week-two-menu-preview.spec.ts) verifies Meal Plan Day 1 on the explicit Week 2 start date.
Commit `e18427e103204fe1b36f3e88c92e2a65e35d5ab6` records the missing Soup menu preview control after the fixture baseline passes.
A temporary Day 1 substitution produced a Week 1 draft and failed the Week 2 assertion.
Ferro independently verified the Week 2 preview at `469361794b05dcc2a720d24c0adff175549fdf94`.
The same-date leaf uses that verified preview as its base.
The [S2 browser test](../tools/product/tests/browser/same-date-soup-preview.spec.ts) proves two deliveries and the existing one-recipient preview before testing the pair.
Commit `f041f365a6976919530b5d88d93d70bc35291ee6` records the missing pair control.
S2 passes with a joint total of five portions and with separate totals of two and three.
Temporary faults proved S2 rejects a one-sided shared approval and Week 1 eligibility leaking into Week 2.
Ferro reviews the same-date branch before the team starts another leaf.
Before real-menu validation, confirm the remaining week boundaries and policy for late-plan days up to 40.
Keep private order and workbook values out of repository fixtures.

## Halt Conditions

Halt if a change discards a Workbook value before its operational purpose is known.

Halt if a change makes the Planner the authority for an MVP record.

Halt if a change adds a second canonical store.

Halt if a change requires a network service for local operation.

Halt if a TDD specifies work beyond one independently shippable change.
