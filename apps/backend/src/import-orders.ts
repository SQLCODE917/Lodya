import { PurchaseUpgradeError } from "./sqlite/purchase-upgrade.js";
import { appendOrder } from "@lodya/core";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { OrderInputError, parseJson } from "./orders/input.js";
import { manualOrder } from "./orders/manual.js";
import { fetchOrders } from "./orders/squarespace.js";
import { DEFAULT_DATABASE_PATH, squarespaceConfiguration } from "./runtime-config.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteOrderIntake } from "./sqlite/order-intake.js";

export async function runOrderImport(
  args: readonly string[],
  environment: NodeJS.ProcessEnv,
  log: (message: string) => void,
  request: typeof fetch = fetch,
): Promise<number> {
  try {
    const [source, path] = args;
    if (
      !(source === "squarespace" && args.length === 1) &&
      !(source === "manual" && args.length === 2 && path)
    )
      throw new OrderInputError("Expected squarespace or manual <file.json>");
    const database = await openDatabase(
      environment.LODYA_DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
      environment.LODYA_TIME_ZONE,
    );
    try {
      const store = new SqliteOrderIntake(database);
      if (source === "squarespace") {
        const report = await fetchOrders(
          store,
          {
            ...squarespaceConfiguration(environment),
            request,
          },
          "full",
        );
        if (report.failure) throw new OrderInputError(report.failure);
        log(JSON.stringify(report));
        return report.errors.length ? 1 : 0;
      }
      const body = await readFile(path as string, "utf8").catch(() => {
        throw new OrderInputError("Cannot read manual Order file");
      });
      const order = manualOrder(parseJson(body));
      const result = appendOrder(order, store);
      if (result.outcome === "invalid") throw new OrderInputError(result.field);
      log(JSON.stringify(result));
      return result.outcome === "conflict" ? 1 : 0;
    } finally {
      database.close();
    }
  } catch (error) {
    log(
      error instanceof PurchaseUpgradeError || error instanceof OrderInputError
        ? `Order import failed: ${error.message}`
        : "Order import failed: local storage unavailable",
    );
    return 1;
  }
}

if (process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = await runOrderImport(process.argv.slice(2), process.env, console.log);
}
