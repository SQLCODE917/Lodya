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

function nextCursor(value: unknown): string | null {
  if (value == null) return null;
  const page = object(value, "pagination");
  if (page.hasNextPage === false) return null;
  if (page.hasNextPage !== undefined && page.hasNextPage !== true)
    throw new OrderInputError("pagination.hasNextPage");
  if (typeof page.nextPageCursor === "string" && page.nextPageCursor.trim())
    return page.nextPageCursor;
  if (page.nextPageUrl) {
    let url: URL;
    try {
      url = new URL(String(page.nextPageUrl), endpoint);
    } catch {
      throw new OrderInputError("pagination.nextPageUrl");
    }
    const cursor = url.searchParams.get("cursor");
    if (url.origin + url.pathname !== endpoint || !cursor)
      throw new OrderInputError("pagination.nextPageUrl");
    return cursor;
  }
  if (page.hasNextPage || page.nextPageCursor != null)
    throw new OrderInputError("pagination.nextPageCursor");
  return null;
}

export type SquarespaceOptions = {
  apiKey: string;
  timeZone?: string | undefined;
  request?: typeof fetch;
};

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
  { apiKey, timeZone = "America/New_York", request = fetch }: SquarespaceOptions,
  report: ReturnType<typeof emptyReport>,
  start: URL,
  writes?: WriteQueue,
) {
  if (!apiKey.trim()) throw new OrderInputError("SQUARESPACE_API_KEY required");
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

  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const url = cursor === null ? start : new URL(endpoint);
    if (cursor !== null) url.searchParams.set("cursor", cursor);
    let response: Response;
    let body: string;
    try {
      response = await request(url, {
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "User-Agent": "Lodya kitchen order import",
          Accept: "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      body = await response.text();
    } catch {
      throw new OrderInputError(`Squarespace request failed on page ${report.pages + 1}`);
    }
    if (!response.ok)
      throw new OrderInputError(`Squarespace HTTP ${response.status} on page ${report.pages + 1}`);
    const save = () => importPage(store.archive(body), body);
    cursor = nextCursor(writes ? await writes.enqueue(save) : save());
    if (cursor !== null) {
      if (seen.has(cursor)) throw new OrderInputError("Repeated Squarespace cursor");
      seen.add(cursor);
    }
  } while (cursor !== null);
}
