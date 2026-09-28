import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = new URL("../../../..", import.meta.url);

function read(path) {
  return readFileSync(new URL(path, root), "utf8");
}

function json(path) {
  return JSON.parse(read(path));
}

function sourceFiles(path) {
  const directory = new URL(path, root);
  if (!existsSync(directory)) return [];
  const files = [];
  for (const entry of readdirSync(directory)) {
    const absolute = join(directory.pathname, entry);
    if (statSync(absolute).isDirectory()) {
      files.push(...sourceFiles(`${path}${entry}/`));
    } else if (/\.(?:css|html|ts|tsx)$/.test(entry)) {
      files.push(absolute);
    }
  }
  return files;
}

test("the MVP contains only Core, Backend, and Frontend product Workspaces", () => {
  const expected = ["apps/backend", "apps/frontend", "packages/core"];
  const actual = ["apps", "packages"].flatMap((parent) =>
    readdirSync(new URL(`${parent}/`, root))
      .filter((name) => existsSync(new URL(`${parent}/${name}/package.json`, root)))
      .map((name) => `${parent}/${name}`),
  );
  assert.deepEqual(actual.sort(), expected);

  const core = json("packages/core/package.json");
  const backend = json("apps/backend/package.json");
  const frontend = json("apps/frontend/package.json");
  assert.deepEqual(core.dependencies ?? {}, {});
  assert.deepEqual(backend.dependencies, {
    "@lodya/core": "0.0.0",
    "read-excel-file": "9.3.10",
  });
  assert.deepEqual(frontend.dependencies, { "@lodya/core": "0.0.0" });
});

test("the active product tree contains no Planner or React implementation", () => {
  const productText = sourceFiles("apps/")
    .concat(sourceFiles("packages/"))
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");
  for (const obsolete of [
    "KitchenPlan",
    "PlanTemplate",
    "Subscription",
    "exact-kitchen-day-planner",
    "react",
    "recipeApiConfiguration",
    "openSqliteRecipeStore",
  ]) {
    assert.doesNotMatch(productText, new RegExp(obsolete, "i"), obsolete);
  }

  const lockfile = read("package-lock.json");
  assert.doesNotMatch(lockfile, /node_modules\/(?:react|react-dom|jsdom|@testing-library)"/);
});

test("the Frontend baseline uses semantic HTML and one CSS Module", () => {
  const html = read("apps/frontend/index.html");
  for (const element of ["header", "main", "h1", "section", "output"]) {
    assert.match(html, new RegExp(`<${element}(?:\\s|>)`));
  }
  assert.doesNotMatch(html, /<div(?:\s|>)/);

  const styles = sourceFiles("apps/frontend/").filter((path) => path.endsWith(".css"));
  assert.equal(styles.length, 1);
  assert.match(styles[0], /\.module\.css$/);
});

test("the root exposes one-process development and production commands", () => {
  const rootPackage = json("package.json");
  assert.equal(rootPackage.scripts.start, "node apps/backend/dist/production.js");
  assert.doesNotMatch(rootPackage.scripts.dev, /concurrently|vite(?:\s|$)/);
  assert.equal(rootPackage.devDependencies?.concurrently, undefined);
});
