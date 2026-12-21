import { squarespacePages, type SquarespaceOptions } from "./squarespace-pages.js";
export type { SquarespaceOptions } from "./squarespace-pages.js";
import type { WriteQueue } from "../write-queue.js";
import { appendOrder, type OrderAppendPort, type OrderFetchReport } from "@lodya/core";
import { array, object, OrderInputError, parseJson } from "./input.js";
import { squarespaceOrder } from "./squarespace-order.js";

const endpoint = "https://api.squarespace.com/1.0/commerce/orders";

type Archive = {
  archive(body: string): number;
  lastSync(): number | null;
  completeSync(through: number): void;
};

const OVERLAP_MS = 5 * 60 * 1000;

function firstPage(previous: number | null, through: number): URL {
  const url = new URL(endpoint);
  if (previous !== null && previous <= through) {
    url.searchParams.set("modifiedAfter", new Date(previous - OVERLAP_MS).toISOString());
    url.searchParams.set("modifiedBefore", new Date(through).toISOString());
  }
  return url;
}

function emptyReport() {
  return {
    pages: 0,
    added: 0,
    existing: 0,
    testOrders: 0,
    errors: [] as string[],
    warnings: [] as string[],
  };
}

export async function fetchOrders(
  store: OrderAppendPort & Archive,
  options: SquarespaceOptions,
  mode: "full" | "incremental",
  writes?: WriteQueue,
): Promise<OrderFetchReport> {
  const report = emptyReport();
  try {
    const through = Date.now();
    const start = firstPage(mode === "incremental" ? store.lastSync() : null, through);
    await fetchPages(store, options, report, start, writes);
    if (report.errors.length === 0) {
      const complete = () => store.completeSync(through);
      if (writes) await writes.enqueue(complete);
      else complete();
    }
    return report;
  } catch (error) {
    if (!(error instanceof OrderInputError)) throw error;
    return { ...report, failure: error.message };
  }
}

async function fetchPages(
  store: OrderAppendPort & Archive,
  options: SquarespaceOptions,
  report: ReturnType<typeof emptyReport>,
  start: URL,
  writes?: WriteQueue,
) {
  const { timeZone = "America/New_York" } = options;
  let calendar: Intl.DateTimeFormat;
  try {
    calendar = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    throw new OrderInputError("Invalid LODYA_TIME_ZONE");
  }
  function importPage(responseId: number, body: string) {
    report.pages++;
    const page = object(parseJson(body), "response");
    for (const [index, item] of array(page.result, "result").entries()) {
      try {
        const mapped = squarespaceOrder(item, calendar);
        if (!mapped) {
          report.testOrders++;
          continue;
        }
        const result = appendOrder(
          mapped.order,
          { kind: "squarespace", externalId: mapped.externalId, responseId },
          store,
        );
        if (result.outcome === "invalid") throw new OrderInputError(result.field);
        if (result.outcome === "conflict") throw new OrderInputError("identity conflict");
        report[result.outcome]++;
        if (result.outcome === "added") {
          for (const warning of mapped.warnings)
            report.warnings.push(`response ${responseId} result[${index}]: ${warning}`);
        }
      } catch (error) {
        if (!(error instanceof OrderInputError)) throw error;
        report.errors.push(`response ${responseId} result[${index}]: ${error.message}`);
      }
    }
    return page.pagination;
  }

  await squarespacePages(start, options, (body) => {
    const save = () => importPage(store.archive(body), body);
    return writes ? writes.enqueue(save) : save();
  });
}
