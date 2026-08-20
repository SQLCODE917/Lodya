import type { RequestListener } from "node:http";

import type {
  CustomerUseCases,
  KitchenPlanUseCases,
  PlanTemplateUseCases,
  RecipeUseCases,
  SubscriptionUseCases,
} from "@lodya/application";

import { createCustomerHttpHandler } from "./customer-http.js";
import { createKitchenPlanHttpHandler } from "./kitchen-plan-http.js";
import { createRecipeHttpHandler } from "./recipe-http.js";
import { createScheduleHttpHandler } from "./schedule-http.js";

export function createLodyaHttpHandler(
  customerUseCases: CustomerUseCases,
  recipeUseCases: RecipeUseCases,
  planTemplateUseCases: PlanTemplateUseCases,
  subscriptionUseCases: SubscriptionUseCases,
  kitchenPlanUseCases?: KitchenPlanUseCases,
): RequestListener {
  const customerHandler = createCustomerHttpHandler(customerUseCases);
  const recipeHandler = createRecipeHttpHandler(recipeUseCases);
  const scheduleHandler = createScheduleHttpHandler(planTemplateUseCases, subscriptionUseCases);
  const kitchenPlanHandler =
    kitchenPlanUseCases === undefined
      ? undefined
      : createKitchenPlanHttpHandler(kitchenPlanUseCases);
  return (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://lodya.local").pathname;
    if (
      kitchenPlanHandler !== undefined &&
      (pathname === "/api/kitchen-plans" || pathname.startsWith("/api/kitchen-plans/"))
    ) {
      kitchenPlanHandler(request, response);
    } else if (pathname === "/api/customers" || pathname.startsWith("/api/customers/")) {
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
