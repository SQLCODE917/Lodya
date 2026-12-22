import type { Order } from "./order-ledger.js";
import { validOrderTime, type AcceptedOrder, type StorePurchase } from "./order-intake.js";

export type StoredPurchase = Pick<
  Order,
  "orderNumber" | "createdOn" | "customerEmail" | "firstSourceRow"
> &
  Readonly<{
    origin: "squarespace" | "workbook";
    externalId: string | null;
    responseId: number | null;
    lines: readonly Pick<
      Order["lines"][number],
      "sourceRow" | "quantity" | "productName" | "sku"
    >[];
  }>;

export type ArchivedPurchase = Readonly<{
  order: AcceptedOrder<StorePurchase>;
  localDate: string;
}>;

export type MatchFailure =
  | "MISSING_SOURCE"
  | "INVALID_SOURCE"
  | "IDENTITY_MISMATCH"
  | "AMBIGUOUS_VERSION"
  | "LINE_MISMATCH"
  | "AMBIGUOUS_LINE";
type Match =
  | Readonly<{ issue: MatchFailure }>
  | Readonly<{
      order: ArchivedPurchase["order"];
      // Indexed by the original provider line position.
      sourceRows: readonly number[];
    }>;

function product(line: Pick<Order["lines"][number], "quantity" | "productName" | "sku">) {
  return JSON.stringify([line.sku, line.productName, line.quantity]);
}

// Compare UTC timestamps without losing fractional seconds to Date's millisecond precision.
function instant(value: string) {
  return value.replace(/(\.\d*?)0+Z$/, "$1Z").replace(".Z", "Z");
}

function sameTime(saved: StoredPurchase, candidate: ArchivedPurchase) {
  if (saved.origin === "workbook" && /^\d{4}-\d\d-\d\dT00:00:00(?:\.0+)?Z$/.test(saved.createdOn))
    return saved.createdOn.slice(0, 10) === candidate.localDate;
  return (
    validOrderTime(saved.createdOn) &&
    instant(saved.createdOn) === instant(candidate.order.createdOn)
  );
}

// Compare only normalized purchase facts. The summary depends on provider line order.
function version({ order }: ArchivedPurchase) {
  const { customerId, paymentState, fulfillmentStatus } = order.origin;
  const lines = [...order.lines].sort((a, b) => (a.provider.lineId < b.provider.lineId ? -1 : 1));
  return JSON.stringify([
    instant(order.createdOn),
    customerId,
    paymentState,
    fulfillmentStatus,
    order.purchaser,
    order.shipping,
    lines,
  ]);
}

export function matchPurchase(
  saved: StoredPurchase,
  versions: readonly ArchivedPurchase[],
  invalidSource: boolean,
  claimedIds: ReadonlySet<string>,
): Match {
  const workbook = saved.origin === "workbook";
  if (invalidSource) return { issue: "INVALID_SOURCE" };
  const candidates = versions.filter(
    ({ order }) =>
      order.orderNumber === saved.orderNumber &&
      (workbook ||
        (order.origin.responseId === saved.responseId &&
          order.origin.externalId === saved.externalId)),
  );
  const first = candidates.sort(
    (a, b) =>
      a.order.origin.responseId - b.order.origin.responseId ||
      a.order.origin.resultPosition - b.order.origin.resultPosition,
  )[0];
  if (!first) return { issue: workbook ? "MISSING_SOURCE" : "IDENTITY_MISMATCH" };
  const { order } = first;
  if (!workbook && candidates.length !== 1) return { issue: "IDENTITY_MISMATCH" };
  if (candidates.some((c) => !sameTime(saved, c))) return { issue: "IDENTITY_MISMATCH" };
  if (workbook) {
    const email = saved.customerEmail.trim();
    if (
      !email ||
      claimedIds.has(order.origin.externalId) ||
      candidates.some(
        (c) =>
          c.order.origin.externalId !== order.origin.externalId ||
          c.order.purchaser.email !== email,
      )
    )
      return { issue: "IDENTITY_MISMATCH" };
    if (candidates.length > 1 && new Set(candidates.map(version)).size > 1)
      return { issue: "AMBIGUOUS_VERSION" };
  }
  return matchLines(saved, order);
}

function matchLines(saved: StoredPurchase, order: ArchivedPurchase["order"]): Match {
  if (order.lines.length !== saved.lines.length) return { issue: "LINE_MISMATCH" };
  const products = order.lines.map(product);
  if (saved.origin === "squarespace") {
    if (
      saved.lines.some(
        (line, i) => line.sourceRow !== saved.firstSourceRow + i || product(line) !== products[i],
      )
    )
      return { issue: "LINE_MISMATCH" };
    return { order, sourceRows: saved.lines.map((line) => line.sourceRow) };
  }
  // Check the full multiset before deciding if there is exactly one pairing.
  const groups = new Map<string, number[]>();
  for (const line of saved.lines) {
    const key = product(line);
    const rows = groups.get(key) ?? [];
    rows.push(line.sourceRow);
    groups.set(key, rows);
  }
  const sourceRows: number[] = [];
  for (const key of products) {
    const row = groups.get(key)?.pop();
    if (row === undefined) return { issue: "LINE_MISMATCH" };
    sourceRows.push(row);
  }
  if (groups.size !== products.length) return { issue: "AMBIGUOUS_LINE" };
  return { order, sourceRows };
}
