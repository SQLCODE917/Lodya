import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import { createSquarespaceTransport } from "../../fixtures/squarespace/transport.mjs";

export async function kitchen() {
  const webRoot = await mkdtemp(join(tmpdir(), "lodya-intake-"));
  onTestFinished(() => rm(webRoot, { recursive: true, force: true }));
  await writeFile(join(webRoot, "index.html"), "<!doctype html>");
  return { webRoot, databasePath: join(webRoot, "orders.sqlite"), port: 0 };
}

export function provider(options?: Parameters<typeof createSquarespaceTransport>[0]) {
  const transport = createSquarespaceTransport(options);
  onTestFinished(() => transport.assertExpected());
  return transport;
}
