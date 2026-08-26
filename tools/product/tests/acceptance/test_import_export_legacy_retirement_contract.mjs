import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const FIXTURE_URL = new URL("../fixtures/canonical-transfer-contract-v1.json", import.meta.url);
const SEED_URL = new URL(
  "../../../../fixtures/development/recipe-catalog-v1.json",
  import.meta.url,
);

async function fixture() {
  return JSON.parse(await readFile(FIXTURE_URL, "utf8"));
}

function bundleBytes(bundle) {
  return Buffer.from(`${JSON.stringify(bundle, null, 2)}\n`);
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function readJson(response) {
  assert.match(response.headers.get("content-type") ?? "", /^application\/json\b/);
  return response.json();
}

async function postBytes(origin, path, bytes, digest) {
  const headers = { "content-type": "application/json" };
  if (digest !== undefined) headers["x-lodya-bundle-sha256"] = digest;
  return fetch(`${origin}${path}`, { method: "POST", headers, body: bytes });
}

test("public roots expose the Transfer contracts, use cases, adapters, API, and View", async () => {
  const application = await import("@lodya/application");
  const adapters = await import("@lodya/adapters");
  const contracts = await import("@lodya/api-contracts");
  const api = await import("@lodya/api");
  const web = await import("@lodya/web");

  assert.equal(typeof application.createTransferUseCases, "function");
  assert.equal(typeof adapters.createJsonImportBundleReader, "function");
  assert.equal(typeof adapters.createJsonExportBundleWriter, "function");
  assert.equal(typeof adapters.SqliteCanonicalTransferRepository, "function");
  assert.equal(typeof contracts.parseTransferBundle, "function");
  assert.equal(typeof contracts.parseTransferReportResponse, "function");
  assert.equal(typeof api.createTransferHttpHandler, "function");
  assert.equal(typeof web.TransferScreen, "function");
});

test("real HTTP and SQLite perform clean Dry Run, atomic import, conflict, export, and restart", async (t) => {
  const api = await import("@lodya/api");
  const values = await fixture();
  const bytes = bundleBytes(values.valid_bundle);
  const digest = sha256(bytes);
  const directory = await mkdtemp(join(tmpdir(), "lodya-transfer-contract-"));
  const databasePath = join(directory, "lodya.sqlite");
  let runtime;
  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { force: true, recursive: true });
  });

  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  const dryRun = await postBytes(runtime.origin, "/api/transfers/imports/dry-run", bytes);
  assert.equal(dryRun.status, 200);
  assert.deepEqual(await readJson(dryRun), {
    report: {
      status: "clean",
      bundle_sha256: digest,
      record_counts: values.expected_counts,
      diagnostics: [],
    },
  });

  const imported = await postBytes(runtime.origin, "/api/transfers/imports", bytes, digest);
  assert.equal(imported.status, 201);
  assert.deepEqual(await readJson(imported), {
    report: {
      status: "imported",
      bundle_sha256: digest,
      record_counts: values.expected_counts,
      diagnostics: [],
    },
  });

  const conflict = await postBytes(runtime.origin, "/api/transfers/imports/dry-run", bytes);
  assert.equal(conflict.status, 200);
  assert.deepEqual(await readJson(conflict), {
    report: {
      status: "conflict",
      bundle_sha256: digest,
      record_counts: values.expected_counts,
      diagnostics: values.expected_conflict_diagnostics,
    },
  });

  const exported = await fetch(`${runtime.origin}/api/transfers/export`);
  assert.equal(exported.status, 200);
  assert.equal(
    exported.headers.get("content-disposition"),
    `attachment; filename="${values.export_filename}"`,
  );
  assert.deepEqual(Buffer.from(await exported.arrayBuffer()), bytes);

  await runtime.close();
  runtime = await api.startLodyaApi({ databasePath, port: 0 });
  assert.deepEqual(await readJson(await fetch(`${runtime.origin}/api/recipes`)), {
    recipes: values.valid_bundle.recipes,
  });
});

test("exact bytes, self-contained references, media type, and body limits fail explicitly", async (t) => {
  const api = await import("@lodya/api");
  const values = await fixture();
  const bytes = bundleBytes(values.valid_bundle);
  const directory = await mkdtemp(join(tmpdir(), "lodya-transfer-negative-contract-"));
  let runtime;
  t.after(async () => {
    if (runtime !== undefined) await runtime.close();
    await rm(directory, { force: true, recursive: true });
  });
  runtime = await api.startLodyaApi({ databasePath: join(directory, "lodya.sqlite"), port: 0 });

  const changed = Buffer.concat([bytes, Buffer.from(" ")]);
  const digestMismatch = await postBytes(
    runtime.origin,
    "/api/transfers/imports",
    changed,
    sha256(bytes),
  );
  assert.equal(digestMismatch.status, 409);
  assert.equal((await readJson(digestMismatch)).error.code, "IMPORT_BUNDLE_CHANGED");

  const missingReference = structuredClone(values.valid_bundle);
  missingReference.plan_templates[0].template_days[0].meal_requirements[0].fixed_recipe_ids[0] =
    values.missing_reference_id;
  const invalid = await postBytes(
    runtime.origin,
    "/api/transfers/imports/dry-run",
    bundleBytes(missingReference),
  );
  assert.equal(invalid.status, 200);
  assert.deepEqual((await readJson(invalid)).report.diagnostics, [
    values.expected_missing_reference_diagnostic,
  ]);

  const unsupported = await fetch(`${runtime.origin}/api/transfers/imports/dry-run`, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: bytes,
  });
  assert.equal(unsupported.status, 415);
  assert.equal((await readJson(unsupported)).error.code, "UNSUPPORTED_MEDIA_TYPE");

  const oversized = await postBytes(
    runtime.origin,
    "/api/transfers/imports/dry-run",
    Buffer.alloc(values.maximum_bundle_bytes + 1, 32),
  );
  assert.equal(oversized.status, 413);
  assert.equal((await readJson(oversized)).error.code, "BUNDLE_TOO_LARGE");
});

test("the Application Shell exposes Transfer without a server-side file path", async () => {
  const web = await import("@lodya/web");
  const html = renderToStaticMarkup(
    createElement(web.LodyaApplicationShell, { pathname: "/transfer" }),
  );
  assert.match(html, /href="\/transfer" aria-current="page"/);
  assert.match(html, />Import and Export</);
  assert.match(html, /type="file"/);
  assert.match(html, />Validate Import</);
  assert.match(html, />Export</);
  assert.doesNotMatch(html, /filesystem path|server path|login|account/i);

  const transferSources = [
    "packages/adapters/src/json-transfer-adapter.ts",
    "apps/api/src/transfer-http.ts",
  ];
  for (const path of transferSources) {
    const source = await readFile(resolve(ROOT, path), "utf8");
    assert.doesNotMatch(source, /node:fs|writeFile|rename\(/);
  }
});

test("the canonical development Recipe seed has independent deterministic provenance", async () => {
  const seed = JSON.parse(await readFile(SEED_URL, "utf8"));
  assert.equal(seed.schema_version, 1);
  assert.equal(seed.generator_version, "recipe-catalog-seed-v2");
  assert.equal(seed.recipes.length, 100);
  assert.equal(seed.records_sha256, sha256(Buffer.from(JSON.stringify(seed.recipes))));
  assert.equal(Object.hasOwn(seed, "source_sha256"), false);
});

test("root commands and repository metadata prove complete legacy retirement", async () => {
  const packageJson = JSON.parse(await readFile(resolve(ROOT, "package.json"), "utf8"));
  assert.equal(packageJson.scripts.start, "node apps/api/dist/production.js");
  assert.equal(
    packageJson.scripts.dev,
    'concurrently "npm run dev --workspace @lodya/api" "npm run dev --workspace @lodya/web"',
  );
  for (const script of [
    "build:legacy",
    "typecheck:legacy",
    "test:legacy",
    "swagger",
    "prebuild",
    "predev",
  ]) {
    assert.equal(Object.hasOwn(packageJson.scripts, script), false, script);
  }
  for (const dependency of [
    "express",
    "jest",
    "moment",
    "morgan",
    "nodemon",
    "swagger-ui-express",
    "ts-jest",
    "ts-node",
    "tsoa",
  ]) {
    assert.equal(
      Object.hasOwn(packageJson.dependencies ?? {}, dependency) ||
        Object.hasOwn(packageJson.devDependencies ?? {}, dependency),
      false,
      dependency,
    );
  }

  assert.equal(existsSync(resolve(ROOT, "src")), false);
  assert.equal(existsSync(resolve(ROOT, "jest.config.js")), false);
  assert.equal(existsSync(resolve(ROOT, "tsconfig.json")), false);
  assert.equal(existsSync(resolve(ROOT, "tsoa.json")), false);
  assert.equal(existsSync(resolve(ROOT, "public/swagger.json")), false);

  const registry = JSON.parse(
    await readFile(resolve(ROOT, "tools/architecture/legacy-modules.json"), "utf8"),
  );
  assert.deepEqual(registry.allowedProductionModules, []);
  const retired = registry.migratedConcepts.flatMap(({ retiredLegacyPaths }) => retiredLegacyPaths);
  assert.equal(new Set(retired).size, 24);
  assert.equal(retired.length, 24);

  const productionFiles = await readdir(resolve(ROOT, "apps"), { recursive: true });
  assert.equal(
    productionFiles.some((path) => /zerosheets/i.test(path)),
    false,
  );
});
