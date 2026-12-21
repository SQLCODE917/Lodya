import { readdirSync, readFileSync } from "node:fs";
import { operations } from "./operations.mjs";

function directory(operation) {
  const path = operations.get(operation)?.directory;
  if (!path) throw new Error(JSON.stringify({ code: "UNKNOWN_OPERATION", pointer: "" }));
  return new URL(path, import.meta.url);
}

export function pageFiles(operation) {
  return readdirSync(directory(operation), { recursive: true })
    .filter((file) => file.endsWith(".json"))
    .sort();
}

// Parse afresh for each consumer. JSON.parse errors can include fragments of a response.
export function readPage(operation, file) {
  const root = directory(operation);
  try {
    return JSON.parse(readFileSync(new URL(file, root), "utf8"));
  } catch {
    throw new Error(JSON.stringify({ operation, code: "FIELD_VALUE", pointer: "" }));
  }
}
