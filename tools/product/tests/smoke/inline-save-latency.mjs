import assert from "node:assert/strict";
import {
  LIST_CUSTOMERS_CONTRACT,
  LIST_MENU_POSITIONS_CONTRACT,
  LIST_RECIPES_CONTRACT,
  LOAD_SETTINGS_CONTRACT,
  UPDATE_CUSTOMER_CONTRACT,
  UPDATE_MENU_POSITION_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
  UPDATE_SETTINGS_CONTRACT,
} from "../../../../packages/core/dist/index.js";
import { createWorkbookRuntime, exchange } from "./seeded-runtime.mjs";

const runtime = await createWorkbookRuntime();
try {
  const [catalog, customers, menu, snapshot] = await Promise.all([
    exchange(runtime.origin, LIST_RECIPES_CONTRACT),
    exchange(runtime.origin, LIST_CUSTOMERS_CONTRACT),
    exchange(runtime.origin, LIST_MENU_POSITIONS_CONTRACT),
    exchange(runtime.origin, LOAD_SETTINGS_CONTRACT),
  ]);
  assert.equal(snapshot.state, "available");
  const recipe = [...catalog.recipes].sort((a, b) => b.components.length - a.components.length)[0];
  const customer = customers[0];
  const position = menu.menuPositions[0];
  assert.ok(recipe && customer && position);
  const samples = [
    [
      "Recipe",
      UPDATE_RECIPE_CONTRACT,
      (index) => ({
        ...recipe,
        components: recipe.components.map((component, i) =>
          i === 0 ? { ...component, englishNote: `Latency sample ${index}` } : component,
        ),
      }),
    ],
    [
      "Customer",
      UPDATE_CUSTOMER_CONTRACT,
      (index) => ({ ...customer, days: { ...customer.days, monday: index + 1 } }),
    ],
    [
      "Menu Position",
      UPDATE_MENU_POSITION_CONTRACT,
      (index) => ({ ...position, displayGroup: index + 1 }),
    ],
    [
      "Settings",
      UPDATE_SETTINGS_CONTRACT,
      (index) => ({ ...snapshot.settings, healthyMealSkus: [`LATENCY-SAMPLE-${index}`] }),
    ],
  ];
  const measurements = [];
  for (const [name, contract, candidate] of samples) {
    const times = [];
    for (let index = 0; index < 35; index += 1) {
      const start = performance.now();
      const ack = await exchange(runtime.origin, contract, {
        editSessionId: "latency",
        sequence: index + 1,
        record: candidate(index),
      });
      assert.equal(ack.outcome, "completed");
      assert.equal(ack.result.outcome, "updated");
      if (index >= 5) times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const midpoint = (times.length - 1) / 2;
    measurements.push({
      record: name,
      samples: times.length,
      medianMs: Number(((times[Math.floor(midpoint)] + times[Math.ceil(midpoint)]) / 2).toFixed(2)),
      p95Ms: Number(times[Math.ceil(times.length * 0.95) - 1].toFixed(2)),
    });
  }
  process.stdout.write(
    `${JSON.stringify({ transport: "loopback HTTP", database: "temporary Workbook seed", warmup: 5, largestRecipeComponents: recipe.components.length, measurements })}\n`,
  );
} finally {
  await runtime.close();
}
