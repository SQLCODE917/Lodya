import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openSqliteLodyaStore } from "@lodya/adapters";
import { afterEach, describe, expect, it } from "vitest";

import {
  type LodyaStartupError,
  type LodyaWebRootError,
  type LodyaRuntime,
  startLodyaRuntime,
} from "./local-runtime.js";

const runtimes: LodyaRuntime[] = [];
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
  await Promise.all(
    directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "lodya-runtime-unit-"));
  directories.push(directory);
  const webRoot = join(directory, "browser");
  await mkdir(join(webRoot, "assets"), { recursive: true });
  await writeFile(
    join(webRoot, "index.html"),
    '<!doctype html><html><body><div id="root"></div><script src="/assets/app.js"></script></body></html>',
  );
  await writeFile(join(webRoot, "assets/app.js"), 'document.title = "Lodya";');
  await writeFile(join(webRoot, "assets/app.css"), "body { color: black; }");
  return { directory, webRoot, databasePath: join(directory, "lodya.sqlite") };
}

async function start(
  overrides: Partial<Parameters<typeof startLodyaRuntime>[0]> = {},
): Promise<{ runtime: LodyaRuntime; directory: string; databasePath: string }> {
  const values = await fixture();
  const runtime = await startLodyaRuntime({
    databasePath: values.databasePath,
    webRoot: values.webRoot,
    port: 0,
    ...overrides,
  });
  runtimes.push(runtime);
  return { runtime, directory: values.directory, databasePath: values.databasePath };
}

describe("Local Runtime", () => {
  it("serves browser routes, assets, HEAD requests, and retained APIs on one origin", async () => {
    const { runtime } = await start();
    for (const path of ["/", "/recipes", "/customers", "/schedule", "/plans", "/unknown"]) {
      const response = await fetch(`${runtime.origin}${path}`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await response.text()).toContain('<div id="root"></div>');
    }

    const script = await fetch(`${runtime.origin}/assets/app.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(script.headers.get("cache-control")).toContain("immutable");
    expect(await script.text()).toContain("document.title");

    const style = await fetch(`${runtime.origin}/assets/app.css`, { method: "HEAD" });
    expect(style.status).toBe(200);
    expect(style.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(await style.text()).toBe("");

    const recipes = await fetch(`${runtime.origin}/api/recipes`);
    expect(recipes.status).toBe(200);
    expect(await recipes.json()).toEqual({ recipes: [] });
  });

  it("keeps API 404s separate from browser fallback", async () => {
    const { runtime } = await start();
    const response = await fetch(`${runtime.origin}/api/absent`);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await response.json()).toEqual({
      error: {
        code: "ROUTE_NOT_FOUND",
        message: "The requested local route was not found.",
        issues: [],
      },
    });
  });

  it("rejects missing, malformed, unsafe, and unsupported browser requests", async () => {
    const { runtime } = await start();
    expect((await fetch(`${runtime.origin}/assets/missing.js`)).status).toBe(404);
    expect((await fetch(`${runtime.origin}/assets/%2e%2e%2Fpackage.json`)).status).toBe(400);
    expect((await fetch(`${runtime.origin}/%E0%A4%A`)).status).toBe(400);
    const unsupported = await fetch(`${runtime.origin}/recipes`, { method: "POST" });
    expect(unsupported.status).toBe(405);
    expect(unsupported.headers.get("allow")).toBe("GET, HEAD");
    expect(await unsupported.text()).toBe("Method not allowed.\n");
    expect((await fetch(`${runtime.origin}/assets/`)).status).toBe(500);
  });

  it("uses loopback by default and accepts an explicit bind address", async () => {
    const first = await start();
    expect(first.runtime.origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    const second = await start({ host: "127.0.0.2" });
    expect(second.runtime.origin).toMatch(/^http:\/\/127\.0\.0\.2:/);
    expect((await fetch(`${second.runtime.origin}/`)).status).toBe(200);
  });

  it("closes HTTP and SQLite resources exactly once", async () => {
    const { runtime, databasePath } = await start();
    const origin = runtime.origin;
    await runtime.close();
    await runtime.close();
    runtimes.splice(runtimes.indexOf(runtime), 1);
    await expect(fetch(`${origin}/api/recipes`)).rejects.toThrow();
    const reopened = openSqliteLodyaStore(databasePath);
    reopened.close();
  });

  it("returns a typed diagnostic when SQLite cannot open", async () => {
    const { directory, webRoot } = await fixture();
    await expect(
      startLodyaRuntime({ databasePath: directory, webRoot, port: 0 }),
    ).rejects.toMatchObject({
      name: "LodyaStartupError",
      code: "SQLITE_OPEN_FAILED",
      databasePath: directory,
      message: `Unable to open SQLite database at "${directory}".`,
    } satisfies Partial<LodyaStartupError>);
  });

  it("closes SQLite when the built Web Application is unavailable", async () => {
    const { directory, databasePath } = await fixture();
    const missing = join(directory, "missing-browser");
    await expect(
      startLodyaRuntime({ databasePath, webRoot: missing, port: 0 }),
    ).rejects.toMatchObject({
      name: "LodyaWebRootError",
      code: "WEB_ROOT_INVALID",
      webRoot: missing,
    } satisfies Partial<LodyaWebRootError>);
    const reopened = openSqliteLodyaStore(databasePath);
    reopened.close();
  });

  it("closes SQLite when the listener cannot bind", async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    const address = blocker.address();
    if (address === null || typeof address === "string") throw new Error("missing blocker port");
    const values = await fixture();
    try {
      await expect(
        startLodyaRuntime({
          databasePath: values.databasePath,
          webRoot: values.webRoot,
          host: "127.0.0.1",
          port: address.port,
        }),
      ).rejects.toMatchObject({ code: "EADDRINUSE" });
      const reopened = openSqliteLodyaStore(values.databasePath);
      reopened.close();
    } finally {
      await new Promise<void>((resolve, reject) =>
        blocker.close((error) => (error === undefined ? resolve() : reject(error))),
      );
    }
  });
});
