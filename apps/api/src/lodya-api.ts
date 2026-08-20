import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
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

export type StartLodyaApiOptions = Readonly<{
  databasePath: string;
  host?: string;
  port?: number;
}>;

export type LodyaApiRuntime = Readonly<{
  origin: string;
  close(): Promise<void>;
}>;

export async function startLodyaApi(options: StartLodyaApiOptions): Promise<LodyaApiRuntime> {
  if (options.databasePath !== ":memory:")
    await mkdir(dirname(options.databasePath), { recursive: true });
  const store = openSqliteLodyaStore(options.databasePath);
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
  const server = createServer(
    createLodyaHttpHandler(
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
  );
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 8001;

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        resolve();
      });
    });
  } catch (error) {
    store.close();
    throw error;
  }

  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    store.close();
    throw new Error("Lodya API did not expose a TCP address.");
  }

  let closed = false;
  return {
    origin: `http://${host}:${address.port}`,
    async close() {
      if (closed) return;
      closed = true;
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      });
      store.close();
    },
  };
}
