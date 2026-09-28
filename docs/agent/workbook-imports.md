# Workbook Import Rules

## Purpose

Map the private Workbook into canonical Core records without making the Workbook a runtime dependency.

## Source Inspection

Inspect visible sheet names, exact headers, formulas, cell types, and operational values.

Record every source column that contributes to a canonical record or Derived View.

Treat formulas as evidence for relationships and calculations.

Do not reproduce hidden helper sheets unless an accepted TDD identifies current behavior.

## Boundary

Backend owns Workbook file access and cell decoding.

Named Backend mapping functions convert Workbook rows into plain Core source rows.

Core validates source rows and creates canonical records.

Each diagnostic identifies a source sheet and cell address.

Warnings preserve safe records with optional missing relationships.

Errors reject the complete Workbook Seed.

The Workbook Seed validates all accepted source rows before writing records.

The Workbook Seed writes all accepted canonical records in one SQLite transaction.

The Workbook Seed refuses a nonempty canonical database.

The production runtime reads only SQLite.

## Fixtures

Keep the operational Workbook under the ignored `.local/seed/` directory.

Use synthetic Workbook fixtures for committed tests.

Keep synthetic fixtures free of customer and commercial values.

Run private Workbook conformance separately when the operational export exists.

## Forbidden Dependencies

Core cannot import a Workbook library or Workbook-native cell type.

Workbook rows cannot cross a Core Port.

The seed cannot write partial canonical records after any validation or write failure.

The production runtime cannot call Google Sheets or read the Workbook.

## Checks

Test exact headers, formula-derived relationships, source addresses, and row mapping.

Test warning and error classifications.

Test repeat initialization and nonempty database rejection.

Test transaction rollback after validation and write failures.

Run private Workbook conformance without committing its output.
