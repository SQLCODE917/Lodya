import { it, expect } from "vitest";
import { healthyMealSkus, SYNC_CATALOG_CONTRACT as sync } from "./catalog.js";
it("selects every Meal Order variant by page ID, including hidden, sold out products", () => {
  const page = { id: "1", urlSlug: "meal-order", isEnabled: true };
  const meal = {
    storePageId: "1",
    isVisible: false,
    variants: [{ sku: " A ", stock: 0 }, { sku: "B" }, { sku: "A" }],
  };
  expect(healthyMealSkus([page], [meal, { storePageId: "2", variants: [{ sku: "C" }] }])).toEqual([
    "A",
    "B",
  ]);
  expect(healthyMealSkus([], [meal])).toBeNull();
  expect(healthyMealSkus([page, page], [meal])).toBeNull();
});
it("accepts only an empty request and a bounded sync report", () => {
  const request = sync.encodeRequest({});
  expect(sync.parseRequest(request).ok).toBe(true);
  expect(sync.parseRequest({ ...request, body: '{"apiKey":"x"}' }).ok).toBe(false);
  const response = sync.encodeResponse({
    status: "updated",
    mealSkusChanged: true,
    products: 1,
    inventory: 0,
  });
  expect(sync.parseResponse(response).ok).toBe(true);
  for (const value of [
    null,
    [],
    { status: "cached", failure: "" },
    { status: "updated", mealSkusChanged: true, products: -1, inventory: 1 },
    { status: "updated", products: 2, inventory: 1 },
    { status: "updated", mealSkusChanged: 1, products: 2, inventory: 1 },
    { status: "unknown", failure: "x" },
  ]) {
    expect(sync.parseResponse({ ...response, body: JSON.stringify(value) }).ok).toBe(false);
  }
});
