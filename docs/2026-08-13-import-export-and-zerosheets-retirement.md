# Import, Export, and ZeroSheets Retirement

## Context & Problem

An Import Bundle contains canonical records for transfer into one Lodya database.

An Export Bundle contains canonical records read from one Lodya database.

A Dry Run validates an Import Bundle without changing canonical records.

The current repository contains hardcoded fixture records and unfinished ZeroSheets access.

ZeroSheets was intended to provide both storage and spreadsheet interaction.

SQLite and the Web Application will own those responsibilities after prior leaf changes.

This change will add local portability and remove the superseded ZeroSheets boundary.

The Primary Flow is:

1. The Kitchen User selects an Import Bundle.
2. The Import Adapter parses and validates every record.
3. A Dry Run reports conflicts and missing references.
4. The Kitchen User accepts a clean Import Bundle.
5. The Application Layer writes the complete bundle in one transaction.
6. The Kitchen User can export the canonical database records later.

## Goals

- The Kitchen User can transfer canonical records without ZeroSheets.
- Invalid imports produce exact diagnostics before any canonical write.
- A complete export can recreate equivalent canonical records in an empty database.
- The repository contains no ZeroSheets dependency, secret, or operating instruction.

## Requirements

### Bundle Contract

- BC-01: Import and Export Bundles declare a format version.
- BC-02: A Bundle groups Recipes, Customers, Plan Templates, and Subscriptions.
- BC-03: Bundle records use canonical identifiers and Service Date strings.
- BC-04: Bundle collections use deterministic identifier order.
- BC-05: The Bundle contains no Kitchen Day Plan unless a later TDD adds that contract.

### Import Application

- IA-01: The Application Layer defines an Import Reader Port.
- IA-02: A Dry Run validates shape, intrinsic rules, and cross-record references.
- IA-03: A Dry Run reports every deterministic diagnostic in stable order.
- IA-04: Import rejects identifiers that already exist in the destination database.
- IA-05: Accepted import writes the complete Bundle in one transaction.
- IA-06: Import failure leaves every preexisting canonical record unchanged.

### Export Application

- EA-01: The Application Layer defines an Export Writer Port.
- EA-02: Export reads canonical records through repository Ports.
- EA-03: Export emits deterministic content for unchanged canonical records.
- EA-04: Export includes the Bundle format version.

### File Adapters

- FA-01: The initial file format is UTF-8 JSON.
- FA-02: The Import Adapter rejects unknown fields.
- FA-03: The Import Adapter reports exact record and field locations.
- FA-04: The Export Adapter writes through a temporary file and atomic rename.
- FA-05: File Adapters pass only canonical records across Application Layer Ports.

### Legacy Retirement

- LR-01: The change removes the Axios dependency used only by ZeroSheets.
- LR-02: The change removes ZeroSheets types and HTTP repository code.
- LR-03: The change removes bearer-token configuration and Git content filters.
- LR-04: The change removes ZeroSheets setup instructions from documentation.
- LR-05: Current Recipe fixtures remain only as explicit test or seed fixtures.
- LR-06: Production modules import no record from `src/data`.

## Proposed Architecture

```text
+----------------+      +------------------+      +-------------------+
| Kitchen User   | ---> | Import / Export  | ---> | Application Use   |
+----------------+      | File Adapters    |      | Cases             |
                        +------------------+      +---------+---------+
                                                           |
                                                           v
                                                  +--------+--------+
                                                  | Repository Ports|
                                                  +--------+--------+
                                                           |
                                                           v
                                                  +--------+--------+
                                                  | SQLite Adapters |
                                                  +-----------------+
```

The Kitchen User initiates import, Dry Run, acceptance, and export.

File Adapters own JSON parsing and rendering.

Application Use Cases own validation sequence and transaction intent.

Repository Ports expose canonical record operations.

SQLite Adapters own canonical persistence.

## Key Interactions

```text
Kitchen User   Import Adapter   Import Use Case   Domain Rules   SQLite
     |               |                 |               |           |
     | choose Bundle |                 |               |           |
     |-------------->| parse           |               |           |
     |               |---------------->| validate      |           |
     |               |                 |-------------->|           |
     |<--------------| Dry Run report  |               |           |
     | accept clean Bundle             |               |           |
     |-------------------------------->| atomic write  |           |
     |                                 |-------------------------->|
     |<--------------------------------| import result |           |
```

## Data Model

The Bundle is a transfer contract and not a second canonical store.

```text
ImportBundle
  format_version
  recipes[]
  customers[]
  plan_templates[]
  subscriptions[]

ImportReport
  status
  record_counts
  diagnostics[]
```

The Import Report status is `clean`, `invalid`, `conflict`, or `imported`.

## APIs / Interfaces

The Import Reader Port returns parsed canonical record candidates or diagnostics.

The Export Writer Port accepts canonical records and returns a file result.

The Dry Run and accepted import consume the same Bundle bytes and digest.

## Behavior & Domain Rules

The accepted import requires the SHA-256 digest reported by the Dry Run.

The accepted import rejects changed Bundle bytes.

Import validates Recipes before records that reference Recipes.

Import reports all deterministic errors before it returns `invalid`.

Export followed by import into an empty database preserves canonical values.

The retirement removes ZeroSheets in the same change that enables accepted import and export.

## Acceptance Criteria

- AC-BC-01: Contract tests reject missing and unknown format versions.
- AC-BC-02: A contract fixture contains all four required record collections.
- AC-BC-03: Contract tests reject missing identifiers and malformed Service Dates.
- AC-BC-04: Shuffled source records produce deterministic Bundle order.
- AC-BC-05: Contract tests reject Kitchen Day Plan fields.
- AC-IA-01: A fake Import Reader satisfies the Port contract.
- AC-IA-02: Dry Run fixtures cover shape, intrinsic, and reference failures.
- AC-IA-03: A mixed-invalid fixture produces every diagnostic in stable order.
- AC-IA-04: A populated database fixture reports every identifier conflict.
- AC-IA-05: A restart test reads every imported record.
- AC-IA-06: Fault tests preserve all preexisting records.
- AC-EA-01: A fake Export Writer satisfies the Port contract.
- AC-EA-02: Interaction tests observe only repository Port reads.
- AC-EA-03: Two exports of unchanged records are byte-identical.
- AC-EA-04: Export tests include the exact format version.
- AC-FA-01: Encoding tests accept UTF-8 JSON and reject invalid UTF-8.
- AC-FA-02: A negative fixture rejects unknown fields at each record level.
- AC-FA-03: Negative fixtures assert exact JSON locations.
- AC-FA-04: A forced write failure leaves the prior export file unchanged.
- AC-FA-05: Adapter contract tests expose canonical records instead of JSON-native maps.
- AC-LR-01: Dependency checks find no ZeroSheets-only Axios dependency.
- AC-LR-02: Repository search finds no ZeroSheets type or runtime reference.
- AC-LR-03: Repository search finds no bearer token or content filter.
- AC-LR-04: Documentation search finds no ZeroSheets setup instruction.
- AC-LR-05: Static tests allow current records only under explicit fixture paths.
- AC-LR-06: Import tests reject `src/data` imports from production modules.

## Reference Implementations

- Current ZeroSheets repository: `src/repositories/subscriptions.repository.ts`.
- Current ZeroSheets types: `src/types/zerosheets.ts`.
- Current secret configuration: `apiConfig.ts`.
- Current fixture records: `src/data`.

## Constraints and Halt Conditions

The initial contract excludes CSV because nested Plan Templates require a lossless Bundle.

Spreadsheet users can transform exported JSON outside Lodya.

The change will not call ZeroSheets during import.

Halt if accepted import can observe Bundle bytes different from the Dry Run bytes.
