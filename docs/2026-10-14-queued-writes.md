# Queued Writes

Status: Complete.

## Context & Problem

Rapid edits will send complete records while prior writes await acknowledgement.

A Save Envelope identifies a page's edit session, sequence, and complete record.

A Write Queue executes one complete Core command at a time.

The current Backend does not yet order complete commands or identify superseded snapshots.

The Primary Flow is:

1. The Kitchen User saves a record through an existing form.
2. The Frontend sends a Save Envelope through its Core contract.
3. The Backend queues the complete Core command.
4. Core validates and SQLite commits the accepted record.
5. The Backend returns an acknowledgement for that sequence.

## Goals

- Accepted saves preserve the latest snapshot from rapid edits.
- The Kitchen User receives a result after persistence completes.
- Shutdown completes accepted saves before closing the database.

## Requirements

### Core Contract

- C-01: Each update contract accepts editSessionId, positive safe-integer sequence, and record.
- C-02: Completed responses contain sequence, outcome completed, and the existing result.
- C-03: Superseded responses contain sequence and outcome superseded with HTTP 200.
- C-04: Completed responses retain the existing result's HTTP status.
- C-05: Core parses envelope shape and rejects extra fields and malformed metadata.

### Backend

- B-01: One application owns one queue for all four update commands.
- B-02: The queue includes each command's read, validation, and transactional write.
- B-03: The queue skips sequences at or below the highest attempted sequence for that session and aggregate.
- B-04: Failed commands release the queue for later commands.
- B-05: Reads execute outside the queue.
- B-06: Shutdown drains accepted commands before closing SQLite.
- B-07: Debug logs report depth, wait time, execution time, and outcome without record values.

### Frontend

- F-01: Each page owns one edit session and increasing save sequence.
- F-02: Existing forms use the shared envelope and unwrap completed domain results.
- F-03: Superseded results preserve newer local state.

## Proposed Architecture

Core owns the envelope codecs and existing domain command.

Backend composition owns queue lifetime.

The HTTP adapter submits parsed commands to the queue.

```text
Browser -> Core contract -> HTTP adapter -> Write Queue
                                               |
                                          Core command
                                               |
                                             SQLite
```

## Key Interactions

```text
Browser         HTTP adapter         Queue            Core / SQLite
   | envelope       |                  |                    |
   |--------------->| enqueue          |                    |
   |                |----------------->| execute            |
   |                |                  |------------------->|
   |                |                  |<-------------------| committed
   |<---------------|<-----------------| acknowledgement    |
```

## Data Model

SQLite retains its current schema and transactions.

The queue retains sequence markers only for the lifetime of the application.

## APIs / Interfaces

Existing routes retain whole-record writes inside the Save Envelope.

Core exposes one reusable contract wrapper for C-01 through C-05.

Application close becomes asynchronous to satisfy B-06.

## Behavior & Domain Rules

The queue records the highest attempted sequence before invoking the Core command.

A failed command does not undo earlier accepted commands.

The browser retries failures with a new sequence.

The queue represents local execution order rather than a durable job system.

## Acceptance Criteria

- AC-C: Codec tests cover C-01 through C-05 and malformed requests and responses.
- AC-B: Queue tests cover B-01 through B-07 using controlled asynchronous commands.
- AC-F: Existing browser and runtime tests cover F-01 through F-03 after the cutover.
- AC-P: Restart tests retain all accepted record values.

## Reference Implementations

- Contracts: `packages/core/src/network-contract.ts`.
- Composition: `apps/backend/src/composition.ts`.
- Persistence tests: `apps/backend/src/local-runtime.test.ts`.
