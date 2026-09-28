# Fixed Section Navigation

## Status

Complete.

## Context & Problem

Lodya renders every Workbook workflow as a section in one long page.

The main content column has a maximum width of 64rem.

Wide viewports leave enough margin for persistent workflow navigation.

The Kitchen User currently scrolls through unrelated sections to reach a workflow.

An Application Section is one existing top-level workflow section.

The Selected Section is the only visible Application Section.

The Primary Flow is:

1. The Kitchen User opens Lodya.
2. The browser selects the Recipe Catalog by default.
3. The fixed navigation marks Recipes as current.
4. The Kitchen User selects another navigation link.
5. The browser updates the URL fragment and displays the matching section.
6. Browser Back and Forward restore prior selections.

## Goals

- The Kitchen User can reach each Workbook workflow without page scrolling.
- The Kitchen User sees one workflow at a time.
- The navigation remains visible while the Kitchen User scrolls a workflow.
- Section changes preserve unsaved values already present in the DOM.
- Browser refresh, Back, and Forward preserve section selection.

## Requirements

### Navigation Controller

- NC-01: The controller owns the ordered Application Section definitions.
- NC-02: The controller selects Recipes for an empty or unknown URL fragment.
- NC-03: The controller selects the Application Section named by a known URL fragment.
- NC-04: The controller remains independent of browser globals.

### Navigation Renderer

- NR-01: The renderer produces one link for every Application Section.
- NR-02: Each link targets its Application Section through a URL fragment.
- NR-03: The selected link uses `aria-current="page"`.
- NR-04: The renderer uses a list inside the navigation landmark.

### Browser Adapter

- BA-01: The browser adapter shows only the Selected Section with `hidden` attributes.
- BA-02: The browser adapter preserves inactive sections in the DOM.
- BA-03: The browser adapter reads initial selection from the URL fragment.
- BA-04: The browser adapter updates selection after each `hashchange` event.
- BA-05: The browser adapter normalizes an empty or unknown fragment to Recipes.
- BA-06: The browser adapter moves focus to the selected section heading after navigation.

### Application Shell

- AS-01: The shell contains one `nav` landmark labeled `Workbook sections`.
- AS-02: The shell identifies each Application Section with its canonical section identifier.
- AS-03: The shell keeps the main content column at its current 64rem maximum width.
- AS-04: Wide viewports display a fixed vertical navigation rail in the left margin.
- AS-05: Narrow viewports display a fixed horizontal navigation bar above the content.
- AS-06: The navigation includes Status and all nine Workbook workflows.

## Proposed Architecture

The Application Navigation feature owns navigation state and rendering.

The browser adapter owns URL fragments, focus, and `hidden` attributes.

Existing Feature Browser Adapters continue to own their workflow sections.

The Application CSS Module owns fixed and responsive navigation layout.

```text
+----------------------+     +----------------------+     +----------------------+
| URL fragment         | --> | Navigation Browser   | --> | Section hidden state |
| Back / Forward       |     | Adapter              |     | Heading focus        |
+----------------------+     +----------+-----------+     +----------------------+
                                      |
                                      v
                           +----------------------+
                           | Pure Controller      |
                           | Pure Renderer        |
                           +----------------------+
```

## Key Interactions

```text
Kitchen User       Browser Adapter       Controller       Existing Sections
     |                    |                   |                   |
     | open URL           |                   |                   |
     |------------------->| resolve fragment  |                   |
     |                    |------------------>|                   |
     |                    |<------------------| Selected Section  |
     |                    | set hidden        |                   |
     |                    |-------------------------------------->|
     | select link        |                   |                   |
     |------------------->| hashchange        |                   |
     |                    | resolve fragment  |                   |
     |                    |------------------>|                   |
     |                    | set hidden, focus |                   |
     |<----------------------------------------------------------|
```

## Data Model

This change creates no stored record and no SQLite migration.

Navigation state contains one Selected Section identifier.

## APIs / Interfaces

This change does not alter a network contract.

The canonical section identifiers are `status`, `recipes`, `settings`, `orders`,
`customer-days`, `menu-assignments`, `customer-menus`, `production-list`,
`healthy-meals`, and `free-tastings`.

## Behavior & Domain Rules

The default Selected Section is Recipes.

Section selection does not start, cancel, or repeat a network request.

Section selection does not replace an Application Section DOM node.

The navigation uses ordinary links and native browser history behavior.

The navigation uses no ARIA tab roles or custom arrow-key behavior.

## Acceptance Criteria

- AC-NC-01: Controller tests prove the ordered identifiers and labels.
- AC-NC-02: Controller tests prove empty, unknown, and known fragment selection.
- AC-NR-01: Renderer tests prove link targets and the current-page marker.
- AC-BA-01: Browser tests prove only the Selected Section is visible.
- AC-BA-02: Browser tests prove link selection, refresh, Back, and Forward behavior.
- AC-BA-03: Browser tests prove an unsaved Recipe edit survives section changes.
- AC-BA-04: Browser tests prove navigation moves focus to the selected heading.
- AC-AS-01: Browser tests prove the navigation landmark contains all ten links.
- AC-AS-02: Browser tests prove the navigation uses fixed positioning.
- AC-AS-03: Browser tests prove narrow viewports keep the navigation outside main content.
- AC-AS-04: Repository checks prove the main width remains 64rem.

## Reference Implementations

- Pure UI state: follow `apps/frontend/src/features/recipe-catalog/controller.ts`.
- Pure rendering: follow `apps/frontend/src/features/recipe-catalog/view.ts`.
- Browser edge: follow `apps/frontend/src/features/recipe-catalog/browser.ts`.
- Application composition: follow `apps/frontend/src/app/main.ts`.

## Constraints and Halt Conditions

Halt if navigation requires a new network request or Core contract.

Halt if section selection destroys an inactive section DOM node.

Halt if the fixed navigation overlaps the main content at a supported viewport width.
