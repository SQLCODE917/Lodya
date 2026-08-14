# Web Application Rules

## Purpose

Provide consistent local Kitchen User workflows.

## Boundary

The Web Application consumes validated API contracts.

Workspace Views own loading, empty, error, content, and pending states.

The Application Shell owns navigation and shared presentation behavior.

## Forbidden Dependencies

Browser modules cannot import Node, SQLite, or product implementation packages.

Browser modules cannot parse server stack traces.

The Web Application cannot add a login or account workflow.

## Checks

Run component tests for every presentation state.

Run keyboard and automated accessibility tests.

Run production browser build and local runtime smoke tests.
