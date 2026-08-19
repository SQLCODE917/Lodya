import { pathToFileURL } from "node:url";

import { startLodyaApi } from "./lodya-api.js";
import { recipeApiConfiguration } from "./runtime-config.js";

async function main(): Promise<void> {
  const configuration = recipeApiConfiguration();
  const runtime = await startLodyaApi(configuration);
  process.stdout.write(`Lodya API listening at ${runtime.origin}\n`);

  const stop = async () => {
    await runtime.close();
    process.exitCode = 0;
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(entryPath).href) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Lodya API failed to start: ${message}\n`);
    process.exitCode = 1;
  });
}
