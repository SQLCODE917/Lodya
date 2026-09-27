# Architecture Rules

## Purpose

Keep the product graph small and pointed toward product meaning.

## Boundary

Core owns records, rules, use cases, Ports, and shared contracts.

Backend owns SQLite, file parsing, HTTP, and runtime composition.

Frontend owns semantic HTML, CSS Modules, and browser TypeScript.

Backend and Frontend import product code only from Core.

## Forbidden Dependencies

Core cannot import an outward package.

Backend cannot import Frontend.

Frontend cannot import Backend, Node, SQLite, or server modules.

Product packages cannot import the Agent Harness.

## Checks

Run static import-boundary tests.

Run strict TypeScript checks for every affected package.

Verify each public use case has explicit input and result DTOs.
