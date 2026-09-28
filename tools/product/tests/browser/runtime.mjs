import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { startLodyaRuntime } from "../../../../apps/backend/dist/local-runtime.js";

const directory = await mkdtemp(join(tmpdir(), "lodya-browser-runtime-"));
const runtime = await startLodyaRuntime({
  databasePath: join(directory, "lodya.sqlite"),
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
