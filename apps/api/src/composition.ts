import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import type { RequestListener } from "node:http";
import { dirname } from "node:path";

import { openSqliteLodyaStore } from "@lodya/adapters";
import {
  createActiveSubscriptionQuery,
  createCustomerUseCases,
  createExactKitchenDayPlanner,
  createGenerateKitchenDayPlanUseCase,
  createKitchenPlanUseCases,
  createPlanningScopeBuilder,
  createPlanTemplateUseCases,
  createRecipeUseCases,
  createSubscriptionUseCases,
} from "@lodya/application";
import type { PlanRevisionId } from "@lodya/domain";

import { createLodyaHttpHandler } from "./lodya-http.js";

export type LodyaApplication = Readonly<{
  apiHandler: RequestListener;
  close(): void;
}>;

export async function openLodyaApplication(databasePath: string): Promise<LodyaApplication> {
  if (databasePath !== ":memory:") await mkdir(dirname(databasePath), { recursive: true });
  const store = openSqliteLodyaStore(databasePath);
  const activeSubscriptions = createActiveSubscriptionQuery(
    store.subscriptionRepository,
    store.customerRepository,
    store.planTemplateRepository,
  );
  const planningScope = createPlanningScopeBuilder(
    activeSubscriptions,
    store.recipeRepository,
    store.kitchenPlanRepository,
  );
  const generation = createGenerateKitchenDayPlanUseCase(
    planningScope,
    createExactKitchenDayPlanner(),
  );
  const kitchenPlans = createKitchenPlanUseCases({
    repository: store.kitchenPlanRepository,
    generation,
    scopeBuilder: planningScope,
    revisionIdFactory: {
      createPlanRevisionId: () => randomUUID() as PlanRevisionId,
    },
  });

  return {
    apiHandler: createLodyaHttpHandler(
      createCustomerUseCases(store.customerRepository),
      createRecipeUseCases(store.recipeRepository),
      createPlanTemplateUseCases(store.planTemplateRepository, store.recipeRepository),
      createSubscriptionUseCases(
        store.subscriptionRepository,
        store.customerRepository,
        store.planTemplateRepository,
      ),
      kitchenPlans,
    ),
    close: () => store.close(),
  };
}
