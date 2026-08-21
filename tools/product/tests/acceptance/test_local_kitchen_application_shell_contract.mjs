import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const FIXTURE_URL = new URL(
  "../fixtures/local-kitchen-application-shell-contract-v1.json",
  import.meta.url,
);
const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const BROWSER_ROOT = resolve(REPOSITORY_ROOT, "apps/web/dist/browser");

async function fixture() {
  return JSON.parse(await readFile(FIXTURE_URL, "utf8"));
}

test("the public Application Shell exposes four accessible routes and a local not-found view", async () => {
  const web = await import("@lodya/web");
  const values = await fixture();
  assert.equal(typeof web.LodyaApplicationShell, "function");

  for (const route of values.routes) {
    const html = renderToStaticMarkup(
      createElement(web.LodyaApplicationShell, { pathname: route.path }),
    );
    assert.match(html, new RegExp(`>${route.heading}<`));
    for (const expected of values.routes) {
      assert.match(html, new RegExp(`href="${expected.path}"`));
    }
    assert.match(html, new RegExp(`href="${route.path}" aria-current="page"`));
    assert.doesNotMatch(html, /login|log in|logout|account|sign in|sign up/i);
  }

  const landing = renderToStaticMarkup(
    createElement(web.LodyaApplicationShell, { pathname: "/" }),
  );
  assert.match(landing, /Recipe Catalog/);
  assert.match(landing, /href="\/recipes" aria-current="page"/);

  const missing = renderToStaticMarkup(
    createElement(web.LodyaApplicationShell, { pathname: "/does-not-exist" }),
  );
  assert.match(missing, new RegExp(`>${values.not_found_heading}<`));
  assert.doesNotMatch(missing, /Loading Recipes|Loading Customers|Loading Schedule/);
});

test("runtime configuration defaults to loopback and accepts explicit overrides", async () => {
  const api = await import("@lodya/api");
  const values = await fixture();
  assert.equal(typeof api.lodyaRuntimeConfiguration, "function");

  const defaults = api.lodyaRuntimeConfiguration({});
  assert.equal(defaults.host, values.default_host);
  assert.equal(defaults.port, values.default_port);
  assert.match(defaults.databasePath, /\.local\/lodya\.sqlite$/);

  assert.deepEqual(
    api.lodyaRuntimeConfiguration({
      LODYA_DATABASE_PATH: "/tmp/lodya-shell.sqlite",
      LODYA_HOST: "127.0.0.2",
      LODYA_PORT: "8123",
    }),
    {
      databasePath: "/tmp/lodya-shell.sqlite",
      host: "127.0.0.2",
      port: 8123,
    },
  );
});

test("one Local Runtime serves browser assets and every retained API on one origin", async (t) => {
  const api = await import("@lodya/api");
  const values = await fixture();
  assert.equal(typeof api.startLodyaRuntime, "function");

  const directory = await mkdtemp(join(tmpdir(), "lodya-local-runtime-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;
  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { recursive: true, force: true });
  });

  runtime = await api.startLodyaRuntime({ databasePath, webRoot: BROWSER_ROOT, port: 0 });
  assert.match(runtime.origin, /^http:\/\/127\.0\.0\.1:\d+$/);

  for (const { path } of [{ path: "/" }, ...values.routes, { path: "/missing" }]) {
    const response = await fetch(`${runtime.origin}${path}`);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
    assert.match(await response.text(), /<div id="root"><\/div>/);
  }

  const browserFiles = await readdir(BROWSER_ROOT, { recursive: true });
  const script = browserFiles.find((path) => path.endsWith(".js"));
  assert.notEqual(script, undefined);
  const asset = await fetch(`${runtime.origin}/${script}`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("content-type") ?? "", /javascript/);

  const recipes = await fetch(`${runtime.origin}/api/recipes`);
  assert.equal(recipes.status, 200);
  assert.deepEqual(await recipes.json(), { recipes: [] });

  const absentApi = await fetch(`${runtime.origin}/api/not-a-route`);
  assert.equal(absentApi.status, 404);
  assert.deepEqual(await absentApi.json(), {
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested local route was not found.",
      issues: [],
    },
  });

  const missingAsset = await fetch(`${runtime.origin}/assets/not-present.js`);
  assert.equal(missingAsset.status, 404);
  const traversal = await fetch(`${runtime.origin}/assets/%2e%2e%2Fpackage.json`);
  assert.equal(traversal.status, 400);

  const closedOrigin = runtime.origin;
  await runtime.close();
  runtime = undefined;
  await assert.rejects(fetch(`${closedOrigin}/api/recipes`));

  const adapters = await import("@lodya/adapters");
  const reopened = adapters.openSqliteLodyaStore(databasePath);
  reopened.close();
});

test("an invalid SQLite path reports one typed, sanitized startup failure", async (t) => {
  const api = await import("@lodya/api");
  const values = await fixture();
  const directory = await mkdtemp(join(tmpdir(), "lodya-invalid-database-contract-"));
  t.after(() => rm(directory, { recursive: true, force: true }));

  await assert.rejects(
    api.startLodyaRuntime({ databasePath: directory, webRoot: BROWSER_ROOT, port: 0 }),
    (error) => {
      assert.equal(error.code, values.startup_error_code);
      assert.equal(error.databasePath, directory);
      assert.equal(error.message, `Unable to open SQLite database at "${directory}".`);
      assert.equal(error.message.includes("stack"), false);
      return true;
    },
  );
});

test("the frozen root commands now launch the Local Runtime without changing their strings", async () => {
  const packageJson = JSON.parse(await readFile(resolve(REPOSITORY_ROOT, "package.json"), "utf8"));
  assert.equal(packageJson.scripts.start, "node build/index.js");
  assert.equal(packageJson.scripts.dev, 'concurrently "nodemon" "nodemon -x tsoa spec"');
  assert.deepEqual(packageJson.nodemonConfig, {
    watch: ["src"],
    ext: "ts",
    exec: "ts-node src/index.ts",
  });

  const entry = await readFile(resolve(REPOSITORY_ROOT, "src/index.ts"), "utf8");
  assert.doesNotMatch(entry, /app\.listen|express\s*\(/);
  assert.match(entry, /apps\/api\/dist/);
  assert.match(entry, /@lodya\/api/);
  assert.match(entry, /@lodya\/web/);
});
