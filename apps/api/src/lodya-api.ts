import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname } from "node:path";

import { openSqliteLodyaStore } from "@lodya/adapters";
import {
  createCustomerUseCases,
  createPlanTemplateUseCases,
  createRecipeUseCases,
  createSubscriptionUseCases,
} from "@lodya/application";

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
