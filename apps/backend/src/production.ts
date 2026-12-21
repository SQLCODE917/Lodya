import { pathToFileURL } from "node:url";

import { readPackageRules } from "./package-rules.js";
import { LodyaStartupError, startLodyaRuntime } from "./local-runtime.js";
import {
  lodyaRuntimeConfiguration,
  squarespaceConfiguration,
  tastingConfiguration,
} from "./runtime-config.js";
import { createRuntimeLogger } from "./runtime-logger.js";

async function main(): Promise<void> {
  const logger = createRuntimeLogger(process.env.LODYA_LOG_LEVEL === "debug" ? "debug" : "info");
  const runtime = await startLodyaRuntime({
    ...lodyaRuntimeConfiguration(),
    tasting: tastingConfiguration(process.env),
    squarespace: squarespaceConfiguration(process.env),
    soupApprovalEnabled: process.env.LODYA_SOUP_APPROVAL_UNIT === "portion",
    packageRules: await readPackageRules(process.env.LODYA_PACKAGE_RULES_FILE),
    logger,
  });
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
