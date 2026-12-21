import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  FETCH_ORDERS_CONTRACT,
  ORDER_LEDGER_CONTRACT,
  SAVE_SERVICE_SCHEDULE_CONTRACT,
  SERVICE_PREVIEW_CONTRACT,
  SCHEDULE_DISCOVERY_CONTRACT,
  type DemandRange,
  type ServicePreviewResult,
} from "@lodya/core";
import { readPackageRules } from "./package-rules.js";
import { runOrderImport } from "./import-orders.js";
import { startLodyaRuntime } from "./local-runtime.js";
import { openDatabase } from "./sqlite/open-database.js";
import { SqliteOrderLedger } from "./sqlite/order-ledger.js";
import { createOrderWriter, SqliteOrderIntake } from "./sqlite/order-intake.js";
import { manualOrder } from "./orders/manual.js";

let dir: string;
let dbPath: string;
let file: string;
const output: string[] = [];
const key = "local-test-only";
const purchase = {
  orderNumber: "20",
  createdOn: "2026-03-02T01:00:00Z",
  firstName: "Test",
  lines: [{ sku: "MEAL", productName: "Lunch", quantity: 1 }],
};
function remote(n: number) {
  return {
    id: `store-${n}`,
    orderNumber: String(n),
    createdOn: purchase.createdOn,
    testmode: false,
    customerEmail: "private@example.test",
    billingAddress: { firstName: "A", lastName: "B", phone: "123" },
    lineItems: purchase.lines,
    unrecognized: { nested: [null, "saved"] },
  };
}
function range(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, i) => remote(first + i));
}
function run(args: string[], request: typeof fetch = vi.fn(), apiKey = key) {
  return runOrderImport(
    args,
    { LODYA_DATABASE_PATH: dbPath, SQUARESPACE_API_KEY: apiKey },
    (message) => output.push(message),
    request,
  );
}
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "lodya-intake-"));
  dbPath = join(dir, "orders.sqlite");
  file = join(dir, "manual.json");
  output.length = 0;
  await writeFile(join(dir, "index.html"), "<!doctype html>");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

it("keeps 20–40 and adds only 41–45 across pages, restarts and manual receipt collisions", async () => {
  const body = JSON.stringify(
    { result: range(20, 40), other: "raw only", pagination: { hasNextPage: false } },
    null,
    2,
  );
  const page1 = {
    result: [
      { ...remote(25), lineItems: [{ ...purchase.lines[0], quantity: 77 }] },
      ...range(26, 41),
    ],
    pagination: { hasNextPage: true, nextPageCursor: "a+b/==" },
  };
  const page2 = {
    result: [...range(41, 45), { testmode: true }],
    pagination: { hasNextPage: false },
  };
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(body))
    .mockResolvedValueOnce(Response.json(page1))
    .mockResolvedValueOnce(Response.json(page2))
    .mockResolvedValueOnce(new Response(body));
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[0] as string)).toMatchObject({ added: 21 });
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[1] as string)).toEqual({
    pages: 2,
    added: 5,
    existing: 17,
    testOrders: 1,
    errors: [],
    warnings: [],
  });
  expect(request.mock.calls[2]?.[0].toString()).toBe(
    "https://api.squarespace.com/1.0/commerce/orders?cursor=a%2Bb%2F%3D%3D",
  );
  expect(request.mock.calls[0]?.[1]).toMatchObject({
    redirect: "error",
    headers: { Authorization: `Bearer ${key}`, "User-Agent": expect.stringContaining("Lodya") },
  });
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[2] as string)).toMatchObject({ added: 0, existing: 21 });
  const manual = {
    ...purchase,
    lines: [...purchase.lines, { sku: "TEA", productName: "Tea", quantity: 2 }],
  };
  await writeFile(file, JSON.stringify(manual));
  expect(await run(["manual", file], request, "")).toBe(0);
  expect(await run(["manual", file], request, "")).toBe(0);
  expect(output.slice(-2)).toEqual(['{"outcome":"added"}', '{"outcome":"existing"}']);
  expect(request).toHaveBeenCalledTimes(4);
  const db = await openDatabase(dbPath);
  try {
    expect(db.prepare("SELECT body FROM squarespace_responses ORDER BY id").all()).toEqual([
      { body },
      { body: JSON.stringify(page1) },
      { body: JSON.stringify(page2) },
    ]);
    expect(
      db.prepare("SELECT origin, response_id FROM orders WHERE order_number='manual:20'").get(),
    ).toEqual({ origin: "manual", response_id: null });
    expect(db.prepare("PRAGMA foreign_key_check").all()).toHaveLength(0);
    const records = new SqliteOrderLedger(db).list();
    expect(records.map((o) => o.orderNumber)).toEqual([
      ...range(20, 45).map((o) => o.orderNumber),
      "manual:20",
    ]);
    expect(records[5]?.lines[0]?.quantity).toBe(1);
    expect(records.at(-1)?.lines.map((line) => line.sourceRow)).toEqual([28, 29]);
  } finally {
    db.close();
  }
  const runtime = await startLodyaRuntime({ databasePath: dbPath, port: 0, webRoot: dir });
  try {
    const response = await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path);
    const text = await response.text();
    expect(text).not.toContain("unrecognized");
    expect(JSON.parse(text)).toHaveLength(27);
  } finally {
    await runtime.close();
  }
});

it("preserves seeded numbers and archives malformed responses before mapping", async () => {
  const db = await openDatabase(dbPath);
  const incoming = manualOrder(purchase);
  createOrderWriter(db)({
    ...incoming,
    firstSourceRow: 44,
    lines: incoming.lines.map((line) => ({ ...line, sourceRow: 44 })),
  });
  db.close();
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response("{bad"))
    .mockResolvedValueOnce(
      Response.json({
        result: [
          remote(20),
          { ...remote(21), lineItems: [...purchase.lines, { ...purchase.lines[0], sku: null }] },
          remote(22),
          { ...remote(23), id: "store-22" },
        ],
      }),
    );
  expect(await run(["squarespace"], request)).toBe(1);
  expect(output[0]).toBe("Order import failed: INVALID_JSON");
  expect(await run(["squarespace"], request)).toBe(1);
  expect(JSON.parse(output[1] as string)).toMatchObject({
    added: 1,
    existing: 1,
    errors: ["response 2 result[1]: lineItems[1].sku", "response 2 result[3]: identity conflict"],
  });
  const after = await openDatabase(dbPath);
  try {
    expect(after.prepare("SELECT body FROM squarespace_responses WHERE id=1").get()).toEqual({
      body: "{bad",
    });
    expect(
      new SqliteOrderLedger(after)
        .list()
        .map((o) => [o.orderNumber, o.firstSourceRow, o.firstName]),
    ).toEqual([
      ["20", 44, "Test"],
      ["22", 45, "A"],
    ]);
  } finally {
    after.close();
  }
});

it("rolls back the purchase and all lines if a later line fails, keeping the raw page", async () => {
  const db = await openDatabase(dbPath);
  db.exec(
    "CREATE TRIGGER reject_line BEFORE INSERT ON order_lines WHEN NEW.quantity=2 BEGIN SELECT RAISE(ABORT,'private'); END",
  );
  const store = new SqliteOrderIntake(db);
  const responseId = store.archive("original");
  const order = manualOrder({
    ...purchase,
    lines: [...purchase.lines, { ...purchase.lines[0], quantity: 2 }],
  });
  try {
    expect(() =>
      store.append(order, { kind: "squarespace", externalId: "id", responseId }),
    ).toThrow("private");
    expect(new SqliteOrderLedger(db).list()).toEqual([]);
    expect(db.prepare("SELECT * FROM order_lines").all()).toEqual([]);
    expect(db.prepare("SELECT body FROM squarespace_responses").get()).toEqual({
      body: "original",
    });
  } finally {
    db.close();
  }
});

it("keeps the first page when the next fetch fails and excludes confidential details", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        result: [remote(1)],
        pagination: { nextPageUrl: "/1.0/commerce/orders?cursor=abc" },
      }),
    )
    .mockResolvedValueOnce(new Response("private content", { status: 429 }))
    .mockRejectedValueOnce(new Error(key));
  expect(await run(["squarespace"], request, "")).toBe(1);
  expect(await run(["squarespace"], request)).toBe(1);
  expect(await run(["squarespace"], request)).toBe(1);
  expect(output).toEqual([
    "Order import failed: SQUARESPACE_API_KEY required",
    "Order import failed: Squarespace HTTP 429 on page 2",
    "Order import failed: Squarespace request failed on page 1",
  ]);
  const db = await openDatabase(dbPath);
  try {
    expect(new SqliteOrderLedger(db).list()).toHaveLength(1);
  } finally {
    db.close();
  }
});

it.each([
  [{ nextPageUrl: "https://other.test/?cursor=x" }, "pagination.nextPageUrl"],
  [{ hasNextPage: true }, "pagination.nextPageCursor"],
  [{ hasNextPage: "yes" }, "pagination.hasNextPage"],
  [{ nextPageCursor: "repeat" }, "Repeated Squarespace cursor"],
] as const)("stops on unsafe or broken pagination %#", async (pagination, diagnostic) => {
  const request = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ result: [], pagination }));
  expect(await run(["squarespace"], request)).toBe(1);
  expect(output).toEqual([`Order import failed: ${diagnostic}`]);
  expect(request.mock.calls.length).toBeLessThanOrEqual(2);
});

it("rejects malformed manual input with safe diagnostics", async () => {
  expect(await run(["manual"])).toBe(1);
  expect(await run(["manual", file])).toBe(1);
  for (const value of [
    { ...purchase, unexpected: true },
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
    "Order import failed: firstName",
    "Order import failed: lines",
    "Order import failed: lines[0].quantity",
  ]);
});

it("fetches a partially imported page again and leaves all rows unchanged on the next fetch", async () => {
  const missed = {
    ...remote(50),
    formSubmission: [
      { label: "Delivery Day Next Week", value: "N/A - This is a Postpartum Meal order" },
    ],
    lineItems: [
      {
        ...purchase.lines[0],
        customizations: [{ label: "送餐日期 Meal Delivery Date", value: "3/17/2026" }],
      },
    ],
  };
  const saved = remote(51);
  const body = JSON.stringify({
    result: [missed, saved, { testmode: true }],
    pagination: { hasNextPage: false },
  });
  const db = await openDatabase(dbPath);
  const store = new SqliteOrderIntake(db);
  const responseId = store.archive(body);
  const earlier = manualOrder({ ...purchase, orderNumber: saved.orderNumber });
  store.append(earlier, { kind: "squarespace", externalId: saved.id, responseId });
  db.close();

  const request = vi.fn<typeof fetch>().mockImplementation(async () => new Response(body));
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[0] as string)).toEqual({
    pages: 1,
    added: 1,
    existing: 1,
    testOrders: 1,
    errors: [],
    warnings: [],
  });

  async function snapshot() {
    const database = await openDatabase(dbPath);
    try {
      return {
        orders: database.prepare("SELECT * FROM orders ORDER BY first_source_row").all(),
        lines: database.prepare("SELECT * FROM order_lines ORDER BY source_row").all(),
        archive: database.prepare("SELECT * FROM squarespace_responses ORDER BY id").all(),
      };
    } finally {
      database.close();
    }
  }
  const first = await snapshot();
  expect(first.archive).toMatchObject([{ id: responseId, body }]);
  expect(first.orders).toMatchObject([
    { order_number: "51", first_name: purchase.firstName },
    { order_number: "50", response_id: responseId },
  ]);
  expect(first.lines).toMatchObject([
    { order_number: "51" },
    {
      order_number: "50",
      free_tasting_delivery_date: "2026-03-17",
      healthy_meals_delivery_date: null,
    },
  ]);
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[1] as string)).toEqual({
    pages: 1,
    added: 0,
    existing: 2,
    testOrders: 1,
    errors: [],
    warnings: [],
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect(await snapshot()).toEqual(first);
});

it("follows fresh cursors and archives only changes to page content", async () => {
  const page = (cursor: string, extra: string) =>
    JSON.stringify({
      result: [remote(50)],
      pagination: {
        hasNextPage: true,
        nextPageCursor: cursor,
        nextPageUrl: `/1.0/commerce/orders?cursor=${cursor}`,
      },
      extra,
    });
  const original = page("first", "original");
  const changed = page("third", "changed");
  const last = JSON.stringify({ result: [remote(51)] });
  const request = vi.fn<typeof fetch>();
  for (const body of [original, page("second", "original"), changed]) {
    request.mockResolvedValueOnce(new Response(body)).mockResolvedValueOnce(new Response(last));
    expect(await run(["squarespace"], request)).toBe(0);
  }
  expect(request.mock.calls[3]?.[0].toString()).toContain("?cursor=second");
  const db = await openDatabase(dbPath);
  try {
    expect(db.prepare("SELECT body FROM squarespace_responses ORDER BY id").all()).toEqual([
      { body: original },
      { body: last },
      { body: changed },
    ]);
  } finally {
    db.close();
  }
});

it("retries the full fetch after an interrupted page without duplicating the first page", async () => {
  const first = {
    result: [remote(50)],
    pagination: { hasNextPage: true, nextPageCursor: "page-2" },
  };
  const second = { result: [remote(51)], pagination: { hasNextPage: false } };
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(first))
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(Response.json(first))
    .mockResolvedValueOnce(Response.json(second));
  expect(await run(["squarespace"], request)).toBe(1);
  expect(output[0]).toBe("Order import failed: Squarespace HTTP 503 on page 2");
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[1] as string)).toMatchObject({
    pages: 2,
    added: 1,
    existing: 1,
    errors: [],
  });
  const db = await openDatabase(dbPath);
  try {
    expect(db.prepare("SELECT COUNT(*) n FROM squarespace_responses").get()).toEqual({ n: 2 });
    expect(new SqliteOrderLedger(db).list().map((o) => o.orderNumber)).toEqual(["50", "51"]);
  } finally {
    db.close();
  }
});

it("reports the historical November option correction and keeps the original response", async () => {
  const body = JSON.stringify({
    result: [
      {
        ...remote(44),
        createdOn: "2024-11-01T01:00:00Z",
        lineItems: [
          {
            ...purchase.lines[0],
            customizations: [
              { label: "送餐日期 Meal Delivery Date", value: "Saturday November 9, 20204" },
            ],
          },
        ],
      },
    ],
  });
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(body));
  expect(await run(["squarespace"], request)).toBe(0);
  expect(JSON.parse(output[0] as string)).toMatchObject({
    added: 1,
    errors: [],
    warnings: [
      "response 1 result[0]: lineItems[0].freeTastingDeliveryDate: corrected historical option to 2024-11-09",
    ],
  });
  const db = await openDatabase(dbPath);
  try {
    expect(new SqliteOrderLedger(db).list()[0]?.lines[0]?.freeTastingDeliveryDate).toBe(
      "2024-11-09",
    );
    expect(db.prepare("SELECT body FROM squarespace_responses").get()).toEqual({ body });
  } finally {
    db.close();
  }
});

it("fetches into the running ledger, reports partial results and shares an active request", async () => {
  let respond!: (response: Response) => void;
  const first = new Promise<Response>((resolve) => {
    respond = resolve;
  });
  const request = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(first)
    .mockResolvedValueOnce(new Response("private", { status: 503 }))
    .mockResolvedValueOnce(Response.json({ result: [remote(20), remote(21), { testmode: true }] }));
  const runtime = await startLodyaRuntime({
    databasePath: dbPath,
    port: 0,
    webRoot: dir,
    squarespace: { apiKey: key, request },
  });
  const command = FETCH_ORDERS_CONTRACT.encodeRequest();
  const url = runtime.origin + command.path;
  try {
    expect((await fetch(url)).status).toBe(405);
    expect((await fetch(url, { ...command, body: '{"key":"private"}' })).status).toBe(400);
    expect(request).not.toHaveBeenCalled();
    const pending = [fetch(url, command), fetch(url, command)];
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    respond(
      Response.json({
        result: [remote(20), { id: "bad" }],
        pagination: { nextPageCursor: "more" },
      }),
    );
    for (const response of await Promise.all(pending)) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        pages: 1,
        added: 1,
        existing: 0,
        testOrders: 0,
        warnings: [],
        errors: ["response 1 result[1]: orderNumber"],
        failure: "Squarespace HTTP 503 on page 2",
      });
    }
    expect(request).toHaveBeenCalledTimes(2);
    expect(await (await fetch(url, command)).json()).toEqual({
      pages: 1,
      added: 1,
      existing: 1,
      testOrders: 1,
      errors: [],
      warnings: [],
    });
    const ledger = await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path);
    expect(await ledger.json()).toMatchObject([{ orderNumber: "20" }, { orderNumber: "21" }]);
  } finally {
    respond(Response.json({ result: [] }));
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
    expect(await (await fetch(runtime.origin + ORDER_LEDGER_CONTRACT.path)).json()).toEqual([]);
  } finally {
    await runtime.close();
  }
});

it("imports distinct purchases and payments and grants only verified service days from the chosen start", async () => {
  const receipt = (number: number, sku: string, quantity: number) => ({
    ...remote(number),
    lineItems: [{ sku, quantity, productName: "Meal package" }],
  });
  const result = [
    receipt(20, "RESERVE", 1),
    receipt(21, "BALANCE", 1),
    receipt(22, "DAY", 7),
    receipt(23, "UNVERIFIED", 7),
    receipt(24, "UNVERIFIED", 1),
  ];
  expect(
    await run(["squarespace"], async () =>
      Response.json({ result, pagination: { hasNextPage: false } }),
    ),
  ).toBe(0);
  const rules = join(dir, "rules.json");
  await writeFile(
    rules,
    JSON.stringify([
      { sku: "RESERVE", rule: { kind: "fixed", days: 30 } },
      { sku: "BALANCE", rule: { kind: "payment" } },
      { sku: "DAY", rule: { kind: "quantity", min: 3, max: 10 } },
      { sku: "UNVERIFIED", rule: { kind: "review", min: 3, max: 10 } },
    ]),
  );
  using db = await openDatabase(dbPath);
  db.exec(`INSERT INTO customers (customer_id,display_name,first_source_row)
    VALUES ('a','River',2), ('b','Lake',3)`);
  const runtime = await startLodyaRuntime({
    databasePath: dbPath,
    port: 0,
    webRoot: dir,
    packageRules: await readPackageRules(rules),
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
      ["RESERVE", { kind: "fixed", days: 30 }],
      ["BALANCE", { kind: "payment" }],
      ["DAY", { kind: "quantity", days: 7 }],
      ["UNVERIFIED", { kind: "unknown" }],
      ["UNVERIFIED", { kind: "ambiguous" }],
    ]);
    expect(lines.every((l) => l.schedule === null && l.entitlement.status !== "confirmed")).toBe(
      true,
    );
    const save = async (sku: string, customerId: string, deliveryAllowance: number) => {
      const line = lines.find((l) => l.sku === sku);
      if (!line) throw Error("Missing test purchase.");
      const request = SAVE_SERVICE_SCHEDULE_CONTRACT.encodeRequest({
        lineId: line.lineId,
        customerId,
        deliveryAllowance,
        firstServiceDate: "2027-01-04",
        skippedDates: [],
        expectedRevision: null,
      });
      return (await fetch(runtime.origin + request.path, request)).json();
    };
    expect(await save("BALANCE", "a", 30)).toEqual({
      outcome: "rejected",
      reason: "Balance payments grant no additional deliveries.",
    });
    expect(await save("UNVERIFIED", "b", 7)).toEqual({
      outcome: "rejected",
      reason: "Quantity allocation required for multiple purchased units",
    });
    expect(await save("RESERVE", "a", 30)).toMatchObject({ outcome: "saved" });
    expect(await save("DAY", "b", 7)).toMatchObject({ outcome: "saved" });
    const january = await preview({ from: "2027-01-01", through: "2027-01-31" });
    const february = await preview({ from: "2027-02-01", through: "2027-02-10" });
    const deliveries = [...january.demand, ...february.demand].filter(
      (d) => d.status === "delivery",
    );
    expect(deliveries).toHaveLength(37);
    for (const [id, count, end] of [
      ["a", 30, "2027-02-06"],
      ["b", 7, "2027-01-11"],
    ] as const) {
      const rows = deliveries.filter((row) => row.customerId === id);
      expect(rows[0]?.date).toBe("2027-01-04");
      expect(rows.at(-1)?.date).toBe(end);
      expect(rows.map((row) => row.mealPlanDay)).toEqual(
        Array.from({ length: count }, (_, i) => i + 1),
      );
    }
    expect(february.lines.filter((l) => l.schedule).map((l) => l.sku)).toEqual(["RESERVE", "DAY"]);
    expect((await discover("  river ", "confirmed")).lines.map((line) => line.sku)).toEqual([
      "RESERVE",
    ]);
    expect((await discover("balance", "review")).lines.map((line) => line.sku)).toEqual([
      "BALANCE",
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

it("resumes the last complete Squarespace window across restarts and partial failures", async () => {
  const urls: URL[] = [];
  const page = (result: unknown[], nextPageCursor?: string) =>
    Response.json({ result, pagination: { hasNextPage: !!nextPageCursor, nextPageCursor } });
  const replies = [
    page([remote(20)]),
    page([remote(21)], "next"),
    new Response("", { status: 503 }),
    page([remote(21), { id: "invalid" }]),
    page([remote(21), remote(22)]),
    page([]),
  ];
  const request: typeof fetch = async (input) => {
    urls.push(new URL(String(input)));
    const reply = replies.shift();
    if (!reply) throw Error("Unexpected page");
    return reply;
  };
  async function sync() {
    const runtime = await startLodyaRuntime({
      databasePath: dbPath,
      port: 0,
      webRoot: dir,
      squarespace: { apiKey: key, request },
    });
    try {
      const command = FETCH_ORDERS_CONTRACT.encodeRequest();
      return await (await fetch(runtime.origin + command.path, command)).json();
    } finally {
      await runtime.close();
    }
  }
  const before = Date.now();
  expect(await sync()).toMatchObject({ added: 1 });
  const after = Date.now();
  expect(await sync()).toMatchObject({ added: 1, failure: "Squarespace HTTP 503 on page 2" });
  expect(await sync()).toMatchObject({
    existing: 1,
    errors: [expect.stringContaining("orderNumber")],
  });
  expect(await sync()).toMatchObject({ added: 1, existing: 1, errors: [] });
  expect(await sync()).toMatchObject({ added: 0 });
  expect(urls[0]?.search).toBe("");
  expect(urls[2]?.search).toBe("?cursor=next");
  const lower = (index: number) => Date.parse(urls[index]?.searchParams.get("modifiedAfter") ?? "");
  const upper = (index: number) =>
    Date.parse(urls[index]?.searchParams.get("modifiedBefore") ?? "");
  expect(lower(1)).toBeGreaterThanOrEqual(before - 300000);
  expect(lower(1)).toBeLessThanOrEqual(after - 300000);
  expect(upper(1)).toBeGreaterThanOrEqual(after);
  expect(lower(3)).toBe(lower(1));
  expect(lower(4)).toBe(lower(1));
  expect(lower(5)).toBe(upper(4) - 300000);
  const full = vi.fn<typeof fetch>().mockResolvedValueOnce(page([remote(20)]));
  expect(await run(["squarespace"], full)).toBe(0);
  expect(new URL(String(full.mock.calls[0]?.[0])).search).toBe("");
});
