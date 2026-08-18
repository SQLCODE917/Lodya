import { describe, expect, it } from "vitest";

import {
  parseApiErrorResponse,
  parseCreateRecipeRequest,
  parseRecipeListResponse,
  parseRecipeMutationResponse,
  parseUpdateRecipeRequest,
} from "./recipe-contract.js";

const VALID = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Apple Bowl",
  meal_types: ["BREAKFAST"],
  customer_constraint_tags: [],
  within_meal_tags: [],
  between_day_tags: [],
};

describe("Recipe API contracts", () => {
  it("accepts complete create and update values", () => {
    expect(parseCreateRecipeRequest(VALID)).toEqual({ kind: "valid", value: VALID });
    const { id: _id, ...update } = VALID;
    expect(parseUpdateRecipeRequest(update)).toEqual({ kind: "valid", value: update });
  });

  it("rejects a non-object, missing field, and unknown field", () => {
    expect(parseCreateRecipeRequest(null)).toEqual({
      kind: "invalid",
      issues: [{ path: "", code: "invalid_type", message: "Value must be an object." }],
    });
    expect(parseCreateRecipeRequest({ ...VALID, name: undefined })).toEqual({
      kind: "invalid",
      issues: [{ path: "/name", code: "invalid_type", message: "Value must be a string." }],
    });
    const { name: _name, ...missingName } = VALID;
    expect(parseCreateRecipeRequest(missingName)).toEqual({
      kind: "invalid",
      issues: [{ path: "/name", code: "missing_field", message: 'Field "name" is required.' }],
    });
    expect(parseCreateRecipeRequest({ ...VALID, extra: true })).toEqual({
      kind: "invalid",
      issues: [{ path: "/extra", code: "unknown_field", message: 'Field "extra" is not allowed.' }],
    });
  });

  it("rejects invalid UUIDs, Meal Types, arrays, and array members", () => {
    expect(parseCreateRecipeRequest({ ...VALID, id: "recipe-1" })).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/id", code: "invalid_format" })],
    });
    expect(parseCreateRecipeRequest({ ...VALID, meal_types: ["BRUNCH"] })).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/meal_types/0", code: "invalid_value" })],
    });
    expect(parseCreateRecipeRequest({ ...VALID, within_meal_tags: "BEEF" })).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/within_meal_tags", code: "invalid_type" })],
    });
    expect(parseCreateRecipeRequest({ ...VALID, between_day_tags: [1] })).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/between_day_tags/0", code: "invalid_type" })],
    });
  });

  it("leaves intrinsic Recipe rules for the Domain Core", () => {
    expect(
      parseCreateRecipeRequest({
        ...VALID,
        name: "",
        meal_types: [],
        customer_constraint_tags: ["lowercase", "lowercase"],
      }),
    ).toEqual({
      kind: "valid",
      value: {
        ...VALID,
        name: "",
        meal_types: [],
        customer_constraint_tags: ["lowercase", "lowercase"],
      },
    });
  });

  it("rejects an identifier in an update body", () => {
    expect(parseUpdateRecipeRequest(VALID)).toEqual({
      kind: "invalid",
      issues: [{ path: "/id", code: "unknown_field", message: 'Field "id" is not allowed.' }],
    });
  });

  it("parses list, mutation, and error responses", () => {
    expect(parseRecipeListResponse({ recipes: [VALID] }).kind).toBe("valid");
    expect(parseRecipeMutationResponse({ recipe: VALID }).kind).toBe("valid");
    expect(
      parseApiErrorResponse({
        error: { code: "INVALID_RECIPE", message: "Recipe is invalid.", issues: [] },
      }).kind,
    ).toBe("valid");
    expect(parseRecipeListResponse({ recipes: [{ ...VALID, id: "bad" }] })).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/recipes/0/id", code: "invalid_format" })],
    });
  });

  it("rejects malformed response envelopes and nested issues", () => {
    expect(parseRecipeListResponse({ recipes: "no" })).toEqual({
      kind: "invalid",
      issues: [{ path: "/recipes", code: "invalid_type", message: "Value must be an array." }],
    });
    expect(parseRecipeMutationResponse({ recipe: null })).toEqual({
      kind: "invalid",
      issues: [{ path: "/recipe", code: "invalid_type", message: "Value must be an object." }],
    });
    expect(
      parseApiErrorResponse({
        error: { code: 500, message: null, issues: [{ path: [], code: 1, message: false }] },
      }),
    ).toEqual({
      kind: "invalid",
      issues: [
        { path: "/error/code", code: "invalid_type", message: "Value must be a string." },
        { path: "/error/message", code: "invalid_type", message: "Value must be a string." },
        {
          path: "/error/issues/0/path",
          code: "invalid_type",
          message: "Value must be a string.",
        },
        {
          path: "/error/issues/0/code",
          code: "invalid_type",
          message: "Value must be a string.",
        },
        {
          path: "/error/issues/0/message",
          code: "invalid_type",
          message: "Value must be a string.",
        },
      ],
    });
    expect(parseApiErrorResponse({ error: { code: "E", message: "bad", issues: null } })).toEqual({
      kind: "invalid",
      issues: [{ path: "/error/issues", code: "invalid_type", message: "Value must be an array." }],
    });
  });

  it("reports all primitive field type failures in stable field order", () => {
    expect(
      parseCreateRecipeRequest({
        id: 1,
        name: false,
        meal_types: null,
        customer_constraint_tags: {},
        within_meal_tags: [],
        between_day_tags: [],
      }),
    ).toEqual({
      kind: "invalid",
      issues: [
        { path: "/id", code: "invalid_type", message: "Value must be a string." },
        { path: "/name", code: "invalid_type", message: "Value must be a string." },
        { path: "/meal_types", code: "invalid_type", message: "Value must be an array." },
        {
          path: "/customer_constraint_tags",
          code: "invalid_type",
          message: "Value must be an array.",
        },
      ],
    });
  });
});
