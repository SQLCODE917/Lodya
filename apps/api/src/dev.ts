import { pathToFileURL } from "node:url";

import { startRecipeApi } from "./recipe-api.js";
import { recipeApiConfiguration } from "./runtime-config.js";

async function main(): Promise<void> {
  const configuration = recipeApiConfiguration();
  const runtime = await startRecipeApi(configuration);
  process.stdout.write(`Recipe API listening at ${runtime.origin}\n`);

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
    process.stderr.write(`Recipe API failed to start: ${message}\n`);
    process.exitCode = 1;
  });
}
