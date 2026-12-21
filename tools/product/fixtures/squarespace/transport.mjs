import { checkedOrders } from "./variations.mjs";
import { loadContract } from "./contract.mjs";
import { operations } from "./operations.mjs";
import { pageFiles, readPage } from "./pages.mjs";

const validate = loadContract();
const origin = "https://api.squarespace.com";
const endpoints = new Map([...operations].map(([id, { path }]) => [path, id]));
let nextScenario = 0;

function utc(value) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const time = Date.parse(value);
  // Date.parse normalizes some impossible dates into the next month.
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 19) !== value.slice(0, 19))
    return NaN;
  return time;
}

function query(operation, params) {
  if (!params.size) return { kind: "full" };
  if (params.size === 1 && params.has("cursor"))
    return { kind: "continuation", cursor: params.get("cursor") };
  if (operation !== "getOrders" || params.size !== 2) return null;
  const modifiedAfter = utc(params.get("modifiedAfter"));
  const modifiedBefore = utc(params.get("modifiedBefore"));
  return modifiedAfter < modifiedBefore ? { kind: "window", modifiedAfter, modifiedBefore } : null;
}

function readStore(orderPages, orders) {
  const records = new Map();
  for (const [operation, { field }] of operations) {
    if (operation === "getOrders" && orders !== undefined) {
      records.set(operation, checkedOrders(structuredClone(orders)));
      continue;
    }
    const files = operation === "getOrders" ? orderPages : pageFiles(operation);
    const rows = files.flatMap((file) => {
      const page = readPage(operation, file);
      const error = validate(operation, page);
      if (error) throw new Error(JSON.stringify(error));
      if (operation === "getOrders") {
        const index = page.result.findIndex(
          (order) => !Number.isFinite(Date.parse(order.modifiedOn)),
        );
        if (index !== -1)
          throw new Error(
            JSON.stringify({
              operation,
              code: "FIELD_VALUE",
              pointer: `/result/${index}/modifiedOn`,
            }),
          );
      }
      return page[field];
    });
    records.set(operation, rows);
  }
  records
    .get("getOrders")
    .sort(
      (a, b) =>
        Date.parse(a.modifiedOn) - Date.parse(b.modifiedOn) || a.id.localeCompare(b.id, "en"),
    );
  return records;
}

function select(rows, operation, selection, through) {
  if (operation !== "getOrders") return rows;
  return rows.filter((order) => {
    const time = Date.parse(order.modifiedOn);
    return (
      time <= through &&
      (selection.kind === "full" ||
        (time >= selection.modifiedAfter && time < selection.modifiedBefore))
    );
  });
}

/** @param {{orderPages?:string[], orders?:unknown[], pageSize?:number, through?:number, repeatBoundary?:boolean}} options */
export function createSquarespaceTransport({
  orders,
  orderPages = orders === undefined ? pageFiles("getOrders") : [],
  pageSize = 50,
  repeatBoundary = false,
  through = Infinity,
} = {}) {
  const available = pageFiles("getOrders");
  if (
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    typeof repeatBoundary !== "boolean" ||
    !Array.isArray(orderPages) ||
    (orders !== undefined && orderPages.length > 0) ||
    orderPages.some((file) => !available.includes(file)) ||
    new Set(orderPages).size !== orderPages.length ||
    (through !== Infinity && !Number.isSafeInteger(through))
  )
    throw new Error("INVALID_SCENARIO");
  const store = readStore(orderPages, orders);
  const scenario = ++nextScenario;
  const apiKey = `fictional-squarespace-key-${scenario}`;
  const requests = [];
  const cursors = new Map();
  let issued = 0;
  let failure;
  let unexpected;

  /** @returns {never} */
  function reject(operation, code, page = 1) {
    const diagnostic = { operation, page, code };
    requests.push({ operation, kind: "rejected", page, outcome: code });
    const error = Object.assign(new Error(JSON.stringify(diagnostic)), { code });
    unexpected ??= error;
    throw error;
  }

  function serve(operation, selection, rows, page) {
    const evidence = { operation, kind: selection.kind, page };
    if (selection.kind === "window") {
      evidence.modifiedAfter = selection.modifiedAfter;
      evidence.modifiedBefore = selection.modifiedBefore;
    }
    if (failure?.operation === operation && failure.page === page) {
      failure = undefined;
      requests.push({ ...evidence, outcome: "PLANNED_FAILURE" });
      return new Response(null, { status: 503 });
    }

    const { field, path } = operations.get(operation);
    const end = page * pageSize;
    const hasNextPage = end < rows.length;
    const nextPageCursor = hasNextPage ? `fixture+${scenario}/${++issued}==` : null;
    const nextPageUrl = hasNextPage
      ? `${origin}${path}?${new URLSearchParams({ cursor: nextPageCursor })}`
      : null;
    const overlap = repeatBoundary && page > 1 && operation === "getOrders" ? 1 : 0;
    const body = {
      [field]: rows.slice(end - pageSize - overlap, end),
      pagination: { hasNextPage, nextPageCursor, nextPageUrl },
    };
    const error = validate(operation, body);
    if (error) {
      requests.push({ ...evidence, outcome: error.code });
      unexpected ??= new Error(JSON.stringify(error));
      throw unexpected;
    }
    if (hasNextPage) cursors.set(nextPageCursor, { operation, rows, page: page + 1 });
    requests.push({ ...evidence, outcome: "OK" });
    return Response.json(body);
  }

  /** @type {typeof fetch} */
  async function request(input, init) {
    let incoming;
    try {
      incoming = new Request(input, init);
    } catch {
      return reject(undefined, "UNEXPECTED_REQUEST");
    }
    const url = new URL(incoming.url);
    const operation = endpoints.get(url.pathname);
    if (!operation || url.origin !== origin || incoming.method !== "GET" || url.hash)
      return reject(operation, "UNEXPECTED_REQUEST");
    if (incoming.headers.get("authorization") !== `Bearer ${apiKey}`)
      return reject(operation, "INVALID_CREDENTIAL");
    const selection = query(operation, url.searchParams);
    if (!selection) return reject(operation, "INVALID_QUERY");
    if (selection.kind === "continuation") {
      const next = cursors.get(selection.cursor);
      if (!next || next.operation !== operation)
        return reject(operation, "INVALID_CURSOR", next?.page);
      cursors.delete(selection.cursor);
      return serve(operation, selection, next.rows, next.page);
    }
    const rows = select(store.get(operation), operation, selection, through);
    return serve(operation, selection, rows, 1);
  }

  return {
    apiKey,
    request,
    get requests() {
      return structuredClone(requests);
    },
    advanceTo(time) {
      if (!Number.isSafeInteger(time) || time < through) throw new Error("INVALID_SCENARIO");
      through = time;
    },
    failOnce(operation, page) {
      if (failure || !operations.has(operation) || !Number.isSafeInteger(page) || page < 1)
        throw new Error("INVALID_SCENARIO");
      failure = { operation, page };
    },
    // The real adapter translates request errors. Keep the original rejection visible to the runner.
    assertExpected() {
      if (unexpected) throw unexpected;
    },
  };
}
