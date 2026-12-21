// Each successful list operation has one endpoint, fixture directory and response array.
export const operations = new Map([
  ["getOrders", { path: "/1.0/commerce/orders", directory: "orders/", field: "result" }],
  [
    "getStorePages",
    { path: "/1.0/commerce/store_pages", directory: "catalog/store-pages/", field: "storePages" },
  ],
  [
    "getProducts",
    { path: "/v2/commerce/products", directory: "catalog/products/", field: "products" },
  ],
  [
    "getInventoryItems",
    { path: "/1.0/commerce/inventory", directory: "catalog/inventory/", field: "inventory" },
  ],
]);
