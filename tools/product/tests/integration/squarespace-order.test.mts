import { checkedOrders, exampleOrder } from "../../fixtures/squarespace/variations.mjs";

import { expect, it } from "vitest";
import { appendOrder, type AcceptedOrder } from "@lodya/core";
import { squarespaceOrder } from "../../../../apps/backend/src/orders/squarespace-order.js";

const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function mappedOrder(input: ReturnType<typeof exampleOrder>) {
  checkedOrders([input]);
  const mapped = squarespaceOrder(input, calendar, 42, 0);
  if (!mapped) throw Error("Expected a live Order");
  const saved: AcceptedOrder[] = [];
  expect(
    appendOrder(mapped.order, {
      append(order) {
        saved.push(order);
        return "added";
      },
    }),
  ).toEqual({ outcome: "added" });
  if (!saved[0]) throw Error("Expected an accepted Order");
  return saved[0];
}
const raw = exampleOrder(203);
raw.createdOn = raw.modifiedOn = "2026-03-09T01:00:00Z";
raw.shippingAddress.firstName = "Ship";
raw.shippingAddress.phone = "222";
const item = raw.lineItems[0];
checkedOrders([raw]);

it("maps multiline purchases and uses the kitchen calendar after a DST change", () => {
  const input = exampleOrder(301);
  input.createdOn = input.modifiedOn = raw.createdOn;
  input.billingAddress.address2 = "Apt 2";
  input.formSubmission = [...raw.formSubmission, { label: "Note", value: "Handle with care" }];
  input.lineItems[1].customizations = [
    { label: "姓名 Name", value: "Sam O'Neil Jr" },
    { label: "电话 Phone", value: "333" },
    { label: "地址 Address", value: "Office" },
    { label: "其他备注 Additional Notes", value: "Cold" },
    { label: "送餐日期 Meal Delivery Date", value: "Saturday June 8, 2024" },
  ];
  const monday = {
    source: "checkout",
    label: "Delivery Day Next Week",
    text: "Monday",
    date: "2026-03-09",
  };
  const note = { source: "checkout", label: "Note", text: "Handle with care" };
  expect(mappedOrder(input)).toEqual({
    origin: {
      kind: "squarespace",
      externalId: "order-301",
      responseId: 42,
      resultPosition: 0,
      customerId: "buyer-4",
      paymentState: "PAID",
      fulfillmentStatus: "PENDING",
    },
    orderNumber: "301",
    createdOn: raw.createdOn,
    summary: { firstName: "Sam", lastName: "O'Neil Jr", phone: "333" },
    purchaser: {
      firstName: "Linden",
      lastName: "Frost",
      email: "buyer4@example.test",
      phone: "+1 212 555 0104",
      address: "4 Sample Lane Apt 2, Sampleton, NY 10001",
    },
    shipping: {
      firstName: "Linden",
      lastName: "Frost",
      phone: "+1 212 555 0104",
      address: "4 Sample Lane, Sampleton, NY 10001",
    },
    lines: [
      {
        destination: { source: "shipping", address: "4 Sample Lane, Sampleton, NY 10001" },
        delivery: {
          weekday: "resolved",
          tasting: "missing",
          weekdays: [{ ...monday, source: "line" }, monday],
          tastings: [],
          notes: [note],
        },
        sku: "PHYSICAL-1",
        productName: "Rice bowl",
        quantity: 1,
        freeTastingDeliveryDate: null,
        deliveryDayNextWeek: "Monday",
        healthyMealsDeliveryDate: "2026-03-09",
        provider: { lineId: "line-301-a", productId: "p-physical", variantId: "v-physical" },
        recipient: null,
        healthyMealsNote: "Handle with care",
        freeTastingDueDate: null,
      },
      {
        destination: { source: "line", address: "Office" },
        delivery: {
          weekday: "resolved",
          tasting: "resolved",
          weekdays: [monday],
          tastings: [
            {
              source: "line",
              label: "送餐日期 Meal Delivery Date",
              text: "Saturday June 8, 2024",
              date: "2024-06-08",
            },
          ],
          notes: [{ source: "line", label: "其他备注 Additional Notes", text: "Cold" }, note],
        },
        sku: "TASTE-FREE",
        productName: "Free tasting",
        quantity: 1,
        freeTastingDeliveryDate: "2024-06-08",
        deliveryDayNextWeek: "Monday",
        healthyMealsDeliveryDate: "2026-03-09",
        provider: { lineId: "line-301-b", productId: "p-free", variantId: "v-free" },
        recipient: { name: "Sam O'Neil Jr", phone: "333", email: null, address: "Office" },
        healthyMealsNote: "Cold Handle with care",
        freeTastingDueDate: null,
      },
    ],
  });
});

it("uses the following week for Monday purchases and falls back to shipping then billing", () => {
  expect(
    mappedOrder({
      ...raw,
      createdOn: "2026-03-09T16:00:00Z",
      modifiedOn: "2026-03-09T16:00:00Z",
      formSubmission: [{ label: "Delivery Day Next Week", value: "Sunday" }],
    }),
  ).toMatchObject({
    summary: { firstName: "Ship", phone: "222" },
    lines: [{ healthyMealsDeliveryDate: "2026-03-22" }],
  });
  expect(mappedOrder({ ...raw, shippingAddress: null, formSubmission: null })).toMatchObject({
    summary: { firstName: "Ari", phone: "+1 212 555 0102" },
    shipping: null,
    lines: [{ healthyMealsDeliveryDate: null, healthyMealsNote: null }],
  });
});

it("keeps the gift card purchaser without inventing a shipping contact or recipient", () => {
  expect(mappedOrder(exampleOrder(303))).toMatchObject({
    purchaser: { firstName: "Indigo", lastName: "Moss" },
    summary: { firstName: "Indigo", lastName: "Moss", phone: "+1 212 555 0105" },
    shipping: null,
    lines: [{ recipient: null, destination: { source: "missing", address: null } }],
  });
});

it("tolerates a legacy numeric identifier outside the provider contract", () => {
  expect(squarespaceOrder({ ...raw, orderNumber: 123 }, calendar, 42, 0)?.order.orderNumber).toBe(
    "123",
  );
});

it.each([
  [{ id: " " }, "id"],
  [{ createdOn: "invalid" }, "createdOn"],
  [{ testmode: "false" }, "testmode"],
  [{ lineItems: {} }, "lineItems"],
  [
    { formSubmission: [{ label: "Delivery Day Next Week", value: "Not a day" }] },
    "deliveryDayNextWeek",
  ],
  [
    {
      lineItems: [
        { ...item, customizations: [{ label: "送餐日期 Meal Delivery Date", value: "invalid" }] },
      ],
    },
    "freeTastingDeliveryDate",
  ],
  [{ billingAddress: 42 }, "billingAddress"],
] as const)("identifies invalid Squarespace fields %#", (changes, path) => {
  expect(() => squarespaceOrder({ ...raw, ...changes }, calendar, 42, 0)).toThrowError(
    new Error(path),
  );
});

function deliveryFields(value: string, createdOn = "2026-03-09T01:00:00Z") {
  const line = { ...item, customizations: [{ label: "送餐日期 Meal Delivery Date", value }] };
  return mappedOrder({ ...raw, createdOn, modifiedOn: createdOn, lineItems: [line] })?.lines[0];
}

it.each([
  ["9/5/2026", "2026-09-05"],
  [" 02/29/2024 ", "2024-02-29"],
  ["2026-04-12", "2026-04-12"],
  ["Feb 6, 2026", "2026-02-06"],
  ["Friday, Feb 6, 2026", "2026-02-06"],
  ["Monday March 16", "2026-03-16"],
  ["", null],
])("reads a delivery option %s as a calendar date", (value, expected) => {
  expect(deliveryFields(value as string)?.freeTastingDeliveryDate).toBe(expected);
});

it("uses the local purchase date for yearless options across New Year", () => {
  expect(
    deliveryFields("Thursday December 31", "2027-01-01T01:00:00Z")?.freeTastingDeliveryDate,
  ).toBe("2026-12-31");
  expect(deliveryFields("Friday January 1", "2026-12-28T15:00:00Z")?.freeTastingDeliveryDate).toBe(
    "2027-01-01",
  );
});

it.each([
  "2/29/2025",
  "Apr 31, 2024",
  "Jax 12, 2024",
  "March 16",
  "Friday March 16",
  "Friday March 16, 2026",
  "Monday March 16, 20266",
  "13/1/2025",
])("rejects ambiguous or impossible dates %s", (value) => {
  expect(() => deliveryFields(value)).toThrowError(new Error("freeTastingDeliveryDate"));
});

it.each(["N/A - This is a Postpartum Meal order", "Thursday 7/17", "Tuesday 7/22"])(
  "retains %s without inventing a next-week date",
  (value) => {
    const order = mappedOrder({
      ...raw,
      formSubmission: [{ label: "Delivery Day Next Week", value }],
    });
    expect(order?.lines[0]).toMatchObject({
      deliveryDayNextWeek: value,
      healthyMealsDeliveryDate: null,
    });
  },
);

it("rejects the historical typo outside the affected period", () => {
  expect(() => deliveryFields("Saturday November 9, 20204")).toThrowError(
    new Error("freeTastingDeliveryDate"),
  );
});

it("carries both weekday answers on just the disputed line through append", () => {
  const order = mappedOrder(exampleOrder(202));
  expect(order.lines).toMatchObject([
    {
      provider: { lineId: "line-202-a" },
      delivery: {
        weekday: "review",
        weekdays: [
          { source: "line", text: "Thursday", date: "2026-02-19" },
          { source: "checkout", text: "Monday", date: "2026-02-16" },
        ],
      },
      deliveryDayNextWeek: null,
      healthyMealsDeliveryDate: null,
    },
    {
      provider: { lineId: "line-202-b" },
      delivery: { weekday: "resolved", weekdays: [{ source: "checkout", text: "Monday" }] },
      healthyMealsDeliveryDate: "2026-02-16",
    },
  ]);
});

it("keeps equivalent tasting aliases and merges distinct line notes before checkout notes", () => {
  const order = exampleOrder(302);
  order.formSubmission = [
    { label: "Note", value: " Call " },
    { label: "Note", value: "Gate" },
  ];
  order.lineItems[0].customizations.push(
    { label: "送餐日期 Meal Delivery Date", value: " 02/28/2026 " },
    { label: "送餐时期 Meal Delivery Date", value: "  " },
    { label: "其他备注 Additional Notes", value: " Door " },
    { label: "Note", value: "Gate" },
    { label: "Note", value: "Door" },
    { label: "Delivery Day Next Week", value: " " },
    { label: "Delivery Day Next Week ", value: "Monday" },
  );
  expect(mappedOrder(order).lines[0]).toMatchObject({
    freeTastingDeliveryDate: "2026-02-28",
    healthyMealsNote: "Door Gate Call",
    deliveryDayNextWeek: null,
    delivery: {
      tasting: "resolved",
      weekday: "missing",
      tastings: [
        { date: "2026-02-28", text: "Saturday February 28, 2026" },
        { date: "2026-02-28", text: "02/28/2026" },
      ],
    },
  });
});

it("ignores missing and null answers without hiding a later valid value", () => {
  const order = exampleOrder(301);
  const label = "Delivery Day Next Week";
  const input = {
    ...order,
    formSubmission: [{ label }, { label, value: null }, { label, value: "  Monday " }],
  };
  expect(squarespaceOrder(input, calendar, 42, 0)?.order.lines[0]).toMatchObject({
    deliveryDayNextWeek: "Monday",
    healthyMealsDeliveryDate: "2026-02-16",
  });
});
