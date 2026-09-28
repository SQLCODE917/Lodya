# First-Party Network Contract Rules

## Purpose

Define each Lodya HTTP exchange once for Backend and Frontend.

## Boundary

Core owns each First-Party Network Contract.

A First-Party Network Contract owns the method, route, request codec, response codec, and failure codec.

Core contracts use protocol-neutral primitive wire values.

Core parses untrusted wire values into typed request DTOs.

Core encodes typed result DTOs into wire responses.

Domain validation remains inside the Core use case.

Frontend owns one generic Fetch executor.

Backend owns one generic HTTP endpoint adapter.

The Frontend executor asks the Core contract to encode requests and parse responses.

The Backend adapter asks the same Core contract to parse requests and encode responses.

Backend vendor integrations own their vendor protocols and map vendor values into Core commands.

## Diagnostics

Core contract failures use domain field names.

Contract failures cannot expose CSS selectors, database columns, or adapter types.

Malformed syntax and malformed structure produce deterministic failure responses.

Domain rule failures remain distinct from wire parsing failures.

## Forbidden Dependencies

Backend and Frontend cannot define duplicate network DTOs.

Backend and Frontend cannot duplicate route strings or route-specific payload parsing.

Core contracts cannot import Node, browser, HTTP server, or Fetch types.

First-party contracts cannot contain vendor API shapes.

## Checks

Test request encode and parse round trips.

Test response encode and parse round trips.

Test malformed syntax, missing fields, extra fields, and invalid primitive types.

Test uniform failure parsing.

Run architecture checks for route literals and outward Core imports.
