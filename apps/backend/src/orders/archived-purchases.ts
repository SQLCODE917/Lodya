import { prepareOrder, type ArchivedPurchase } from "@lodya/core";
import { purchaseDate } from "./delivery-dates.js";
import { array, object, OrderInputError, parseJson } from "./input.js";
import { squarespaceOrder } from "./squarespace-order.js";

// Keep invalid candidates scoped to their purchase. A broken unrelated page cannot veto a match.
export function readArchive(
  pages: Iterable<{ id: number; body: string }>,
  calendar: Intl.DateTimeFormat,
  pending: ReadonlySet<string>,
) {
  const versions = new Map<string, ArchivedPurchase[]>();
  const invalidPages = new Set<number>();
  const invalid = new Map<string, Set<number>>();
  const numbers = new Map<string, Set<string>>();
  for (const { id, body } of pages) {
    let items: unknown[];
    try {
      items = array(object(parseJson(body), "response").result, "result");
    } catch (error) {
      if (!(error instanceof OrderInputError)) throw error;
      invalidPages.add(id);
      continue;
    }
    for (const [position, item] of items.entries()) {
      if (!item || typeof item !== "object" || !("orderNumber" in item)) continue;
      const raw = item as Record<string, unknown>;
      if (
        raw.testmode === true ||
        !(typeof raw.orderNumber === "string" || Number.isSafeInteger(raw.orderNumber))
      )
        continue;
      const number = String(raw.orderNumber).trim();
      if (typeof raw.id === "string") {
        const providerId = raw.id;
        const owners = numbers.get(providerId) ?? new Set<string>();
        owners.add(number);
        numbers.set(providerId, owners);
      }
      if (!pending.has(number)) continue;
      try {
        const mapped = squarespaceOrder(item, calendar, id, position);
        if (!mapped) continue;
        const result = prepareOrder(mapped.order);
        if (result.outcome === "invalid") throw new OrderInputError(result.field);
        const list = versions.get(number) ?? [];
        list.push({
          order: result.order,
          localDate: purchaseDate(result.order.createdOn, calendar),
        });
        versions.set(number, list);
      } catch (error) {
        if (!(error instanceof OrderInputError)) throw error;
        const ids = invalid.get(number) ?? new Set<number>();
        ids.add(id);
        invalid.set(number, ids);
      }
    }
  }
  return {
    versions,
    disputedIds: [...numbers].filter(([, owners]) => owners.size > 1).map(([id]) => id),
    invalid(number: string, responseId: number | null) {
      return responseId === null
        ? invalid.has(number)
        : invalidPages.has(responseId) || invalid.get(number)?.has(responseId) === true;
    },
  };
}
