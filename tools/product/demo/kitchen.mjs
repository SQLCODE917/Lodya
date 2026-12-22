import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startLodyaRuntime } from "../../../apps/backend/dist/local-runtime.js";
import { readPackageRules } from "../../../apps/backend/dist/package-rules.js";
import { createSquarespaceTransport } from "../fixtures/squarespace/transport.mjs";

const stopped = new Promise((resolve) => {
  process.on("SIGINT", resolve);
  process.on("SIGTERM", resolve);
});

let failure = "Kitchen demo failed to start.";
async function run() {
  const source = createSquarespaceTransport();
  const rules = fileURLToPath(new URL("../fixtures/package-rules.json", import.meta.url));
  const directory = await mkdtemp(join(tmpdir(), "lodya-demo-"));
  try {
    const runtime = await startLodyaRuntime({
      databasePath: join(directory, "demo.sqlite"),
      host: "127.0.0.1",
      port: 0,
      today: () => "2026-04-06",
      packageRules: await readPackageRules(rules),
      tasting: { freeTastingSku: "TASTE-FREE", oneDayTastingSku: "TASTE-DAY" },
      squarespace: source,
    });
    try {
      console.log(
        `Fictional kitchen · Ctrl+C stops the demo and discards edits. Open ${runtime.origin}/#orders`,
      );
      await stopped;
    } finally {
      failure = "Kitchen demo failed to shut down.";
      await runtime.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  failure = "Kitchen demo detected an unexpected provider request.";
  source.assertExpected();
}

try {
  await run();
} catch {
  console.error(failure);
  process.exitCode = 1;
}
