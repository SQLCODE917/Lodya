# Customer Constraints

## Context & Problem

A Customer is a meal recipient represented by a local business record.

A Customer Constraint excludes Recipes that carry one matching Constraint Tag.

Customer Constraints are hard constraints for every Customer Menu.

The current repository represents a small fixed dietary restriction union.

The current repository does not store or maintain canonical Customer records.

This change will add Customer maintenance and exact Recipe eligibility rules.

The Primary Flow is:

1. The Kitchen User opens the Customer list.
2. The Kitchen User creates or edits a Customer and Customer Constraints.
3. The Application Layer validates and stores the Customer through a Port.
4. A planning use case requests eligible Recipes for the Customer.
5. The Domain Core excludes every Recipe with a matching Constraint Tag.
6. The caller receives a deterministic eligible Recipe set.

## Goals

- The Kitchen User can maintain Customer records without creating accounts.
- Every Customer Constraint excludes matching Recipes deterministically.
- Customer records survive application restart.
- Planning tests can evaluate Customer constraints without SQLite.

## Requirements

### Customer Domain

- CD-01: A Customer has a stable identifier and non-empty display name.
- CD-02: A Customer has zero or more Customer Constraints.
- CD-03: A Customer Constraint contains one non-empty Constraint Tag.
- CD-04: One Customer contains each Constraint Tag at most once.
- CD-05: Customer records contain no login or credential field.

### Eligibility Rules

- CE-01: A Recipe is ineligible when one Recipe Constraint Tag matches the Customer.
- CE-02: A Recipe is eligible when no Recipe Constraint Tag matches the Customer.
- CE-03: Eligibility evaluation preserves Recipe Catalog order.
- CE-04: Eligibility evaluation returns the excluded tag for each rejected Recipe.

### Application Layer

- CA-01: The Application Layer defines a Customer Repository Port.
- CA-02: The list use case returns Customers in display name and identifier order.
- CA-03: The create use case rejects an existing Customer identifier.
- CA-04: The update use case rejects a missing Customer identifier.
- CA-05: The eligibility use case rejects a missing Customer or Recipe reference.

### SQLite Adapter

- CS-01: A migration creates canonical Customer and Customer Constraint storage.
- CS-02: SQLite enforces Customer identifier uniqueness.
- CS-03: SQLite enforces unique Constraint Tags within one Customer.
- CS-04: SQLite preserves Customer Constraints across restart.

### HTTP API

- CH-01: The HTTP API exposes list, create, and update Customer operations.
- CH-02: The HTTP API validates Customer values through the API contract.
- CH-03: HTTP results distinguish validation, conflict, and not-found failures.

## Proposed Architecture

```text
+----------------+      +----------+      +--------------------+
| Customer Screen| ---> | HTTP API | ---> | Customer Use Cases |
+----------------+      +----------+      +---------+----------+
                                                    |
                              +---------------------+------------------+
                              v                                        v
                      +-------+----------+                     +-------+------+
                      | Eligibility Rules|                     | SQLite       |
                      +------------------+                     | Customer Repo|
                                                               +--------------+
```

The Customer Screen owns Customer user interaction.

The HTTP API owns transport validation.

Customer Use Cases own operation results and cross-record checks.

Eligibility Rules own Recipe exclusion semantics.

The SQLite Customer Repository owns canonical Customer persistence.

## Key Interactions

```text
Planner   Eligibility Use Case   Customer Repository   Recipe Repository   Domain
   |               |                      |                    |               |
   | eligible set  |                      |                    |               |
   |-------------->| load Customer        |                    |               |
   |               |--------------------->|                    |               |
   |               | load Recipes         |                    |               |
   |               |------------------------------------------>|               |
   |               | evaluate                                  |               |
   |               |--------------------------------------------------------->|
   |<--------------| eligible Recipes and exclusions                         |
```

## Data Model

The current `Person` and `DietaryRestriction` types are prototypes.

The change will create canonical Customer storage.

```text
Customer
  id
  display_name
  constraints[]

CustomerConstraint
  customer_id
  constraint_tag
```

The planner reads Customers by identifier and active Subscription.

## APIs / Interfaces

The Customer Repository Port can list, find, insert, and replace Customers.

The eligibility interface accepts one Customer and an ordered Recipe collection.

The eligibility result contains eligible Recipes and explicit exclusions.

## Behavior & Domain Rules

Customer identifiers remain stable after creation.

A Customer display name can change.

Two Customers can share the same display name.

Constraint Tag matching uses exact canonical strings.

Customer eligibility cannot override Meal Type compatibility.

## Acceptance Criteria

- AC-CD-01: Domain tests reject empty identifiers and display names.
- AC-CD-02: Domain tests preserve zero and multiple Customer Constraints.
- AC-CD-03: Domain tests reject an empty Constraint Tag.
- AC-CD-04: Domain tests reject duplicate Customer Constraint Tags.
- AC-CD-05: Contract tests reject account and credential fields.
- AC-CE-01: Domain tests exclude Recipes for each matching tag position.
- AC-CE-02: Domain tests retain Recipes without matching tags.
- AC-CE-03: Domain tests prove stable Recipe order.
- AC-CE-04: Domain tests report the exact excluded tag.
- AC-CA-01: A fake Customer Repository satisfies the Port contract.
- AC-CA-02: A fake-Port test proves deterministic Customer order.
- AC-CA-03: A fake-Port test returns conflict for an existing identifier.
- AC-CA-04: A fake-Port test returns not-found for an unknown identifier.
- AC-CA-05: Fake-Port tests return exact missing-reference results.
- AC-CS-01: A migration test creates Customer storage in an empty database.
- AC-CS-02: An Adapter test rejects duplicate Customer identifiers.
- AC-CS-03: An Adapter test rejects duplicate tags for one Customer.
- AC-CS-04: An Adapter test reopens SQLite and compares Customer Constraints.
- AC-CH-01: HTTP tests cover list, create, and update operations.
- AC-CH-02: HTTP tests reject missing, extra, and malformed fields.
- AC-CH-03: HTTP tests cover validation, conflict, and not-found responses.

## Reference Implementations

- Current Customer prototype: `src/types/index.ts`.
- Current Customer fixture: `src/data/index.ts`.
- Current repository stub: `src/repositories/customers.repository.ts`.
- Current restriction tests: `src/services/restrictions.service.test.ts`.

## Constraints and Halt Conditions

This change excludes authentication, contact details, billing, and delivery addresses.

Halt if a proposed constraint requires a rule beyond Recipe exclusion.

That new rule requires its own planner constraint TDD.
