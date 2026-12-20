# Check a Weekly Postpartum Menu

Status: Draft for Kitchen User review.
This document does not activate an implementation TDD.

## 1. Context & Problem

[Workbook Parity](2026-08-13-modernization.md#workbook-parity-plan) is complete.
The Kitchen User can edit Recipes and assign dishes to individual Customers.
Lodya does not check a shared weekly menu before the Kitchen User assigns its dishes.
The Kitchen User currently compares a proposed menu with menus the kitchen actually served.
The Kitchen User sets different repetition rules for different rotations.
A menu draft from a prior conversation does not establish what the kitchen served.

Terms:

| Term | Meaning |
| --- | --- |
| Weekly Menu | A six-day proposal for Monday through Saturday, separate from Customer Menu Assignments. |
| Served Menu | A prior six-day menu that the Kitchen User confirms the kitchen actually served. |
| Menu Slot | One named position in a Weekly Menu or Served Menu. |

Primary flow:

1. The Kitchen User opens the weekly menu checker.
2. The Kitchen User pastes a Weekly Menu and selects the prior Served Menus to compare.
3. The Kitchen User selects which categories to check for repeats against those menus.
4. Lodya marks mismatched rice, repeated dishes, and cells it cannot match to a Recipe.
5. The Kitchen User corrects the Weekly Menu and checks it again.
6. The Kitchen User continues to assign accepted dishes through the existing Menu Assignments workflow.

## 2. Goals

- Check a six-day menu before it affects a Customer Menu or Production List.
- Show the two cells involved in each rice mismatch or repeated dish.
- Make the result distinguish a clean comparison from a comparison that lacks history.
- Preserve the current Recipe Catalog and Menu Assignments workflows.

## 3. Requirements

### Frontend

- F-01: The Frontend accepts a tab-separated grid with a header and eleven Menu Slot rows.
- F-02: The Frontend accepts additional grids only when the Kitchen User marks each as a Served Menu.
- F-03: The Frontend gives each Served Menu an operator-entered label for diagnostics.
- F-04: The Frontend defaults history checks to lunch and dinner proteins together, and to soups.
- F-05: The Kitchen User can turn either history check off for this comparison.
- F-06: The Frontend shows each issue next to its Menu Slot and Planning Day.
- F-07: A repeat issue includes the conflicting day, slot, and menu label.
- F-08: The Frontend retains editable input and the latest result in the open page.

### Core

- C-01: Core verifies the six distinct Planning Days and all eleven distinct Menu Slots.
- C-02: Core requires a nonempty dish in every cell of a submitted grid.
- C-03: Core reports a mismatch if lunch and dinner rice differ on the same Planning Day.
- C-04: Core checks both protein slots as one group for repeats within the Weekly Menu.
- C-05: Core checks all soups as one group for repeats within the Weekly Menu.
- C-06: Core applies each enabled history check only against the submitted Served Menus.
- C-07: Core resolves each dish to a Recipe using the Recipe match policy below.
- C-08: Core reports unmatched or ambiguous names without inventing a Recipe.
- C-09: Core leaves Recipes, Menu Assignments, Customer Menus, and Production Lists unchanged.

### Backend

- B-01: The Backend reads Recipes from the existing local SQLite store.
- B-02: The Backend validates the request and calls the Core check without persisting either grid.

## 4. Proposed Architecture

```text
Kitchen User
     |
     v
Frontend -- local HTTP --> Backend -- read --> SQLite
    |                        |
    +------ uses Core -------+
                 |
          Check Weekly Menu
```

Core owns the check and the shared request and result contracts.
The Backend provides existing Recipes to Core.
The Frontend maps the pasted grid to the Core contract and renders Core issues.
The Frontend makes no recipe match or menu policy decisions.

## 5. Key Interactions

```text
Kitchen User      Frontend         Backend            Core              SQLite
     |               |                |                 |                   |
     | paste/check   |                |                 |                   |
     |-------------->| check request  |                 |                   |
     |               |--------------->| read Recipes    |                   |
     |               |                |------------------------------------>|
     |               |                |<------------------------------------|
     |               |                | request/Recipes |                   |
     |               |                |---------------->|                   |
     |               |                |<----------------| issues            |
     | view issues   |<---------------|                 |                   |
     |<--------------|                |                 |                   |
```

## 6. Data Model

The existing Recipe and Recipe Key remain the catalog records.
The Weekly Menu and Served Menus are inputs to one check.
The Frontend holds them until the Kitchen User leaves or reloads the page.
This slice adds no SQLite records and does not infer history from current Customer Menu Assignments.

## 7. APIs / Interfaces

The Frontend calls one Core-owned local HTTP contract through the existing network boundary.
The request contains one Weekly Menu, zero or more labeled Served Menus, and two history selections.
A result identifies the issues, which categories it checked, and how many Served Menus it compared.
If a grid has invalid structure, the result identifies its malformed or missing rows or cells.
The checker returns the same issues in Planning Day and Menu Slot order for the same input and Recipes.

## 8. Behavior & Domain Rules

The header uses the existing English Planning Day labels Monday through Saturday.
The first cell of each row identifies the Menu Slot.

| Menu Slot | Role in this check |
| --- | --- |
| Breakfast congee | Recipe match only |
| Breakfast egg | Recipe match only |
| Lunch rice | Same-day rice check |
| Lunch protein | Protein repeat check |
| Lunch vegetables | Recipe match only |
| Dinner rice | Same-day rice check |
| Dinner protein | Protein repeat check |
| Dinner vegetables | Recipe match only |
| Soup | Soup repeat check |
| Snack | Recipe match only |
| Drink | Recipe match only |

Core trims outer whitespace before it resolves dish text.
One exact Chinese Recipe name match resolves a dish to its Recipe Key.
Core reports zero matches as unmatched and multiple matches as ambiguous.
Core compares resolved cells by Recipe Key.
Core compares unresolved cells by exact trimmed dish text and marks the check as limited.
Core does not infer that two dishes are the same just because they share a main ingredient.
Rice can repeat across days and weeks.
Vegetables, breakfast dishes, snacks, and drinks can repeat across days and weeks.
Core excludes the corresponding history check when the Kitchen User turns it off.
If the Kitchen User supplies no Served Menus, the Frontend says that it did not check earlier weeks.
A result with unmatched or ambiguous names distinguishes exact-text checks from confirmed Recipe matches.

## 9. Acceptance Criteria

- AC-F-01/C-01/C-02: A synthetic six-day grid checks through the rendered Frontend and local HTTP.
- AC-F-01/C-01/C-02: Missing cells, duplicate rows, and extra days produce targeted diagnostics.
- AC-C-03/F-06: Different lunch and dinner rice on one day identifies both cells.
- AC-C-03: The same rice recurring on two days produces no issue.
- AC-C-04/F-07: Monday lunch and Friday dinner with the same Recipe produce a repeat issue.
- AC-C-05/F-07: Two proposed soups with the same Recipe produce a repeat issue.
- AC-F-02/F-03/F-04/C-06: A matching lunch protein in a labeled Served Menu identifies the prior cell.
- AC-F-05/C-06: Turning off soup history removes the prior-menu conflict and keeps same-menu duplicates.
- AC-C-06: A repeated prior vegetable, snack, or drink produces no repeat issue.
- AC-C-06: An empty history reports that it did not check earlier weeks.
- AC-C-07/C-08: Unknown and ambiguous dish names show warnings and never acquire a guessed Recipe Key.
- AC-C-08: Exact unresolved duplicates still appear and the result marks its limited coverage.
- AC-F-08: Editing and checking again preserves the grid and replaces its prior result.
- AC-C-09/B-02: The production path preserves SQLite Recipes, Customer Menus, and Production Lists.
- AC-01: Repository checks use synthetic fixtures and make no model or external service calls.

## 10. Reference Implementations

- [Recipe match terms](agent/domain.md#workbook-record-rules): use the existing exact Chinese-name rule.
- [Use case boundaries](agent/use-cases.md): keep menu checks in Core.
- [First-Party Network Contracts](agent/network-contracts.md): share the boundary contract.
- [Table workflows](agent/tables.md): make rows, columns, and diagnostics readable with native controls.
- [Check Plan](CHECK_PLAN.md): verify this slice through the production runtime and rendered Frontend.

## 11. Constraints and Halt Conditions

The Kitchen User must accept this leaf before implementation starts.
The checker gives policy feedback on a proposed menu.
It does not generate dishes or certify suitability for any postpartum stage.
A separate leaf will define which kitchen rules apply to each Meal Plan Day.
That leaf must distinguish restrictions from preferences and allow exact day ranges.
Original examples of this distinction include a Week 1 ingredient exclusion and a soup excluded on days 1–3.
The Kitchen User must confirm stage rules before Lodya treats them as requirements.
A later generation leaf can use the same Core checker and a deterministic chooser over known Recipes.
A separate leaf must define how to save Served Menu history or apply a Weekly Menu to Customer Menu Assignments.
Keep actual menus, workbooks, customer information, and source conversation exports out of Git fixtures.
