import { expect, it } from "vitest";
import { squarespaceOrder } from "./squarespace-order.js";

const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const item = { sku: "FOOD", quantity: 2, productName: "Meal" };
const raw = {
  id: "id",
  orderNumber: "121",
  testmode: false,
  createdOn: "2026-03-09T01:00:00Z",
  customerEmail: "example@example.test",
  billingAddress: {
    address1: "1 Lane",
    address2: "Apt 2",
    city: "Town",
    state: "NY",
    postalCode: "10000",
    firstName: "Bill",
    lastName: "B",
    phone: "111",
  },
  shippingAddress: { firstName: "Ship", lastName: "S", phone: "222" },
  formSubmission: [
    { label: "Delivery Day Next Week", value: "Monday" },
    { label: "Note", value: "Handle with care" },
  ],
  lineItems: [item],
};

it("maps multiline purchases and uses the kitchen calendar after a DST change", () => {
  const mapped = squarespaceOrder(
    {
      ...raw,
      lineItems: [
        item,
        {
          ...item,
          customizations: [
            { label: "姓名 Name", value: "Sam O'Neil Jr" },
            { label: "电话 Phone", value: "333" },
            { label: "地址 Address", value: "Office" },
            { label: "其他备注 Additional Notes", value: "Cold" },
            { label: "送餐日期 Meal Delivery Date", value: "Saturday June 8, 2024" },
          ],
        },
      ],
    },
    calendar,
  );
  expect(mapped).toEqual({
    externalId: "id",
    warnings: [],
    order: {
      orderNumber: "121",
      createdOn: raw.createdOn,
      customerEmail: raw.customerEmail,
      firstName: "Sam",
      lastName: "O'Neil Jr",
      billingAddress: "1 Lane Apt 2, Town, NY 10000",
      shippingAddress: null,
      phone: "333",
      lines: [
        {
          ...item,
          freeTastingDeliveryDate: null,
          deliveryDayNextWeek: "Monday",
          healthyMealsDeliveryDate: "2026-03-09",
          recurringCustomerName: null,
          recurringDeliveryAddress: null,
          healthyMealsNote: "Handle with care",
          freeTastingDueDate: null,
        },
        {
          ...item,
          freeTastingDeliveryDate: "2024-06-08",
          deliveryDayNextWeek: "Monday",
          healthyMealsDeliveryDate: "2026-03-09",
          recurringCustomerName: "Sam O'Neil Jr",
          recurringDeliveryAddress: "Office",
          healthyMealsNote: "Cold Handle with care",
          freeTastingDueDate: null,
        },
      ],
    },
  });
});

it("uses the following week for Monday purchases and falls back to shipping then billing", () => {
  expect(
    squarespaceOrder(
      {
        ...raw,
        createdOn: "2026-03-09T16:00:00Z",
        formSubmission: [{ label: "Delivery Day Next Week", value: "Sunday" }],
      },
      calendar,
    )?.order,
  ).toMatchObject({
    firstName: "Ship",
    phone: "222",
    lines: [{ healthyMealsDeliveryDate: "2026-03-22" }],
  });
  expect(
    squarespaceOrder(
      { ...raw, shippingAddress: null, formSubmission: null, orderNumber: 123 },
      calendar,
    )?.order,
  ).toMatchObject({
    firstName: "Bill",
    phone: "111",
    orderNumber: "123",
    lines: [{ healthyMealsDeliveryDate: null, healthyMealsNote: null }],
  });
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
  expect(() => squarespaceOrder({ ...raw, ...changes }, calendar)).toThrowError(new Error(path));
});

function deliveryFields(value: string, createdOn = "2026-03-09T01:00:00Z") {
  const line = { ...item, customizations: [{ label: "送餐日期 Meal Delivery Date", value }] };
  return squarespaceOrder({ ...raw, createdOn, lineItems: [line] }, calendar)?.order.lines[0];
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
    const order = squarespaceOrder(
      { ...raw, formSubmission: [{ label: "Delivery Day Next Week", value }] },
      calendar,
    )?.order;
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
