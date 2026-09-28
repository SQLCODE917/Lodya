# Full-Width Table Layout

## Status

Complete.

## Context & Problem

Lodya exists to display and edit wide operational tables.

The current shell limits the main content column to 64rem.

The Table Frame must use the viewport width before it creates horizontal overflow.

The Menu Assignments table remains wider than a small viewport after the shell uses full width.

The Available Width is the viewport width after the shell reserves navigation and outer spacing.

This TDD supersedes the 64rem main-width requirement in Fixed Section Navigation.

The Primary Flow is:

1. The Kitchen User opens a workflow.
2. The shell gives the workflow the Available Width.
3. The table uses that width before it creates horizontal overflow.
4. A table wider than the Available Width scrolls inside its Table Frame.

## Goals

- The Kitchen User sees as much tabular information as the viewport permits.
- Wide screens devote their additional width to the selected workflow.
- Tables scroll horizontally only when their columns exceed the Available Width.
- Fixed navigation remains separate from the selected workflow.

## Requirements

### Application Shell

- AS-01: The header and main content use the Available Width.
- AS-02: The shell applies no maximum width to the main content.
- AS-03: Narrow layouts retain one rem of spacing on each viewport edge.
- AS-04: Wide layouts reserve the fixed navigation rail at the left viewport edge.
- AS-05: Wide layouts use the remaining viewport width for the header and main content.

### Table Frame

- TF-01: The Table Frame remains a semantic figure and table.
- TF-02: The Table Frame contains horizontal overflow when its table exceeds the Available Width.
- TF-03: The Table Frame removes default inline figure margins.
- TF-04: A table can use the complete width of its selected Application Section.
- TF-05: The Table Frame prevents a wide table from expanding the page width.

## Proposed Architecture

The Application CSS Module owns shell width and table overflow presentation.

Shared Presentation continues to own semantic Table Frame markup.

Existing Feature renderers continue to provide table rows and headings.

```text
+----------------------+     +----------------------+     +----------------------+
| Viewport             | --> | Application Shell    | --> | Selected Section     |
| complete width       |     | rail + outer spacing |     | complete remainder   |
+----------------------+     +----------------------+     +----------+-----------+
                                                                  |
                                                                  v
                                                        +----------------------+
| Semantic Table Frame |
| overflow fallback    |
                                                        +----------------------+
```

## Key Interactions

```text
Kitchen User          Browser CSS          Application Section          Table Frame
     |                    |                         |                         |
     | open workflow      |                         |                         |
     |------------------->| compute Available Width|                         |
     |                    |------------------------>| fill width              |
     |                    |                         |------------------------>|
     |<-----------------------------------------------------------------------|
     | read visible columns                                                   |
```

## Data Model

This change creates no stored record and no SQLite migration.

## APIs / Interfaces

This change alters no network or domain contract.

The `data-table-frame` marker identifies the Table Frame styling hook.

## Behavior & Domain Rules

The fixed navigation rail never overlays the header or selected section.

The Table Frame scrolls only when the table exceeds its complete available width.

The Table Frame contains wide tables without expanding the page width.

The narrow navigation remains fixed above the full-width shell.

## Acceptance Criteria

- AC-AS-01: Browser tests prove the main content has no CSS maximum width.
- AC-AS-02: Browser tests prove wide main content reaches the right outer spacing.
- AC-AS-03: Browser tests prove the navigation rail ends before wide main content begins.
- AC-AS-04: Browser tests prove narrow main content retains both outer spaces.
- AC-TF-01: Renderer tests prove Table Frame semantic markup remains unchanged.
- AC-TF-02: Browser tests prove Menu Assignments overflow is scrollable on a small viewport.
- AC-TF-03: Browser tests prove the Table Frame has no inline margin.
- AC-TF-04: Browser tests prove Menu Assignments does not expand the page width.
- AC-RE-01: Repository checks prove the obsolete 64rem limit is absent.

## Reference Implementations

- Shell layout: follow `apps/frontend/src/app/app.module.css`.
- Table markup: follow `apps/frontend/src/shared/presentation/table-frame.ts`.
- Responsive browser checks: follow `tools/product/tests/browser/application-navigation.spec.ts`.

## Constraints and Halt Conditions

Halt if the layout requires a Feature renderer to calculate viewport dimensions.

Halt if the fixed navigation overlaps the selected Application Section.

Halt if the change introduces a second CSS Module.
