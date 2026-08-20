import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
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
  writeJson(root, "package.json", {
    private: true,
    workspaces: ["apps/*", "packages/*"],
  });
  writeJson(root, "tsconfig.workspaces.json", {
    files: [],
    references: WORKSPACE_POLICIES.map(({ path }) => ({ path })),
  });
  writeJson(root, "tools/architecture/legacy-modules.json", {
    schemaVersion: 1,
    allowedProductionModules: [],
    migratedConcepts: [],
  });

  for (const policy of WORKSPACE_POLICIES) {
    writeJson(root, `${policy.path}/package.json`, {
      name: policy.name,
      version: "0.0.0",
      private: true,
      type: "module",
      main: "./dist/index.js",
      types: "./dist/index.d.ts",
      exports: {
        ".": {
          types: "./dist/index.d.ts",
          import: "./dist/index.js",
        },
      },
      dependencies: Object.fromEntries(policy.allowed.map((name) => [name, "0.0.0"])),
    });
    writeJson(root, `${policy.path}/tsconfig.json`, {
      extends: "../../tsconfig.base.json",
      compilerOptions: { rootDir: "src", outDir: "dist" },
      references: policy.references.map(({ path }) => ({ path })),
      include: ["src/**/*.ts"],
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

test("the valid repository fixture has no boundary diagnostics", () => {
  withFixture((root) => {
    assert.deepEqual(checkRepository(root), { diagnostics: [], ok: true });
  });
});

test("every declared Workspace edge is allowed and every other edge is rejected", () => {
  withFixture((root) => {
    for (const source of WORKSPACE_POLICIES) {
      const probePath = `${source.path}/src/probe.ts`;
      for (const target of WORKSPACE_POLICIES) {
        writeText(root, probePath, `import "${target.name}";\n`);
        const result = checkRepository(root);
        if (source.allowed.includes(target.name)) {
          assert.deepEqual(result.diagnostics, [], `${source.name} -> ${target.name}`);
        } else {
          const code =
            target.name === "@lodya/test-support" && source.name !== "@lodya/test-support"
              ? "test-support-import"
              : "forbidden-workspace-import";
          assert.deepEqual(
            result.diagnostics,
            [diagnostic(code, probePath, target.name)],
            `${source.name} -> ${target.name}`,
          );
        }
      }
      unlinkSync(resolve(root, probePath));
    }
  });
});

test("representative outward dependencies report exact source and target packages", () => {
  withFixture((root) => {
    const cases = [
      ["packages/domain/src/domain.ts", "@lodya/adapters", "forbidden-workspace-import"],
      ["packages/application/src/application.ts", "@lodya/adapters", "forbidden-workspace-import"],
      [
        "packages/api-contracts/src/contracts.ts",
        "@lodya/application",
        "forbidden-workspace-import",
      ],
      ["apps/api/src/test-helper.ts", "@lodya/test-support", "test-support-import"],
    ];
    for (const [sourcePath, targetPackage, expectedCode] of cases) {
      writeText(root, sourcePath, `export * from "${targetPackage}";\n`);
      assert.deepEqual(checkRepository(root).diagnostics, [
        diagnostic(expectedCode, sourcePath, targetPackage),
      ]);
      unlinkSync(resolve(root, sourcePath));
    }
  });
});

test("unknown and deep Workspace imports fail explicitly", () => {
  withFixture((root) => {
    writeText(root, "packages/application/src/unknown.ts", 'import "@lodya/missing";\n');
    writeText(root, "packages/application/src/deep.ts", 'import "@lodya/domain/internal";\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic(
        "deep-workspace-import",
        "packages/application/src/deep.ts",
        "@lodya/domain/internal",
      ),
      diagnostic(
        "unknown-workspace-import",
        "packages/application/src/unknown.ts",
        "@lodya/missing",
      ),
    ]);
  });
});

test("modern Workspaces reject relative imports into legacy source with exact paths", () => {
  withFixture((root) => {
    writeText(
      root,
      "src/services/core/cartesianProduct.ts",
      "export const cartesianProduct = () => [];\n",
    );
    writeText(
      root,
      "packages/application/src/planner.ts",
      'import { cartesianProduct } from "../../../src/services/core/cartesianProduct.js";\n',
    );
    writeText(root, "packages/domain/src/legacy.ts", 'void import("../../../src/legacy.js");\n');
    writeJson(root, "tools/architecture/legacy-modules.json", {
      schemaVersion: 1,
      allowedProductionModules: ["src/services/core/cartesianProduct.ts"],
      migratedConcepts: [],
    });
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic(
        "legacy-source-import",
        "packages/application/src/planner.ts",
        "src/services/core/cartesianProduct.ts",
      ),
      diagnostic("legacy-source-import", "packages/domain/src/legacy.ts", "src/legacy.js"),
    ]);
  });
});

test("the Web Application rejects Node built-ins and server packages", () => {
  withFixture((root) => {
    writeText(root, "apps/web/src/node.ts", 'import "node:fs";\n');
    writeText(root, "apps/web/src/server.ts", 'const app = import("express");\n');
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-web-import", "apps/web/src/node.ts", "node:fs"),
      diagnostic("forbidden-web-import", "apps/web/src/server.ts", "express"),
    ]);
  });
});

test("package dependencies must match the declared product graph", () => {
  withFixture((root) => {
    const path = "packages/application/package.json";
    const packageJson = {
      name: "@lodya/application",
      version: "0.0.0",
      private: true,
      type: "module",
      main: "./dist/index.js",
      types: "./dist/index.d.ts",
      exports: {
        ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
      },
      dependencies: { "@lodya/adapters": "0.0.0" },
    };
    writeJson(root, path, packageJson);
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-package-dependency", path, "@lodya/adapters"),
      diagnostic("missing-package-dependency", path, "@lodya/domain"),
    ]);
  });
});

test("project references must match the declared product graph", () => {
  withFixture((root) => {
    const path = "packages/application/tsconfig.json";
    writeJson(root, path, {
      extends: "../../tsconfig.base.json",
      compilerOptions: { rootDir: "src", outDir: "dist" },
      references: [{ path: "../adapters" }],
      include: ["src/**/*.ts"],
    });
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("forbidden-project-reference", path, "@lodya/adapters"),
      diagnostic("missing-project-reference", path, "@lodya/domain"),
    ]);
  });
});

test("the root project-reference graph includes every Workspace exactly once", () => {
  withFixture((root) => {
    writeJson(root, "tsconfig.workspaces.json", {
      files: [],
      references: [
        { path: "packages/domain" },
        { path: "packages/domain" },
        { path: "packages/missing" },
      ],
    });
    const result = checkRepository(root);
    assert.equal(
      result.diagnostics.filter(({ code }) => code === "duplicate-root-project-reference").length,
      1,
    );
    assert.equal(
      result.diagnostics.filter(({ code }) => code === "missing-root-project-reference").length,
      6,
    );
    assert.deepEqual(
      result.diagnostics.find(({ code }) => code === "unknown-root-project-reference"),
      diagnostic("unknown-root-project-reference", "tsconfig.workspaces.json", "packages/missing"),
    );
  });
});

test("package exports reject missing, extra, and wildcard entries", () => {
  for (const [exports, expected] of [
    [{}, diagnostic("missing-package-export", "packages/domain/package.json", ".")],
    [
      {
        ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
        "./internal": "./dist/internal.js",
      },
      diagnostic("extra-package-export", "packages/domain/package.json", "./internal"),
    ],
    [
      {
        ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
        "./*": "./dist/*.js",
      },
      diagnostic("wildcard-package-export", "packages/domain/package.json", "./*"),
    ],
  ]) {
    withFixture((root) => {
      const packageJson = {
        name: "@lodya/domain",
        version: "0.0.0",
        private: true,
        type: "module",
        main: "./dist/index.js",
        types: "./dist/index.d.ts",
        exports,
      };
      writeJson(root, "packages/domain/package.json", packageJson);
      assert.deepEqual(checkRepository(root).diagnostics, [expected]);
    });
  }
});

test("legacy registry rejects new and missing production modules", () => {
  withFixture((root) => {
    writeText(root, "src/new.ts", "export {};\n");
    writeJson(root, "tools/architecture/legacy-modules.json", {
      schemaVersion: 1,
      allowedProductionModules: ["src/missing.ts"],
      migratedConcepts: [],
    });
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("new-legacy-module", "src/new.ts", "src/new.ts"),
      diagnostic(
        "missing-legacy-module",
        "tools/architecture/legacy-modules.json",
        "src/missing.ts",
      ),
    ]);
  });
});

test("legacy registry rejects retired files and duplicate canonical concepts", () => {
  withFixture((root) => {
    writeText(root, "src/retired.ts", "export {};\n");
    writeJson(root, "tools/architecture/legacy-modules.json", {
      schemaVersion: 1,
      allowedProductionModules: ["src/retired.ts"],
      migratedConcepts: [
        {
          concept: "Recipe",
          canonicalWorkspace: "@lodya/domain",
          retiredLegacyPaths: ["src/retired.ts"],
        },
        {
          concept: "Recipe",
          canonicalWorkspace: "@lodya/application",
          retiredLegacyPaths: [],
        },
      ],
    });
    assert.deepEqual(checkRepository(root).diagnostics, [
      diagnostic("retired-legacy-module", "src/retired.ts", "src/retired.ts"),
      diagnostic(
        "duplicate-canonical-source",
        "tools/architecture/legacy-modules.json",
        "@lodya/application",
      ),
    ]);
  });
});

test("boundary JSON output is compact, stable, and newline terminated", () => {
  const result = {
    diagnostics: [diagnostic("forbidden-workspace-import", "a.ts", "@lodya/adapters")],
    ok: false,
  };
  assert.equal(
    formatBoundaryResult(result),
    '{"diagnostics":[{"code":"forbidden-workspace-import","sourcePath":"a.ts","targetPackage":"@lodya/adapters"}],"ok":false}\n',
  );
});

test("Node version parsing accepts semantic versions and rejects malformed input", () => {
  assert.equal(parseNodeMajor("v24.15.0"), 24);
  assert.equal(parseNodeMajor("24.0.0"), 24);
  for (const malformed of ["", "24", "v24", "24.1", "release-24", "v24.x.0"]) {
    assert.equal(parseNodeMajor(malformed), null, malformed);
  }
});

test("Node version checks distinguish accepted, mismatched, and malformed input", () => {
  assert.deepEqual(checkNodeVersion("v24.15.0"), { ok: true, diagnostic: null });
  assert.deepEqual(checkNodeVersion("v23.4.5"), {
    ok: false,
    diagnostic: "Lodya requires Node.js major 24; received v23.4.5.",
  });
  assert.deepEqual(checkNodeVersion("not-a-version"), {
    ok: false,
    diagnostic: 'Lodya requires a semantic Node.js version; received "not-a-version".',
  });
});
