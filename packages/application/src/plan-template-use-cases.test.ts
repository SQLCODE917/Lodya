import { describe, expect, it, vi } from "vitest";

import type { PlanTemplateRepository } from "./plan-template-repository.js";
import { createPlanTemplateUseCases } from "./plan-template-use-cases.js";
import type { RecipeRepository } from "./recipe-repository.js";
import {
  createValidPlanTemplate,
  validPlanTemplateCandidate,
  validRecipe,
} from "./schedule-test-fixtures.js";

function repositories() {
  const stored = new Map();
  const planTemplates: PlanTemplateRepository = {
    list: vi.fn(async () => [...stored.values()]),
    find: vi.fn(async (id) => stored.get(id) ?? null),
    insert: vi.fn(async (value) => {
      stored.set(value.id, value);
      return { kind: "inserted" } as const;
    }),
    replace: vi.fn(async (value) => {
      stored.set(value.id, value);
      return { kind: "replaced" } as const;
    }),
  };
  const recipes = new Map([[validRecipe.id, validRecipe]]);
  const recipeRepository: RecipeRepository = {
    list: vi.fn(async () => [...recipes.values()]),
    find: vi.fn(async (id) => recipes.get(id) ?? null),
    insert: vi.fn(async () => ({ kind: "inserted" }) as const),
    replace: vi.fn(async () => ({ kind: "replaced" }) as const),
  };
  return { stored, planTemplates, recipeRepository };
}

describe("Plan Template use cases", () => {
  it("sorts by UTF-16 name and identifier", async () => {
    const { planTemplates, recipeRepository } = repositories();
    const zed = createValidPlanTemplate({ name: "Zed" });
    const alphaB = createValidPlanTemplate({
      id: "55555555-5555-4555-8555-555555555555",
      name: "Alpha",
    });
    const alphaA = createValidPlanTemplate({
      id: "33333333-3333-4333-8333-333333333333",
      name: "Alpha",
    });
    vi.mocked(planTemplates.list).mockResolvedValue([zed, alphaB, alphaA]);
    const result = await createPlanTemplateUseCases(
      planTemplates,
      recipeRepository,
    ).listPlanTemplates();
    expect(result.planTemplates.map(({ id }) => id)).toEqual([alphaA.id, alphaB.id, zed.id]);
    expect(Object.isFrozen(result.planTemplates)).toBe(true);
  });

  it("validates before reads and writes", async () => {
    const { planTemplates, recipeRepository } = repositories();
    const useCases = createPlanTemplateUseCases(planTemplates, recipeRepository);
    expect(
      await useCases.createPlanTemplate({ ...validPlanTemplateCandidate, name: "" }),
    ).toMatchObject({ kind: "validation" });
    expect(planTemplates.find).not.toHaveBeenCalled();
    expect(recipeRepository.find).not.toHaveBeenCalled();
    expect(planTemplates.insert).not.toHaveBeenCalled();
  });

  it("checks a create identifier before references", async () => {
    const { planTemplates, recipeRepository } = repositories();
    vi.mocked(planTemplates.find).mockResolvedValue(createValidPlanTemplate());
    const result = await createPlanTemplateUseCases(
      planTemplates,
      recipeRepository,
    ).createPlanTemplate(validPlanTemplateCandidate);
    expect(result).toEqual({ kind: "conflict", id: validPlanTemplateCandidate.id });
    expect(recipeRepository.find).not.toHaveBeenCalled();
  });

  it("loads unique Recipes in first-appearance order and returns the first missing one", async () => {
    const { planTemplates, recipeRepository } = repositories();
    const missingId = "22222222-2222-4222-8222-222222222222";
    const sourceDay = validPlanTemplateCandidate.templateDays[0];
    if (sourceDay === undefined) throw new Error("missing fixture Template Day");
    const firstDay = structuredClone(sourceDay);
    const secondDay = {
      mealRequirements: firstDay.mealRequirements.map((requirement, index) =>
        index === 1
          ? { ...requirement, requiredRecipeCount: 1, fixedRecipeIds: [missingId] }
          : requirement,
      ),
    };
    const candidate = {
      ...validPlanTemplateCandidate,
      templateDays: [firstDay, secondDay],
    };
    const result = await createPlanTemplateUseCases(
      planTemplates,
      recipeRepository,
    ).createPlanTemplate(candidate);
    expect(result).toEqual({ kind: "recipe_not_found", recipeId: missingId });
    expect(recipeRepository.find).toHaveBeenCalledTimes(2);
    expect(recipeRepository.find).toHaveBeenNthCalledWith(1, validRecipe.id);
    expect(recipeRepository.find).toHaveBeenNthCalledWith(2, missingId);
  });

  it("rejects incompatible Recipes and accepts a valid create", async () => {
    const { planTemplates, recipeRepository } = repositories();
    vi.mocked(recipeRepository.find).mockResolvedValue({ ...validRecipe, mealTypes: ["LUNCH"] });
    const useCases = createPlanTemplateUseCases(planTemplates, recipeRepository);
    expect(await useCases.createPlanTemplate(validPlanTemplateCandidate)).toMatchObject({
      kind: "validation",
      issues: [expect.objectContaining({ code: "incompatible_meal_type" })],
    });
    vi.mocked(recipeRepository.find).mockResolvedValue(validRecipe);
    expect(await useCases.createPlanTemplate(validPlanTemplateCandidate)).toEqual({
      kind: "success",
      planTemplate: createValidPlanTemplate(),
    });
  });

  it("maps adapter create and update races", async () => {
    const { planTemplates, recipeRepository } = repositories();
    const useCases = createPlanTemplateUseCases(planTemplates, recipeRepository);
    vi.mocked(planTemplates.insert).mockResolvedValue({ kind: "conflict" });
    expect(await useCases.createPlanTemplate(validPlanTemplateCandidate)).toEqual({
      kind: "conflict",
      id: validPlanTemplateCandidate.id,
    });

    vi.mocked(planTemplates.find).mockResolvedValue(null);
    expect(
      await useCases.updatePlanTemplate(
        validPlanTemplateCandidate.id,
        mutable(validPlanTemplateCandidate),
      ),
    ).toEqual({
      kind: "not_found",
      id: validPlanTemplateCandidate.id,
    });
    vi.mocked(planTemplates.find).mockResolvedValue(createValidPlanTemplate());
    vi.mocked(planTemplates.replace).mockResolvedValue({ kind: "not_found" });
    expect(
      await useCases.updatePlanTemplate(
        validPlanTemplateCandidate.id,
        mutable(validPlanTemplateCandidate),
      ),
    ).toEqual({
      kind: "not_found",
      id: validPlanTemplateCandidate.id,
    });
  });

  it("keeps infrastructure failures exceptional", async () => {
    const { planTemplates, recipeRepository } = repositories();
    vi.mocked(planTemplates.list).mockRejectedValue(new Error("offline"));
    await expect(
      createPlanTemplateUseCases(planTemplates, recipeRepository).listPlanTemplates(),
    ).rejects.toThrow("offline");
  });
});

function mutable<T extends { id: string }>(value: T): Omit<T, "id"> {
  const { id: _id, ...candidate } = value;
  return candidate;
}
