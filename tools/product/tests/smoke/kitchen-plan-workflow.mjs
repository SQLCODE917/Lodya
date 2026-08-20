import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { startLodyaApi } from "@lodya/api";

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const API_PORT = 8001;
const WEB_PORT = 5173;
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const directory = await mkdtemp(join(tmpdir(), "lodya-kitchen-plan-smoke-"));
const databasePath = join(directory, "lodya.sqlite");
let runtime;
let vite;

try {
  runtime = await startLodyaApi({ databasePath, port: API_PORT });
  vite = spawn(
    process.execPath,
    [
      resolve(REPOSITORY_ROOT, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      String(WEB_PORT),
      "--strictPort",
    ],
    {
      cwd: resolve(REPOSITORY_ROOT, "apps/web"),
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let viteOutput = "";
  vite.stdout.on("data", (chunk) => {
    viteOutput += String(chunk);
  });
  vite.stderr.on("data", (chunk) => {
    viteOutput += String(chunk);
  });
  const page = await waitFor(`${WEB_ORIGIN}/plans`, () => viteOutput);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="root"/);

  const recipeA = "11111111-1111-4111-8111-111111111111";
  const recipeB = "22222222-2222-4222-8222-222222222222";
  const customer = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const template = "55555555-5555-4555-8555-555555555555";
  const subscription = "66666666-6666-4666-8666-666666666666";
  for (const [id, name] of [
    [recipeA, "Oats"],
    [recipeB, "Eggs"],
  ]) {
    assert.equal(
      (
        await jsonRequest("/api/recipes", {
          method: "POST",
          body: {
            id,
            name,
            meal_types: ["BREAKFAST"],
            customer_constraint_tags: [],
            within_meal_tags: [],
            between_day_tags: [],
          },
        })
      ).status,
      201,
    );
  }
  assert.equal(
    (
      await jsonRequest("/api/customers", {
        method: "POST",
        body: { id: customer, display_name: "Ada", constraints: [] },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await jsonRequest("/api/plan-templates", {
        method: "POST",
        body: {
          id: template,
          name: "Breakfast",
          template_days: [
            {
              meal_requirements: ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK"].map(
                (meal_type) => ({
                  meal_type,
                  required_recipe_count: meal_type === "BREAKFAST" ? 1 : 0,
                  fixed_recipe_ids: [],
                }),
              ),
            },
          ],
        },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await jsonRequest("/api/subscriptions", {
        method: "POST",
        body: {
          id: subscription,
          customer_id: customer,
          plan_template_id: template,
          start_date: "2026-03-02",
          end_date: "2026-03-03",
        },
      })
    ).status,
    201,
  );

  const generated = await jsonRequest("/api/kitchen-plans", {
    method: "POST",
    body: {
      service_date: "2026-03-02",
      search_budget: { maximum_explored_nodes: 100 },
    },
  });
  assert.equal(generated.status, 201);
  const initial = generated.value.stored_plan;
  const manualPlan = structuredClone(initial.current_revision.kitchen_day_plan);
  manualPlan.customer_menus[0].planned_meals[0].recipe_ids = [recipeB];
  const replaced = await jsonRequest("/api/kitchen-plans/2026-03-02", {
    method: "PUT",
    body: {
      current_revision_id: initial.current_revision_id,
      reason: "Kitchen smoke review.",
      kitchen_day_plan: manualPlan,
    },
  });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.value.stored_plan.current_revision.revision_number, 2);

  await runtime.close();
  runtime = await startLodyaApi({ databasePath, port: API_PORT });
  const reopened = await jsonRequest("/api/kitchen-plans/2026-03-02");
  assert.equal(reopened.value.stored_plan.current_revision.revision_number, 2);
  const history = await jsonRequest("/api/kitchen-plans/2026-03-02/revisions");
  assert.deepEqual(
    history.value.revisions.map(({ revision_number }) => revision_number),
    [1, 2],
  );
  assert.deepEqual(
    history.value.revisions[0].kitchen_day_plan.customer_menus[0].planned_meals[0].recipe_ids,
    [recipeA],
  );
  for (const path of [
    "/api/recipes",
    "/api/customers",
    "/api/plan-templates",
    "/api/subscriptions",
  ]) {
    assert.equal((await jsonRequest(path)).status, 200);
  }
  process.stdout.write(
    "Kitchen Plan API, Vite, SQLite restart, and retained-route smoke passed.\n",
  );
} finally {
  if (runtime !== undefined) await runtime.close();
  if (vite !== undefined && vite.exitCode === null) {
    vite.kill("SIGTERM");
    await new Promise((resolve) => vite.once("exit", resolve));
  }
  await rm(directory, { recursive: true, force: true });
}

async function jsonRequest(path, options = {}) {
  const response = await fetch(`${WEB_ORIGIN}${path}`, {
    ...options,
    headers: options.body === undefined ? undefined : { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: response.status, value: await response.json() };
}

async function waitFor(url, output) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      return await fetch(url);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error(`Vite did not start. ${output()}`);
}
