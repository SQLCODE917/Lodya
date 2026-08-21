import { pathToFileURL } from "node:url";

import { LodyaStartupError, startLodyaRuntime } from "./local-runtime.js";
import { lodyaRuntimeConfiguration } from "./runtime-config.js";

async function main(): Promise<void> {
  const runtime = await startLodyaRuntime(lodyaRuntimeConfiguration());
  process.stdout.write(`Lodya listening at ${runtime.origin}\n`);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    try {
      await runtime.close();
    } catch {
      process.stderr.write("Lodya failed to shut down cleanly.\n");
      process.exitCode = 1;
    }
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(entryPath).href) {
  main().catch((error: unknown) => {
    const message =
      error instanceof LodyaStartupError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Unknown startup failure.";
    process.stderr.write(`Lodya failed to start: ${message}\n`);
    process.exitCode = 1;
  });
}
