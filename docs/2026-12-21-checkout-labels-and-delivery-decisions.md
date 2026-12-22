# B2 · Checkout labels and delivery decisions

**Implemented · 3 points · Depends on [B1](2026-12-21-purchaser-shipping-contact-and-line-recipient.md)**

Part of the [Squarespace order fidelity package](2026-12-21-squarespace-order-fidelity.md#tdd-backlog).
B2 contributes to package AC-05 and AC-06.

## Context & Problem

A Kitchen User needs the requested delivery day for each Order Line.
In the [offline demo](../README.md#offline-kitchen-demo), Order 201 has two rice bowls.
The buyer selected Monday for one and Thursday for the other.
Order 202 supplies Monday at checkout and Thursday on the first line.
Order 302 supplies a one-day tasting date under a second label.
The [mapper](../apps/backend/src/orders/squarespace-order.ts) now preserves these answers for Core.

### Glossary

- A **checkout answer** applies to the Order.
- A **line answer** belongs to one Order Line.
- A **delivery decision** records the result for one field on one line and its source.
- **Review** means that the kitchen needs to confirm contradictory answers before using that field.
- A **Service Schedule** records the Customer and delivery dates that the Kitchen User confirms separately.

### Intake flow

1. The Kitchen User opens Lodya and automatic sync retrieves a new purchase.
2. Backend archives the response and reads checkout answers and line answers separately.
3. Core makes a delivery decision for each line.
4. Backend saves the purchase and reports any fields that need review.
5. The Kitchen User checks the dates in Orders and the warnings in the sync details.

B2 covers new purchases.
[B3](2026-12-21-automatic-upgrade-of-existing-purchases.md) persists the evidence and upgrades existing purchases.
[B4](2026-12-21-order-ledger-search-and-dependent-reports.md) proposes to show the evidence beside each affected line.

## Goals

- The kitchen can see different delivery days for two lines with the same SKU.
- A disputed weekday leaves its date blank while the other lines retain their dates.
- The kitchen can find the one-day tasting date without counting a free tasting.
- A repeat sync preserves the confirmed Customer and every saved delivery.

## Requirements

### Squarespace adapter

- SQ-01. Map all answers from the locations below with their source and original line identity.
  Keep the original response in the private archive.
- SQ-02. Interpret calendar options under the [intake rules](2026-12-20-order-intake.md#apis--interfaces).
  Use the kitchen time zone for the purchase date.
- SQ-03. Report conflicts and invalid inputs under the failure contract below.

### Core

- CO-01. Decide each weekday and tasting date independently from the applicable answers.
  Preserve the evidence for review through the append Port.
- CO-02. Choose the destination per line and retain its source.
  Keep the line notes separate from the checkout notes.
- CO-03. Preserve existing report filters, purchased days and Service Schedules.
  Keep manual receipt dates and notes as entered.

### SQLite adapter

- DB-01. Save the ledger values in the existing transaction.
  Preserve existing Orders, local line IDs and the Workbook Seed path.

## Proposed Architecture

```text
Kitchen User --> Browser --> Backend --> Squarespace
                                |
                                +--> Core
                                |
                                +--> SQLite
```

Backend owns the Squarespace labels and the translation of calendar options.
Core owns the delivery decisions.
Backend writes the results to SQLite and returns the sync report.
The browser uses the existing Order Ledger and sync details.

## Key Interactions

```text
Kitchen User       Browser          Backend           Core          SQLite
     | open Lodya     |                |                |              |
     |--------------->| sync           |                |              |
     |                |--------------->| archive page   |              |
     |                |                |------------------------------>|
     |                |                | answers by line|              |
     |                |                |--------------->|              |
     |                |                |<---------------|              |
     |                |                | append via Port               |
     |                |                |------------------------------>|
     |                |                |<------------------------------|
     |                |<---------------| counts and warnings           |
     |                | read Orders    |                |              |
     |                |--------------->|------------------------------>|
     |<---------------|<---------------|<------------------------------|
     | ledger and sync details         |                |              |
```

## Data Model

SQLite already stores the full response and its link to the purchase.
The Order stores the shipping address.
Each Order Line stores the custom address, weekday text, Healthy Meals date, tasting date and combined notes.
B2 adds no columns.
The archive retains the individual answers that the current ledger cannot express.

## APIs / Interfaces

### Squarespace to Backend

| Fact | Checkout `formSubmission` | Line `customizations` |
| --- | --- | --- |
| Weekday | `Delivery Day Next Week` | `Delivery Day Next Week` |
| Tasting date | None | `送餐日期 Meal Delivery Date` or `送餐时期 Meal Delivery Date` |
| Notes | `Note` | `其他备注 Additional Notes` or `Note` |

Use exact labels and trim outer whitespace from answers.
Missing, null and blank answers contribute no value.
Use the [B1 contact fields](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#squarespace-inputs) for addresses.
Keep dietary preferences, allergies and due dates in the archive for later work.

### Backend to Core and the append Port

Keep the provider Order ID and line ID with each line's evidence.
For each answer, preserve its location, text and calendar interpretation where applicable.
A delivery decision distinguishes a resolved value, no answer and review.
A text-only weekday choice counts as a resolved value with no calculated date.
A decision for review carries the competing answers and their sources.
Keep these facts internal to intake.
Use the existing HTTP representations and manual receipt format.

### Failure contract

Keep the [B1 diagnostic prefix and privacy rules](2026-12-21-purchaser-shipping-contact-and-line-recipient.md#failure-contract).
Report one warning per disputed field on each newly added line.
Use the zero-based line index from the response.

| Condition | Diagnostic after the prefix |
| --- | --- |
| Conflicting weekdays | `lineItems[i].deliveryDayNextWeek: conflicting answers` |
| Conflicting tasting dates | `lineItems[i].freeTastingDeliveryDate: conflicting answers` |
| Conflicting custom addresses | Existing B1 warning for `lineItems[i].recipient.address` |
| Invalid weekday text | `deliveryDayNextWeek` |
| Invalid tasting date text | `freeTastingDeliveryDate` |
| Non-text answer | `formSubmission` or `lineItems[i].customizations` at its source |

An invalid answer rejects the whole purchase even when another answer parses.
Backend continues with the next purchase and retains the previous sync checkpoint.
A conflict between valid answers accepts the purchase and permits checkpoint advancement.
Repeated sync of an existing purchase emits no new warnings.

## Behavior & Domain Rules

### Weekdays and tasting dates

Compare the checkout weekday with the answers on each line separately.
Collapse identical trimmed choices and retain each source.
Compare tasting date aliases by the calendar date they represent.

| Answers for one field | Result |
| --- | --- |
| None | Leave the field empty. |
| Checkout only | Apply the checkout weekday to this line. |
| Line only | Use that line's answer. |
| Both agree | Use the common value once. |
| Several distinct values within or across sources | Require review and leave the disputed field and its calculated date empty. |

Only a bare weekday selects a date in the following Monday through Sunday.
Preserve dated weekday choices and the postpartum N/A choice as text under SQ-02.
Use the existing historical correction window and warning for Order 501.
A tasting date supplies no weekday and a weekday supplies no tasting date.
The current ledger uses `freeTastingDeliveryDate` for either tasting product.
Only the configured free SKU qualifies for Free Tastings.
Healthy Meals retains its purchase window and SKU filter even for lines with a blank date.

### Destination and notes

Choose the line's custom address first and the shipping address second.
If both are absent, leave the destination unresolved.
Billing supplies no destination.
A disputed custom address requires review even if shipping has an address.
Keep the original shipping and custom addresses in their respective columns.

Combine the line notes in source order, then the checkout notes in source order.
Keep each distinct trimmed note once per line and separate notes with one space.
Never copy another line's notes.

### Kitchen review

A warning identifies the archived response, purchase position, line position and disputed field.
Until B4, an operator can compare those answers privately against the original purchase.
In B4 the Kitchen User will open the exact Order Line and compare the labeled answers.
For Order 202 the first line will show checkout Monday and line Thursday.
The Kitchen User asks the purchaser to confirm the instruction before arranging delivery.
The imported field stays unresolved.
A confirmed Service Schedule remains independent of the imported instruction.
B2 adds no automatic schedule change or editable override.

## Acceptance Criteria

| ID | Requirements | Verification |
| --- | --- | --- |
| AC-DAYS | SQ-01–02, CO-01, DB-01 | Verify 201 stores Monday 2026-02-16 and Thursday 2026-02-19 on the correct lines and 203 inherits Monday. |
| AC-REVIEW | SQ-01, SQ-03, CO-01, DB-01 | Verify both answers at append for 202, one warning, a blank first weekday and date, and Monday 2026-02-16 on the second line. |
| AC-ALIASES | SQ-01–03, CO-01, CO-03 | Verify 301 has Monday 2026-02-16 and a separate free tasting on 2026-02-21. |
| AC-ONE-DAY | SQ-01–02, CO-03 | Verify 302 has a tasting on 2026-02-28 and stays out of Free Tastings that week. |
| AC-REPEATS | SQ-01–03, CO-01 | Exercise blank answers, equal answers, equivalent date formats, divergent aliases and repeated conflicting answers within one source. |
| AC-CALENDAR | SQ-02–03, CO-01 | Preserve the DST, year rollover, Monday purchase, dated weekday, postpartum and 501 correction checks. |
| AC-CONTACT | SQ-01, CO-02 | Verify both destinations and separate notes for 403, shipping fallback, missing addresses on 303, a disputed address and a line-level `Note`. |
| AC-FAILURE | SQ-03, DB-01 | Test each invalid input above beside a valid purchase and verify exact redacted diagnostics, archive retention, atomicity and checkpoint behavior. |
| AC-REPLAY | CO-01–03, DB-01 | Verify the replay assertions, manual receipts, reports, warning counts and saved schedules across restart. |
| AC-PRIVATE | SQ-01–03, CO-01–02 | On a disposable copy of the [original sample](2026-12-21-squarespace-order-fidelity.md#evidence-behind-the-design), account for 226 line-only weekdays, nine agreements, one conflict and four alternate tasting dates using only aggregate counts. |
| AC-SUITE | SQ-01–03, CO-01–03, DB-01 | Run the offline demo in Chromium and `npm run check` with the existing coverage gates. |

## Reference Implementations

- [Backend mapper](../apps/backend/src/orders/squarespace-order.ts) reads the original answers.
- [Calendar options](../apps/backend/src/orders/delivery-dates.ts) cover local dates and historical exceptions.
- [Delivery decisions](../packages/core/src/delivery.ts) resolve conflicting answers, destinations and notes.
- [Order intake](../packages/core/src/order-intake.ts) owns decisions before append.
- [SQLite intake](../apps/backend/src/sqlite/order-intake.ts) preserves the first purchase.
- [Store replay](../tools/product/tests/fixtures/store-replay.test.mjs) checks independent days, the disputed line and both tasting labels.
- [Healthy Meals](../packages/core/src/healthy-meals.ts) selects lines by purchase date and SKU.
- [Free Tastings](../packages/core/src/free-tastings.ts) selects lines by delivery date and the active free SKU.
