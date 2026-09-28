# Fixture Rules

## Purpose

Keep test examples coherent, explicit, and reproducible.

## Boundary

Happy-path fixtures contain complete canonical references.

Negative fixtures name one failure class and its exact expected diagnostic.

Generated fixtures declare their generator version and expected digest.

Workbook-backed browser mocks use canonical records created through the Workbook Seed path.

Browser tests encode mocked responses through the matching Core network contract.

Infrastructure mocks without Workbook values use Core constants.

Generated scenarios from the private Workbook remain under `.local/` or a temporary directory.

## Forbidden Dependencies

Fixtures cannot become a production record source.

Browser tests cannot hand-write Workbook-backed response bodies.

Happy-path fixtures cannot contain intentional invalid values.

Negative fixtures cannot rely on an unrelated earlier failure.

## Checks

Validate every fixture against its boundary contract.

Verify happy-path references.

Verify generated fixture digests and deterministic ordering.
