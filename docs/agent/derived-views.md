# Derived View Rules

## Purpose

Reproduce Workbook outputs from canonical SQLite records.

## Boundary

Core owns every Derived View calculation, filter, grouping, subtotal, and ordering rule.

A Core query reads canonical records through Ports.

A Core projector returns a typed Derived View DTO.

Backend SQL can narrow candidate records without deciding domain meaning.

Frontend renders the Derived View DTO and captures filter actions.

Derived Views remain unpersisted unless an accepted TDD requires a stored snapshot.

## Relationships

Core resolves required relationships before returning a Derived View.

Core emits warnings for permitted missing Recipes and translations.

Core uses explicit tie-breakers for every displayed order.

Core returns empty groups and totals according to the accepted leaf TDD.

## Forbidden Dependencies

Frontend cannot calculate quantities, classify Order Lines, or join domain records.

Backend adapters cannot reproduce Workbook formulas as domain rules.

A Derived View cannot become a second canonical store.

## Checks

Test calculations with synthetic canonical records.

Test filters, groups, totals, warnings, empty results, and deterministic tie-breakers.

Compare representative results with observed Workbook examples.

Test the semantic table through the production runtime.
