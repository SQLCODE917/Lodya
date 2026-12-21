import { builtinModules } from "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { posix, resolve } from "node:path";

import ts from "typescript";

export const WORKSPACE_POLICIES = Object.freeze([
  Object.freeze({
    name: "@lodya/core",
    path: "packages/core",
    allowed: Object.freeze([]),
    references: Object.freeze([]),
  }),
  Object.freeze({
    name: "@lodya/backend",
    path: "apps/backend",
    allowed: Object.freeze(["@lodya/core"]),
    references: Object.freeze([{ name: "@lodya/core", path: "../../packages/core" }]),
  }),
  Object.freeze({
    name: "@lodya/frontend",
    path: "apps/frontend",
    allowed: Object.freeze(["@lodya/core"]),
    references: Object.freeze([{ name: "@lodya/core", path: "../../packages/core" }]),
  }),
]);

const POLICIES_BY_NAME = new Map(WORKSPACE_POLICIES.map((policy) => [policy.name, policy]));
const POLICIES_BY_PATH = new Map(WORKSPACE_POLICIES.map((policy) => [policy.path, policy]));
const NODE_IMPORTS = new Set(
  builtinModules.flatMap((name) => [name, name.startsWith("node:") ? name : `node:${name}`]),
);
const SERVER_PACKAGES = new Set(["better-sqlite3", "express", "sqlite3", "tsoa"]);
const DEPENDENCY_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];
const CORE_OWNED_ROUTE_LITERALS = [
  "/api/approve-soup-menu",
  "/api/approved-soup",
  "/api/customer-menus",
  "/api/customers",
  "/api/customers/update",
  "/api/dated-demand",
  "/api/free-tastings",
  "/api/healthy-meals",
  "/api/menu-positions",
  "/api/menu-positions/update",
  "/api/orders",
  "/api/production-list",
  "/api/recipes",
  "/api/recipes/update",
  "/api/schedule-discovery",
  "/api/service-schedules",
  "/api/settings",
  "/api/settings/update",
  "/api/soup-menu-preview",
  "/api/status",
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
    if (node !== undefined && ts.isStringLiteralLike(node)) specifiers.push(node.text);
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

function identifierNames(path, source) {
  const sourceFile = ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const names = new Set();

  function visit(node) {
    if (ts.isIdentifier(node)) names.add(node.text);
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return names;
}

function productPackage(specifier) {
  const match = /^(@lodya\/[^/]+)(?:\/(.+))?$/.exec(specifier);
  return match === null ? null : { name: match[1], deep: match[2] !== undefined };
}

function barePackage(specifier) {
  if (specifier.startsWith("@")) return specifier.split("/").slice(0, 2).join("/");
  return specifier.split("/", 1)[0];
}

function checkImports(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES) {
    for (const sourcePath of listFiles(root, `${policy.path}/src`, isProductionTypeScript)) {
      const source = readFileSync(resolve(root, sourcePath), "utf8");
      for (const specifier of moduleSpecifiers(sourcePath, source)) {
        const target = productPackage(specifier);
        if (target !== null) {
          if (!POLICIES_BY_NAME.has(target.name)) {
            diagnostics.push(diagnostic("unknown-workspace-import", sourcePath, specifier));
          } else if (target.deep) {
            diagnostics.push(diagnostic("deep-workspace-import", sourcePath, specifier));
          } else if (!policy.allowed.includes(target.name)) {
            diagnostics.push(diagnostic("forbidden-workspace-import", sourcePath, target.name));
          }
          continue;
        }

        const packageName = barePackage(specifier);
        if (policy.name === "@lodya/core" && NODE_IMPORTS.has(specifier)) {
          diagnostics.push(diagnostic("forbidden-core-import", sourcePath, specifier));
        }
        if (
          policy.name === "@lodya/frontend" &&
          (NODE_IMPORTS.has(specifier) || SERVER_PACKAGES.has(packageName))
        ) {
          diagnostics.push(diagnostic("forbidden-frontend-import", sourcePath, specifier));
        }
      }
    }
  }
}

function checkCoreOwnedRoutes(root, diagnostics) {
  for (const policy of WORKSPACE_POLICIES.filter(({ name }) => name !== "@lodya/core")) {
    for (const sourcePath of listFiles(root, `${policy.path}/src`, isProductionTypeScript)) {
      const source = readFileSync(resolve(root, sourcePath), "utf8");
      for (const route of CORE_OWNED_ROUTE_LITERALS) {
        if (source.includes(route)) {
          diagnostics.push(diagnostic("duplicate-first-party-route", sourcePath, route));
        }
      }
    }
  }
}

function checkBrowserGlobals(root, diagnostics) {
  const frontend = POLICIES_BY_NAME.get("@lodya/frontend");
  if (frontend === undefined) return;
  for (const sourcePath of listFiles(root, `${frontend.path}/src`, isProductionTypeScript)) {
    if (
      sourcePath === `${frontend.path}/src/app/main.ts` ||
      /^apps\/frontend\/src\/features\/[^/]+\/browser\.ts$/.test(sourcePath) ||
      sourcePath.startsWith(`${frontend.path}/src/adapters/`)
    ) {
      continue;
    }
    const source = readFileSync(resolve(root, sourcePath), "utf8");
    const names = identifierNames(sourcePath, source);
    for (const globalName of [
      "AbortController",
      "Element",
      "Event",
      "document",
      "fetch",
      "FormData",
      "HTMLElement",
      "HTMLInputElement",
      "HTMLOutputElement",
      "HTMLSelectElement",
      "HTMLTextAreaElement",
      "localStorage",
      "navigator",
      "ParentNode",
      "Request",
      "RequestInit",
      "Response",
      "sessionStorage",
      "SubmitEvent",
      "window",
    ]) {
      if (names.has(globalName)) {
        diagnostics.push(diagnostic("browser-global-outside-composition", sourcePath, globalName));
      }
    }
  }
}

function relativeModulePath(sourcePath, specifier) {
  if (!specifier.startsWith(".")) return null;
  return posix.normalize(posix.join(posix.dirname(sourcePath), specifier));
}

function frontendFeature(path) {
  return /^apps\/frontend\/src\/features\/([^/]+)\//.exec(path)?.[1] ?? null;
}

function checkFrontendOrganization(root, diagnostics) {
  const frontendRoot = "apps/frontend/src";
  for (const sourcePath of listFiles(root, frontendRoot, isProductionTypeScript)) {
    const role =
      /^apps\/frontend\/src\/features\/[^/]+\/(controller|view-model|view|browser)\.ts$/.exec(
        sourcePath,
      )?.[1];
    const validPath =
      sourcePath === `${frontendRoot}/vite-env.d.ts` ||
      sourcePath === `${frontendRoot}/app/main.ts` ||
      /^apps\/frontend\/src\/adapters\/(http|browser)\/[a-z0-9-]+\.ts$/.test(sourcePath) ||
      /^apps\/frontend\/src\/shared\/(presentation|editing)\/[a-z0-9-]+\.ts$/.test(sourcePath) ||
      role !== undefined;
    if (!validPath) {
      diagnostics.push(
        diagnostic("invalid-frontend-source-path", sourcePath, "frontend-structure"),
      );
    }

    const source = readFileSync(resolve(root, sourcePath), "utf8");
    const sourceFeature = frontendFeature(sourcePath);
    for (const specifier of moduleSpecifiers(sourcePath, source)) {
      const relativeTarget = relativeModulePath(sourcePath, specifier);
      const targetFeature = relativeTarget === null ? null : frontendFeature(relativeTarget);
      if (sourceFeature !== null && targetFeature !== null && sourceFeature !== targetFeature) {
        diagnostics.push(diagnostic("cross-feature-import", sourcePath, targetFeature));
      }
      if (
        sourcePath.startsWith(`${frontendRoot}/shared/`) &&
        (specifier === "@lodya/core" || relativeTarget?.includes("/features/") === true)
      ) {
        diagnostics.push(diagnostic("forbidden-shared-import", sourcePath, specifier));
      }
      if (role === "view" && specifier === "@lodya/core") {
        diagnostics.push(diagnostic("forbidden-renderer-import", sourcePath, specifier));
      }
      if (
        role === "view" &&
        targetFeature === sourceFeature &&
        relativeTarget?.endsWith("/view-model.js") === false
      ) {
        diagnostics.push(diagnostic("forbidden-renderer-import", sourcePath, specifier));
      }
      if (
        (role === "controller" || role === "view") &&
        relativeTarget?.includes("/adapters/") === true
      ) {
        diagnostics.push(diagnostic("forbidden-feature-adapter-import", sourcePath, specifier));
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
    if (packageJson.name !== policy.name) {
      diagnostics.push(diagnostic("invalid-package-name", sourcePath, packageJson.name));
    }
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
    if (policy.name === "@lodya/frontend") {
      if (packageJson.exports !== undefined) {
        diagnostics.push(diagnostic("frontend-package-export", sourcePath, "exports"));
      }
      continue;
    }
    const exports = packageJson.exports ?? {};
    const keys = typeof exports === "object" && exports !== null ? Object.keys(exports) : [];
    if (!keys.includes("."))
      diagnostics.push(diagnostic("missing-package-export", sourcePath, "."));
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
  return POLICIES_BY_PATH.get(posix.normalize(posix.join(policy.path, reference))) ?? null;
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

function checkWorkspaceSet(root, diagnostics) {
  const expected = new Set(WORKSPACE_POLICIES.map(({ path }) => path));
  for (const parent of ["apps", "packages"]) {
    for (const entry of readdirSync(resolve(root, parent), { withFileTypes: true })) {
      const path = `${parent}/${entry.name}`;
      if (
        entry.isDirectory() &&
        existsSync(resolve(root, path, "package.json")) &&
        !expected.has(path)
      ) {
        diagnostics.push(diagnostic("unknown-workspace", "package.json", path));
      }
    }
  }
  if (listFiles(root, "src", isProductionTypeScript).length > 0) {
    diagnostics.push(diagnostic("root-product-source", "src", "src"));
  }
}

export function checkRepository(root) {
  const diagnostics = [];
  checkWorkspaceSet(root, diagnostics);
  checkImports(root, diagnostics);
  checkCoreOwnedRoutes(root, diagnostics);
  checkBrowserGlobals(root, diagnostics);
  checkFrontendOrganization(root, diagnostics);
  checkPackageDependencies(root, diagnostics);
  checkPackageExports(root, diagnostics);
  checkProjectReferences(root, diagnostics);
  diagnostics.sort(compareDiagnostics);
  return { diagnostics, ok: diagnostics.length === 0 };
}

export function formatBoundaryResult(result) {
  return `${JSON.stringify(result)}\n`;
}
