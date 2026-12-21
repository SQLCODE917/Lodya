import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import { applyFixtureRules } from "./rules.mjs";

const operations = new Map([
  ["getOrders", "/1.0/commerce/orders"],
  ["getStorePages", "/1.0/commerce/store_pages"],
  ["getProducts", "/v2/commerce/products"],
  ["getInventoryItems", "/1.0/commerce/inventory"],
]);

function snapshotFailure(code) {
  return Object.assign(new Error(code), { code, pointer: "" });
}

function readSnapshot(directory) {
  try {
    const manifest = JSON.parse(readFileSync(new URL("manifest.json", directory), "utf8"));
    const bytes = readFileSync(new URL("commerce.json", directory));
    if (createHash("sha256").update(bytes).digest("hex") !== manifest.sha256)
      throw snapshotFailure("SNAPSHOT_MISMATCH");
    const spec = JSON.parse(bytes);
    if (
      spec.openapi !== manifest.openapi ||
      spec.info.version !== manifest.version ||
      !URL.canParse(manifest.source)
    )
      throw snapshotFailure("SNAPSHOT_MISMATCH");
    return spec;
  } catch (error) {
    throw snapshotFailure(error.code === "ENOENT" ? "SNAPSHOT_MISSING" : "SNAPSHOT_MISMATCH");
  }
}

// Check the original references before specializing any branch, including the product union.
function checkReferences(node, schemas) {
  if (!node || typeof node !== "object") return;
  for (const [key, value] of Object.entries(node)) {
    if (key === "$ref") {
      const name =
        typeof value === "string" && /^#\/components\/schemas\/([\w.-]+)$/.exec(value)?.[1];
      if (!name || !Object.hasOwn(schemas, name)) throw snapshotFailure("SCHEMA_REFERENCE");
    } else if (key === "$dynamicRef" || key === "$id") throw snapshotFailure("SCHEMA_REFERENCE");
    else checkReferences(value, schemas);
  }
}

function compile(spec) {
  const schemas = spec.components.schemas;
  checkReferences(spec, schemas);
  const roots = new Map();
  for (const [operation, path] of operations) {
    const get = spec.paths[path].get;
    const ref = get.responses["200"].content["application/json"].schema.$ref;
    if (get.operationId !== operation || !ref) throw snapshotFailure("SCHEMA_REFERENCE");
    roots.set(operation, ref);
  }

  applyFixtureRules(schemas);
  const ajv = new Ajv2020({
    validateFormats: false,
    strictSchema: false,
    strictTypes: false,
    ownProperties: true,
    inlineRefs: false,
    messages: false,
  });
  const source = "urn:lodya:squarespace";
  ajv.addSchema({ components: { schemas } }, source);
  const validators = new Map();
  for (const [operation, ref] of roots) {
    const check = ajv.getSchema(source + ref);
    if (!check) throw snapshotFailure("SCHEMA_REFERENCE");
    validators.set(operation, check);
  }
  return validators;
}

function diagnostic(operation, error) {
  let pointer = error.instancePath;
  // Variant attributes have merchant-defined keys. Only report the known parent path.
  if (error.schemaPath.includes("/additionalProperties/"))
    pointer = pointer.slice(0, pointer.lastIndexOf("/"));
  if (error.keyword === "required") {
    const key = error.params.missingProperty.replaceAll("~", "~0").replaceAll("/", "~1");
    return { operation, code: "FIELD_MISSING", pointer: `${pointer}/${key}` };
  }
  return { operation, code: error.keyword === "type" ? "FIELD_TYPE" : "FIELD_VALUE", pointer };
}

export function loadContract(directory = new URL("./snapshot/", import.meta.url)) {
  const snapshot = readSnapshot(directory);
  let validators;
  try {
    validators = compile(snapshot);
  } catch {
    throw snapshotFailure("SCHEMA_REFERENCE");
  }
  return (operation, page) => {
    const check = validators.get(operation);
    if (!check) return { code: "UNKNOWN_OPERATION", pointer: "" };
    return check(page) ? null : diagnostic(operation, check.errors[0]);
  };
}
