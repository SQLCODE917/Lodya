# Architecture Rules

## Purpose

Keep the product graph small and pointed toward product meaning.

## Boundary

Core owns records, rules, use cases, Ports, and First-Party Network Contracts.

Backend owns SQLite, file parsing, HTTP, and runtime composition.

Frontend owns semantic HTML, CSS Modules, and browser TypeScript.

Backend and Frontend import product code only from Core.

First-Party Network Contracts use protocol-neutral primitive wire values.

Backend and Frontend use the same Core codecs for each Lodya HTTP exchange.

Backend vendor adapters own vendor protocols and map vendor values into Core commands.

## Forbidden Dependencies

Core cannot import an outward package.

Backend cannot import Frontend.

Frontend cannot import Backend, Node, SQLite, or server modules.

Product packages cannot import repository tooling.

## Checks

Run static import-boundary tests.

Run strict TypeScript checks for every affected package.

Verify each public use case has explicit input and result DTOs.

Verify Lodya route literals and wire DTOs have one Core owner.
