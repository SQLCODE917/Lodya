import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

const WORKSPACES = new Map([
  ["@lodya/domain", "packages/domain"],
  ["@lodya/application", "packages/application"],
  ["@lodya/adapters", "packages/adapters"],
  ["@lodya/api-contracts", "packages/api-contracts"],
  ["@lodya/api", "apps/api"],
  ["@lodya/web", "apps/web"],
  ["@lodya/test-support", "packages/test-support"],
]);

const PRODUCT_DEPENDENCIES = new Map([
  ["@lodya/domain", []],
  ["@lodya/application", ["@lodya/domain"]],
  ["@lodya/adapters", ["@lodya/application", "@lodya/domain"]],
  ["@lodya/api-contracts", []],
  [
    "@lodya/api",
    [
      "@lodya/adapters",
      "@lodya/api-contracts",
      "@lodya/application",
      "@lodya/domain",
    ],
  ],
  ["@lodya/web", ["@lodya/api-contracts"]],
  [
    "@lodya/test-support",
    ["@lodya/api-contracts", "@lodya/application", "@lodya/domain"],
  ],
]);

const PROJECT_REFERENCES = new Map([
  ["packages/domain", []],
  ["packages/application", ["../domain"]],
  ["packages/adapters", ["../application", "../domain"]],
  ["packages/api-contracts", []],
  [
    "apps/api",
    [
      "../../packages/adapters",
      "../../packages/api-contracts",
      "../../packages/application",
      "../../packages/domain",
    ],
  ],
  ["apps/web", ["../../packages/api-contracts"]],
  [
    "packages/test-support",
    ["../api-contracts", "../application", "../domain"],
  ],
]);

const LEGACY_MODULES = [
  "src/const/index.ts",
  "src/controllers/ping.ts",
  "src/controllers/plan.ts",
  "src/data/getAllDietDayCombinations.ts",
  "src/data/index.ts",
  "src/data/recipes.ts",
  "src/data/subscriptions.ts",
  "src/index.ts",
  "src/repositories/customers.repository.ts",
  "src/repositories/diet.ts",
  "src/repositories/diets.repository.ts",
  "src/repositories/history.ts",
  "src/repositories/person.ts",
  "src/repositories/recipes.repository.ts",
  "src/repositories/restrictions.ts",
  "src/repositories/subscriptions.repository.ts",
  "src/routes/index.ts",
  "src/services/core/cartesianProduct.ts",
  "src/services/core/ncr.ts",
  "src/services/core/utils.ts",
  "src/services/dietDay.service.ts",
  "src/services/restrictions.service.ts",
  "src/services/subscriptions.service.ts",
  "src/types/index.ts",
];

function readJson(path) {
  return JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
}

function productDependencies(packageJson) {
  return Object.fromEntries(
    Object.entries(packageJson.dependencies ?? {}).filter(([dependency]) =>
      dependency.startsWith("@lodya/"),
    ),
  );
}

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    ...options,
  });
}

function withTempDirectory(prefix, callback) {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  try {
    return callback(directory);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

function listLockfiles(directory) {
  const ignoredDirectories = new Set([".git", "build", "dist", "node_modules"]);
  const locks = [];

  function visit(current) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory() && ignoredDirectories.has(entry.name)) {
        continue;
      }
      const absolute = join(current, entry.name);
      if (entry.isDirectory()) {
        visit(absolute);
      } else if (
        entry.name === "package-lock.json" ||
        entry.name === "npm-shrinkwrap.json"
      ) {
        locks.push(relative(directory, absolute));
      }
    }
  }

  visit(directory);
  return locks.sort();
}

function copyBoundaryFixture(target) {
  for (const path of [
    "package.json",
    "tsconfig.base.json",
    "tsconfig.workspaces.json",
    "tools/architecture/legacy-modules.json",
  ]) {
    const destination = resolve(target, path);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(resolve(ROOT, path), destination);
  }
  cpSync(resolve(ROOT, "src"), resolve(target, "src"), { recursive: true });
  for (const workspacePath of WORKSPACES.values()) {
    cpSync(resolve(ROOT, workspacePath), resolve(target, workspacePath), {
      recursive: true,
    });
  }
}

test("all seven private ESM workspaces expose only their root", () => {
  const rootPackage = readJson("package.json");
  assert.equal(rootPackage.private, true);
  assert.deepEqual([...rootPackage.workspaces].sort(), ["apps/*", "packages/*"]);

  const baseConfig = readJson("tsconfig.base.json");
  assert.equal(baseConfig.compilerOptions.strict, true);
  assert.equal(baseConfig.compilerOptions.module, "NodeNext");
  assert.equal(baseConfig.compilerOptions.moduleResolution, "NodeNext");
  assert.equal(baseConfig.compilerOptions.declaration, true);

  for (const [name, workspacePath] of WORKSPACES) {
    const packageJson = readJson(`${workspacePath}/package.json`);
    assert.equal(packageJson.name, name);
    assert.equal(packageJson.version, "0.0.0");
    assert.equal(packageJson.private, true);
    assert.equal(packageJson.type, "module");
    assert.deepEqual(Object.keys(packageJson.exports), ["."]);
    assert.equal(packageJson.exports["."].import, "./dist/index.js");
    assert.equal(packageJson.exports["."].types, "./dist/index.d.ts");
    assert.equal(packageJson.main, "./dist/index.js");
    assert.equal(packageJson.types, "./dist/index.d.ts");

    const actualDependencies = Object.keys(productDependencies(packageJson)).sort();
    assert.deepEqual(actualDependencies, PRODUCT_DEPENDENCIES.get(name));
    for (const dependency of actualDependencies) {
      assert.equal(packageJson.dependencies[dependency], "0.0.0");
    }

    const tsconfig = readJson(`${workspacePath}/tsconfig.json`);
    assert.equal(tsconfig.extends, "../../tsconfig.base.json");
    assert.equal(tsconfig.compilerOptions.rootDir, "src");
    assert.equal(tsconfig.compilerOptions.outDir, "dist");
    assert.deepEqual(
      (tsconfig.references ?? []).map((reference) => reference.path).sort(),
      PROJECT_REFERENCES.get(workspacePath),
    );
  }

  const graph = readJson("tsconfig.workspaces.json");
  assert.deepEqual(
    graph.references.map((reference) => reference.path).sort(),
    [...WORKSPACES.values()].sort(),
  );
});

test("the root owns the only JavaScript lockfile", () => {
  assert.deepEqual(listLockfiles(ROOT), ["package-lock.json"]);
});

test("the runtime gate accepts Node 24 and rejects another major exactly", () => {
  assert.match(readFileSync(resolve(ROOT, ".nvmrc"), "utf8").trim(), /^v?24$/);
  const rootPackage = readJson("package.json");
  assert.match(rootPackage.engines.node, /24/);
  assert.equal(
    rootPackage.scripts.preinstall,
    "node tools/architecture/check-node-version.mjs",
  );

  const accepted = run(process.execPath, ["tools/architecture/check-node-version.mjs"]);
  assert.equal(accepted.status, 0, accepted.stderr);

  const rejected = run(process.execPath, [
    "tools/architecture/check-node-version.mjs",
    "--version",
    "v23.4.5",
  ]);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, "");
  assert.equal(
    rejected.stderr,
    "Lodya requires Node.js major 24; received v23.4.5.\n",
  );
});

test("root commands launch only the ESM workspaces and direct Local Runtime", () => {
  const packageJson = readJson("package.json");
  for (const command of [
    "build",
    "check",
    "check:boundaries",
    "dev",
    "format",
    "format:check",
    "lint",
    "test",
    "typecheck",
  ]) {
    assert.equal(typeof packageJson.scripts[command], "string", `missing ${command}`);
  }
  assert.equal(
    packageJson.scripts.build,
    "npm run check:boundaries && tsc -b tsconfig.workspaces.json && npm run build:browser --workspace @lodya/web",
  );
  assert.equal(packageJson.scripts.start, "node apps/api/dist/production.js");
  assert.equal(
    packageJson.scripts.dev,
    'concurrently "npm run dev --workspace @lodya/api" "npm run dev --workspace @lodya/web"',
  );
  for (const command of [
    "build:legacy",
    "prebuild",
    "predev",
    "swagger",
    "test:legacy",
    "test-debug",
    "test-debug-suite",
  ]) {
    assert.equal(packageJson.scripts[command], undefined, `obsolete ${command}`);
  }
  assert.equal(packageJson.nodemonConfig, undefined);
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
    assert.equal(packageJson.dependencies?.[dependency], undefined, dependency);
    assert.equal(packageJson.devDependencies?.[dependency], undefined, dependency);
  }
  for (const path of ["jest.config.js", "public/swagger.json", "tsconfig.json", "tsoa.json"]) {
    assert.equal(existsSync(resolve(ROOT, path)), false, path);
  }
  assert.deepEqual(
    (existsSync(resolve(ROOT, "src"))
      ? readdirSync(resolve(ROOT, "src"), { recursive: true })
      : []
    ).filter((path) => path.endsWith(".ts")),
    [],
  );
});

test("a clean root install links every workspace without external packages", () => {
  withTempDirectory("lodya-workspaces-", (fixture) => {
    writeFileSync(
      join(fixture, "package.json"),
      `${JSON.stringify({ private: true, workspaces: ["apps/*", "packages/*"] }, null, 2)}\n`,
    );

    for (const [name, workspacePath] of WORKSPACES) {
      const source = readJson(`${workspacePath}/package.json`);
      const destination = resolve(fixture, workspacePath);
      mkdirSync(destination, { recursive: true });
      writeFileSync(
        join(destination, "package.json"),
        `${JSON.stringify(
          {
            name: source.name,
            version: source.version,
            private: source.private,
            type: source.type,
            dependencies: productDependencies(source),
          },
          null,
          2,
        )}\n`,
      );
    }

    const installed = run(
      "npm",
      [
        "install",
        "--offline",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--package-lock=false",
      ],
      { cwd: fixture },
    );
    assert.equal(installed.status, 0, installed.stderr);

    for (const [name, workspacePath] of WORKSPACES) {
      const link = resolve(fixture, "node_modules", name);
      assert.equal(lstatSync(link).isSymbolicLink(), true, `${name} was not linked`);
      assert.equal(realpathSync(link), realpathSync(resolve(fixture, workspacePath)));
    }
  });
});

test("the root build and typecheck cover the workspace graph without generated Swagger", () => {
  assert.equal(existsSync(resolve(ROOT, "public/swagger.json")), false);
  const build = run("npm", ["run", "build"]);
  assert.equal(build.status, 0, `${build.stdout}\n${build.stderr}`);
  assert.equal(existsSync(resolve(ROOT, "public/swagger.json")), false);

  const typecheck = run("npm", ["run", "typecheck"]);
  assert.equal(typecheck.status, 0, `${typecheck.stdout}\n${typecheck.stderr}`);
});

test("allowed API and Adapter package imports compile", () => {
  withTempDirectory("lodya-compile-probes-", (fixture) => {
    symlinkSync(resolve(ROOT, "node_modules"), resolve(fixture, "node_modules"), "dir");
    writeFileSync(
      resolve(fixture, "api.mts"),
      [
        'import "@lodya/adapters";',
        'import "@lodya/api-contracts";',
        'import "@lodya/application";',
        'import "@lodya/domain";',
      ].join("\n"),
    );
    writeFileSync(
      resolve(fixture, "adapter.mts"),
      ['import "@lodya/application";', 'import "@lodya/domain";'].join("\n"),
    );
    writeFileSync(
      resolve(fixture, "tsconfig.json"),
      `${JSON.stringify(
        {
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            noEmit: true,
            noUncheckedSideEffectImports: true,
            strict: true,
            target: "ES2022",
          },
          include: ["*.mts"],
        },
        null,
        2,
      )}\n`,
    );

    const compiled = run(
      process.execPath,
      [resolve(ROOT, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"],
      { cwd: fixture },
    );
    assert.equal(compiled.status, 0, `${compiled.stdout}\n${compiled.stderr}`);
  });
});

test("package exports reject deep imports", () => {
  const result = run(process.execPath, [
    "--input-type=module",
    "--eval",
    'await import("@lodya/domain/internal");',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(`${result.stdout}\n${result.stderr}`, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
});

test("the boundary precheck rejects browser imports of Node and server packages", () => {
  withTempDirectory("lodya-boundary-probe-", (fixture) => {
    copyBoundaryFixture(fixture);
    writeFileSync(
      resolve(fixture, "apps/web/src/node-probe.ts"),
      'import "node:fs";\n',
    );
    writeFileSync(
      resolve(fixture, "apps/web/src/server-probe.ts"),
      'import "express";\n',
    );

    const result = run(process.execPath, [
      "tools/architecture/check-boundaries.mjs",
      "--root",
      fixture,
    ]);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stderr, "");
    assert.deepEqual(JSON.parse(result.stdout), {
      diagnostics: [
        {
          code: "forbidden-web-import",
          sourcePath: "apps/web/src/node-probe.ts",
          targetPackage: "node:fs",
        },
        {
          code: "forbidden-web-import",
          sourcePath: "apps/web/src/server-probe.ts",
          targetPackage: "express",
        },
      ],
      ok: false,
    });
  });
});

test("the retirement registry freezes every removed module and the clean repository passes", () => {
  const registry = readJson("tools/architecture/legacy-modules.json");
  assert.equal(registry.schemaVersion, 1);
  assert.deepEqual(registry.allowedProductionModules, []);
  const retiredPaths = registry.migratedConcepts
    .flatMap(({ retiredLegacyPaths }) => retiredLegacyPaths)
    .sort();
  assert.deepEqual(retiredPaths, [...LEGACY_MODULES].sort());
  assert.equal(new Set(retiredPaths).size, retiredPaths.length);
  for (const path of retiredPaths) assert.equal(existsSync(resolve(ROOT, path)), false, path);

  const check = run(process.execPath, ["tools/architecture/check-boundaries.mjs"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(JSON.parse(check.stdout), { diagnostics: [], ok: true });
});
