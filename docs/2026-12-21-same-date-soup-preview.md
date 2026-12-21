# Same-Date Soup Preview

## Context & Problem

Service Scheduling previews soup for one recipient with explicit Menu Week evidence.
Two recipients can share a Service Date while requiring different Menu Weeks.
The Kitchen User needs to see whether one approved Recipe can serve both.

1. Open Soup menu preview in Service Scheduling.
2. Enter the Service Date and first recipient's Order Line, Menu Week evidence, and soup portions.
3. Open Preview two recipients and enter those facts for the second recipient.
4. Select the approved soup Recipes for Week 1 and Week 2.
5. Preview both placements and review the portion totals or missing facts.

## Goals

- The Kitchen User can see one shared Recipe and its combined portions.
- The Kitchen User can see separate Recipes and portions when approvals require separation.
- The Kitchen User can see which placement has missing approvals or portions.

## Requirements

- UI-01. The Frontend captures both sets of recipient facts and one date on the existing preview form.
- UI-02. The Frontend shows two placement rows for a resolved pair.
- UI-03. Editing any input or changing the number of recipients immediately clears the draft, totals and status.
  A response for earlier inputs cannot restore them or replace a newer preview.
- CORE-01. Core resolves both Order Lines in one read of Dated Demand for the Service Date.
- CORE-02. Core applies the existing Menu Week and soup portion rules to each recipient.
- CORE-03. Core requires two distinct recipients and different confirmed Menu Weeks.
- CORE-04. Core chooses a jointly approved Recipe when one exists.
- CORE-05. Core reports a diagnostic for each resolved placement with missing facts.
- CORE-06. Core returns portion totals only when both placements have Recipes.

## Proposed Architecture

```text
Kitchen User -> Built Frontend -> Local Runtime
                                      |
                          Core soup preview
                                      |
                Dated Demand + Recipe Catalog Ports
                                      |
                               Local SQLite
```

The existing Core contract accepts either one recipient or a pair.
The Backend supplies the existing read Ports.
The Frontend displays placement rows and portion totals returned by Core.

## Key Interactions

```text
Kitchen User    Frontend         Backend         Core
     | Preview     |                |              |
     |-----------> | date and facts |              |
     |             |--------------> | query        |
     |             |                |------------> |
     |             |                | demand once  |
     |             |                | recipe match |
     |             | two placements |<------------ |
     |<------------|<-------------- |              |
```

## Data Model

The preview reads Order Lines, Customers, Service Schedules, and Recipes.
Each pair request carries two sets of explicit facts and shared week approval lists.
The preview adds zero SQLite records.

## APIs / Interfaces

Both request forms use the existing soup preview endpoint.
The pair response includes each recipient's draft and the combined or separate portion totals.
A request with a duplicate selection, missing delivery, or same confirmed Menu Week returns a reason.

## Behavior & Domain Rules

- BR-01. Recipe Catalog source row order breaks ties among eligible Recipes.
- BR-02. A shared Recipe requires the same Recipe identity in both approval lists.
- BR-03. Without a shared Recipe, each placement uses its own week's first eligible Recipe.
- BR-04. For a shared Recipe, the portion total is the sum of the two confirmed counts.
- BR-05. For separate Recipes, each portion total equals its recipient's confirmed count.
- BR-06. An incomplete pair can show a valid placement beside the diagnostic.
- BR-07. An incomplete pair has no portion totals.

## Acceptance Criteria

- S2 proves both deliveries and a single-recipient draft through manual import, SQLite, and the built app.
- S2 verifies a shared Recipe shows one portion total of five for portions two and three.
- S2 removes the shared Recipe from one week and verifies both separate placements and totals.
- S2 verifies the Week-1-only Recipe stays outside the Week 2 placement.
- S2 verifies empty Week 2 approvals and missing portions produce visible diagnostics.
- S2 verifies the Menu Assignments count stays at zero.
- The browser checks UI-03 with approval and portion edits and a delayed response.
- A1, A2, and W2 pass using their previously verified test files.

## Reference Implementations

- [Single-recipient preview](2026-12-21-week-two-menu-preview.md) owns the accepted date evidence and portion rules.
- [Dated Demand](../packages/core/src/service-scheduling.ts) owns service dates and Meal Plan Day.

## Constraints and Halt Conditions

The leaf supports one date, one placement per recipient, and two explicitly classified Menu Weeks.
The Kitchen User supplies preview approvals and portions.
Real package coverage and further Menu Week boundaries require separate evidence.
