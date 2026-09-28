import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import test from "node:test";

import { checkNodeVersion, parseNodeMajor } from "../../src/node-version.mjs";
import {
  WORKSPACE_POLICIES,
  checkRepository,
  formatBoundaryResult,
} from "../../src/workspace-policy.mjs";

function writeJson(root, path, value) {
  writeText(root, path, `${JSON.stringify(value, null, 2)}\n`);
}

function writeText(root, path, value) {
  const absolute = resolve(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, value);
}

function createValidFixture() {
  const root = mkdtempSync(resolve(tmpdir(), "lodya-architecture-unit-"));
  writeJson(root, "package.json", { private: true, workspaces: ["apps/*", "packages/*"] });
  writeJson(root, "tsconfig.workspaces.json", {
    files: [],
    references: WORKSPACE_POLICIES.map(({ path }) => ({ path })),
  });
  mkdirSync(resolve(root, "apps"), { recursive: true });
  mkdirSync(resolve(root, "packages"), { recursive: true });
  for (const policy of WORKSPACE_POLICIES) {
    writeJson(root, `${policy.path}/package.json`, {
      name: policy.name,
      private: true,
      type: "module",
      exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } },
      dependencies: Object.fromEntries(policy.allowed.map((name) => [name, "0.0.0"])),
    });
    writeJson(root, `${policy.path}/tsconfig.json`, {
      references: policy.references.map(({ path }) => ({ path })),
    });
    writeText(root, `${policy.path}/src/index.ts`, "export {};\n");
  }
  return root;
}

function withFixture(callback) {
  const root = createValidFixture();
  try {
    callback(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function diagnostic(code, sourcePath, targetPackage) {
  return { code, sourcePath, targetPackage };
}

test("the valid three-Workspace fixture has no boundary diagnostics", () => {
  withFixture((root) => assert.deepEqual(checkRepository(root), { diagnostics: [], ok: true }));
});

test("Backend and Frontend cannot import each other", () => {
  withFixture((root) => {
    writeText(root, "apps/backend/src/probe.ts", 'import "@lodya/frontend";\n');
    writeText(root, "apps/frontend/src/probe.ts", 'import "@lodya/backend";\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-workspace-import", "apps/backend/src/probe.ts", "@lodya/frontend"),
      diagnostic("forbidden-workspace-import", "apps/frontend/src/probe.ts", "@lodya/backend"),
    ]);
  });
});

test("Core rejects outward and Node imports", () => {
  withFixture((root) => {
    writeText(root, "packages/core/src/backend.ts", 'export * from "@lodya/backend";\n');
    writeText(root, "packages/core/src/node.ts", 'import "node:fs";\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-workspace-import", "packages/core/src/backend.ts", "@lodya/backend"),
      diagnostic("forbidden-core-import", "packages/core/src/node.ts", "node:fs"),
    ]);
  });
});

test("Frontend rejects Node and server imports", () => {
  withFixture((root) => {
    writeText(root, "apps/frontend/src/node.ts", 'import "node:fs";\n');
    writeText(root, "apps/frontend/src/server.ts", 'void import("express");\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-frontend-import", "apps/frontend/src/node.ts", "node:fs"),
      diagnostic("forbidden-frontend-import", "apps/frontend/src/server.ts", "express"),
    ]);
  });
});

test("Backend and Frontend reject Core-owned route literals", () => {
  withFixture((root) => {
    writeText(root, "apps/backend/src/route.ts", 'export const route = "/api/status";\n');
    writeText(
      root,
      "apps/frontend/src/route.ts",
      'export const routes = ["/api/customer-menus", "/api/customers", "/api/customers/update", "/api/free-tastings", "/api/healthy-meals", "/api/menu-positions", "/api/menu-positions/update", "/api/orders", "/api/production-list", "/api/recipes", "/api/recipes/update", "/api/settings", "/api/settings/update", "/api/status"];\n',
    );
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("duplicate-first-party-route", "apps/backend/src/route.ts", "/api/status"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/customer-menus",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/customers"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/customers/update",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/free-tastings"),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/healthy-meals"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/menu-positions",
      ),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/menu-positions/update",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/orders"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/production-list",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/recipes"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/recipes/update",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/settings"),
      diagnostic(
        "duplicate-first-party-route",
        "apps/frontend/src/route.ts",
        "/api/settings/update",
      ),
      diagnostic("duplicate-first-party-route", "apps/frontend/src/route.ts", "/api/status"),
    ]);
  });
});

test("Frontend keeps browser globals in its composition root", () => {
  withFixture((root) => {
    writeText(root, "apps/frontend/src/adapter.ts", "document.title = String(fetch);\n");
    writeText(root, "apps/frontend/src/main.ts", "document.title = String(fetch);\n");
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("browser-global-outside-composition", "apps/frontend/src/adapter.ts", "document"),
      diagnostic("browser-global-outside-composition", "apps/frontend/src/adapter.ts", "fetch"),
    ]);
  });
});

test("unknown and deep Workspace imports fail explicitly", () => {
  withFixture((root) => {
    writeText(root, "apps/backend/src/deep.ts", 'import "@lodya/core/internal";\n');
    writeText(root, "apps/backend/src/unknown.ts", 'import "@lodya/missing";\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("deep-workspace-import", "apps/backend/src/deep.ts", "@lodya/core/internal"),
      diagnostic("unknown-workspace-import", "apps/backend/src/unknown.ts", "@lodya/missing"),
    ]);
  });
});

test("package dependencies and references must match the graph", () => {
  withFixture((root) => {
    writeJson(root, "apps/backend/package.json", {
      name: "@lodya/backend",
      exports: { ".": {} },
      dependencies: { "@lodya/frontend": "0.0.0" },
    });
    writeJson(root, "apps/backend/tsconfig.json", { references: [] });
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("missing-package-dependency", "apps/backend/package.json", "@lodya/core"),
      diagnostic("forbidden-package-dependency", "apps/backend/package.json", "@lodya/frontend"),
      diagnostic("missing-project-reference", "apps/backend/tsconfig.json", "@lodya/core"),
    ]);
  });
});

test("unknown Workspaces and root product source fail explicitly", () => {
  withFixture((root) => {
    writeJson(root, "apps/extra/package.json", { name: "@lodya/extra" });
    writeText(root, "src/legacy.ts", "export {};\n");
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("unknown-workspace", "package.json", "apps/extra"),
      diagnostic("root-product-source", "src", "src"),
    ]);
  });
});

test("root references and exports fail closed", () => {
  withFixture((root) => {
    writeJson(root, "tsconfig.workspaces.json", {
      references: [{ path: "packages/core" }, { path: "packages/core" }, { path: "apps/missing" }],
    });
    writeJson(root, "packages/core/package.json", {
      name: "@lodya/core",
      dependencies: {},
      exports: { "./*": "./dist/*.js" },
    });
    const codes = checkRepository(root).diagnostics.map(({ code }) => code);
    for (const code of [
      "duplicate-root-project-reference",
      "unknown-root-project-reference",
      "missing-root-project-reference",
      "missing-package-export",
      "wildcard-package-export",
    ]) {
      assert.ok(codes.includes(code), code);
    }
  });
});

test("the formatter emits one deterministic JSON line", () => {
  assert.equal(
    formatBoundaryResult({ diagnostics: [], ok: true }),
    '{"diagnostics":[],"ok":true}\n',
  );
});

test("the Node gate accepts major 24 and rejects other values", () => {
  assert.equal(parseNodeMajor("v24.0.0"), 24);
  assert.equal(parseNodeMajor("invalid"), null);
  assert.deepEqual(checkNodeVersion("v24.7.0"), { ok: true, diagnostic: null });
  assert.deepEqual(checkNodeVersion("v22.1.0"), {
    ok: false,
    diagnostic: "Lodya requires Node.js major 24; received v22.1.0.",
  });
});
