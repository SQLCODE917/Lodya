import {
  type PlanTemplate,
  type PlanTemplateCandidate,
  type PlanTemplateId,
  type PlanTemplateValidationIssue,
  type Recipe,
  type RecipeId,
  validatePlanTemplate,
  validatePlanTemplateRecipeCompatibility,
} from "@lodya/domain";

import type { PlanTemplateRepository } from "./plan-template-repository.js";
import type { RecipeRepository } from "./recipe-repository.js";

export type PlanTemplateMutableCandidate = Omit<PlanTemplateCandidate, "id">;

export type ListPlanTemplatesResult = Readonly<{
  kind: "success";
  planTemplates: readonly PlanTemplate[];
}>;

export type CreatePlanTemplateResult =
  | Readonly<{ kind: "success"; planTemplate: PlanTemplate }>
  | Readonly<{ kind: "validation"; issues: readonly PlanTemplateValidationIssue[] }>
  | Readonly<{ kind: "conflict"; id: PlanTemplateId }>
  | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId }>;

export type UpdatePlanTemplateResult =
  | Readonly<{ kind: "success"; planTemplate: PlanTemplate }>
  | Readonly<{ kind: "validation"; issues: readonly PlanTemplateValidationIssue[] }>
  | Readonly<{ kind: "not_found"; id: PlanTemplateId }>
  | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId }>;

export type PlanTemplateUseCases = Readonly<{
  listPlanTemplates(): Promise<ListPlanTemplatesResult>;
  createPlanTemplate(candidate: PlanTemplateCandidate): Promise<CreatePlanTemplateResult>;
  updatePlanTemplate(
    id: string,
    candidate: PlanTemplateMutableCandidate,
  ): Promise<UpdatePlanTemplateResult>;
}>;

export function createPlanTemplateUseCases(
  repository: PlanTemplateRepository,
  recipeRepository: RecipeRepository,
): PlanTemplateUseCases {
  async function resolveRecipes(
    planTemplate: PlanTemplate,
  ): Promise<
    | Readonly<{ kind: "success"; recipes: readonly Recipe[] }>
    | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId }>
  > {
    const recipes: Recipe[] = [];
    const seen = new Set<RecipeId>();
    for (const day of planTemplate.templateDays) {
      for (const requirement of day.mealRequirements) {
        for (const recipeId of requirement.fixedRecipeIds) {
          if (seen.has(recipeId)) continue;
          seen.add(recipeId);
          const recipe = await recipeRepository.find(recipeId);
          if (recipe === null) return { kind: "recipe_not_found", recipeId };
          recipes.push(recipe);
        }
      }
    }
    return { kind: "success", recipes: Object.freeze(recipes) };
  }

  async function validateReferences(
    planTemplate: PlanTemplate,
  ): Promise<
    | Readonly<{ kind: "success" }>
    | Readonly<{ kind: "validation"; issues: readonly PlanTemplateValidationIssue[] }>
    | Readonly<{ kind: "recipe_not_found"; recipeId: RecipeId }>
  > {
    const resolved = await resolveRecipes(planTemplate);
    if (resolved.kind === "recipe_not_found") return resolved;
    const compatibility = validatePlanTemplateRecipeCompatibility(planTemplate, resolved.recipes);
    return compatibility.kind === "invalid"
      ? { kind: "validation", issues: compatibility.issues }
      : { kind: "success" };
  }

  return {
    async listPlanTemplates() {
      const planTemplates = [...(await repository.list())].sort(comparePlanTemplates);
      return Object.freeze({ kind: "success", planTemplates: Object.freeze(planTemplates) });
    },

    async createPlanTemplate(candidate) {
      const validation = validatePlanTemplate(candidate);
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      if ((await repository.find(validation.planTemplate.id)) !== null) {
        return { kind: "conflict", id: validation.planTemplate.id };
      }
      const references = await validateReferences(validation.planTemplate);
      if (references.kind !== "success") return references;
      const result = await repository.insert(validation.planTemplate);
      return result.kind === "conflict"
        ? { kind: "conflict", id: validation.planTemplate.id }
        : { kind: "success", planTemplate: validation.planTemplate };
    },

    async updatePlanTemplate(id, candidate) {
      const validation = validatePlanTemplate({ id, ...candidate });
      if (validation.kind === "invalid") {
        return { kind: "validation", issues: validation.issues };
      }
      if ((await repository.find(validation.planTemplate.id)) === null) {
        return { kind: "not_found", id: validation.planTemplate.id };
      }
      const references = await validateReferences(validation.planTemplate);
      if (references.kind !== "success") return references;
      const result = await repository.replace(validation.planTemplate);
      return result.kind === "not_found"
        ? { kind: "not_found", id: validation.planTemplate.id }
        : { kind: "success", planTemplate: validation.planTemplate };
    },
  };
}

function comparePlanTemplates(left: PlanTemplate, right: PlanTemplate): number {
  const byName = compareText(left.name, right.name);
  return byName === 0 ? compareText(left.id, right.id) : byName;
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
