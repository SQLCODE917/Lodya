import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname } from "node:path";

import { openSqliteRecipeStore } from "@lodya/adapters";
import { createRecipeUseCases } from "@lodya/application";

import { createRecipeHttpHandler } from "./recipe-http.js";

export type StartRecipeApiOptions = Readonly<{
  databasePath: string;
  host?: string;
  port?: number;
}>;

export type RecipeApiRuntime = Readonly<{
  origin: string;
  close(): Promise<void>;
}>;

export async function startRecipeApi(options: StartRecipeApiOptions): Promise<RecipeApiRuntime> {
  if (options.databasePath !== ":memory:") {
    await mkdir(dirname(options.databasePath), { recursive: true });
  }
  const store = openSqliteRecipeStore(options.databasePath);
  const useCases = createRecipeUseCases(store.repository);
  const server = createServer(createRecipeHttpHandler(useCases));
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
    throw new Error("Recipe API did not expose a TCP address.");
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
