# Soup Preview Freshness

## Context & Problem

A soup preview uses Dated Demand from the Local Runtime.
A schedule change in another tab can make the displayed portion total obsolete.
The Kitchen User needs a visible prompt to refresh the preview.

1. Open a soup preview in one tab.
2. Save a Service Schedule change in another tab of the same Local Runtime.
3. Review the cleared draft and the prompt in the first tab.
4. Run Preview soup menu again to see current Dated Demand.

## Goals

- An open tab clears a displayed or pending soup preview when it receives notice of a changed schedule.
- A late response for the previous schedule cannot restore the cleared draft.
- The Kitchen User keeps their preview inputs and can request a fresh result.

## Requirements

- UI-01. The schedule editor keeps its immediate local invalidation after an accepted save.
- UI-02. The Frontend sends a notice to same-origin tabs after a save advances the schedule revision.
- UI-03. The receiving tab clears the draft and totals and shows a refresh prompt.
- UI-04. The receiving tab preserves the preview form and enables Preview soup menu.
- UI-05. An unsaved edit or an identical save against the current revision in another tab preserves the preview.
- UI-06. The Frontend discards responses from preview requests invalidated by the notice.
- DB-01. A fresh preview reads current Dated Demand from the existing endpoint.

## Proposed Architecture

```text
Schedule editor -> Local Runtime -> SQLite
       |
Browser notification after accepted revision change
       |
Other tab -> Soup preview invalidation
```

The schedule editor identifies a changed revision from the accepted save.
The Frontend composition owns the same-origin notification.
The soup preview owns result invalidation and obsolete response handling.

## Key Interactions

```text
Editor tab          Local Runtime           Preview tab
    | Save --------------> |                      |
    | <--- saved revision  |                      |
    | browser notification --------------------> |
    |                      |            Clear draft
    |                      | <------ Fresh preview
    |                      | ------ current result >
```

## Data Model

The notification carries only the fact that a Service Schedule changed.
SQLite retains the existing Service Schedule and revision.
Soup previews remain in tab memory.

## APIs / Interfaces

The Frontend uses a same-origin browser channel.
The existing save acknowledgement identifies the accepted revision.
The existing preview endpoint reads Dated Demand for each manual request.

## Behavior & Domain Rules

- BR-01. A changed schedule can affect demand through the selected delivery or a recipient overlap.
- BR-02. The receiving tab clears any shown or pending soup preview when it receives the notification.
- BR-03. The notification starts zero API requests.
- BR-04. The preview's existing request revision rejects results that predate invalidation.
- BR-05. The behavior applies to open tabs in the same browser storage context that receive the notification.
- BR-06. Manual Preview remains the way to reevaluate demand.

## Acceptance Criteria

- SF1. A saved move clears a displayed five-portion result across tabs and shows a refresh prompt.
- SF2. Unsaved edits and identical saves preserve the other tab's five-portion result.
- SF3. Hold a previously computed five-portion response at the browser boundary.
- SF4. Save in the second tab and release the old response after the prompt appears.
- SF5. The old response stays hidden and a fresh preview explains the moved delivery.
- SF6. Real responses also protect input edits, pair toggles, and schedule saves in one tab.
- SF7. The protected tests use the built Local Runtime and disposable synthetic SQLite.
- SF8. SQLite contains zero Menu Assignments after each case.

## Reference Implementations

- [Same-Date Soup Preview](2026-12-21-same-date-soup-preview.md) defines the soup preview and existing invalidation.

## Constraints and Halt Conditions

A delivered notification marks a preview stale.
The channel is scoped to the same browser storage context and origin.
Separate browser profiles, devices, external writers, and missed notifications require a new manual preview.
