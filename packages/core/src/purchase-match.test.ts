import { expect, it } from "vitest";
import { matchPurchase, type ArchivedPurchase, type StoredPurchase } from "./purchase-match.js";
import { resolveDelivery, resolveDestination } from "./delivery.js";

const contact = {
  firstName: "Buyer",
  lastName: null,
  phone: null,
  address: null,
  email: "guest@example.test",
};
const bowl = { sku: "MEAL", productName: "Bowl", quantity: 1 };
const first = {
  ...bowl,
  provider: { lineId: "a", productId: "meal", variantId: "bowl" },
  recipient: null,
  destination: resolveDestination([], null),
  freeTastingDueDate: null,
  ...resolveDelivery({ weekdays: [], tastings: [], notes: [] }),
};
const second = { ...first, provider: { ...first.provider, lineId: "b" } };
const order: ArchivedPurchase["order"] = {
  orderNumber: "201",
  createdOn: "2026-02-10T01:00:00.000Z",
  purchaser: contact,
  shipping: null,
  summary: { firstName: "Buyer", lastName: "", phone: "" },
  origin: {
    kind: "squarespace",
    externalId: "shop-201",
    responseId: 3,
    resultPosition: 5,
    customerId: null,
    paymentState: "PAID",
    fulfillmentStatus: "PENDING",
  },
  lines: [first, second],
};
const evidence = { order, localDate: "2026-02-09" };
const saved: StoredPurchase = {
  origin: "squarespace",
  responseId: 3,
  externalId: "shop-201",
  orderNumber: "201",
  customerEmail: "guest@example.test",
  createdOn: "2026-02-10T01:00:00Z",
  firstSourceRow: 10,
  lines: [
    { ...bowl, sourceRow: 10 },
    { ...bowl, sourceRow: 11 },
  ],
};
const workbook: StoredPurchase = {
  ...saved,
  origin: "workbook",
  createdOn: "2026-02-09T00:00:00Z",
  responseId: null,
  externalId: null,
};
const claimed = new Set<string>();

it("requires the saved response and a unique record even when another version looks identical", () => {
  const other = { ...evidence, order: { ...order, origin: { ...order.origin, responseId: 2 } } };
  expect(matchPurchase(saved, [other, evidence], false, claimed)).toEqual({
    order,
    sourceRows: [10, 11],
  });
  expect(matchPurchase(saved, [other], false, claimed)).toEqual({ issue: "IDENTITY_MISMATCH" });
  expect(matchPurchase(saved, [evidence, evidence], false, claimed)).toEqual({
    issue: "IDENTITY_MISMATCH",
  });
  expect(matchPurchase(saved, [], true, claimed)).toEqual({ issue: "INVALID_SOURCE" });
  expect(matchPurchase({ ...saved, firstSourceRow: 9 }, [evidence], false, claimed)).toEqual({
    issue: "LINE_MISMATCH",
  });
  expect(matchPurchase({ ...saved, lines: [] }, [evidence], false, claimed)).toEqual({
    issue: "LINE_MISMATCH",
  });
  expect(
    matchPurchase({ ...saved, createdOn: "2026-02-10T01:00:00.0001Z" }, [evidence], false, claimed),
  ).toEqual({ issue: "IDENTITY_MISMATCH" });
});

it("requires a unique Workbook pairing, local calendar day, email and unclaimed provider ID", () => {
  const check = (changes: Partial<StoredPurchase>, owners = claimed) =>
    matchPurchase({ ...workbook, ...changes }, [evidence], false, owners);
  expect(check({})).toEqual({ issue: "AMBIGUOUS_LINE" });
  expect(check({ createdOn: saved.createdOn })).toEqual({ issue: "AMBIGUOUS_LINE" });
  expect(check({ createdOn: "2026-02-10T00:00:00Z" })).toEqual({ issue: "IDENTITY_MISMATCH" });
  for (const customerEmail of ["", "other@example.test"])
    expect(check({ customerEmail })).toEqual({ issue: "IDENTITY_MISMATCH" });
  expect(check({}, new Set(["shop-201"]))).toEqual({ issue: "IDENTITY_MISMATCH" });
  expect(check({ lines: saved.lines.map((l) => ({ ...l, quantity: 2 })) })).toEqual({
    issue: "LINE_MISMATCH",
  });
  expect(matchPurchase(workbook, [], false, claimed)).toEqual({ issue: "MISSING_SOURCE" });
});

it("compares versions by provider line and selects the earliest equivalent response and position", () => {
  const two = { ...second, quantity: 2 };
  const original = { ...order, lines: [first, two] };
  const earlier = { ...evidence, order: original };
  const later = {
    ...evidence,
    order: { ...original, lines: [two, first], origin: { ...order.origin, resultPosition: 7 } },
  };
  const record = {
    ...workbook,
    lines: [
      { ...bowl, sourceRow: 20, quantity: 2 },
      { ...bowl, sourceRow: 21 },
    ],
    firstSourceRow: 20,
  };
  expect(matchPurchase(record, [later, earlier], false, claimed)).toEqual({
    order: original,
    sourceRows: [21, 20],
  });
  for (const origin of [
    { ...order.origin, externalId: "other" },
    { ...order.origin, paymentState: "REFUNDED" },
  ]) {
    const changed = { ...later, order: { ...later.order, origin } };
    expect(matchPurchase(record, [earlier, changed], false, claimed)).toEqual({
      issue: origin.externalId === "other" ? "IDENTITY_MISMATCH" : "AMBIGUOUS_VERSION",
    });
  }
});
