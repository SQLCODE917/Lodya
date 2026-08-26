# Import, Export, and Legacy Retirement

## Context & Problem

An Import Bundle contains canonical records for transfer into one Lodya database.

An Export Bundle contains canonical records read from one Lodya database.

A Dry Run validates exact Import Bundle bytes without changing canonical records.

SQLite is the only canonical product store.

JSON Bundle bytes exist only during a user-selected browser upload or download.

The current repository has no transfer workflow.

The current repository also retains superseded CommonJS product code, fixtures, tests, and tooling.

The legacy boundary includes the unfinished storage approach that ZeroSheets was meant to replace.

This change will add browser-driven portability and retire the complete legacy boundary.

The Primary Flow is:

1. The Kitchen User selects one Import Bundle in the Transfer View.
2. Lodya reads the exact bytes and returns one Dry Run report.
3. The Kitchen User reviews every diagnostic and accepts a clean report.
4. Lodya verifies the accepted digest and inserts the complete Bundle in one transaction.
5. The Kitchen User can download one deterministic Export Bundle later.
6. Existing maintenance views continue to update SQLite without a rebuild.

## Goals

- The Kitchen User can transfer canonical records through the local Web Application.
- Invalid imports produce exact diagnostics before any canonical write.
- Identifier conflicts name every conflicting record and preserve destination records.
- A complete export recreates equivalent canonical records in an empty database.
- Runtime maintenance never depends on a bundled fixture or rebuild.
- The repository contains no legacy runtime or ZeroSheets operating boundary.

## Requirements

### Bundle Contract

- BC-01: Each Bundle sets `format_version` to the integer `1`.
- BC-02: Each Bundle contains Recipes, Customers, Plan Templates, and Subscriptions.
- BC-03: Each Bundle contains all four collection fields, including empty collections.
- BC-04: Bundle records use the existing canonical identifier and Service Date contracts.
- BC-05: Each top-level collection uses ascending identifier order.
- BC-06: Nested collections preserve their existing Domain order.
- BC-07: An Import Bundle contains each referenced Recipe, Customer, and Plan Template.
- BC-08: A Bundle contains no Stored Plan, Plan Revision, or Kitchen Day Plan.
- BC-09: Export uses two-space JSON, one final newline, and no byte-order mark.

### Import Application

- IA-01: The Application Layer defines an Import Bundle Reader Port.
- IA-02: The Application Layer defines a Canonical Transfer Repository Port.
- IA-03: A Dry Run validates bytes, shape, Domain rules, order, and references in phases.
- IA-04: A failing validation phase prevents later database reads or writes.
- IA-05: Each phase reports every diagnostic that it can evaluate safely.
- IA-06: A Dry Run reports the SHA-256 digest of the exact uploaded bytes.
- IA-07: Accepted import requires the exact digest from a clean Dry Run.
- IA-08: Accepted import rejects changed bytes before it reads destination records.
- IA-09: Import reports every destination identifier conflict in stable order.
- IA-10: Import inserts records and never updates, deletes, merges, or repairs them.
- IA-11: Accepted import writes the complete Bundle in one transaction.
- IA-12: Import failure leaves every destination record unchanged.

### Export Application

- EA-01: The Application Layer defines an Export Bundle Writer Port.
- EA-02: Export reads one consistent canonical snapshot through a Repository Port.
- EA-03: Export sorts each top-level collection by identifier.
- EA-04: Export emits byte-identical content for unchanged canonical records.
- EA-05: Export includes the exact Bundle format version.

### JSON Adapters

- JA-01: The Import Bundle Reader accepts strict UTF-8 JSON bytes.
- JA-02: The Import Bundle Reader rejects missing and unknown fields.
- JA-03: The Import Bundle Reader reports exact JSON Pointer locations.
- JA-04: The Import Bundle Reader passes only canonical records across its Port.
- JA-05: The Export Bundle Writer returns bytes and their SHA-256 digest.
- JA-06: A JSON Adapter writes no server-side transfer file.

### SQLite Adapter

- SA-01: The SQLite Adapter reads an Export Bundle inside one consistent transaction.
- SA-02: The SQLite Adapter starts accepted import with `BEGIN IMMEDIATE`.
- SA-03: The SQLite Adapter rechecks every identifier after it acquires the write transaction.
- SA-04: The SQLite Adapter inserts records in dependency order.
- SA-05: The SQLite Adapter rolls back every write after one insert failure.
- SA-06: Leaf 9 adds no SQLite migration.

### HTTP API

- HA-01: The API exposes Dry Run, accepted import, and export routes under `/api/transfers`.
- HA-02: Import routes accept exact Bundle bytes with `application/json`.
- HA-03: Accepted import reads the Dry Run digest from `x-lodya-bundle-sha256`.
- HA-04: The API accepts at most 16 MiB per Bundle.
- HA-05: Dry Run returns one Transfer Report for clean, invalid, or conflicting input.
- HA-06: Export returns exact Bundle bytes as a named JSON attachment.
- HA-07: The API maps each typed Application result to one stable status and error code.
- HA-08: The API sanitizes unexpected failures.

### Transfer View

- TV-01: The Application Shell exposes `/transfer` as its fifth route.
- TV-02: The Transfer View provides one labelled JSON file input.
- TV-03: The Transfer View provides explicit Validate Import, Import, and Export actions.
- TV-04: The Transfer View displays filename, status, counts, digest, and diagnostics.
- TV-05: The Transfer View enables Import only after one clean Dry Run.
- TV-06: The Transfer View retains exact selected bytes through recoverable failures.
- TV-07: A changed file selection clears the prior Dry Run.
- TV-08: Pending actions prevent duplicate submission.
- TV-09: Export downloads the exact response bytes through a temporary browser object URL.
- TV-10: The Transfer View provides accessible status, error, focus, and keyboard behavior.

### Legacy Retirement

- LR-01: Root build, typecheck, test, start, and development commands use ESM Workspaces directly.
- LR-02: The change removes the complete legacy `src` product and test tree.
- LR-03: The change removes Jest, Tsoa, Swagger, nodemon, and CommonJS root configuration.
- LR-04: The change removes unused Express, Moment, Morgan, and Swagger dependencies.
- LR-05: The development Recipe seed remains an explicit canonical fixture.
- LR-06: Production modules import no development or retired fixture.
- LR-07: The legacy registry records every retired path and allows no production module under `src`.
- LR-08: Runtime code contains no ZeroSheets dependency, secret, configuration, or instruction.

## Proposed Architecture

```text
+----------------+      +----------------+      +------------------+
| Transfer View  | ---> | Transfer API   | ---> | Transfer Use Case|
+----------------+      +----------------+      +---------+--------+
                                                           |
                         +----------------+                 v
                         | JSON Adapters  | <----> +--------+--------+
                         +----------------+        | Transfer Ports  |
                                                  +--------+--------+
                                                           |
                                                           v
                                                  +--------+--------+
                                                  | SQLite Adapter  |
                                                  +-----------------+
```

The Transfer View owns file selection, review, acceptance, and browser download.

The Transfer API preserves exact request and response bytes.

Transfer Use Cases own validation phases, reference rules, and transaction intent.

JSON Adapters own UTF-8 parsing, JSON mapping, rendering, and byte digests.

The SQLite Adapter owns consistent snapshots and atomic inserts.

## Key Interactions

```text
Kitchen User   Transfer View   Transfer API   Import Use Case   SQLite
     |               |              |                |             |
     | select Bundle |              |                |             |
     |-------------->| Dry Run bytes|                |             |
     |               |------------->| validate       |             |
     |               |              |--------------->| read IDs    |
     |               |              |                |------------>|
     |<--------------| report       |                |             |
     | accept digest |              |                |             |
     |-------------->| same bytes   |                |             |
     |               |------------->| verify and insert atomically |
     |<--------------| imported     |<-----------------------------|
```

```text
Kitchen User   Transfer View   Transfer API   Export Use Case   SQLite
     |               |              |                |             |
     | export        |              |                |             |
     |-------------->| request      |                |             |
     |               |------------->| snapshot       |             |
     |               |              |--------------->|             |
     |               |              |<---------------| records     |
     |<--------------| JSON download|                |             |
```

## Data Model

The Bundle is a transfer contract and not a canonical store.

```text
TransferBundle
  formatVersion
  recipes[]
  customers[]
  planTemplates[]
  subscriptions[]

TransferReport
  status
  bundleSha256
  recordCounts
  diagnostics[]
```

The Transfer Report status is `clean`, `invalid`, `conflict`, or `imported`.

Each diagnostic contains `path`, `code`, and `message`.

The accepted records continue to use migrations 001 through 004.

## APIs / Interfaces

The Import Bundle Reader consumes `Uint8Array` bytes.

The Export Bundle Writer returns `Uint8Array` bytes and one digest.

The Canonical Transfer Repository reads one snapshot and inserts one complete Bundle.

The API exposes:

```text
POST /api/transfers/imports/dry-run
POST /api/transfers/imports
GET  /api/transfers/export
```

Dry Run returns `200 { report }` for every deterministic Bundle status.

Accepted import returns `201 { report }` with status `imported`.

The API returns `400 INVALID_REQUEST` for a missing or malformed digest header.

The API returns `409 IMPORT_BUNDLE_CHANGED` when exact bytes do not match the digest.

The API returns `409 IMPORT_CONFLICT` for destination or write-race conflicts.

The API returns `422 INVALID_IMPORT_BUNDLE` when accepted bytes are invalid.

The API returns `413 BUNDLE_TOO_LARGE` or `415 UNSUPPORTED_MEDIA_TYPE` at transport limits.

The API returns a sanitized `500 INTERNAL_ERROR` for unexpected failures.

Export names the attachment `lodya-export-v1.json`.

## Behavior & Domain Rules

The Import Bundle Reader calculates a digest before any destination read.

Accepted import compares the expected digest before any destination read.

Shape validation completes before intrinsic Domain validation.

Intrinsic Domain validation completes before reference validation.

Reference validation completes before destination conflict reads.

Reference validation uses only records inside the Import Bundle.

Plan Template validation includes Fixed Recipe Meal Type compatibility.

Subscription validation includes inclusive overlap between imported Subscriptions.

Destination conflicts use Recipe, Customer, Plan Template, then Subscription order.

Each conflict group uses ascending identifier order.

An empty Bundle is valid and imports as an empty transaction.

An infrastructure failure remains exceptional.

The Web Application retains the selected bytes and digest after recoverable failures.

The server never accepts an import or export filesystem path.

## Acceptance Criteria

- AC-BC-01: Contract tests reject missing, unknown, and non-integer format versions.
- AC-BC-02: A contract fixture contains all four required record collections.
- AC-BC-03: Contract tests accept an empty Bundle.
- AC-BC-04: Contract tests reject malformed identifiers and Service Dates.
- AC-BC-05: Contract tests reject shuffled top-level collections.
- AC-BC-06: Round-trip tests preserve nested Domain order.
- AC-BC-07: Tests reject every missing self-contained reference.
- AC-BC-08: Contract tests reject Kitchen Plan fields.
- AC-BC-09: Golden tests prove exact export bytes.
- AC-IA-01: A fake Import Bundle Reader satisfies the Port contract.
- AC-IA-02: A fake Canonical Transfer Repository satisfies the Port contract.
- AC-IA-03: Tests prove each validation phase and its precedence.
- AC-IA-04: Tests observe no later Port call after a failed phase.
- AC-IA-05: Mixed fixtures produce every safe diagnostic in stable order.
- AC-IA-06: Digest tests use the exact uploaded bytes.
- AC-IA-07: Accepted import requires the clean Dry Run digest.
- AC-IA-08: Changed bytes produce no repository call.
- AC-IA-09: Populated destination tests report every identifier conflict.
- AC-IA-10: Static and interaction tests reject update, delete, and merge behavior.
- AC-IA-11: Restart tests read every imported record.
- AC-IA-12: Fault tests preserve every destination record.
- AC-EA-01: A fake Export Bundle Writer satisfies the Port contract.
- AC-EA-02: A snapshot test observes one Repository Port read.
- AC-EA-03: Shuffled repository records export in identifier order.
- AC-EA-04: Two unchanged exports are byte-identical.
- AC-EA-05: Export tests include `format_version: 1`.
- AC-JA-01: Encoding tests accept UTF-8 and reject invalid byte sequences.
- AC-JA-02: Negative fixtures reject unknown fields at every record level.
- AC-JA-03: Negative fixtures assert exact JSON Pointer locations.
- AC-JA-04: Adapter tests expose canonical records instead of JSON-native maps.
- AC-JA-05: Writer tests prove exact bytes and digest.
- AC-JA-06: Static tests find no filesystem write in transfer production modules.
- AC-SA-01: Concurrent-read tests prove one consistent export snapshot.
- AC-SA-02: Transaction tests observe `BEGIN IMMEDIATE` import behavior.
- AC-SA-03: A concurrent identical import produces one success and one conflict.
- AC-SA-04: Foreign-key tests prove dependency-order inserts.
- AC-SA-05: Injected failures prove rollback at every aggregate and child stage.
- AC-SA-06: Migration tests prove the schema remains at version 004.
- AC-HA-01: Route tests cover all three Transfer endpoints.
- AC-HA-02: HTTP tests preserve exact request bytes.
- AC-HA-03: HTTP tests cover missing, malformed, changed, and matching digests.
- AC-HA-04: HTTP tests prove the 16 MiB boundary.
- AC-HA-05: Dry Run tests cover every Transfer Report status.
- AC-HA-06: Export tests assert exact attachment headers and bytes.
- AC-HA-07: HTTP tests cover every declared status and error code.
- AC-HA-08: HTTP tests prove sanitized `500` responses.
- AC-TV-01: Shell tests mount `/transfer` directly and through navigation.
- AC-TV-02: Browser tests find one labelled JSON file input.
- AC-TV-03: Browser tests exercise Validate Import, Import, and Export.
- AC-TV-04: Browser tests display filename, counts, digest, and diagnostics.
- AC-TV-05: Browser tests keep Import disabled until a clean report.
- AC-TV-06: Browser tests retain exact bytes after recoverable failures.
- AC-TV-07: Browser tests clear a report after file replacement.
- AC-TV-08: Browser tests reject duplicate pending actions.
- AC-TV-09: Browser tests prove filename, object URL use, and URL revocation.
- AC-TV-10: Keyboard and automated accessibility tests cover every stable state.
- AC-LR-01: Root smoke tests run the ESM API and Web Workspaces directly.
- AC-LR-02: Repository checks find no tracked file under `src`.
- AC-LR-03: Dependency checks find no legacy build, Jest, Tsoa, Swagger, or nodemon boundary.
- AC-LR-04: Dependency checks find no unused legacy server package.
- AC-LR-05: Seed tests prove 100 canonical records and deterministic provenance.
- AC-LR-06: Static tests reject production fixture imports.
- AC-LR-07: Architecture tests reject any reintroduced legacy path.
- AC-LR-08: Runtime and configuration searches find no ZeroSheets boundary.

## Reference Implementations

- JSON contracts: `packages/api-contracts/src/recipe-contract.ts`.
- Domain validation: `packages/domain/src/recipe.ts`.
- SQLite mappings: `packages/adapters/src/sqlite-schedule-mapping.ts`.
- HTTP result mapping: `apps/api/src/kitchen-plan-http.ts`.
- Browser workflow states: `apps/web/src/kitchen-plan-screen.tsx`.
- Application Shell: `apps/web/src/application-shell.tsx`.

## Constraints and Halt Conditions

The initial contract excludes CSV because nested Plan Templates require a lossless Bundle.

The initial contract excludes Kitchen Plans and Plan Revisions.

Import remains insert-only.

The server persists no transfer payload or filesystem path.

The historical protected files remain byte-unchanged.

The Leaf 9 successor contract replaces only assertions that require the retired legacy boundary.

Halt if accepted import can observe Bundle bytes different from the Dry Run bytes.

Halt if one failed import changes a destination record.
