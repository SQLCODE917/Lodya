import type { RequestListener } from "node:http";

import type { CustomerUseCases, RecipeUseCases } from "@lodya/application";

import { createCustomerHttpHandler } from "./customer-http.js";
import { createRecipeHttpHandler } from "./recipe-http.js";

export function createLodyaHttpHandler(
  customerUseCases: CustomerUseCases,
  recipeUseCases: RecipeUseCases,
): RequestListener {
  const customerHandler = createCustomerHttpHandler(customerUseCases);
  const recipeHandler = createRecipeHttpHandler(recipeUseCases);
  return (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
    if (pathname === "/api/customers" || pathname.startsWith("/api/customers/")) {
      customerHandler(request, response);
    } else {
      recipeHandler(request, response);
    }
  };
}
