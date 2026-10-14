# Table Workflow Rules

## Purpose

Build consistent tabular workflows while keeping browser code at the edge.

## Boundary

A View Model projector maps Core DTOs into table-ready values.

A pure controller maps user actions and current UI state into new state and typed effects.

A DOM adapter reads `FormData`, browser events, native validation state, and focus state.

A network adapter executes typed effects through the generic Fetch executor.

A renderer produces semantic HTML from a View Model.

Renderers dispatch typed user actions without domain decisions.

## Table Patterns

Use `RecordTable` for one record per row.

Use `MatrixTable` for one record at each row and column intersection.

Use `GroupedTable` for ordered groups and subtotals.

Use `FilterForm` for query criteria.

Use `RowForm` for explicit create or update actions.

Use `DiagnosticsList` for errors and warnings.

Use `TableNavigation` for view selection and table landmarks.

Use `TableFrame` for shared caption, actions, diagnostics, and table structure.

Create a shared table abstraction only after two views use it or an accepted TDD requires it.

## Interaction Rules

Use native form submission for explicit forms.

Accepted inline workflows commit changed cells on Enter or blur through the shared editor.

Inline workflows retain native editor and table nodes while saves complete.

Use native controls and validation attributes for intrinsic input constraints.

Keep unsaved edits in view-local controller state.

Render domain warnings from Core without converting them into fatal browser errors.

## Forbidden Dependencies

Renderers cannot call Fetch or construct network payloads.

Controllers cannot import DOM, Fetch, timer, or storage APIs.

View Model projectors cannot calculate domain values.

Table components cannot depend on one feature's domain record.

The Frontend cannot add autosave or optimistic writes without an accepted TDD.

The Inline Recipes TDD accepts shared inline editing for the approved iteration.

## Checks

Unit test controllers and View Model projectors without a browser.

Test renderer semantics, labels, headings, captions, and action dispatch.

Test keyboard operation and automated accessibility behavior.

Test the complete form submission through the production runtime.
