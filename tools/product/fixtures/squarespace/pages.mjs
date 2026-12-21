import { readdirSync, readFileSync } from "node:fs";

const directories = new Map([
  ["getOrders", "orders/"],
  ["getStorePages", "catalog/store-pages/"],
  ["getProducts", "catalog/products/"],
  ["getInventoryItems", "catalog/inventory/"],
]);

function directory(operation) {
  const path = directories.get(operation);
  if (!path) throw new Error(JSON.stringify({ code: "UNKNOWN_OPERATION", pointer: "" }));
  return new URL(path, import.meta.url);
}

export function pageFiles(operation) {
  return readdirSync(directory(operation), { recursive: true })
    .filter((file) => file.endsWith(".json"))
    .sort();
}

// Parse afresh for each consumer. JSON.parse errors can include fragments of a response.
export function readPage(operation, file) {
  const root = directory(operation);
  try {
    return JSON.parse(readFileSync(new URL(file, root), "utf8"));
  } catch {
    throw new Error(JSON.stringify({ operation, code: "FIELD_VALUE", pointer: "" }));
  }
}
