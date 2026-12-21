import { readFile } from "node:fs/promises";
import { isPackageRule, type PackageRule } from "@lodya/core";

export async function readPackageRules(
  path: string | undefined,
): Promise<ReadonlyMap<string, PackageRule>> {
  const rules = new Map<string, PackageRule>();
  if (!path) return rules;
  const body = await readFile(path, "utf8");
  const invalid = new Error("Invalid package day rules. Check the SKU and day ranges.");
  let entries: unknown;
  try {
    entries = JSON.parse(body);
  } catch {
    throw invalid;
  }
  if (!Array.isArray(entries)) throw invalid;
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry !== "object" ||
      Object.keys(entry).length !== 2 ||
      typeof entry.sku !== "string" ||
      !entry.sku.trim() ||
      entry.sku.trim() !== entry.sku ||
      rules.has(entry.sku) ||
      !isPackageRule(entry.rule)
    )
      throw invalid;
    rules.set(entry.sku, entry.rule);
  }
  return rules;
}
