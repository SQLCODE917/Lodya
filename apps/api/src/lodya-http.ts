import type { RequestListener } from "node:http";

import type {
  CustomerUseCases,
  PlanTemplateUseCases,
  RecipeUseCases,
  SubscriptionUseCases,
} from "@lodya/application";

import { createCustomerHttpHandler } from "./customer-http.js";
import { createRecipeHttpHandler } from "./recipe-http.js";
import { createScheduleHttpHandler } from "./schedule-http.js";

export function createLodyaHttpHandler(
  customerUseCases: CustomerUseCases,
  recipeUseCases: RecipeUseCases,
  planTemplateUseCases: PlanTemplateUseCases,
  subscriptionUseCases: SubscriptionUseCases,
): RequestListener {
  const customerHandler = createCustomerHttpHandler(customerUseCases);
  const recipeHandler = createRecipeHttpHandler(recipeUseCases);
  const scheduleHandler = createScheduleHttpHandler(planTemplateUseCases, subscriptionUseCases);
  return (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
    if (pathname === "/api/customers" || pathname.startsWith("/api/customers/")) {
      customerHandler(request, response);
    } else if (
      pathname === "/api/plan-templates" ||
      pathname.startsWith("/api/plan-templates/") ||
      pathname === "/api/subscriptions" ||
      pathname.startsWith("/api/subscriptions/")
    ) {
      scheduleHandler(request, response);
    } else {
      recipeHandler(request, response);
    }
  };
}
