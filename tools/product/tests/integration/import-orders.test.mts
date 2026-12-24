import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import { kitchen, provider } from "./kitchen.mjs";
import { exampleOrder, purchaseRange, reprice } from "../../fixtures/squarespace/variations.mjs";
import { fetchOrders } from "../../../../apps/backend/src/orders/squarespace.js";
import {
  FETCH_ORDERS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  type DemandRange,
  type ServicePreviewResult,
} from "@lodya/core";
import { readPackageRules } from "../../../../apps/backend/src/package-rules.js";
import { runOrderImport } from "../../../../apps/backend/src/import-orders.js";
import { startLodyaRuntime } from "../../../../apps/backend/src/local-runtime.js";
import { openDatabase } from "../../../../apps/backend/src/sqlite/open-database.js";
import { SqliteOrderLedger } from "../../../../apps/backend/src/sqlite/order-ledger.js";
import { createWorkbookOrderWriter } from "../../../../apps/backend/src/sqlite/purchase-writer.js";
import { SqliteOrderIntake } from "../../../../apps/backend/src/sqlite/order-intake.js";

let dir: string;
let dbPath: string;
let file: string;
const output: string[] = [];
const purchase = {
  orderNumber: "20",
  createdOn: "2026-03-02T01:00:00Z",
  firstName: "Test",
  lines: [{ sku: "MEAL", productName: "Lunch", quantity: 1 }],
};

function run(
  args: string[],
  { apiKey = "", request = vi.fn() }: { apiKey?: string; request?: typeof fetch } = {},
) {
  return runOrderImport(
    args,
    { LODYA_DATABASE_PATH: dbPath, SQUARESPACE_API_KEY: apiKey },
    (message) => output.push(message),
    request,
  );
}
beforeEach(async () => {
  ({ webRoot: dir, databasePath: dbPath } = await kitchen());
  file = join(dir, "manual.json");
  output.length = 0;
});

it("keeps 20–40 and adds only 41–45 across pages, restarts and manual receipt collisions", async () => {
  const initial = provider({ orders: purchaseRange(20, 40) });
  const orders = purchaseRange(25, 45);
  orders[0].lineItems[0].quantity = 77;
  reprice(orders[0]);
  const next = provider({
    orders: [...orders, exampleOrder(204, 46)],
    pageSize: 17,
    repeatBoundary: true,
  });
  const bodies: string[] = [];
  const capture = (source: ReturnType<typeof provider>) =>
    vi.fn<typeof fetch>(async (input, init) => {
      const response = await source.request(input, init);
      const body = JSON.stringify(await response.json(), null, 2);
      bodies.push(body);
      return new Response(body);
    });
  const request = capture(initial);
  const overlap = capture(next);
  const original = { apiKey: initial.apiKey, request };
  expect(await run(["squarespace"], original)).toBe(0);
  expect(await run(["squarespace"], { apiKey: next.apiKey, request: overlap })).toBe(0);
  expect(await run(["squarespace"], original)).toBe(0);
  expect(JSON.parse(output[0] as string)).toMatchObject({ added: 21 });
  expect(JSON.parse(output[1] as string)).toEqual({
    pages: 2,
    changed: true,
    added: 5,
    existing: 17,
    testOrders: 1,
    errors: [],
    warnings: [],
  });
  expect(JSON.parse(output[2] as string)).toMatchObject({ added: 0, existing: 21 });
  expect(String(overlap.mock.calls[1]?.[0])).toMatch(/orders\?cursor=fixture%2B\d+%2F1%3D%3D$/);
  expect(request.mock.calls[0]?.[1]).toMatchObject({
    redirect: "error",
    headers: {
      Authorization: `Bearer ${initial.apiKey}`,
      "User-Agent": expect.stringContaining("Lodya"),
    },
  });
  await writeFile(
    file,
    JSON.stringify({
      ...purchase,
      lines: [...purchase.lines, { sku: "TEA", productName: "Tea", quantity: 2 }],
    }),
  );
  for (let i = 0; i < 2; i++) expect(await run(["manual", file], { request })).toBe(0);
  expect(output.slice(-2)).toEqual(['{"outcome":"added"}', '{"outcome":"existing"}']);
  expect(request).toHaveBeenCalledTimes(2);
  expect(overlap).toHaveBeenCalledTimes(2);
  using db = await openDatabase(dbPath);
  expect(db.prepare("SELECT body FROM squarespace_responses ORDER BY id").all()).toEqual(
    bodies.slice(0, 3).map((body) => ({ body })),
  );
  expect(
    db.prepare("SELECT origin,response_id FROM orders WHERE order_number='manual:20'").get(),
  ).toEqual({ origin: "manual", response_id: null });
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  const records = new SqliteOrderLedger(db).page().orders;
  expect(records.map((o) => o.orderNumber)).toEqual([
    ...purchaseRange(20, 45).map((o) => o.orderNumber),
    "manual:20",
  ]);
  expect(records[5]?.lines[0]?.quantity).toBe(1);
  expect(records.at(-1)?.lines.map((l) => l.sourceRow)).toEqual([28, 29]);
  const runtime = await startLodyaRuntime({ databasePath: dbPath, port: 0, webRoot: dir });
  try {
    const text = await (await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path)).text();
    expect(text).not.toMatch(
      /providerExtension|sample-store|fictional-squarespace-key|squarespace_id|response_id/,
    );
    expect(JSON.parse(text).orders).toHaveLength(27);
    expect(output.join("")).not.toMatch(/example.test|sample-store|fictional-squarespace-key/);
  } finally {
    await runtime.close();
  }
});

it("preserves seeded numbers and archives malformed responses before mapping", async () => {
  using db = await openDatabase(dbPath);
  createWorkbookOrderWriter(db)({
    ...purchase,
    firstSourceRow: 44,
    customerEmail: "",
    lastName: "",
    billingAddress: "",
    shippingAddress: null,
    phone: "",
    lines: purchase.lines.map((line) => ({
      ...line,
      sourceRow: 44,
      recurringCustomerName: null,
      recurringDeliveryAddress: null,
      deliveryDayNextWeek: null,
      freeTastingDeliveryDate: null,
      healthyMealsDeliveryDate: null,
      healthyMealsNote: null,
      freeTastingDueDate: null,
    })),
  });
  const source = provider({
    orders: [exampleOrder(203, 20), exampleOrder(201, 21), exampleOrder(203, 22)],
  });
  expect(
    await run(["squarespace"], {
      apiKey: source.apiKey,
      request: async () => new Response("{bad"),
    }),
  ).toBe(1);
  expect(output[0]).toBe("Order import failed: INVALID_JSON");
  const request: typeof fetch = async (input, init) => {
    const page = await (await source.request(input, init)).json();
    page.result[0].lineItems[1].sku = null;
    return Response.json(page);
  };
  expect(await run(["squarespace"], { apiKey: source.apiKey, request })).toBe(1);
  expect(JSON.parse(output[1] as string)).toMatchObject({
    added: 1,
    existing: 1,
    errors: ["response 2 result[0]: lineItems[1].sku"],
  });
  expect(new SqliteOrderIntake(db).lastSync()).toBeNull();
  const conflict = exampleOrder(203, 23);
  conflict.id = "order-22";
  expect(await run(["squarespace"], provider({ orders: [conflict] }))).toBe(1);
  expect(JSON.parse(output[2] as string).errors).toEqual([
    "response 3 result[0]: identity conflict",
  ]);
  expect(db.prepare("SELECT body FROM squarespace_responses WHERE id=1").get()).toEqual({
    body: "{bad",
  });
  expect(
    new SqliteOrderLedger(db)
      .page()
      .orders.map((o) => [o.orderNumber, o.firstSourceRow, o.firstName]),
  ).toEqual([
    ["20", 44, "Test"],
    ["22", 45, "Ari"],
  ]);
});

it("rolls back both lines when the second fails, retaining the original page", async () => {
  using db = await openDatabase(dbPath);
  db.exec(
    "CREATE TRIGGER reject_line BEFORE INSERT ON order_lines WHEN NEW.sku='TASTE-FREE' BEGIN SELECT RAISE(ABORT,'private'); END",
  );
  const order = exampleOrder(301);
  await expect(
    fetchOrders(new SqliteOrderIntake(db), provider({ orders: [order] }), "full"),
  ).rejects.toThrow("private");
  expect(new SqliteOrderLedger(db).page().orders).toEqual([]);
  expect(db.prepare("SELECT * FROM order_lines").all()).toEqual([]);
  expect(
    JSON.parse(String(db.prepare("SELECT body FROM squarespace_responses").get()?.body)).result,
  ).toEqual([order]);
});

it("keeps page one on rate limiting and never prints confidential error details", async () => {
  const source = provider({ orders: purchaseRange(1, 2), pageSize: 1 });
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    if (source.requests.length === 2) return new Response("private", { status: 429 });
    const data = await response.json();
    delete data.pagination.nextPageCursor;
    return Response.json(data);
  };
  expect(await run(["squarespace"], { request })).toBe(1);
  expect(await run(["squarespace"], { apiKey: source.apiKey, request })).toBe(1);
  expect(
    await run(["squarespace"], {
      apiKey: source.apiKey,
      request: async () => {
        throw Error(source.apiKey);
      },
    }),
  ).toBe(1);
  expect(output).toEqual([
    "Order import failed: SQUARESPACE_API_KEY required",
    "Order import failed: Squarespace HTTP 429 on page 2",
    "Order import failed: Squarespace request failed on page 1",
  ]);
  using db = await openDatabase(dbPath);
  expect(new SqliteOrderLedger(db).page().orders).toHaveLength(1);
});

it.each([
  [{ nextPageUrl: "https://other.test/?cursor=x" }, "pagination.nextPageUrl"],
  [{ hasNextPage: true }, "pagination.nextPageCursor"],
  [{ hasNextPage: "yes" }, "pagination.hasNextPage"],
  [null, "Repeated Squarespace cursor"],
] as const)("stops on unsafe or broken pagination %#", async (pagination, diagnostic) => {
  const source = provider({ orders: purchaseRange(1, 2), pageSize: 1 });
  let first: unknown;
  const request: typeof fetch = async (input, init) => {
    const page = await (await source.request(input, init)).json();
    first ??= page.pagination;
    return Response.json({ ...page, pagination: pagination ?? first });
  };
  expect(await run(["squarespace"], { apiKey: source.apiKey, request })).toBe(1);
  expect(output).toEqual([`Order import failed: ${diagnostic}`]);
  expect(source.requests).toHaveLength(pagination ? 1 : 2);
});
it("rejects malformed manual input with safe diagnostics", async () => {
  expect(await run(["manual"])).toBe(1);
  expect(await run(["manual", file])).toBe(1);
  for (const value of [
    { ...purchase, id: "provider-only" },
    { ...purchase, lines: [{ ...purchase.lines[0], variantId: "provider-only" }] },
    { ...purchase, firstName: " " },
    { ...purchase, lines: [] },
    { ...purchase, lines: [{ ...purchase.lines[0], quantity: "1" }] },
  ]) {
    await writeFile(file, JSON.stringify(value));
    expect(await run(["manual", file])).toBe(1);
  }
  expect(output).toEqual([
    "Order import failed: Expected squarespace or manual <file.json>",
    "Order import failed: Cannot read manual Order file",
    "Order import failed: order.unknownField",
    "Order import failed: lines[0].unknownField",
    "Order import failed: firstName",
    "Order import failed: lines",
    "Order import failed: lines[0].quantity",
  ]);
});

it("imports a previously rejected purchase on retry and replays without duplicate writes", async () => {
  const source = provider({
    orders: [exampleOrder(301, 50), exampleOrder(203, 51), exampleOrder(204, 52)],
  });
  const request: typeof fetch = async (input, init) => {
    const page = await (await source.request(input, init)).json();
    page.result[1].lineItems[1].customizations.at(-1).value = "impossible";
    return Response.json(page);
  };
  expect(await run(["squarespace"], { apiKey: source.apiKey, request })).toBe(1);
  expect(JSON.parse(output[0] as string)).toMatchObject({
    added: 1,
    errors: ["response 1 result[1]: freeTastingDeliveryDate"],
  });
  expect(await run(["squarespace"], source)).toBe(0);
  expect(JSON.parse(output[1] as string)).toEqual({
    pages: 1,
    changed: true,
    added: 1,
    existing: 1,
    testOrders: 1,
    errors: [],
    warnings: [],
  });
  using db = await openDatabase(dbPath);
  const snapshot = () => ({
    orders: db.prepare("SELECT * FROM orders ORDER BY first_source_row").all(),
    lines: db.prepare("SELECT * FROM order_lines ORDER BY source_row").all(),
    archive: db.prepare("SELECT * FROM squarespace_responses ORDER BY id").all(),
  });
  const first = snapshot();
  expect(first.archive).toHaveLength(2);
  expect(first.orders).toMatchObject([
    { order_number: "51", response_id: 1 },
    { order_number: "50", response_id: 2 },
  ]);
  expect(first.lines[2]).toMatchObject({
    free_tasting_delivery_date: "2026-02-21",
    healthy_meals_delivery_date: null,
  });
  expect(await run(["squarespace"], source)).toBe(0);
  expect(JSON.parse(output[2] as string)).toEqual({
    pages: 1,
    changed: false,
    added: 0,
    existing: 2,
    testOrders: 1,
    errors: [],
    warnings: [],
  });
  expect(snapshot()).toEqual(first);
});

it("retries a full fetch with a fresh cursor and archives only changed content", async () => {
  const orders = purchaseRange(50, 51);
  const source = provider({ orders, pageSize: 1 });
  source.failOnce("getOrders", 2);
  expect(await run(["squarespace"], source)).toBe(1);
  expect(output[0]).toBe("Order import failed: Squarespace HTTP 503 on page 2");
  expect(await run(["squarespace"], source)).toBe(0);
  expect(JSON.parse(output[1] as string)).toMatchObject({
    pages: 2,
    added: 1,
    existing: 1,
    errors: [],
  });
  orders[0].providerExtension.source = "changed";
  expect(await run(["squarespace"], provider({ orders, pageSize: 1 }))).toBe(0);
  using db = await openDatabase(dbPath);
  expect(new SqliteOrderLedger(db).page().orders.map((o) => o.orderNumber)).toEqual(["50", "51"]);
  expect(
    db
      .prepare(
        "SELECT json_extract(body,'$.result[0].providerExtension.source') AS value FROM squarespace_responses ORDER BY id",
      )
      .all(),
  ).toEqual([{ value: "sample-store" }, { value: "sample-store" }, { value: "changed" }]);
});
it("fetches into the running ledger, reports partial results and shares an active request", async () => {
  const source = provider({
    orders: [...purchaseRange(20, 21), exampleOrder(204, 22)],
    pageSize: 2,
  });
  source.failOnce("getOrders", 2);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    if (source.requests.length !== 1) return response;
    await hold;
    const page = await response.json();
    delete page.result[1].orderNumber;
    return Response.json(page);
  };
  const runtime = await startLodyaRuntime({
    databasePath: dbPath,
    port: 0,
    webRoot: dir,
    squarespace: { apiKey: source.apiKey, request },
  });
  const command = FETCH_ORDERS_CONTRACT.encodeRequest();
  const url = runtime.origin + command.path;
  try {
    expect((await fetch(url)).status).toBe(405);
    expect((await fetch(url, { ...command, body: '{"key":"private"}' })).status).toBe(400);
    expect(source.requests).toHaveLength(0);
    const pending = [fetch(url, command), fetch(url, command)];
    await vi.waitFor(() => expect(source.requests).toHaveLength(1));
    release();
    for (const response of await Promise.all(pending)) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        pages: 1,
        changed: true,
        added: 1,
        existing: 0,
        testOrders: 0,
        warnings: [],
        errors: ["response 1 result[1]: orderNumber"],
        failure: "Squarespace HTTP 503 on page 2",
      });
    }
    expect(source.requests).toHaveLength(2);
    expect(await (await fetch(url, command)).json()).toEqual({
      pages: 2,
      changed: true,
      added: 1,
      existing: 1,
      testOrders: 1,
      errors: [],
      warnings: [],
    });
    const ledger = await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path);
    expect((await ledger.json()).orders).toMatchObject([
      { orderNumber: "20" },
      { orderNumber: "21" },
    ]);
  } finally {
    release();
    await runtime.close();
  }
});

it("keeps the app usable without Squarespace configuration", async () => {
  const runtime = await startLodyaRuntime({ databasePath: dbPath, port: 0, webRoot: dir });
  const command = FETCH_ORDERS_CONTRACT.encodeRequest();
  try {
    const response = await fetch(runtime.origin + command.path, command);
    expect(await response.json()).toMatchObject({
      failure: "SQUARESPACE_API_KEY required",
      added: 0,
    });
    expect(await (await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path)).json()).toEqual({
      orders: [],
      total: 0,
      page: 0,
    });
  } finally {
    await runtime.close();
  }
});

it("validates explicit meal days against verified purchases without projecting an allowance", async () => {
  expect(await run(["squarespace"], provider({ orderPages: ["packages.json"] }))).toBe(0);
  const rules = "tools/product/fixtures/package-rules.json";
  let kitchenDate = "2027-01-04";
  using db = await openDatabase(dbPath);
  db.exec(`INSERT INTO customers (customer_id,display_name,first_source_row)
    VALUES ('a','Vale Birch',2), ('b','Nova Fern',3)`);
  const runtime = await startLodyaRuntime({
    databasePath: dbPath,
    port: 0,
    webRoot: dir,
    packageRules: await readPackageRules(rules),
    today: () => kitchenDate,
  });
  try {
    async function preview(range: DemandRange) {
      const request = SERVICE_PREVIEW_CONTRACT.encodeRequest(range);
      const response = await fetch(runtime.origin + request.path, request);
      const result: ServicePreviewResult = await response.json();
      if (result.outcome !== "ready") throw Error(result.reason);
      return result.preview;
    }
    async function discover(search: string, status: "all" | "review" | "confirmed" = "all") {
      const request = SCHEDULE_DISCOVERY_CONTRACT.encodeRequest({
        search,
        status,
        page: 0,
        selectedLineId: null,
      });
      const response = await fetch(runtime.origin + request.path, request);
      const result = SCHEDULE_DISCOVERY_CONTRACT.parseResponse({
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body: await response.text(),
      });
      if (!result.ok) throw Error(result.diagnostic.code);
      return result.value;
    }
    const { lines } = await discover("");
    expect(lines.map((l) => [l.sku, l.entitlement.evidence.purchase])).toEqual([
      ["PLAN-RESERVE", { kind: "fixed", days: 30 }],
      ["PLAN-BALANCE", { kind: "payment" }],
      ["PLAN-DAILY", { kind: "quantity", days: 7 }],
      ["PLAN-REVIEW", { kind: "unknown" }],
      ["PLAN-DAILY", { kind: "ambiguous" }],
    ]);
    expect(lines.every((l) => l.schedule === null)).toBe(true);
    const save = async (
      sku: string,
      customerId: string,
      mealPlanDay: number,
      date = "2027-01-04",
      expectedRevision: number | null = null,
    ) => {
      const line = lines.find((l) => l.sku === sku);
      if (!line) throw Error("Missing test purchase.");
      const request = SAVE_SERVICE_SCHEDULE_CONTRACT.encodeRequest({
        lineId: line.lineId,
        customerId,
        mealPlanDay,
        date,
        expectedRevision,
      });
      return (await fetch(runtime.origin + request.path, request)).json();
    };
    expect(await save("PLAN-BALANCE", "a", 30)).toEqual({
      outcome: "rejected",
      reason: "Balance payments grant no additional deliveries.",
    });
    expect(await save("PLAN-RESERVE", "b", 1)).toEqual({
      outcome: "rejected",
      reason: "Choose a recipient name from this Order.",
    });
    expect(await save("PLAN-RESERVE", "a", 1)).toMatchObject({ outcome: "saved" });
    expect(await save("PLAN-DAILY", "b", 7)).toMatchObject({ outcome: "saved" });
    expect(await save("PLAN-DAILY", "b", 8, "2027-01-05", 1)).toEqual({
      outcome: "rejected",
      reason: "Enter a meal day from 1 to 7.",
    });
    expect(await save("PLAN-RESERVE", "a", 30, "2027-02-06", 1)).toMatchObject({
      outcome: "saved",
    });
    const january = await preview({ from: "2027-01-01", through: "2027-01-31" });
    const february = await preview({ from: "2027-02-01", through: "2027-02-10" });
    expect(january.demand).toMatchObject([
      { date: "2027-01-04", customerId: "a", mealPlanDay: 1 },
      { date: "2027-01-04", customerId: "b", mealPlanDay: 7 },
    ]);
    expect(february.demand).toMatchObject([
      { date: "2027-02-06", customerId: "a", mealPlanDay: 30 },
    ]);
    // An entered final day does not close the row or add demand to later weeks.
    expect(february.lines.map((l) => l.sku)).toEqual(["PLAN-RESERVE", "PLAN-DAILY"]);
    expect(february.lines[1]?.schedule?.days).toEqual([
      { date: "2027-01-04", mealPlanDay: 7, skipped: false },
    ]);
    kitchenDate = "2027-01-05";
    const afterMidnight = await preview({ from: "2027-01-01", through: "2027-01-31" });
    expect(afterMidnight.lines).toEqual(january.lines);
    expect(afterMidnight.demand).toEqual([]);
    expect(await save("PLAN-RESERVE", "a", 2, "2027-01-04", 2)).toEqual({
      outcome: "rejected",
      reason: "Past deliveries are read-only.",
    });
    expect(await save("PLAN-RESERVE", "a", 2, "2027-01-05", 2)).toMatchObject({
      outcome: "saved",
      schedule: { revision: 3 },
    });
    expect((await preview({ from: "2027-01-04", through: "2027-01-06" })).demand).toMatchObject([
      { date: "2027-01-05", mealPlanDay: 2 },
    ]);
    expect((await discover("  robin shore ", "confirmed")).lines.map((line) => line.sku)).toEqual([
      "PLAN-RESERVE",
    ]);
    expect((await discover("balance", "review")).lines.map((line) => line.sku)).toEqual([
      "PLAN-BALANCE",
    ]);
    db.exec(`
      INSERT INTO orders (order_number,first_source_row,customer_email,first_name,last_name,billing_address,phone,created_on)
      VALUES ('123',200,'','Synthetic','','','','2027-01-01T00:00:00.000Z'),
             ('PREFIX-123',100,'','Synthetic','','','','2027-01-01T00:00:00.000Z');
      INSERT INTO order_lines (source_row,order_number,quantity,product_name,sku)
      VALUES (200,'123',1,'Sample package','SAMPLE-EXACT'),
             (100,'PREFIX-123',1,'Sample package','SAMPLE-PARTIAL'),
             (123,'PREFIX-123',1,'Sample package','SAMPLE-ID');
    `);
    expect((await discover("123", "review")).lines.map((line) => line.lineId)).toEqual([
      200, 123, 100,
    ]);
    expect((await discover("synthetic", "review")).lines.map((line) => line.lineId)).toEqual([
      100, 123, 200,
    ]);
    expect((await discover("sample package", "review")).total).toBe(3);
    expect((await discover("sample-exact", "review")).total).toBe(1);
  } finally {
    await runtime.close();
  }
});

it("keeps the last complete window through a rejected purchase and restarts the CLI in full mode", async () => {
  const source = provider({ orderPages: ["weekdays.json"] });
  const request: typeof fetch = async (input, init) => {
    const response = await source.request(input, init);
    if (source.requests.length !== 2) return response;
    const page = await response.json();
    delete page.result[0].orderNumber;
    return Response.json(page);
  };
  async function sync(at: string) {
    vi.setSystemTime(new Date(at));
    const runtime = await startLodyaRuntime({
      databasePath: dbPath,
      port: 0,
      webRoot: dir,
      squarespace: { apiKey: source.apiKey, request },
    });
    try {
      const command = FETCH_ORDERS_CONTRACT.encodeRequest();
      return await (await fetch(runtime.origin + command.path, command)).json();
    } finally {
      await runtime.close();
    }
  }
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    expect(await sync("2026-02-11T14:01:00Z")).toMatchObject({ added: 3 });
    expect(await sync("2026-02-11T14:02:00Z")).toMatchObject({
      errors: ["response 2 result[0]: orderNumber"],
    });
    expect(await sync("2026-02-11T14:03:00Z")).toMatchObject({ existing: 1, errors: [] });
    expect(await sync("2026-02-11T14:04:00Z")).toMatchObject({ existing: 1 });
    expect(await run(["squarespace"], source)).toBe(0);
    expect(source.requests.map((row) => row.kind)).toEqual([
      "full",
      "window",
      "window",
      "window",
      "full",
    ]);
    expect(source.requests.slice(1, 4).map((row) => row.modifiedAfter)).toEqual(
      ["13:56", "13:56", "13:58"].map((time) => Date.parse(`2026-02-11T${time}:00Z`)),
    );
  } finally {
    vi.useRealTimers();
  }
});
