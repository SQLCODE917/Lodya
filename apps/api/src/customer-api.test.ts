import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { CustomerJson } from "@lodya/api-contracts";
import type { CustomerUseCases } from "@lodya/application";
import { validateCustomer } from "@lodya/domain";
import { afterEach, describe, expect, it } from "vitest";

import { createCustomerHttpHandler } from "./customer-http.js";
import { customerJsonToCandidate, customerToJson } from "./customer-mapping.js";
import { type LodyaApiRuntime, startLodyaApi } from "./lodya-api.js";

const runtimes: LodyaApiRuntime[] = [];

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
});

async function start(): Promise<LodyaApiRuntime> {
  const runtime = await startLodyaApi({ databasePath: ":memory:", port: 0 });
  runtimes.push(runtime);
  return runtime;
}

function idFor(index: number): string {
  return `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

function customer(index: number): CustomerJson {
  return {
    id: idFor(index),
    display_name: `Customer ${index.toString().padStart(2, "0")}`,
    constraints: index % 2 === 0 ? [{ constraint_tag: "NO_PORK" }] : [],
  };
}

function recipe(id: string) {
  return {
    id,
    name: "Shared Recipe",
    meal_types: ["LUNCH"],
    customer_constraint_tags: [],
    within_meal_tags: [],
    between_day_tags: [],
  };
}

async function request(origin: string, path: string, options: RequestInit = {}) {
  const requestOptions: RequestInit =
    options.body === undefined
      ? options
      : { ...options, headers: { "content-type": "application/json" } };
  const response = await fetch(`${origin}${path}`, requestOptions);
  return { status: response.status, body: await response.json() };
}

describe("Customer API", () => {
  it("maps Customer JSON and Domain records in both directions", () => {
    const json = customer(1);
    const candidate = customerJsonToCandidate(json);
    expect(candidate).toEqual({ id: json.id, displayName: json.display_name, constraints: [] });
    const validation = validateCustomer(candidate);
    expect(validation.kind).toBe("valid");
    if (validation.kind === "valid") expect(customerToJson(validation.customer)).toEqual(json);
  });

  it("serves Customer and retained Recipe routes on one loopback listener", async () => {
    const runtime = await start();
    expect(new URL(runtime.origin).hostname).toBe("127.0.0.1");
    await expect(request(runtime.origin, "/api/customers")).resolves.toEqual({
      status: 200,
      body: { customers: [] },
    });
    const retainedRecipe = recipe("11111111-1111-4111-8111-111111111111");
    await expect(
      request(runtime.origin, "/api/recipes", {
        method: "POST",
        body: JSON.stringify(retainedRecipe),
      }),
    ).resolves.toEqual({ status: 201, body: { recipe: retainedRecipe } });
  });

  it("distinguishes route, method, UUID, JSON, contract, size, and Domain failures", async () => {
    const runtime = await start();
    await expect(
      request(runtime.origin, "/api/customers/missing", { method: "PUT" }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/id" }] } },
    });
    await expect(
      request(runtime.origin, "/api/customers", { method: "DELETE" }),
    ).resolves.toMatchObject({
      status: 405,
      body: { error: { code: "METHOD_NOT_ALLOWED" } },
    });
    await expect(
      request(runtime.origin, `/api/customers/${idFor(1)}`, { method: "POST" }),
    ).resolves.toMatchObject({
      status: 405,
      body: { error: { code: "METHOD_NOT_ALLOWED" } },
    });
    await expect(
      request(runtime.origin, "/api/customers", { method: "POST", body: "{" }),
    ).resolves.toMatchObject({ status: 400, body: { error: { code: "INVALID_JSON" } } });
    await expect(
      request(runtime.origin, "/api/customers", {
        method: "POST",
        body: JSON.stringify({ ...customer(1), password: "x" }),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/password" }] } },
    });
    await expect(
      request(runtime.origin, "/api/customers", {
        method: "POST",
        body: JSON.stringify({ ...customer(1), display_name: "" }),
      }),
    ).resolves.toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_CUSTOMER", issues: [{ path: "/display_name" }] } },
    });
    await expect(
      request(runtime.origin, "/api/customers", {
        method: "POST",
        body: JSON.stringify({ padding: "x".repeat(1_048_576) }),
      }),
    ).resolves.toMatchObject({ status: 400, body: { error: { code: "INVALID_REQUEST" } } });
  });

  it("creates, sorts, updates, conflicts, and returns not-found", async () => {
    const runtime = await start();
    const first = customer(2);
    const second = { ...customer(1), display_name: first.display_name };
    for (const value of [first, second]) {
      expect(
        (
          await request(runtime.origin, "/api/customers", {
            method: "POST",
            body: JSON.stringify(value),
          })
        ).status,
      ).toBe(201);
    }
    await expect(
      request(runtime.origin, "/api/customers", {
        method: "POST",
        body: JSON.stringify(first),
      }),
    ).resolves.toMatchObject({ status: 409, body: { error: { code: "CUSTOMER_ID_CONFLICT" } } });
    await expect(request(runtime.origin, "/api/customers")).resolves.toEqual({
      status: 200,
      body: { customers: [second, first] },
    });

    const update = { display_name: "Updated", constraints: [{ constraint_tag: "VEGAN" }] };
    await expect(
      request(runtime.origin, `/api/customers/${first.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...update, id: first.id }),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/id" }] } },
    });
    await expect(
      request(runtime.origin, `/api/customers/${first.id}`, { method: "PUT", body: "{" }),
    ).resolves.toMatchObject({ status: 400, body: { error: { code: "INVALID_JSON" } } });
    await expect(
      request(runtime.origin, `/api/customers/${first.id}`, {
        method: "PUT",
        body: JSON.stringify(update),
      }),
    ).resolves.toEqual({ status: 200, body: { customer: { id: first.id, ...update } } });
    await expect(
      request(runtime.origin, `/api/customers/${idFor(3)}`, {
        method: "PUT",
        body: JSON.stringify(update),
      }),
    ).resolves.toMatchObject({ status: 404, body: { error: { code: "CUSTOMER_NOT_FOUND" } } });
  });

  it("accepts 20 simultaneous unique creates", async () => {
    const runtime = await start();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        request(runtime.origin, "/api/customers", {
          method: "POST",
          body: JSON.stringify(customer(index + 1)),
        }),
      ),
    );
    expect(results.map(({ status }) => status)).toEqual(Array.from({ length: 20 }, () => 201));
    const listed = await request(runtime.origin, "/api/customers");
    expect((listed.body as { customers: unknown[] }).customers).toHaveLength(20);
  });

  it("returns one success and one conflict for a same-ID race", async () => {
    const runtime = await start();
    const body = JSON.stringify(customer(1));
    const results = await Promise.all([
      request(runtime.origin, "/api/customers", { method: "POST", body }),
      request(runtime.origin, "/api/customers", { method: "POST", body }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it("sanitizes unexpected failures", async () => {
    const failure = async () => {
      throw new Error("secret customer storage detail");
    };
    const useCases: CustomerUseCases = {
      listCustomers: failure,
      createCustomer: failure,
      updateCustomer: failure,
    };
    const server = createServer(createCustomerHttpHandler(useCases));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const result = await request(`http://127.0.0.1:${port}`, "/api/customers");
      expect(result).toEqual({
        status: 500,
        body: {
          error: {
            code: "INTERNAL_ERROR",
            message: "The Customer request could not be completed.",
            issues: [],
          },
        },
      });
      expect(JSON.stringify(result)).not.toContain("secret customer storage detail");
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error === undefined ? resolve() : reject(error))),
      );
    }
  });
});
