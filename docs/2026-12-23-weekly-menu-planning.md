# Weekly Schedule to an accepted menu

## Proposed feature sequence

**First release · Prepare the week up to the Plan button.**
A Kitchen User starts with synced Squarespace purchases and imported manual Orders.
They can continue unfinished purchases, enter an allowance and a day, and verify the saved week.
Stop before clicking **Plan**.
The [current workflow](2026-08-13-modernization.md#product-workflow) keeps its existing stub.

The schedule changes build on [C3](2026-12-22-persistent-weekly-schedule.md) and
[C4](2026-12-22-historical-schedules.md).
S1 is implemented. Later slices remain proposals.
Keep existing order sync, catalog sync, manual receipt import and the Monday-to-Monday sheet.
A new receipt editor and changes to accounting records fall outside this release.

## Schedule backlog

**Proposed Epic S · 35 points**
Each estimate includes a working UI, persistence where required, applicable checks and kitchen acceptance.
The estimates use Fibonacci points for individual slices.

| ID | Kitchen outcome and subtasks | Depends on | Points | Complexity and proof |
| --- | --- | --- | ---: | --- |
| [S1](2026-12-23-continuing-schedules.md) | Continue open purchases. Show existing rows across empty weeks. End and resume scheduling for a purchase. | C4 | 3 | Medium. Preserve the seven historical rows. Verify navigation creates zero dates and never copies a purchase. |
| S2 | Edit planning days and starting progress inline. Show the purchase suggestion, override and remaining days. | S1 | 5 | Medium. Preserve unknowns. Confirm Day 27 of 30 leaves three. Reload and sync without changing Orders. |
| S3 | Enter one day and fill the calendar. Shift skips, preserve deliberate edits and share Monday across weeks. | S2 | 8 | High. A conflicting later entry must reject the whole change. Test two tabs, restart and allowance changes. |
| S4 | Find the right purchase. Enrich the current finder with dated, newest-first matches, order total and destination. | C4 | 3 | Medium. Distinguish two gifts, repeat purchases, missing fields and order totals on multiple lines. |
| S5 | Add a blank row by click or keyboard. Replace the separate form with inline suggestions and save the exact selection. | S1, S2, S4 | 5 | Medium. Preserve focus and cancel cleanly. A late search result cannot replace a new selection. |
| S6 | Enter missed past dates on the sheet. Continue from an explicit earlier day while preserving recorded history. | S3, S5 | 3 | Medium. Reject conflicting history. Keep previous weeks unavailable for Plan. |
| S7 | Add a one-time Healthy Meals purchase as one service day. Preserve the underlying purchased lines. | S3, S5 | 5 | Medium. Group only within one order, recipient and delivery. Keep different recipients and dates separate. |
| S8 | Check the saved week in place. Show included deliveries, overlaps, exclusions and missing facts beside affected rows. | S6, S7 | 3 | Medium. Verify the sheet against saved demand after reload and cross-tab edits. Leave Plan untouched. |

- **16 points, S1–S3** — continue an existing purchase and fill the week from one number.
- **24 points, S1–S5** — add and schedule a purchase without leaving the grid.
- **35 points, S1–S8** — cover catch-up, one-time purchases and final review.

### One owner for each schedule fact

- **Orders** retain the purchase. Reuse name aliases, destination decisions and exact Order Line IDs.
  Project order total and currency from the matched archived response during intake and upgrade.
  Avoid re-parsing raw pages on each keystroke. Unknown amounts stay unknown.
- **Schedule Line** owns recipient, first visible date, optional allowance override, starting progress and explicit closure.
  Create it on selection even when no dated cell exists. Cancelled searches leave no record.
  Carry rows by querying continuing lines alongside dated entries.
  The [schedule reader](../apps/backend/src/sqlite/schedule-reads.ts) returns dated entries and continuing candidates.
  Keep recorded entries visible even after closure. Never backfill names into weeks before the line began.
- **Schedule Day** owns the calendar entry. Distinguish explicit entries, skips and generated entries.
  Preserve C3 and C4 entries as explicit during upgrade. Keep a blank distinct from a skip.
  Rebuild the affected generated dates under one expected revision and one SQLite transaction.
  Explicit edits become fixed points. A conflict leaves the saved schedule untouched.
- **Core** owns progress, dates and eligibility through the existing schedule use cases.
  Use one effective allowance for the editor, calendar and [Dated Demand](../packages/core/src/service-scheduling.ts).
  A verified suggestion can be overridden for planning. A payment remains ineligible.
  Derive the review from the same decisions that include or exclude each entry.
- **Backend** adapts existing search and schedule Ports, the kitchen clock and the write queue.
  Keep the week query independent of the current finder page.
  Link grouped Healthy Meals lines to one scheduling decision without merging Orders.
- **Frontend** owns active date, keyboard focus, pending edits and stale-response handling.
  Reuse the shared editable cells. Retire the old entry form when S5 ships.
  No new page, planner endpoint or acceptance state belongs in Epic S.

### Progress before acceptance exists

A planning allowance is the number of days the kitchen intends to schedule for this purchase.
Use an explicit override first, otherwise use the verified suggestion.
Use the existing 1–40 range for positive allowances.
An unknown length permits individual entries without autofill.

**Currently on** edits a dated cell. **Remaining** uses confirmed prior progress.
For an existing customer, let the operator record the last established ordinal or a starting balance.
For a fresh purchase, start at zero used days only when the kitchen confirms a fresh start.
If progress is unknown, use entered remaining days and a known allowance to establish prior progress.
If progress is established, editing remaining changes the planning allowance.
Reject an allowance below established progress and explain the conflict.
Keep missing information visible instead of guessing.
Never persist an independently editable remaining counter.

The C4 example has five entries ending on Day 27.
With a confirmed starting point through Day 27 and an allowance of 30, show three remaining.
Filling 28–30 covers the schedule but leaves the balance unchanged.
Do not infer earlier service dates or completion from autofill, navigation or midnight.
Stop carry-forward only on explicit closure or confirmed exhaustion of a known allowance.
A fully scheduled row stays visible without generating additional dates.
Later menu acceptance can contribute to the same calculation without counting existing progress twice.

## Schedule interaction details

### Select once, carry forward

- Put **Add new customer** at the bottom under **Customer name**.
  Focus the empty name cell immediately.
  Accept arrow keys and Enter for selection, Escape to abandon and Tab to advance.
- Search every known order name.
  Show recipient, product, purchase date in YYYY-MM-DD, Order total with currency and delivery address.
  Sort newest first with a stable order and line tie-breaker.
  Keep undated purchases selectable and label missing facts.
  Resolve namesakes, gifts and reorders by exact purchase and recipient.
- Show the verified purchase suggestion beside the editable planning allowance.
  Keep payment-only lines ineligible.
  Never infer service days from an unverified quantity.
  A manual change saves on the Schedule Line and survives store sync.
- A selected row can exist with no delivery date entered.
  Display open rows in later weeks, even across an empty week.
  Navigating weeks writes nothing and creates no demand.
  Always display entries already recorded in the visible range.
- Apply the [carry-forward conditions](#progress-before-acceptance-exists) to each purchase separately.
  Allow reopening. Keep an unknown allowance visible.
  A tentative final day stops autofill only.
  A new purchase starts its own row.
- Show a one-time **Healthy Meals** purchase as one day.
  Keep all included lines for the same recipient and delivery together.
  Preserve different recipients and different delivery dates separately.
  A blank row still needs a date.

### Enter one number

Default the active date to today in the current week and Monday in a future week.
Show the date on screen.
Selecting a cell targets that exact date.
On Sunday require an open date.
Treat the shared Monday as one date across both views.

**Currently on** edits the Meal Plan Day for that date.
Selecting a purchase or changing its allowance alone cannot start an empty schedule.
Display established starting progress separately from the selected cell.
With a known allowance, fill subsequent open dates through the limit, across weeks.
Skip Sundays and explicit skips.
Preserve earlier dates, recorded history and deliberate later edits.
If the sequence conflicts with one of them, explain the conflict before writing.
With an unknown allowance, save only the entered day.
Clearing a proposed delivery postpones it as in C3.
Recompute only dependent proposals when the allowance changes.
Save the entire edit under one revision.

S6 allows a direct entry in a blank past cell, including in an earlier week.
Preview any subsequent dates it would fill before saving the catch-up.
Protect existing history and explicit skips. Flag conflicts without overwriting them.
Past entries never join future demand or establish accepted menus.
Changing weeks or passing midnight cannot turn auto-filled dates into confirmed progress.

## First release walkthrough

After the corresponding slices ship, run `npm run demo:kitchen` from the repository root.
Open the printed address and choose Weekly Schedule for April 6–13, 2026.

1. From the bottom row, search for Indigo Moss and select Order 403, PLAN-DAILY, for Nova Fern.
   Verify seven suggested days, blank dates and keyboard focus in the row.
2. Enter Day 5 on Friday April 10. Expect 6 Saturday, Sunday blank and 7 Monday.
3. Clear Saturday. Verify 6 Monday and 7 Tuesday in the next week.
   Reload and verify both Monday cells still refer to one entry.
4. Navigate through an empty week. Choose **End scheduling** and verify earlier dates remain.
5. Add a multi-line Healthy Meals example and verify one scheduled day for one recipient and delivery.
   Inspect a conflicting entry and its exclusion reason. Resolve it and wait for the save.
6. Verify the saved dated demand and stop with **Plan** available. Do not generate a menu.

Run `npm run dev` and open `http://127.0.0.1:8001/#week` for the normal local application.
For the C4 trial, use a disposable local copy for edits.
Verify seven continuing rows without newly scheduled deliveries.
Use the Day 27 example above. Preserve the 33 original entries and all historical blanks unless explicitly edited.
Run the [Check Plan](CHECK_PLAN.md) for each slice.
Update C3's read-only assertions only when S6 adds the explicit catch-up behavior.

## Deferred menu design

The kitchen is distilling the minimum menu rules.
The following examples inform that later discussion.
They do not authorize a rule, configuration control or policy editor in the schedule release.

## What the kitchen examples teach us

The source is the shared conversation *Simplify Week 1 Menu Rules*.
It contains suggested menus, later corrections and a week the kitchen identified as actual.
Treat the examples as culinary decisions.
A generated suggestion alone does not establish kitchen policy.

| Observation | Consequence for Lodya |
| --- | --- |
| The kitchen planned for Weeks 2 and 4 together. | Evaluate eligibility per recipient and date. A shared menu can span nonconsecutive weeks. |
| The later menus serve one rice twice each day. | Keep both placements. Count one distinct rice recipe and sum the two portion requirements separately. |
| The actual week repeats a drink on consecutive days. | A universal ban on repeats would reject a real menu. |
| Requests change which dishes must differ from earlier rotations. | Ask which repeats matter and over what period before choosing controls. |
| The actual week differs from the preceding draft in 31 of 66 positions, including every soup position. | Use the accepted version for future comparisons. A moved soup still counts as a repeat by identity. |
| A Week 1 restriction can conflict with a dish on the general menu. | Check each recipient before sharing. A historical choice never grants permission to serve it again. |
| Earlier suggestions invented dishes when choices ran out. | Use known Recipe Keys. Show the affected slot and cause when no choice qualifies. |

### Working rule inventory

| Scope | Starting interpretation | Evidence to require |
| --- | --- | --- |
| Full day | Congee and egg, rice, protein and vegetables at each main meal, soup, snack and drink. | Use only for a confirmed full-day package. Preserve other purchases for review. |
| Week 1 | Exclude longan, celery, broccoli, cauliflower, wings, pig's feet, beef stew and glazed pork ribs. Steamed ribs remain eligible. | Use the revised list. Classify the preparation as well as the ingredient. |
| Postpartum Days 1–3 | Exclude silkie chicken soup. From Day 4 reassess the other rules. | Use the postpartum date, independently of delivery count. |
| Week 1 preferences | Favor lean proteins, light preparations, tender greens and a higher millet proportion. | Rank eligible choices. A recipe name alone cannot establish an ingredient ratio. |
| Later weeks | Expand eligible choices only from reviewed examples and kitchen decisions. | Treat the suggested Weeks 2–4 lists as candidates. Leave policy beyond Week 4 unresolved. |
| Same day | Use matching rice at lunch and dinner. Share compatible recipes across customers. | A preparation change requiring a separate batch counts separately. |
| Variety | Protein, soup and rice have varied across requests. Confirm whether they need distinct policies. | Keep repeats within this draft separate from repeats across accepted menus. Confirm each hard exclusion and its window. |

For each rule keep one passing example, one counterexample, its source and the decision it changes.
A customer restriction always applies before sharing or variety.
Unknown classifications cannot establish compliance with a hard rule.

## Where decisions live

| Owner | Facts or decisions |
| --- | --- |
| Order and Order Line | Purchase identity, names, product, date, quantity, price evidence and destination. The payment record stays intact. |
| Schedule Line | Selected recipient and purchase, first visible date, optional planning allowance and explicit closure. One timeline spans weeks. |
| Schedule Day | Calendar date, Meal Plan Day or skip. Derive acceptance from the plan covering this entry. Preserve manual entries during autofill. |
| Customer | Restrictions and confirmed postpartum reference date. An equivalent dated postpartum day can supply this reference. |
| Recipe Catalog and kitchen policy | Recipe identity, classifications, package slots, hard rules and preferences. |
| Dated menu | The plan owns acceptance for its exact dated placements. Keep the accepted version when a replacement is proposed. |
| Derived views | Visible rows, current ordinal, remaining balance, eligible demand, explanations and accepted portion totals. |

Keep the current application boundaries.
The browser keeps focus, active date and unsaved text.
Backend supplies the kitchen clock, bounded purchase search, SQLite transactions and revision checks.
Core decides calendar effects, eligibility, selections and explanations from explicit inputs.
Use one planner entry point and named rules before considering a separate language for rules.
Keep eligibility independent of the choice algorithm.
Test the first algorithm on small cases with a known minimum and a stable tie-break.
For example, one customer accepts A or B and another accepts B or C.
Selecting B for both makes one preparation.
Excluding B for the second customer forces two.

## Future acceptance and progress

Once acceptance exists, **Remaining** shows how many days still need an accepted plan.
Count each distinct Meal Plan Day once per Schedule Line, regardless of placement count.
Include confirmed starting progress when the kitchen starts partway through a purchase.
With 27 of 30 days accounted for, drafting Days 28–30 leaves three remaining.
Accepting that plan leaves zero immediately, even when those dates fall next week.
The accepted dates stay visible on the sheet.
If the operator edits remaining days, derive the allowance from recorded progress plus those days.
Keep unknown progress explicit.

### Plan and accept

- **Plan** generates a draft (hypothetical).
  The kitchen can regenerate it without affecting actuals, remaining days or production.
- **Accept plan** makes the displayed version actual in one transaction.
  Use that version for future planning and production.
  Repeating acceptance of the same version has no additional effect.

The calendar never changes a plan's status.
An actual records a kitchen decision, including a decision for a future date.
Proof of delivery belongs to the separate delivery application.
Lodya needs no delivery confirmation step or integration for this workflow.

Preserve C4 progress and gaps without inventing menus.
Allow catch-up entries to establish prior progress without generating meals for past dates.

## The smallest useful planner

Use one confirmed full-day package and a reviewed subset of the catalog.
Seed the policy and recipe classifications for the trial.
The operator needs only Orders and the Weekly Schedule for covered cases.
Request a missing fact inline only when it affects the result.
For example, a delivery ordinal alone cannot establish a postpartum restriction.

1. Reload the active week and accepted context after pending edits finish.
   Assign each date once. Keep accepted placements fixed.
2. Expand dated demand into required placements.
   A full day contains eleven placements per recipient.
3. Filter recipes by slot, package, recipient and date.
   Retain reasons for exclusions and unresolved facts.
4. Select recipes jointly across recipients.
   Minimize distinct preparations per service date among feasible assignments.
   Apply soft preferences and stable tie-breaking.
   Evaluate rotation rules across the week, including earlier proposed days.
5. Show the draft in Customer Menus with shared choices, substitutions and unresolved slots.
   Keep blocked customers visible.
   Changes to inputs invalidate the draft, including late responses from earlier requests.
6. On **Accept plan**, revalidate the displayed version and its inputs.
   Record the exact placements and schedule revisions together.
   Count only accepted placements in Production List once portions are defined.

A weekly draft can influence later choices inside that draft.
Discarding the draft removes that influence.
Use accepted placements on their service dates, even when the kitchen accepts a week in advance.
An unmatched historical dish limits repeat checks.
Report the gap instead of claiming complete variety.

## Kitchen walkthroughs

Each slice includes a browser walkthrough and restart check against disposable SQLite.
Use the [offline demo](../README.md#offline-kitchen-demo) for repeatable trials.
Use [local startup](../README.md#commands) for the kitchen database.
The following stories are planned.

| Sequence | User story | Observable proof |
| --- | --- | --- |
| 1. Carry customers | I can continue an unfinished purchase without searching again. | Advance two weeks. Open customers remain with blank cells. No new delivery exists. End scheduling for one and verify history remains. |
| 2. Add in place | I can select an exact purchase from the bottom row. | Type an alternate name, choose a gift recipient with Enter and reload. Verify the date, total and destination distinguished the order. |
| 3. Enter progress | I can change an allowance and enter one number. | Set 30 days. Enter 28 on Friday. See 29 Saturday, Sunday blank and 30 Monday. Clear Saturday and see 29 Monday and 30 Tuesday. Orders stays unchanged. |
| 4. Record progress | I can confirm past progress without reconstructing missing meals. | Record progress through Day 27 of 30. Draft the next three days. Check three remaining. Advance the clock. No proposal becomes accepted on its own. |
| 5. Plan a full day | I can click Plan for two recipients and review complete menus. | See 22 placements, one shared rice recipe at four positions and a justified substitution. Accept the draft, reload and verify each balance changed once. |
| 6. Plan the week | I can vary dishes across service days. | Apply the confirmed repeat policy to accepted history and earlier choices in this draft. |
| 7. Revise a menu | I can change a draft and retain what I approved. | Replace a dish, accept, restart and replan. Only the replacement influences accepted history. |
| 8. Prepare quantities | I can see the quantities to cook. | Two accepted placements requiring two and three portions yield five portions of one preparation. |

## Implementation backlog

**Deferred Epic D · Generate and accept a menu**

Do not start D1 during Epic S.
S8 moves the schedule review into the sheet.
S1 and S2 take over the former D5 roster and progress work.
D5 now covers only integration with accepted plans.
The estimates below are historical planning context. Re-estimate after the minimum rules are confirmed.
Exclude all D work from the 35 points above.

| ID | Kitchen outcome and subtasks | Depends on | Points | Complexity and proof |
| --- | --- | --- | ---: | --- |
| [D1](2026-12-23-planning-demand.md) | Open Customer Menus from Plan using the same decisions as S8. | S8 | TBD | Reuse the in-sheet review. Keep the post-click request separate. |
| D2 | See which meals can be planned. Map one package to slots, load reviewed recipe classifications and show missing inputs per recipient. | D1 | 5 | Medium. Distinguish package coverage from duration. Verify one included recipe, one exclusion and one unclassified recipe. |
| D3 | Generate a complete hypothetical. Select jointly, explain substitutions and show dated menus with a shared preparation count. | D2 | 8 | High. Check the minimum against exhaustive results on small cases. Two recipients get 22 placements and four rice placements share one preparation. |
| D4 | Accept the exact plan on screen. Recheck inputs, protect schedule edits, commit once and reopen actuals in Customer Menus. | D3 | 8 | High. A stale tab, duplicate click, shifted skip or failed final insert cannot change the accepted result. |
| D5 | Account for accepted days in the existing progress calculation. | D4, S2 | TBD | Combine confirmed progress and accepted days once, including the shared Monday. |

### What changes at each boundary

```text
Weekly Schedule -> Customer Menus -> Core contracts -> HTTP adapter
                                                           |
                                                   Core use cases
                                               /           |         \
                                      Dated Demand    Menu rules    Acceptance
                                           |                           |
                                    Read ports                  Commit port
                                           \                           /
                                             SQLite and local policy
```

- **Core** owns schedule eligibility, package expansion, recipe decisions and the transition to actual.
  A pure decision takes explicit facts and returns either complete placements or named blockers.
  The use cases coordinate reads, invoke that decision and commit accepted results.
  Use the same decision for generation and acceptance.
- **Backend** composes the existing schedule and recipe readers with reviewed policy and accepted plans.
  Load the kitchen date once per operation.
  Use the [write queue](../apps/backend/src/write-queue.ts) for acceptance and competing edits.
  Keep HTTP parsing in Core contracts and storage mechanics in SQLite adapters.
- **Frontend** keeps the selected week, draft and pending action in the Customer Menus workflow.
  The [composition root](../apps/frontend/src/app/main.ts) wires navigation and refresh.
  Move the inline planner call and result text out of that root.
  Keep the form controls in Weekly Schedule and reuse the existing workflow registry.

Use a query for generation, a command for acceptance and a dated read for actuals.
A draft is disposable. Reloading discards it.
The query takes the selected range and loads authoritative facts on the backend.
The browser cannot supply its own list of customers or approved recipes.
Retire the browser call to the [stub](../packages/core/src/menu-planning.ts) with its replacement.
Extend the [boundary checks](../tools/architecture/src/workspace-policy.mjs) for each new Core route.
Add no separate rules service, event store or delivery subsystem.

### D2–D3 · Trial policy and selection

- Use one reviewed package mapping and recipe classifications keyed by Recipe Key.
  Keep purchased-day rules in [purchased-days](../packages/core/src/purchased-days.ts).
  A suggested duration cannot determine the package's slots.
  Use one validated policy source through a Backend adapter.
  Keep the real kitchen's mapping private.
  Seed the [disposable demo](../tools/product/demo/kitchen.mjs) with fictional recipes and a corresponding policy.
- Classify recipes by slot, preparation and the reviewed restrictions needed by the trial.
  Supply confirmed postpartum references and customer restrictions through the same trial input adapter.
  Link those facts by stable Customer ID and expose only the decision and missing facts to the browser.
  Keep the adapter replaceable by a future Customer editor without dual reads.
  Do not infer them from Order dates, names or delivery ordinals.
  Demonstrate an eligible shared choice, a forced substitution and an impossible slot.
  A missing classification cannot grant permission.
  Explain missing inputs at the recipient and slot.
- Plan all eligible service dates in the displayed range, including the shared Monday once.
  Group decisions by service date for the first trial.
  Bind matching lunch and dinner rice before comparing choices.
  Minimize distinct preparations across the whole date, then rank preferences and break ties by stable keys.
  For the initial catalog, try the most constrained placement first.
  Explore reuse before opening another preparation.
  Prune choices that cannot improve the best complete result under the full ranking.
  Test the greedy counterexample under [Where decisions live](#where-decisions-live).
  Verify via a tiny exhaustive test oracle and measure a representative week before choosing a more complex solver.
  If the search stops early, report that outcome and withhold acceptance.
- Return existing actuals as fixed choices.
  Add compatible new customers without reassigning an accepted menu.
  Mark unresolved demand explicitly.
  Offer **Accept plan** only for a complete draft with at least one new scheduled day.
  Never turn an overlap into a smaller, apparently complete menu.

### D4 · One decision, one write

The unit of acceptance is the complete displayed draft.
One accepted plan owns the receipt, its scheduled days and their placements.
Each scheduled day groups all slots for one recipient and date.
No boolean on the Order or Schedule Day can independently mark a plan actual.
Adjacent week views reference the same dated entries on their shared Monday.
The first release accepts the generated version as shown.
Changing individual dishes or replacing accepted menus is separate work.

1. Return an opaque review token with a complete draft.
   Bind it to the range, participating schedules, package decisions, customer constraints, recipe facts,
   applicable rules, relevant actuals and ordered placements.
   Cover new or removed demand as well as changes to existing entries.
2. Send the range and token on **Accept plan**.
   Disable the button until completion.
   For an already committed token, return the original receipt before checking current eligibility.
3. Rebuild the decision from current facts and compare the reviewed version.
   Reject a changed version with an instruction to regenerate.
   Recheck the basis under the write transaction to close the gap between review and commit.
   Keep expensive selection outside the database write lock.
4. Use one transactional Port operation to save the acceptance and all its dated entries and placements.
   Enforce one receipt per token, one acceptance per customer and service date,
   one use of each Meal Plan Day per Schedule Line and one Recipe per required slot.
   Preserve the Recipe Key and the reviewed display name for historical reads.
   Roll back the entire command on conflict.
5. Refresh Customer Menus and Weekly Schedule from committed facts.
   Broadcast the change through the existing refresh mechanism.
   If a response is lost, retrying the same acceptance returns the same actual.
   A late generation response can never replace a newer selection or an actual.

Use an additive migration.
Keep the accepted menu linked to the stable Schedule Line.
Store date, recipient and Meal Plan Day as accepted facts.
A later edit on an unrelated day can change the line revision without changing the accepted entry.
The [schedule writer](../apps/backend/src/sqlite/service-schedules.ts) replaces a suffix of dates on each edit.
Compare the entire proposed suffix against accepted entries before saving.
Reject any shift that would change an accepted date, day or recipient, including through an earlier skip.
Protect this check and the write together.
Never cascade from replaced calendar cells into accepted history.

Only the accepted menu establishes actual placements.
Derive schedule indicators, repetition history and later production totals from those placements.
Leave Workbook assignments and historical soup records outside the operational read path.
Preserve existing data and immutable migrations.
Run upgrades from each retained schema and verify restart, rollback and foreign keys.

### D5 · Apply accepted plans to schedule progress

Count distinct accepted Meal Plan Days for each Schedule Line.
Combine those ordinals with [existing progress](#progress-before-acceptance-exists) by set union.
Use the existing Schedule Line controls and carry-forward calculation.
Rows stay visible on dates with actuals even after their allowance runs out.
Skipping, reloading, changing weeks or crossing midnight cannot consume a day.

### Release evidence and limits

Run the [Check Plan](CHECK_PLAN.md) for every leaf.
Update the stub assertions in the same leaf that replaces each behavior.
Retain the checks for retired routes, private record isolation and absence of sample plans.
Run browser races against held real responses and disposable SQLite.
Include a two-tab conflict, a lost acceptance response, a late write failure and a restart.
Compare a disposable private copy before and after the trial.
Keep production customer and recipe details out of fixtures.

For UAT, run `npm run demo:kitchen` from the repository root and open the printed address.
Use the following steps after D4 ships.

1. Open Weekly Schedule. Add two demo recipients on the same date using the reviewed package.
2. Select **Plan**. Verify complete menus, shared rice and a reason for the forced substitution.
3. Regenerate and reload. Verify the draft contributed no actuals.
4. Generate again. Change a participating date in another tab. Verify the old draft cannot be accepted.
5. Generate from the corrected schedule, click **Accept plan** and reload.
   Verify the exact accepted recipes appear once.
6. After D5, inspect remaining days and both views of Monday.
   Confirm that the same accepted Monday consumes one day.

For a local kitchen trial, run `npm run dev` and open `http://127.0.0.1:8001/#week`.
Use a disposable database for destructive test scenarios.
The real trial requires a reviewed package, enough classified recipes and any required customer facts.
The estimates cover the mechanism and a representative trial, excluding full catalog reconciliation.
Later work includes richer weekly variety, manual substitutions, corrections to actuals and production quantities.
