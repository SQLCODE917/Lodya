import { builtinModules } from "node:module";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { posix, resolve } from "node:path";

import ts from "typescript";

export const WORKSPACE_POLICIES = Object.freeze([
  Object.freeze({
    name: "@lodya/domain",
    path: "packages/domain",
    allowed: Object.freeze([]),
    references: Object.freeze([]),
  }),
  Object.freeze({
    name: "@lodya/application",
    path: "packages/application",
    allowed: Object.freeze(["@lodya/domain"]),
    references: Object.freeze([{ name: "@lodya/domain", path: "../domain" }]),
  }),
  Object.freeze({
    name: "@lodya/adapters",
    path: "packages/adapters",
    allowed: Object.freeze(["@lodya/application", "@lodya/domain"]),
    references: Object.freeze([
      { name: "@lodya/application", path: "../application" },
      { name: "@lodya/domain", path: "../domain" },
    ]),
  }),
  Object.freeze({
    name: "@lodya/api-contracts",
    path: "packages/api-contracts",
    allowed: Object.freeze([]),
    references: Object.freeze([]),
  }),
  Object.freeze({
    name: "@lodya/api",
    path: "apps/api",
    allowed: Object.freeze([
      "@lodya/adapters",
      "@lodya/api-contracts",
      "@lodya/application",
      "@lodya/domain",
    ]),
    references: Object.freeze([
      { name: "@lodya/adapters", path: "../../packages/adapters" },
      { name: "@lodya/api-contracts", path: "../../packages/api-contracts" },
      { name: "@lodya/application", path: "../../packages/application" },
      { name: "@lodya/domain", path: "../../packages/domain" },
    ]),
  }),
  Object.freeze({
    name: "@lodya/web",
    path: "apps/web",
    allowed: Object.freeze(["@lodya/api-contracts"]),
    references: Object.freeze([
      { name: "@lodya/api-contracts", path: "../../packages/api-contracts" },
    ]),
  }),
  Object.freeze({
    name: "@lodya/test-support",
    path: "packages/test-support",
    allowed: Object.freeze(["@lodya/api-contracts", "@lodya/application", "@lodya/domain"]),
    references: Object.freeze([
      { name: "@lodya/api-contracts", path: "../api-contracts" },
      { name: "@lodya/application", path: "../application" },
      { name: "@lodya/domain", path: "../domain" },
    ]),
  }),
]);

const POLICIES_BY_NAME = new Map(WORKSPACE_POLICIES.map((policy) => [policy.name, policy]));
const POLICIES_BY_PATH = new Map(WORKSPACE_POLICIES.map((policy) => [policy.path, policy]));
const NODE_IMPORTS = new Set(
  builtinModules.flatMap((name) => [name, name.startsWith("node:") ? name : `node:${name}`]),
);
const SERVER_PACKAGES = new Set([
  "better-sqlite3",
  "express",
  "morgan",
  "sqlite3",
  "swagger-ui-express",
  "tsoa",
]);
const DEPENDENCY_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];

function diagnostic(code, sourcePath, targetPackage) {
  return { code, sourcePath, targetPackage };
}

function compareDiagnostics(left, right) {
  for (const key of ["sourcePath", "targetPackage", "code"]) {
    if (left[key] < right[key]) return -1;
    if (left[key] > right[key]) return 1;
  }
  return 0;
}

function readJson(root, path) {
  return JSON.parse(readFileSync(resolve(root, path), "utf8"));
}

function isProductionTypeScript(path) {
  return (
    /\.(?:[cm]?ts|tsx)$/.test(path) &&
    !/\.(?:spec|test)\.[cm]?tsx?$/.test(path) &&
    !path.split("/").some((part) => ["__tests__", "test", "tests"].includes(part))
  );
}

function listFiles(root, relativeRoot, predicate) {
  const absoluteRoot = resolve(root, relativeRoot);
  if (!existsSync(absoluteRoot)) return [];
  const paths = [];

  function visit(absoluteDirectory, relativeDirectory) {
    for (const entry of readdirSync(absoluteDirectory, { withFileTypes: true })) {
      const relativePath = posix.join(relativeDirectory, entry.name);
      const absolutePath = resolve(root, relativePath);
      if (entry.isDirectory()) {
        if (!["build", "dist", "node_modules"].includes(entry.name)) {
          visit(absolutePath, relativePath);
        }
      } else if (entry.isFile() && predicate(relativePath)) {
        paths.push(relativePath);
      }
    }
  }

  visit(absoluteRoot, relativeRoot);
  return paths.sort();
}

function moduleSpecifiers(path, source) {
  const sourceFile = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const specifiers = [];

  function addStringLiteral(node) {
    if (node !== undefined && ts.isStringLiteralLike(node)) {
      specifiers.push(node.text);
    }
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addStringLiteral(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addStringLiteral(node.moduleReference.expression);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      addStringLiteral(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...new Set(specifiers)].sort();
}

function productPackage(specifier) {
  const match = /^(@lodya\/[^/]+)(?:\/(.+))?$/.exec(specifier);
  return match === null ? null : { name: match[1], deep: match[2] !== undefined };
}

function barePackage(specifier) {
  if (specifier.startsWith("@")) {
    return specifier.split("/").slice(0, 2).join("/");
  }
  return specifier.split("/", 1)[0];
}

function legacySourceTarget(root, sourcePath, specifier) {
  if (!specifier.startsWith(".")) return null;
  let target = posix.normalize(posix.join(posix.dirname(sourcePath), specifier));
  if (target !== "src" && !target.startsWith("src/")) return null;
  if (target.endsWith(".js")) {
    const typeScriptTarget = `${target.slice(0, -3)}.ts`;
    if (existsSync(resolve(root, typeScriptTarget))) target = typeScriptTarget;
  }
  return target;
}

function checkImports(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES) {
    for (const sourcePath of listFiles(root, `${policy.path}/src`, isProductionTypeScript)) {
      const source = readFileSync(resolve(root, sourcePath), "utf8");
      for (const specifier of moduleSpecifiers(sourcePath, source)) {
        const legacyTarget = legacySourceTarget(root, sourcePath, specifier);
        if (legacyTarget !== null) {
          diagnostics.push(diagnostic("legacy-source-import", sourcePath, legacyTarget));
          continue;
        }
        const target = productPackage(specifier);
        if (target !== null) {
          if (!POLICIES_BY_NAME.has(target.name)) {
            diagnostics.push(diagnostic("unknown-workspace-import", sourcePath, specifier));
          } else if (target.deep) {
            diagnostics.push(diagnostic("deep-workspace-import", sourcePath, specifier));
          } else if (target.name === "@lodya/test-support" && policy.name !== target.name) {
            diagnostics.push(diagnostic("test-support-import", sourcePath, target.name));
          } else if (!policy.allowed.includes(target.name)) {
            diagnostics.push(diagnostic("forbidden-workspace-import", sourcePath, target.name));
          }
          continue;
        }

        if (policy.name === "@lodya/web") {
          const packageName = barePackage(specifier);
          if (NODE_IMPORTS.has(specifier) || SERVER_PACKAGES.has(packageName)) {
            diagnostics.push(diagnostic("forbidden-web-import", sourcePath, specifier));
          }
        }
      }
    }
  }
}

function productDependencies(packageJson) {
  const entries = [];
  for (const section of DEPENDENCY_SECTIONS) {
    for (const [name, version] of Object.entries(packageJson[section] ?? {})) {
      if (name.startsWith("@lodya/")) entries.push({ name, version, section });
    }
  }
  return entries;
}

function checkPackageDependencies(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES) {
    const sourcePath = `${policy.path}/package.json`;
    const packageJson = readJson(root, sourcePath);
    const entries = productDependencies(packageJson);
    const declared = new Set(
      entries.filter(({ section }) => section === "dependencies").map(({ name }) => name),
    );

    for (const { name, section, version } of entries) {
      if (!policy.allowed.includes(name) || section !== "dependencies") {
        diagnostics.push(diagnostic("forbidden-package-dependency", sourcePath, name));
      } else if (version !== "0.0.0") {
        diagnostics.push(diagnostic("invalid-package-dependency-version", sourcePath, name));
      }
    }
    for (const expected of policy.allowed) {
      if (!declared.has(expected)) {
        diagnostics.push(diagnostic("missing-package-dependency", sourcePath, expected));
      }
    }
  }
}

function checkPackageExports(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES) {
    const sourcePath = `${policy.path}/package.json`;
    const packageJson = readJson(root, sourcePath);
    const exports = packageJson.exports ?? {};
    const keys = typeof exports === "object" && exports !== null ? Object.keys(exports) : [];
    if (!keys.includes(".")) {
      diagnostics.push(diagnostic("missing-package-export", sourcePath, "."));
    }
    for (const key of keys.filter((key) => key !== ".")) {
      diagnostics.push(
        diagnostic(
          key.includes("*") ? "wildcard-package-export" : "extra-package-export",
          sourcePath,
          key,
        ),
      );
    }
  }
}

function workspaceForReference(policy, reference) {
  const targetPath = posix.normalize(posix.join(policy.path, reference));
  return POLICIES_BY_PATH.get(targetPath) ?? null;
}

function checkProjectReferences(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES) {
    const sourcePath = `${policy.path}/tsconfig.json`;
    const tsconfig = readJson(root, sourcePath);
    const actualNames = new Set();
    for (const reference of tsconfig.references ?? []) {
      const target = workspaceForReference(policy, reference.path);
      const targetName = target?.name ?? reference.path;
      if (target === null || !policy.references.some(({ name }) => name === target.name)) {
        diagnostics.push(diagnostic("forbidden-project-reference", sourcePath, targetName));
      } else {
        actualNames.add(target.name);
      }
    }
    for (const expected of policy.references) {
      if (!actualNames.has(expected.name)) {
        diagnostics.push(diagnostic("missing-project-reference", sourcePath, expected.name));
      }
    }
  }

  const sourcePath = "tsconfig.workspaces.json";
  const graph = readJson(root, sourcePath);
  const counts = new Map();
  for (const reference of graph.references ?? []) {
    counts.set(reference.path, (counts.get(reference.path) ?? 0) + 1);
  }
  for (const [path, count] of counts) {
    if (!POLICIES_BY_PATH.has(path)) {
      diagnostics.push(diagnostic("unknown-root-project-reference", sourcePath, path));
    } else if (count > 1) {
      diagnostics.push(diagnostic("duplicate-root-project-reference", sourcePath, path));
    }
  }
  for (const policy of WORKSPACE_POLICIES) {
    if (!counts.has(policy.path)) {
      diagnostics.push(diagnostic("missing-root-project-reference", sourcePath, policy.path));
    }
  }
}

function checkLegacyRegistry(root, diagnostics) {
  const registryPath = "tools/architecture/legacy-modules.json";
  const registry = readJson(root, registryPath);
  const actual = new Set(listFiles(root, "src", isProductionTypeScript));
  const allowed = new Set(registry.allowedProductionModules ?? []);

  for (const path of allowed) {
    if (!actual.has(path)) {
      diagnostics.push(diagnostic("missing-legacy-module", registryPath, path));
    }
  }
  for (const path of actual) {
    if (!allowed.has(path)) {
      diagnostics.push(diagnostic("new-legacy-module", path, path));
    }
  }

  const concepts = new Set();
  const retiredPaths = new Set();
  for (const migration of registry.migratedConcepts ?? []) {
    if (concepts.has(migration.concept)) {
      diagnostics.push(
        diagnostic("duplicate-canonical-source", registryPath, migration.canonicalWorkspace),
      );
    }
    concepts.add(migration.concept);
    if (!POLICIES_BY_NAME.has(migration.canonicalWorkspace)) {
      diagnostics.push(
        diagnostic("unknown-canonical-workspace", registryPath, migration.canonicalWorkspace),
      );
    }
    for (const path of migration.retiredLegacyPaths ?? []) {
      if (retiredPaths.has(path)) {
        diagnostics.push(diagnostic("duplicate-retired-legacy-path", registryPath, path));
      }
      retiredPaths.add(path);
      if (existsSync(resolve(root, path)) && statSync(resolve(root, path)).isFile()) {
        diagnostics.push(diagnostic("retired-legacy-module", path, path));
      }
    }
  }
}

export function checkRepository(root) {
  const diagnostics = [];
  checkImports(root, diagnostics);
  checkPackageDependencies(root, diagnostics);
  checkPackageExports(root, diagnostics);
  checkProjectReferences(root, diagnostics);
  checkLegacyRegistry(root, diagnostics);
  diagnostics.sort(compareDiagnostics);
  return { diagnostics, ok: diagnostics.length === 0 };
}

export function formatBoundaryResult(result) {
  return `${JSON.stringify(result)}\n`;
}
