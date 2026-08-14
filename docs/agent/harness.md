# Agent Harness Rules

## Purpose

Keep repository task execution bounded, deterministic, and auditable.

## Boundary

The Agent Harness is repository development tooling.

The harness validates Task Manifests and task lifecycle state.

The harness plans and records checks through argument arrays.

The harness writes explicit receipts, goal reports, and retrospectives.

Lodya project configuration owns repository paths and check rules.

## Forbidden Dependencies

The Agent Harness cannot import a product package.

Product packages cannot import the Agent Harness.

Harness commands cannot infer task state from chat context.

Implementation agents cannot hand-write harness state.

Expected invalid input cannot emit a traceback.

## Checks

Run harness unit tests.

Run the protected acceptance contract.

Run `verification-plan`, every returned `run-check`, and `verify-checks`.

Verify protected digests before candidate completion.
