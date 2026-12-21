import { checkCollection, checkCurrentLine } from "./order-links.mjs";
import { loadContract } from "./contract.mjs";
import { pageFiles, readPage } from "./pages.mjs";

const validate = loadContract();
const originals = pageFiles("getOrders").flatMap((file) => readPage("getOrders", file).result);
const variants = new Map();
for (const file of pageFiles("getProducts")) {
  for (const product of readPage("getProducts", file).products)
    for (const variant of product.variants) variants.set(variant.id, { product, variant });
}

export function checkedOrders(result) {
  const page = {
    result,
    pagination: { hasNextPage: false, nextPageCursor: null, nextPageUrl: null },
  };
  const error = validate("getOrders", page);
  if (error) throw new Error(JSON.stringify(error));
  const issue = checkCollection([page]);
  if (issue)
    throw new Error(
      JSON.stringify({ operation: "getOrders", code: issue.code, pointer: issue.pointer }),
    );
  for (const [i, order] of result.entries()) {
    const fail = (field, code = "REFERENCE_MISMATCH") => {
      throw new Error(
        JSON.stringify({ operation: "getOrders", code, pointer: `/result/${i}/${field}` }),
      );
    };
    if (!Number.isFinite(Date.parse(order.modifiedOn))) fail("modifiedOn", "FIELD_VALUE");
    for (const [j, line] of order.lineItems.entries()) {
      checkCurrentLine(line, variants.get(line.variantId), (field, code) =>
        fail(`lineItems/${j}/${field}`, code),
      );
    }
  }
  return result;
}

export function exampleOrder(source, number = source) {
  const order = structuredClone(originals.find((row) => row.orderNumber === String(source)));
  if (!order) throw new Error("UNKNOWN_ORDER_EXAMPLE");
  if (number !== source) {
    order.id = `order-${number}`;
    order.orderNumber = String(number);
    for (const [i, line] of order.lineItems.entries()) line.id = `line-${number}-${i}`;
  }
  return order;
}

// These examples have no taxes, discounts or shipping charges.
export function reprice(order) {
  const total = order.lineItems.reduce(
    (sum, line) => sum + line.quantity * Number(line.unitPricePaid.value),
    0,
  );
  order.subtotal.value = order.grandTotal.value = total.toFixed(2);
  return order;
}

export function purchaseRange(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => exampleOrder(203, first + i));
}

export function weeklyOrders() {
  const plan = exampleOrder(403);
  plan.lineItems[0].quantity = 8;
  const orders = [reprice(plan)];
  for (const [i, date] of ["2026-12-18", "2026-12-24"].entries()) {
    const meal = exampleOrder(203, 601 + i);
    meal.createdOn = meal.modifiedOn = `${date}T14:00:00.000Z`;
    meal.billingAddress.firstName = meal.shippingAddress.firstName = i ? "Juniper" : "Maple";
    meal.formSubmission[0].value = "Thursday";
    const tasting = exampleOrder(301, 611 + i);
    tasting.lineItems.shift();
    tasting.createdOn = tasting.modifiedOn = "2026-12-09T14:00:00.000Z";
    tasting.shippingAddress = tasting.shippingOptionName = tasting.shippingOptionServiceType = null;
    tasting.shippingLines = [];
    const name = i ? "Iris Field" : "Tulip Field";
    tasting.lineItems[0].customizations = [
      { label: "姓名 Name", value: name },
      { label: "送餐日期 Meal Delivery Date", value: date },
    ];
    for (const order of [meal, tasting]) {
      order.customerId = `buyer-${order.orderNumber}`;
      order.customerEmail = `${order.customerId}@example.test`;
    }
    orders.push(meal, reprice(tasting));
  }
  return orders;
}
