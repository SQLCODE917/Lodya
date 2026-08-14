# Fixture Rules

## Purpose

Keep test examples coherent, explicit, and reproducible.

## Boundary

Happy-path fixtures contain complete canonical references.

Negative fixtures name one failure class and its exact expected diagnostic.

Generated fixtures declare their generator version and expected digest.

## Forbidden Dependencies

Fixtures cannot become a production record source.

Happy-path fixtures cannot contain intentional invalid values.

Negative fixtures cannot rely on an unrelated earlier failure.

## Checks

Validate every fixture against its boundary contract.

Verify happy-path references.

Verify generated fixture digests and deterministic ordering.
