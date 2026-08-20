import { describe, expect, it } from "vitest";

import { validateRecipe } from "./recipe.js";
import {
  type PlanTemplateCandidate,
  validatePlanTemplate,
  validatePlanTemplateRecipeCompatibility,
} from "./plan-template.js";

const TEMPLATE_ID = "44444444-4444-4444-8444-444444444444";
const BREAKFAST_ID = "11111111-1111-4111-8111-111111111111";
const LUNCH_ID = "22222222-2222-4222-8222-222222222222";

function requirements() {
  return [
    { mealType: "BREAKFAST", requiredRecipeCount: 1, fixedRecipeIds: [BREAKFAST_ID] },
    { mealType: "LUNCH", requiredRecipeCount: 0, fixedRecipeIds: [] },
    { mealType: "DINNER", requiredRecipeCount: 0, fixedRecipeIds: [] },
    { mealType: "SNACK", requiredRecipeCount: 0, fixedRecipeIds: [] },
    { mealType: "DRINK", requiredRecipeCount: 0, fixedRecipeIds: [] },
  ];
}

function candidate(overrides: Partial<PlanTemplateCandidate> = {}): PlanTemplateCandidate {
  return {
    id: TEMPLATE_ID,
    name: "Standard",
    templateDays: [{ mealRequirements: requirements() }],
    ...overrides,
  };
}

describe("Plan Template", () => {
  it.each([
    [{ id: "" }, "/id", "required"],
    [{ id: "template" }, "/id", "invalid_plan_template_id"],
    [{ name: "" }, "/name", "required"],
    [{ name: " Standard " }, "/name", "invalid_name"],
    [{ templateDays: [] }, "/template_days", "required"],
  ])("rejects structural invalidity %#", (overrides, path, code) => {
    expect(validatePlanTemplate(candidate(overrides))).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path, code })],
    });
  });

  it("requires all Meal Types in canonical order, including zero-count rows", () => {
    const missing = requirements().slice(0, 4);
    expect(
      validatePlanTemplate(candidate({ templateDays: [{ mealRequirements: missing }] })),
    ).toEqual({
      kind: "invalid",
      issues: [expect.objectContaining({ path: "/template_days/0/meal_requirements" })],
    });
    const [breakfast, lunch, ...remaining] = requirements();
    if (breakfast === undefined || lunch === undefined) throw new Error("missing fixture rows");
    const outOfOrder = [lunch, breakfast, ...remaining];
    const result = validatePlanTemplate(
      candidate({ templateDays: [{ mealRequirements: outOfOrder }] }),
    );
    expect(result.kind).toBe("invalid");
    if (result.kind === "invalid") {
      expect(result.issues.map(({ path }) => path)).toEqual([
        "/template_days/0/meal_requirements/0/meal_type",
        "/template_days/0/meal_requirements/1/meal_type",
      ]);
    }
  });

  it("rejects invalid counts, Recipe references, duplicates, excess, and cross-meal reuse", () => {
    const rows = requirements();
    rows[0] = { mealType: "BREAKFAST", requiredRecipeCount: -1, fixedRecipeIds: ["bad"] };
    rows[1] = {
      mealType: "LUNCH",
      requiredRecipeCount: 1,
      fixedRecipeIds: [LUNCH_ID, LUNCH_ID],
    };
    rows[2] = { mealType: "DINNER", requiredRecipeCount: 1, fixedRecipeIds: [LUNCH_ID] };
    const result = validatePlanTemplate(candidate({ templateDays: [{ mealRequirements: rows }] }));
    expect(result.kind).toBe("invalid");
    if (result.kind === "invalid") {
      expect(result.issues.map(({ code }) => code)).toEqual([
        "invalid_required_recipe_count",
        "invalid_recipe_id",
        "duplicate",
        "fixed_recipe_count_exceeded",
        "fixed_recipe_reused",
      ]);
    }
  });

  it("allows an all-zero day and reuse on a different day, then deep-freezes it", () => {
    const secondDay = requirements();
    const result = validatePlanTemplate(
      candidate({
        templateDays: [{ mealRequirements: requirements() }, { mealRequirements: secondDay }],
      }),
    );
    expect(result.kind).toBe("valid");
    if (result.kind === "valid") {
      expect(Object.isFrozen(result.planTemplate)).toBe(true);
      expect(Object.isFrozen(result.planTemplate.templateDays)).toBe(true);
      expect(
        Object.isFrozen(result.planTemplate.templateDays[0]?.mealRequirements[0]?.fixedRecipeIds),
      ).toBe(true);
    }
    const zeroRows = requirements().map((row) => ({
      ...row,
      requiredRecipeCount: 0,
      fixedRecipeIds: [],
    }));
    expect(
      validatePlanTemplate(candidate({ templateDays: [{ mealRequirements: zeroRows }] })).kind,
    ).toBe("valid");
  });

  it("reports incompatible Fixed Recipes in Template order", () => {
    const template = validatePlanTemplate(candidate());
    const recipe = validateRecipe({
      id: BREAKFAST_ID,
      name: "Lunch only",
      mealTypes: ["LUNCH"],
      customerConstraintTags: [],
      withinMealTags: [],
      betweenDayTags: [],
    });
    expect(template.kind).toBe("valid");
    expect(recipe.kind).toBe("valid");
    if (template.kind !== "valid" || recipe.kind !== "valid") return;
    expect(validatePlanTemplateRecipeCompatibility(template.planTemplate, [recipe.recipe])).toEqual(
      {
        kind: "invalid",
        issues: [
          {
            path: "/template_days/0/meal_requirements/0/fixed_recipe_ids/0",
            code: "incompatible_meal_type",
            message: `Fixed Recipe "${BREAKFAST_ID}" does not allow Meal Type "BREAKFAST".`,
          },
        ],
      },
    );
  });
});
