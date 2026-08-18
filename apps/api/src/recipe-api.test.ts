import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { RecipeUseCases } from "@lodya/application";
import { afterEach, describe, expect, it } from "vitest";

import { type RecipeApiRuntime, startRecipeApi } from "./recipe-api.js";
import { createRecipeHttpHandler } from "./recipe-http.js";

const runtimes: RecipeApiRuntime[] = [];
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

async function start(): Promise<RecipeApiRuntime> {
  const directory = await mkdtemp(join(tmpdir(), "lodya-recipe-api-"));
  directories.push(directory);
  const runtime = await startRecipeApi({ databasePath: join(directory, "lodya.sqlite"), port: 0 });
  runtimes.push(runtime);
  return runtime;
}

function recipe(id: string) {
  return {
    id,
    name: `Recipe ${id.slice(0, 8)}`,
    meal_types: ["BREAKFAST"],
    customer_constraint_tags: [],
    within_meal_tags: [],
    between_day_tags: [],
  };
}

function idFor(index: number): string {
  return `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

async function request(origin: string, path: string, options: RequestInit = {}) {
  const requestOptions: RequestInit =
    options.body === undefined
      ? options
      : { ...options, headers: { "content-type": "application/json" } };
  const response = await fetch(`${origin}${path}`, requestOptions);
  return { status: response.status, body: await response.json() };
}

describe("Recipe API", () => {
  it("binds to loopback and rejects unknown routes, methods, and identifier formats", async () => {
    const runtime = await start();
    expect(new URL(runtime.origin).hostname).toBe("127.0.0.1");
    await expect(request(runtime.origin, "/unknown")).resolves.toMatchObject({
      status: 404,
      body: { error: { code: "ROUTE_NOT_FOUND", issues: [] } },
    });
    await expect(
      request(runtime.origin, "/api/recipes", { method: "DELETE" }),
    ).resolves.toMatchObject({
      status: 405,
      body: { error: { code: "METHOD_NOT_ALLOWED", issues: [] } },
    });
    await expect(
      request(runtime.origin, "/api/recipes/not-a-uuid", {
        method: "PUT",
        body: JSON.stringify({}),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/id" }] } },
    });
  });

  it("accepts 20 simultaneous unique creates", async () => {
    const runtime = await start();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        request(runtime.origin, "/api/recipes", {
          method: "POST",
          body: JSON.stringify(recipe(idFor(index + 1))),
        }),
      ),
    );
    expect(results.map(({ status }) => status)).toEqual(Array.from({ length: 20 }, () => 201));
    const listed = await request(runtime.origin, "/api/recipes");
    expect(listed.status).toBe(200);
    expect((listed.body as { recipes: unknown[] }).recipes).toHaveLength(20);
  });

  it("returns one success and one conflict for simultaneous identical creates", async () => {
    const runtime = await start();
    const body = JSON.stringify(recipe(idFor(1)));
    const results = await Promise.all([
      request(runtime.origin, "/api/recipes", { method: "POST", body }),
      request(runtime.origin, "/api/recipes", { method: "POST", body }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it("distinguishes JSON, contract, size, and Domain failures", async () => {
    const runtime = await start();
    await expect(
      request(runtime.origin, "/api/recipes", { method: "POST", body: "{" }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_JSON", issues: [] } },
    });
    await expect(
      request(runtime.origin, "/api/recipes", {
        method: "POST",
        body: JSON.stringify({ ...recipe(idFor(1)), extra: true }),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/extra" }] } },
    });
    await expect(
      request(runtime.origin, "/api/recipes", {
        method: "POST",
        body: JSON.stringify({ ...recipe(idFor(1)), name: "" }),
      }),
    ).resolves.toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_RECIPE", issues: [{ path: "/name" }] } },
    });
    await expect(
      request(runtime.origin, "/api/recipes", {
        method: "POST",
        body: JSON.stringify({ padding: "x".repeat(1_048_576) }),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [] } },
    });
  });

  it("updates a Recipe and distinguishes invalid and missing targets", async () => {
    const runtime = await start();
    const original = recipe(idFor(1));
    const mutable = {
      name: "Updated Recipe",
      meal_types: ["DINNER"],
      customer_constraint_tags: ["NO_PORK"],
      within_meal_tags: ["HOT"],
      between_day_tags: ["NR1"],
    };
    expect(
      (
        await request(runtime.origin, "/api/recipes", {
          method: "POST",
          body: JSON.stringify(original),
        })
      ).status,
    ).toBe(201);

    await expect(
      request(runtime.origin, `/api/recipes/${original.id}`, { method: "POST" }),
    ).resolves.toMatchObject({ status: 405, body: { error: { code: "METHOD_NOT_ALLOWED" } } });
    await expect(
      request(runtime.origin, `/api/recipes/${original.id}`, { method: "PUT", body: "{" }),
    ).resolves.toMatchObject({ status: 400, body: { error: { code: "INVALID_JSON" } } });
    await expect(
      request(runtime.origin, `/api/recipes/${original.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...mutable, id: original.id }),
      }),
    ).resolves.toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_REQUEST", issues: [{ path: "/id" }] } },
    });
    await expect(
      request(runtime.origin, `/api/recipes/${original.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...mutable, meal_types: [] }),
      }),
    ).resolves.toMatchObject({
      status: 422,
      body: { error: { code: "INVALID_RECIPE", issues: [{ path: "/meal_types" }] } },
    });
    await expect(
      request(runtime.origin, `/api/recipes/${original.id}`, {
        method: "PUT",
        body: JSON.stringify(mutable),
      }),
    ).resolves.toEqual({ status: 200, body: { recipe: { id: original.id, ...mutable } } });
    await expect(
      request(runtime.origin, `/api/recipes/${idFor(2)}`, {
        method: "PUT",
        body: JSON.stringify(mutable),
      }),
    ).resolves.toMatchObject({ status: 404, body: { error: { code: "RECIPE_NOT_FOUND" } } });
  });

  it("can explicitly use an in-memory database", async () => {
    const runtime = await startRecipeApi({ databasePath: ":memory:", port: 0 });
    runtimes.push(runtime);
    await expect(request(runtime.origin, "/api/recipes")).resolves.toEqual({
      status: 200,
      body: { recipes: [] },
    });
  });

  it("sanitizes unexpected failures without exposing a stack trace", async () => {
    const failure = async () => {
      throw new Error("secret database detail");
    };
    const useCases: RecipeUseCases = {
      listRecipes: failure,
      createRecipe: failure,
      updateRecipe: failure,
    };
    const server = createServer(createRecipeHttpHandler(useCases));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const result = await request(`http://127.0.0.1:${port}`, "/api/recipes");
      expect(result).toEqual({
        status: 500,
        body: {
          error: {
            code: "INTERNAL_ERROR",
            message: "The Recipe request could not be completed.",
            issues: [],
          },
        },
      });
      expect(JSON.stringify(result)).not.toContain("secret database detail");
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error === undefined ? resolve() : reject(error))),
      );
    }
  });

  it("closes idempotently", async () => {
    const runtime = await start();
    await runtime.close();
    await expect(runtime.close()).resolves.toBeUndefined();
    runtimes.splice(runtimes.indexOf(runtime), 1);
  });
});
