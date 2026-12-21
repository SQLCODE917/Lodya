import { isDeepStrictEqual } from "node:util";

import { checkCollection, failure } from "../../fixtures/squarespace/order-links.mjs";

function checkAnswers(name, actual, expected, path) {
  if (!Array.isArray(actual)) return failure(name, path);
  for (const [label, value] of Object.entries(expected)) {
    const index = actual.findIndex((answer) => answer.label === label);
    // An explicit undefined means the label must be absent on this record.
    if (index === -1) {
      if (value !== undefined) return failure(name, path);
    } else if (actual[index].value !== value) {
      return failure(name, `${path}/${index}/value`);
    } else if (actual.some((answer, i) => i !== index && answer.label === label)) {
      return failure(name, path);
    }
  }
  return null;
}

function checkFields(name, actual, expected, path) {
  for (const [key, value] of Object.entries(expected)) {
    const at = `${path}/${key}`;
    if (value && (key === "customizations" || key === "formSubmission")) {
      const error = checkAnswers(name, actual[key], value, at);
      if (error) return error;
    } else if (value && typeof value === "object" && actual[key]) {
      const error = checkFields(name, actual[key], value, at);
      if (error) return error;
    } else if (actual[key] !== value) {
      const reference = ["productId", "sku", "variantId"].includes(key);
      return failure(name, at, reference ? "REFERENCE_MISMATCH" : "SCENARIO_MISMATCH");
    }
  }
  return null;
}

export function checkScenario({ name, orders }, page, rules) {
  const invalid = checkCollection([page], name);
  if (invalid) return invalid;
  for (const { lineItems = [], ...expected } of orders) {
    const index = page.result.findIndex((order) => order.id === expected.id);
    if (index < 0) return failure(name, "/result", "MISSING_RECORD");
    const order = page.result[index];
    const path = `/result/${index}`;
    const mismatch = checkFields(name, order, expected, path);
    if (mismatch) return mismatch;
    for (const { rule, ...line } of lineItems) {
      const i = order.lineItems.findIndex((item) => item.id === line.id);
      if (i < 0) return failure(name, `${path}/lineItems`, "MISSING_RECORD");
      const at = `${path}/lineItems/${i}`;
      const actual = order.lineItems[i];
      const error = checkFields(name, actual, line, at);
      if (error) return error;
      if (rule) {
        const matches = Array.isArray(rules) && rules.filter((entry) => entry?.sku === actual.sku);
        if (!isDeepStrictEqual(matches, [{ sku: line.sku, rule }]))
          return failure(name, `${at}/sku`, "REFERENCE_MISMATCH");
      }
    }
  }
  return null;
}
