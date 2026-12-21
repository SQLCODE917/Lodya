import assert from "node:assert/strict";
import {
  LIST_RECIPES_CONTRACT,
  UPDATE_RECIPE_CONTRACT,
} from "../../../../packages/core/dist/index.js";
import { createWorkbookRuntime, exchange } from "./seeded-runtime.mjs";

const runtime = await createWorkbookRuntime();
try {
  const catalog = await exchange(runtime.origin, LIST_RECIPES_CONTRACT);
  const recipe = [...catalog.recipes].sort((a, b) => b.components.length - a.components.length)[0];
  assert.ok(recipe);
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
