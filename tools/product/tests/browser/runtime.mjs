import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { startLodyaRuntime } from "../../../../apps/backend/dist/local-runtime.js";
import { runSeedCommand } from "../../../../apps/backend/dist/seed.js";

const directory = await mkdtemp(join(tmpdir(), "lodya-browser-runtime-"));
const databasePath = join(directory, "lodya.sqlite");
if (process.env.LODYA_PRIVATE_CONFORMANCE === "1") {
  const exitCode = await runSeedCommand(["--database", databasePath]);
  if (exitCode !== 0) throw new Error(`Workbook Seed failed with exit code ${exitCode}.`);
}
const runtime = await startLodyaRuntime({
  databasePath,
  host: "127.0.0.1",
  port: 4173,
});

async function close() {
  await runtime.close();
  await rm(directory, { recursive: true, force: true });
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    void close().finally(() => process.exit(0));
  });
}

process.stdout.write(`Browser test runtime listening at ${runtime.origin}\n`);
