import { jsonExchange } from "./network-contract.js";

type StorePage = Readonly<{ id: string; urlSlug: string }>;
type Product = Readonly<{ storePageId: string; variants: readonly { sku: string }[] }>;

// Visibility and stock describe today's storefront, not which products a customer bought.
export function healthyMealSkus(
  pages: readonly StorePage[],
  products: readonly Product[],
): string[] | null {
  const matches = pages.filter((page) => page.urlSlug === "meal-order");
  const page = matches[0];
  if (!page || matches.length !== 1) return null;
  return [
    ...new Set(
      products
        .filter((product) => product.storePageId === page.id)
        .flatMap((product) =>
          product.variants.map((variant) => variant.sku.trim()).filter(Boolean),
        ),
    ),
  ];
}

export type CatalogSyncReport =
  | Readonly<{ status: "updated"; mealSkusChanged: boolean; products: number; inventory: number }>
  | Readonly<{ status: "cached" | "unavailable"; failure: string }>;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export const SYNC_CATALOG_CONTRACT = jsonExchange(
  "POST",
  "/api/catalog/sync",
  "catalog sync",
  (value): value is Record<string, never> => record(value) && Object.keys(value).length === 0,
  (value): value is CatalogSyncReport => {
    if (!record(value)) return false;
    if (value.status === "updated")
      return (
        Object.keys(value).length === 4 &&
        typeof value.mealSkusChanged === "boolean" &&
        [value.products, value.inventory].every(
          (count) => typeof count === "number" && Number.isSafeInteger(count) && count >= 0,
        )
      );
    return (
      Object.keys(value).length === 2 &&
      (value.status === "unavailable" || value.status === "cached") &&
      typeof value.failure === "string" &&
      value.failure.length > 0
    );
  },
);
