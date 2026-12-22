import { expect, it } from "vitest";
import { ledgerOrder, purchaseNames, searchText } from "./order-review.js";
import { ORDER_LEDGER_CONTRACT } from "./order-ledger.js";
import { deriveHealthyMeals, HEALTHY_MEALS_CONTRACT } from "./healthy-meals.js";
import { deriveFreeTastings, FREE_TASTINGS_CONTRACT } from "./free-tastings.js";

const line = {
  sourceRow: 2,
  quantity: 1,
  productName: "Meals",
  sku: "A",
  freeTastingDeliveryDate: "2026-02-10",
  deliveryDayNextWeek: null,
  healthyMealsDeliveryDate: null,
  recurringDeliveryAddress: "North",
  recurringCustomerName: "Nova Fern",
  healthyMealsNote: null,
  freeTastingDueDate: null,
};
const order = {
  orderNumber: "403",
  firstSourceRow: 2,
  customerEmail: "buyer@example.test",
  firstName: "Nova",
  lastName: "Fern",
  billingAddress: "Billing",
  shippingAddress: "Ship",
  phone: "",
  createdOn: "2026-02-09",
  lines: [
    line,
    {
      ...line,
      sourceRow: 3,
      recurringDeliveryAddress: "South",
      recurringCustomerName: "Vale Birch",
    },
    { ...line, sourceRow: 4, recurringCustomerName: null, recurringDeliveryAddress: null },
  ],
};
const roles = {
  purchaser: { name: "Indigo Moss", phone: "111" },
  shipping: { name: "Glen Bay", phone: "222" },
  paymentState: "PAID",
  fulfillmentStatus: "PENDING",
  issue: null,
};
const facts = { recipientPhone: null, recipientEmail: null, review: [] };
const normalized = {
  ...order,
  ...roles,
  lines: order.lines.map((line) => ({
    ...line,
    ...facts,
    recipientPhone: line.sourceRow === 3 ? "333" : null,
  })),
};
const purchase = ledgerOrder(normalized, ["  Ada   Chan ", "ada chan"]);
const filters = {
  load: () => ({
    planningDateFrom: "2026-02-09",
    planningDateTo: "2026-02-16",
    healthyMealSkus: ["A"],
    freeTastingSkus: ["A"],
    oneDayTastingSkus: [],
  }),
};
const port = { hasOrders: () => true, candidates: () => [purchase] };
it("keeps first spellings and searches every name across lines", () => {
  expect(purchase.names).toEqual([
    "Nova Fern",
    "Vale Birch",
    "Indigo Moss",
    "Glen Bay",
    "Ada Chan",
  ]);
  expect(searchText("  ADA   Chan ")).toBe("ada chan");
  expect(purchaseNames(["  ", "One", "one", "姓名"])).toEqual(["One", "姓名"]);
});
it("chooses a contact per line and gives both reports the same destination", async () => {
  const expected = [
    {
      sourceRow: 2,
      firstName: "Nova",
      phone: "",
      contactRole: "recipient",
      destination: { source: "line", address: "North" },
    },
    {
      sourceRow: 3,
      firstName: "Vale",
      phone: "333",
      contactRole: "recipient",
      destination: { source: "line", address: "South" },
    },
    {
      sourceRow: 4,
      firstName: "Glen",
      phone: "222",
      contactRole: "shipping",
      destination: { source: "shipping", address: "Ship" },
    },
  ];
  expect(await deriveHealthyMeals(port, filters)).toMatchObject(expected);
  expect(await deriveFreeTastings(port, filters)).toMatchObject(expected);
  const single = { ...normalized, lines: normalized.lines.slice(2) };
  expect(ledgerOrder({ ...single, shipping: null }).lines[0]?.contact?.name).toBe("Indigo Moss");
  expect(ledgerOrder({ ...single, purchaser: null, shipping: null }).lines[0]?.contact).toBeNull();
});
it("rejects extra fields and inconsistent review states across read contracts", async () => {
  const bad = { ok: false, diagnostic: { code: "INVALID_RESPONSE" } };
  const check = (value: unknown) =>
    ORDER_LEDGER_CONTRACT.parseResponse({
      ...ORDER_LEDGER_CONTRACT.encodeResponse({ orders: [], total: 0, page: 0 }),
      body: JSON.stringify({ orders: [value], page: 0, total: 1 }),
    });
  expect(check(purchase)).toEqual({ ok: true, value: { orders: [purchase], total: 1, page: 0 } });
  for (const extra of [
    { providerId: "hidden" },
    { issue: "unrecognized" },
    { purchaser: { ...roles.purchaser, id: "hidden" } },
    { names: [null] },
  ])
    expect(check({ ...purchase, ...extra })).toMatchObject(bad);
  for (const extra of [
    { destination: { source: "other", address: null } },
    { recipientEmail: 9 },
    { review: [{ field: "name", answers: [] }] },
    { contact: { role: "recipient", name: "Vale", phone: "111" } },
    {
      review: [
        {
          field: "address",
          answers: ["A", "B"].map((text) => ({ text, label: "Address", source: "line" })),
        },
      ],
    },
  ])
    expect(check({ ...purchase, lines: [{ ...purchase.lines[0], ...extra }] })).toMatchObject(bad);
  const healthy = await deriveHealthyMeals(port, filters);
  if ("state" in healthy) throw Error("missing");
  const free = await deriveFreeTastings(port, filters);
  for (const [contract, rows] of [
    [HEALTHY_MEALS_CONTRACT, healthy],
    [FREE_TASTINGS_CONTRACT, free],
  ] as const) {
    const wire = contract.encodeResponse([]);
    expect(contract.parseResponse({ ...wire, body: JSON.stringify(rows) })).toEqual({
      ok: true,
      value: rows,
    });
    for (const extra of [
      { contactRole: "vendor" },
      { reviewFields: ["address"] },
      { providerId: "secret" },
      { reviewFields: ["name"] },
      { sourceRow: 0 },
    ])
      expect(
        contract.parseResponse({ ...wire, body: JSON.stringify([{ ...rows[0], ...extra }]) }),
      ).toMatchObject(bad);
  }
});
